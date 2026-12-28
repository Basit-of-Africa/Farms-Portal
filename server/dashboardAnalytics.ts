// Figures for the admin and investor home dashboards: trends over time,
// capital by estate and payout history against the schedule.
// Pure functions over the stored records, so they can be tested on their own.

export interface AnalyticsHolding {
  investorId: string;
  plotId: string;
  investmentAmount: number;
  startDate: string;
  isActive?: boolean;
}

export interface AnalyticsPayout {
  plotId: string;
  payoutAmount: number;
  payoutDate: string;
  status: string; // 'paid' | 'pending' | 'overdue'
  period?: string; // 'to date' marks returns paid before the portal, imported as one lump sum
}

export interface AnalyticsPlot {
  id: string;
  farmId: string;
}

export interface AnalyticsFarm {
  id: string;
  name: string;
  isActive?: boolean;
}

export interface MonthPoint {
  month: string; // YYYY-MM
  paid: number; // returns paid in that month
  scheduled: number; // returns not yet paid, due that month
  capitalAdded: number; // money invested that month
  capitalTotal: number; // money invested up to the end of that month
  returnsTotal: number; // returns paid up to the end of that month
}

export interface Change {
  current: number;
  previous: number;
  // Percentage change; null when there is nothing to compare against
  percent: number | null;
}

const num = (v: unknown) => Number(v) || 0;
const monthKey = (iso: string) => (iso || '').slice(0, 7);
const isPaid = (p: AnalyticsPayout) => p.status === 'paid';
// Imported "paid to date" totals carry the import date, not when the money was
// paid, so they count towards totals but not towards any one month.
const isLumpSum = (p: AnalyticsPayout) => ['to date', 'paid before the portal'].includes(String(p.period || '').toLowerCase());

