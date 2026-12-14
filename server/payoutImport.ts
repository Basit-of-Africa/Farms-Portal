// Payouts imported from a spreadsheet (CSV): reads the file, matches each row
// to a farm, and works out what would be added or changed, without saving.
// The caller shows this plan to the admin and applies it once they confirm.

export const PAYOUT_IMPORT_TEMPLATE = [
  'investor,estate,invested,plot,contractRef,period,year,amount,returnPercent,payoutDate,status,notes',
  'tunde@example.com,,,,,Q1,2027,,5,2027-03-28,pending,Amount worked out from the return',
  'ada@example.com,Ilora Palm Grove,,,,Q4,2026,170000,6,2026-12-28,paid,Paid by bank transfer',
  'ada@example.com,,2600000,,,To date,2026,450000,,2026-12-14,paid,Returns paid before the portal',
  ',Adubiaro Estate,,A-02,,Q2,2027,100000,,2027-06-28,pending,',
].join('\n');

export interface ImportPlot {
  id: string;
  farmId: string;
  plotNumber?: string;
}
export interface ImportFarm {
  id: string;
  name: string;
}
export interface ImportHolding {
  investorId: string;
  plotId: string;
  investmentAmount: number;
  contractRef?: string;
  isActive?: boolean;
}
export interface ImportUser {
  id: string;
  name: string;
  email?: string;
  username?: string;
}
export interface ImportPayout {
  id: string;
  plotId: string;
  period: string;
  year: number;
  roiPercentage: number;
  payoutAmount: number;
  payoutDate: string;
  status: string;
  notes: string;
}

export type RowAction = 'add' | 'update' | 'unchanged' | 'error';

export interface PlannedRow {
  line: number; // line in the file, counting the header as line 1
  action: RowAction;
  errors: string[];
  warnings: string[];
  // What the row resolved to (filled as far as it could be read)
  plotId?: string;
  farmName?: string;
  plotNumber?: string;
  investorId?: string;
  investorName?: string;
  existingId?: string;
  changes?: string[]; // for updates: which fields change
  record?: Omit<ImportPayout, 'id'>;
}

export interface PayoutImportPlan {
  rows: PlannedRow[];
  counts: Record<RowAction, number>;
  missingColumns: string[];
}

// ---------- CSV ----------

/** Splits CSV text into rows of cells, honouring quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// Header names people are likely to use, mapped to our fields
const HEADER_ALIASES: Record<string, string[]> = {
  estate: ['estate', 'farm', 'farmname', 'estatename', 'farmestate'],
  plot: ['plot', 'plotnumber', 'plotno', 'plotid', 'landplot'],
  contractRef: ['contractref', 'contract', 'contractreference', 'contractno', 'contractnumber', 'reference', 'ref'],
  investor: ['investor', 'investorname', 'name', 'email', 'investoremail', 'username', 'owner'],
  period: ['period', 'quarter', 'month'],
  year: ['year'],
  invested: ['invested', 'investedamount', 'investmentamount', 'amountinvested', 'investment'],
  amount: ['amount', 'payout', 'payoutamount', 'amountngn', 'payoutngn', 'naira', 'value'],
  returnPercent: ['returnpercent', 'return', 'roi', 'roipercent', 'roipercentage', 'returnpercentage', 'return%', 'percent'],
  payoutDate: ['payoutdate', 'date', 'duedate', 'paydate', 'paymentdate'],
  status: ['status', 'paymentstatus'],
  notes: ['notes', 'note', 'comment', 'comments', 'remarks']
};

function mapHeaders(headers: string[]): (string | null)[] {
  return headers.map(h => {
    const k = key(h);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(k)) return field;
    }
    return null;
  });
}

// ---------- values ----------

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export function normalizePeriod(raw: string): string | null {
  const v = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!v) return null;
  const q = v.match(/^q(?:uarter)?\s*([1-4])$/) || v.match(/^([1-4])(?:st|nd|rd|th)? quarter$/);
  if (q) return `Q${q[1]}`;
  if (['annual', 'annually', 'year', 'yearly', 'full year'].includes(v)) return 'annual';
  // Returns paid before the portal, kept as one lump sum per farm (the investor import uses the same period)
  if (['to date', 'todate', 'total to date', 'paid to date', 'before portal', 'before the portal'].includes(v)) return 'To date';
  const m = MONTHS.findIndex(name => v.length >= 3 && name.startsWith(v));
  if (m >= 0) return MONTHS[m].charAt(0).toUpperCase() + MONTHS[m].slice(1);
  return null;
}

/** "₦1,250,000", "1.25m", "450k" → number; NaN when it can't be read. */
export function parseAmount(raw: string): number {
  const v = raw.trim().toLowerCase().replace(/[₦,\s]|ngn|naira/g, '');
  if (!v) return NaN;
  const m = v.match(/^(-?\d+(?:\.\d+)?)([km])?$/);
  if (!m) return NaN;
  return Number(m[1]) * (m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1);
}