export function monthRange(today: Date, back: number, ahead: number): string[] {
  const out: string[] = [];
  for (let i = -back; i <= ahead; i++) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

export function change(current: number, previous: number): Change {
  const percent = previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null;
  return { current, previous, percent };
}

/**
 * One point per month: payouts paid and still due, money invested that month,
 * and running totals of capital and returns. Months before the window are
 * folded into the running totals so the lines start at the right level.
 */
export function monthlySeries(
  holdings: AnalyticsHolding[],
  payouts: AnalyticsPayout[],
  months: string[]
): MonthPoint[] {
  const first = months[0];
  let capitalTotal = holdings
    .filter(h => monthKey(h.startDate) && monthKey(h.startDate) < first)
    .reduce((s, h) => s + num(h.investmentAmount), 0);
  let returnsTotal = payouts
    .filter(p => isPaid(p) && (isLumpSum(p) || (monthKey(p.payoutDate) && monthKey(p.payoutDate) < first)))
    .reduce((s, p) => s + num(p.payoutAmount), 0);

  return months.map(month => {
    const paid = payouts
      .filter(p => isPaid(p) && !isLumpSum(p) && monthKey(p.payoutDate) === month)
      .reduce((s, p) => s + num(p.payoutAmount), 0);
    const scheduled = payouts
      .filter(p => !isPaid(p) && monthKey(p.payoutDate) === month)
      .reduce((s, p) => s + num(p.payoutAmount), 0);
    const capitalAdded = holdings
      .filter(h => monthKey(h.startDate) === month)
      .reduce((s, h) => s + num(h.investmentAmount), 0);
    capitalTotal += capitalAdded;
    returnsTotal += paid;
    return { month, paid, scheduled, capitalAdded, capitalTotal, returnsTotal };
  });
}

/** Sum of a value over the 90 days before `today` and the 90 days before that. */
function windowChange<T>(items: T[], dateOf: (t: T) => string, valueOf: (t: T) => number, today: Date, days = 90): Change {
  const end = today.getTime();
  const span = days * 86400000;
  let current = 0;
  let previous = 0;
  for (const item of items) {
    const t = new Date(dateOf(item)).getTime();
    if (isNaN(t) || t > end) continue;
    if (t > end - span) current += valueOf(item);
    else if (t > end - 2 * span) previous += valueOf(item);
  }
  return change(current, previous);
}

export function adminAnalytics(input: {
  holdings: AnalyticsHolding[];
  payouts: AnalyticsPayout[];
  plots: AnalyticsPlot[];
  farms: AnalyticsFarm[];
  today?: Date;
}) {
  const today = input.today || new Date();
  const holdings = input.holdings.filter(h => h.isActive !== false);
  const { payouts, plots, farms } = input;
  const farmOfPlot = new Map(plots.map(p => [p.id, p.farmId]));

  const series = monthlySeries(holdings, payouts, monthRange(today, 11, 3));

  // When each investor first put money in, to count new investors per period
  const firstStart = new Map<string, string>();
  for (const h of holdings) {
    const prev = firstStart.get(h.investorId);
    if (h.startDate && (!prev || h.startDate < prev)) firstStart.set(h.investorId, h.startDate);
  }
  const joins = Array.from(firstStart.values());

  const capital = holdings.reduce((s, h) => s + num(h.investmentAmount), 0);
  const returnsPaid = payouts.filter(isPaid).reduce((s, p) => s + num(p.payoutAmount), 0);

  const byEstate = farms
    .filter(f => f.isActive !== false)
    .map(f => {
      const farmPlots = plots.filter(p => p.farmId === f.id);
      const farmHoldings = holdings.filter(h => farmOfPlot.get(h.plotId) === f.id);
      const ownedPlots = new Set(farmHoldings.map(h => h.plotId)).size;
      const paid = payouts
        .filter(p => isPaid(p) && farmOfPlot.get(p.plotId) === f.id)
        .reduce((s, p) => s + num(p.payoutAmount), 0);
      const estateCapital = farmHoldings.reduce((s, h) => s + num(h.investmentAmount), 0);
      return {
        id: f.id,
        name: f.name,
        capital: estateCapital,
        investors: new Set(farmHoldings.map(h => h.investorId)).size,
        plots: farmPlots.length,
        plotsTaken: ownedPlots,
        returnsPaid: paid,
        share: capital > 0 ? estateCapital / capital : 0
      };
    })
    .sort((a, b) => b.capital - a.capital);

  return {
    series,
    capital,
    returnsPaid,
    // Returns paid so far as a share of the money invested
    cashYield: capital > 0 ? returnsPaid / capital : 0,
    trends: {
      capital: windowChange(holdings, h => h.startDate, h => num(h.investmentAmount), today),
      newInvestors: windowChange(joins, d => d, () => 1, today),
      returnsPaid: windowChange(payouts.filter(p => isPaid(p) && !isLumpSum(p)), p => p.payoutDate, p => num(p.payoutAmount), today)
    },
    byEstate
  };
}

export function investorAnalytics(input: {
  holdings: AnalyticsHolding[]; // this investor's holdings
  payouts: AnalyticsPayout[]; // payouts on this investor's plots
  today?: Date;
}) {
  const today = input.today || new Date();
  const holdings = input.holdings.filter(h => h.isActive !== false);
  const { payouts } = input;

  // Start the chart at the first investment (at most 24 months back)
  const starts = holdings.map(h => monthKey(h.startDate)).filter(Boolean).sort();
  const thisMonth = today.toISOString().slice(0, 7);
  let back = 11;
  if (starts[0]) {
    const [y, m] = starts[0].split('-').map(Number);
    const diff = (today.getUTCFullYear() - y) * 12 + (today.getUTCMonth() + 1 - m);
    back = Math.max(5, Math.min(23, diff));
  }
  const series = monthlySeries(holdings, payouts, monthRange(today, back, 3));

  const capital = holdings.reduce((s, h) => s + num(h.investmentAmount), 0);
  const returnsPaid = payouts.filter(isPaid).reduce((s, p) => s + num(p.payoutAmount), 0);
  const scheduled = payouts.filter(p => !isPaid(p)).reduce((s, p) => s + num(p.payoutAmount), 0);

  // Returns paid in the last 12 months, as a share of the money invested
  const yearAgo = new Date(today.getTime() - 365 * 86400000).toISOString().slice(0, 10);
  const todayStr = today.toISOString().slice(0, 10);
  const last12 = payouts
    .filter(p => isPaid(p) && !isLumpSum(p) && p.payoutDate > yearAgo && p.payoutDate <= todayStr)
    .reduce((s, p) => s + num(p.payoutAmount), 0);

  return {
    series,
    thisMonth,
    capital,
    returnsPaid,
    scheduled,
    cashYield: capital > 0 ? returnsPaid / capital : 0,
    trailingYield: capital > 0 ? last12 / capital : 0,
    returnsTrend: windowChange(payouts.filter(p => isPaid(p) && !isLumpSum(p)), p => p.payoutDate, p => num(p.payoutAmount), today)
  };
}