/** Reads 2026-12-28, 28/12/2026 (day first, as written in Nigeria), 28-12-2026 or "28 Dec 2026". */
export function parseDate(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  let y: number, m: number, d: number;
  let match = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = v.match(/^(\d{1,2})\s+([a-z]+)\.?,?\s+(\d{4})$/i))) {
    const mi = MONTHS.findIndex(name => name.startsWith(match![2].toLowerCase().slice(0, 3)));
    if (mi < 0) return null;
    [d, m, y] = [Number(match[1]), mi + 1, Number(match[3])];
  } else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

function normalizeStatus(raw: string): string | null {
  const v = key(raw);
  if (!v) return null;
  if (['paid', 'complete', 'completed', 'done', 'settled'].includes(v)) return 'paid';
  if (['pending', 'due', 'scheduled', 'unpaid', 'notpaid', 'upcoming'].includes(v)) return 'pending';
  if (['overdue', 'late'].includes(v)) return 'overdue';
  if (['partial', 'partpaid', 'partlypaid', 'partiallypaid'].includes(v)) return 'partial';
  return null;
}

// ---------- plan ----------

export function planPayoutImport(
  csvText: string,
  data: {
    farms: ImportFarm[];
    plots: ImportPlot[];
    holdings: ImportHolding[];
    users: ImportUser[];
    payouts: ImportPayout[];
  },
  options: { minimumRoi?: number } = {}
): PayoutImportPlan {
  const table = parseCsv(csvText).filter(r => r.some(c => c.trim() !== ''));
  const counts: Record<RowAction, number> = { add: 0, update: 0, unchanged: 0, error: 0 };
  if (table.length < 2) return { rows: [], counts, missingColumns: [] };

  const fields = mapHeaders(table[0]);
  const has = (f: string) => fields.includes(f);
  const missingColumns: string[] = [];
  if (!has('period')) missingColumns.push('period');
  if (!has('year')) missingColumns.push('year');
  if (!has('amount') && !has('returnPercent')) missingColumns.push('amount (or returnPercent)');
  if (!has('plot') && !has('contractRef') && !has('investor')) missingColumns.push('investor (or plot or contractRef)');
  if (missingColumns.length) return { rows: [], counts, missingColumns };

  const activeHoldings = data.holdings.filter(h => h.isActive !== false);
  const farmById = new Map(data.farms.map(f => [f.id, f]));
  const seen = new Map<string, number>(); // plot+period+year → line
  const usedPlots = new Map<string, Set<string>>(); // period+year → plots already given a payout by an earlier line

  const rows: PlannedRow[] = table.slice(1).map((cells, i) => {
    const line = i + 2;
    const v: Record<string, string> = {};
    fields.forEach((f, ci) => { if (f && v[f] === undefined) v[f] = (cells[ci] || '').trim(); });
    const errors: string[] = [];
    const warnings: string[] = [];

    // 1. Which farm (plot)?
    let plot: ImportPlot | undefined;
    let holding: ImportHolding | undefined;
    const estate = v.estate ? data.farms.find(f => key(f.name) === key(v.estate)) : undefined;
    if (v.estate && !estate) errors.push(`No estate called "${v.estate}".`);

    if (v.contractRef) {
      holding = activeHoldings.find(h => key(h.contractRef || '') === key(v.contractRef));
      if (!holding) errors.push(`No farm with contract "${v.contractRef}".`);
      else plot = data.plots.find(p => p.id === holding!.plotId);
    } else if (v.plot) {
      if (!estate && !v.estate) {
        const matches = data.plots.filter(p => key(p.plotNumber || '') === key(v.plot));
        if (matches.length === 1) plot = matches[0];
        else if (matches.length > 1) errors.push(`Plot "${v.plot}" exists in more than one estate. Add the estate.`);
        else errors.push(`No plot "${v.plot}".`);
      } else if (estate) {
        plot = data.plots.find(p => p.farmId === estate.id && key(p.plotNumber || '') === key(v.plot));
        if (!plot) errors.push(`No plot "${v.plot}" in ${estate.name}.`);
      }
    } else if (v.investor) {
      // Match by investor: their farm (in the estate, if one is given)
      const wanted = key(v.investor);
      const people = data.users.filter(u => [u.email, u.username, u.name].some(x => x && key(x) === wanted));
      if (!people.length) errors.push(`No investor "${v.investor}".`);
      else if (!estate && v.estate) { /* unknown estate already reported */ }
      else {
        const ids = new Set(people.map(u => u.id));
        let options = activeHoldings.filter(h => ids.has(h.investorId) && (!estate || data.plots.find(p => p.id === h.plotId)?.farmId === estate.id));
        const where = estate ? ` in ${estate.name}` : '';
        if (!options.length) errors.push(`${people[0].name} has no farm${where}.`);
        else {
          // Several farms: narrow by the amount invested, then skip farms an earlier line already paid for this period
          const invested = v.invested ? parseAmount(v.invested) : NaN;
          if (options.length > 1 && !isNaN(invested)) {
            const same = options.filter(h => Math.abs((Number(h.investmentAmount) || 0) - invested) < 0.5);
            if (same.length) options = same;
          }
          const periodKey = `${(normalizePeriod(v.period || '') || '').toLowerCase()}|${normalizePeriod(v.period || '') === 'To date' ? '' : v.year}`;
          const used = usedPlots.get(periodKey) || new Set<string>();
          const free = options.filter(h => !used.has(h.plotId));
          const pool = free.length ? free : options;
          const sameFarm = (a: ImportHolding, b: ImportHolding) =>
            data.plots.find(p => p.id === a.plotId)?.farmId === data.plots.find(p => p.id === b.plotId)?.farmId &&
            (Number(a.investmentAmount) || 0) === (Number(b.investmentAmount) || 0);
          if (pool.length === 1 || pool.every(h => sameFarm(h, pool[0]))) {
            holding = pool[0];
            plot = data.plots.find(p => p.id === holding!.plotId);
            if (options.length > 1) warnings.push(`${people[0].name} has ${options.length} farms${where}; this line was matched to plot ${plot?.plotNumber || '?'}.`);
            used.add(holding.plotId);
            usedPlots.set(periodKey, used);
          } else {
            errors.push(`${people[0].name} has ${pool.length} farms${where}. Add the estate, the amount invested, or the plot.`);
          }
        }
      }
    } else if (!errors.length) {
      errors.push('Say which farm: the investor, a plot or a contract.');
    }

    if (plot && estate && plot.farmId !== estate.id) errors.push(`That farm is in ${farmById.get(plot.farmId)?.name}, not ${estate.name}.`);
    if (plot && !holding) holding = activeHoldings.find(h => h.plotId === plot!.id);
    const owner = holding ? data.users.find(u => u.id === holding!.investorId) : undefined;
    if (plot && !holding) warnings.push('Nobody owns this farm at the moment, so no investor will see this payout.');

    // 2. Period and year
    const period = v.period ? normalizePeriod(v.period) : null;
    if (!v.period) errors.push('Period is missing (for example Q1, annual, March or To date).');
    else if (!period) errors.push(`Period "${v.period}" is not recognised. Use Q1–Q4, annual, a month, or To date for returns paid before the portal.`);
    const year = Number(v.year);
    if (!v.year) errors.push('Year is missing.');
    else if (!Number.isInteger(year) || year < 2000 || year > 2100) errors.push(`Year "${v.year}" is not a year.`);

    // 3. Amount and return
    const invested = Number(holding?.investmentAmount) || 0;
    let amount = v.amount ? parseAmount(v.amount) : NaN;
    let roi = v.returnPercent ? Number(v.returnPercent.replace(/%/g, '').trim()) : NaN;
    if (v.amount && isNaN(amount)) errors.push(`Amount "${v.amount}" is not a number.`);
    if (v.returnPercent && isNaN(roi)) errors.push(`Return "${v.returnPercent}" is not a number.`);
    if (!v.amount && !v.returnPercent) errors.push('Give an amount or a return percentage.');
    if (!v.amount && !isNaN(roi)) {
      if (invested > 0) {
        amount = Math.round((invested * roi) / 100);
        warnings.push(`Amount worked out as ₦${amount.toLocaleString('en-NG')} (${roi}% of ₦${invested.toLocaleString('en-NG')} invested).`);
      } else if (plot) errors.push('No amount, and the amount invested in this farm is unknown, so it cannot be worked out from the return.');
    }
    if (v.amount && !v.returnPercent && !isNaN(amount) && invested > 0) {
      roi = Math.round((amount / invested) * 10000) / 100;
    }
    if (!isNaN(amount) && amount <= 0) errors.push('Amount must be more than zero.');
    if (isNaN(roi)) roi = 0;
    if (options.minimumRoi && roi > 0 && roi < options.minimumRoi) {
      errors.push(`Return of ${roi}% is below the minimum of ${options.minimumRoi}% set in Settings.`);
    }

    // 4. Date, status, notes
    const payoutDate = v.payoutDate ? parseDate(v.payoutDate) : null;
    if (v.payoutDate && !payoutDate) errors.push(`Date "${v.payoutDate}" is not recognised. Use 2026-12-28 or 28/12/2026.`);
    if (!v.payoutDate) errors.push('Payout date is missing.');
    const status = v.status ? normalizeStatus(v.status) : 'pending';
    if (v.status && !status) errors.push(`Status "${v.status}" is not recognised. Use paid, pending or overdue.`);

    // 5. Repeats in the file, and payouts already in the portal
    const lumpSum = period === 'To date';
    if (lumpSum && status && status !== 'paid') errors.push('A "To date" payout records returns already paid, so its status must be paid.');
    // One "To date" payout per farm, whatever the year
    const dupKey = plot && period && year ? `${plot.id}|${period.toLowerCase()}|${lumpSum ? '' : year}` : '';
    if (dupKey) {
      const earlier = seen.get(dupKey);
      if (earlier) errors.push(`Same farm and period as line ${earlier}.`);
      else seen.set(dupKey, line);
    }

    const planned: PlannedRow = {
      line,
      action: 'error',
      errors,
      warnings,
      plotId: plot?.id,
      farmName: plot ? farmById.get(plot.farmId)?.name : estate?.name,
      plotNumber: plot?.plotNumber,
      investorId: owner?.id,
      investorName: owner?.name
    };
    if (errors.length) return planned;

    const record = {
      plotId: plot!.id,
      period: period!,
      year,
      roiPercentage: roi,
      payoutAmount: amount,
      payoutDate: payoutDate!,
      status: status!,
      notes: v.notes || ''
    };
    planned.record = record;

    const existing = data.payouts.find(p => p.plotId === record.plotId && String(p.period).toLowerCase() === record.period.toLowerCase() && (lumpSum || Number(p.year) === year));
    if (!existing) {
      planned.action = 'add';
      return planned;
    }
    planned.existingId = existing.id;
    const changes: string[] = [];
    if (Number(existing.payoutAmount) !== record.payoutAmount) changes.push(`amount ₦${Number(existing.payoutAmount).toLocaleString('en-NG')} → ₦${record.payoutAmount.toLocaleString('en-NG')}`);
    if (existing.status !== record.status) changes.push(`status ${existing.status} → ${record.status}`);
    if (existing.payoutDate !== record.payoutDate) changes.push(`date ${existing.payoutDate} → ${record.payoutDate}`);
    if (v.returnPercent && Number(existing.roiPercentage) !== record.roiPercentage) changes.push(`return ${existing.roiPercentage}% → ${record.roiPercentage}%`);
    if (v.notes && (existing.notes || '') !== record.notes) changes.push('note');
    // Keep the stored return when the file only gave an amount
    if (!v.returnPercent) record.roiPercentage = existing.roiPercentage || record.roiPercentage;
    if (!v.notes) record.notes = existing.notes || '';
    planned.changes = changes;
    planned.action = changes.length ? 'update' : 'unchanged';
    return planned;
  });

  for (const r of rows) counts[r.action]++;
  return { rows, counts, missingColumns };
}
