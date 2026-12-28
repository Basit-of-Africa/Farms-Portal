import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planPayoutImport, parseCsv, parseDate, parseAmount, normalizePeriod, PAYOUT_IMPORT_TEMPLATE } from './payoutImport';

const data = {
  farms: [{ id: 'f1', name: 'Adubiaro Estate' }, { id: 'f2', name: 'Ilora Palm Grove' }],
  plots: [
    { id: 'p1', farmId: 'f1', plotNumber: 'A-01' },
    { id: 'p2', farmId: 'f1', plotNumber: 'A-02' },
    { id: 'p3', farmId: 'f2', plotNumber: 'A-01' },
    { id: 'p4', farmId: 'f2', plotNumber: 'B-01' }
  ],
  holdings: [
    { investorId: 'u1', plotId: 'p1', investmentAmount: 2_600_000, contractRef: 'ADB-1001' },
    { investorId: 'u2', plotId: 'p2', investmentAmount: 2_000_000, contractRef: 'ADB-1002' },
    { investorId: 'u1', plotId: 'p4', investmentAmount: 3_000_000, contractRef: 'ILR-1' }
  ],
  users: [
    { id: 'u1', name: 'Ada Obi', email: 'ada@example.com', username: 'ada' },
    { id: 'u2', name: 'Tunde Bello', email: 'tunde@example.com', username: 'tunde' }
  ],
  payouts: [
    { id: 'x1', plotId: 'p1', period: 'Q4', year: 2026, roiPercentage: 5, payoutAmount: 130_000, payoutDate: '2026-12-28', status: 'pending', notes: '' }
  ]
};

const plan = (csv: string, opts = {}) => planPayoutImport(csv, data, opts);

test('reads quoted cells and line endings', () => {
  assert.deepEqual(parseCsv('a,"b, c","d ""e"""\r\n1,2,3'), [['a', 'b, c', 'd "e"'], ['1', '2', '3']]);
});

test('reads common date, amount and period spellings', () => {
  assert.equal(parseDate('28/12/2026'), '2026-12-28');
  assert.equal(parseDate('2026-12-28'), '2026-12-28');
  assert.equal(parseDate('28 Dec 2026'), '2026-12-28');
  assert.equal(parseDate('31/02/2026'), null);
  assert.equal(parseAmount('₦1,250,000'), 1_250_000);
  assert.equal(parseAmount('450k'), 450_000);
  assert.ok(isNaN(parseAmount('abc')));
  assert.equal(normalizePeriod('q3'), 'Q3');
  assert.equal(normalizePeriod('Quarter 2'), 'Q2');
  assert.equal(normalizePeriod('Annual'), 'annual');
  assert.equal(normalizePeriod('mar'), 'March');
  assert.equal(normalizePeriod('Q5'), null);
});

test('matches by estate and plot, contract, or investor and estate', () => {
  const p = plan([
    'Estate,Plot,Contract,Investor,Period,Year,Amount,Return %,Date,Status',
    'Adubiaro Estate,A-02,,,Q1,2027,100000,,2027-03-28,pending',
    ',,ADB-1001,,Q1,2027,,5,28/03/2027,',
    'Ilora Palm Grove,,,ada@example.com,Q1,2027,90000,,2027-03-28,paid'
  ].join('\n'));
  assert.deepEqual(p.rows.map(r => r.action), ['add', 'add', 'add']);
  assert.equal(p.rows[0].plotId, 'p2');
  assert.equal(p.rows[0].record!.roiPercentage, 5); // 100k of 2M
  assert.equal(p.rows[1].plotId, 'p1');
  assert.equal(p.rows[1].record!.payoutAmount, 130_000); // 5% of 2.6M
  assert.equal(p.rows[2].plotId, 'p4');
  assert.equal(p.rows[2].investorName, 'Ada Obi');
  assert.equal(p.rows[2].record!.status, 'paid');
});

test('a plot number used in two estates needs the estate', () => {
  const p = plan('plot,period,year,amount,date\nA-01,Q1,2027,1000,2027-03-28');
  assert.equal(p.rows[0].action, 'error');
  assert.match(p.rows[0].errors[0], /more than one estate/);
});

test('existing payouts are updated or left alone; repeats in the file are errors', () => {
  const p = plan([
    'contractRef,period,year,amount,date,status',
    'ADB-1001,Q4,2026,130000,2026-12-28,pending',
    'ADB-1002,Q4,2026,100000,2026-12-28,pending',
    'ADB-1002,q4,2026,100000,2026-12-28,pending'
  ].join('\n'));
  assert.equal(p.rows[0].action, 'unchanged');
  assert.equal(p.rows[1].action, 'add');
  assert.equal(p.rows[2].action, 'error');
  const u = plan('contractRef,period,year,amount,date,status\nADB-1001,Q4,2026,130000,2026-12-28,paid');
  assert.equal(u.rows[0].action, 'update');
  assert.deepEqual(u.rows[0].changes, ['status pending → paid']);
  assert.equal(u.rows[0].existingId, 'x1');
  assert.equal(u.rows[0].record!.roiPercentage, 5); // kept from the stored payout
});

test('bad values and missing columns are reported', () => {
  const p = plan('contractRef,period,year,amount,date,status\nNOPE,Q9,20x6,abc,31/31/2026,maybe');
  assert.equal(p.rows[0].action, 'error');
  assert.equal(p.rows[0].errors.length, 6);
  assert.deepEqual(plan('notes,amount\nAda,1').missingColumns, ['period', 'year', 'investor (or plot or contractRef)']);
  assert.deepEqual(plan('name,amount\nAda,1').missingColumns, ['period', 'year']);
});

test('minimum return from settings is applied', () => {
  const p = plan('contractRef,period,year,returnPercent,date\nADB-1002,Q2,2027,1,2027-06-28', { minimumRoi: 2.5 });
  assert.equal(p.rows[0].action, 'error');
  assert.match(p.rows[0].errors.join(' '), /below the minimum/);
});

test('the downloadable template is valid against matching data', () => {
  const p = planPayoutImport(PAYOUT_IMPORT_TEMPLATE, data);
  assert.deepEqual(p.missingColumns, []);
  assert.equal(p.rows.length, 4);
  assert.deepEqual(p.rows.map(r => r.action), ['add', 'add', 'add', 'add']);
  assert.deepEqual(p.rows.map(r => r.plotId), ['p2', 'p4', 'p1', 'p2']);
});

test('"To date" lump sums match the one already imported for that farm, whatever its year', () => {
  assert.equal(normalizePeriod('To date'), 'To date');
  assert.equal(normalizePeriod('paid to date'), 'To date');
  const withLump = {
    ...data,
    payouts: [...data.payouts, { id: 'x2', plotId: 'p2', period: 'To date', year: 2025, roiPercentage: 10, payoutAmount: 200_000, payoutDate: '2025-06-01', status: 'paid', notes: '' }]
  };
  const p = planPayoutImport([
    'estate,investor,period,year,amount,payoutDate,status',
    'Adubiaro Estate,tunde@example.com,To date,2026,250000,2026-12-14,paid',
    'Ilora Palm Grove,ada@example.com,to date,2026,90000,2026-12-14,paid',
    'Ilora Palm Grove,ada@example.com,To date,2027,90000,2026-12-14,paid',
    'Adubiaro Estate,ada@example.com,To date,2026,90000,2026-12-14,pending'
  ].join('\n'), withLump);
  assert.equal(p.rows[0].action, 'update');
  assert.equal(p.rows[0].existingId, 'x2');
  assert.equal(p.rows[1].action, 'add');
  assert.equal(p.rows[2].action, 'error'); // second lump sum for the same farm
  assert.equal(p.rows[3].action, 'error'); // a lump sum must be paid
});

test('matches by investor alone, using the amount invested and earlier lines to tell their farms apart', () => {
  const two = {
    ...data,
    plots: [...data.plots, { id: 'p5', farmId: 'f2', plotNumber: 'B-02' }, { id: 'p6', farmId: 'f2', plotNumber: 'B-03' }],
    holdings: [...data.holdings,
      { investorId: 'u2', plotId: 'p5', investmentAmount: 500_000, contractRef: '' },
      { investorId: 'u2', plotId: 'p6', investmentAmount: 500_000, contractRef: '' }],
    payouts: []
  };
  const p = planPayoutImport([
    'investor,invested,period,year,amount,payoutDate,status',
    'tunde@example.com,2000000,Q1,2027,100000,2027-03-28,pending', // only farm with that amount: p2
    'Tunde Bello,500000,Q1,2027,20000,2027-03-28,pending',          // p5 and p6 are alike: first one
    'tunde,500000,Q1,2027,20000,2027-03-28,pending',                 // then the other
    'tunde,500000,Q1,2027,20000,2027-03-28,pending',                 // none left: same farm twice
    'ada@example.com,,Q1,2027,50000,2027-03-28,pending',             // Ada's two farms differ: needs more
    'ada@example.com,,To date,2026,50000,2026-12-14,paid'            // still two farms
  ].join('\n'), two);
  assert.deepEqual(p.rows.map(r => r.plotId), ['p2', 'p5', 'p6', 'p5', undefined, undefined]);
  assert.deepEqual(p.rows.map(r => r.action), ['add', 'add', 'add', 'error', 'error', 'error']);
  const single = planPayoutImport('investor,period,year,amount,payoutDate\ntunde@example.com,Q1,2027,1,2027-03-28', data);
  assert.equal(single.rows[0].plotId, 'p2'); // one farm, no estate needed
});

test('re-importing a payout with a corrected date updates it instead of adding another', () => {
  const p = plan('estate,plot,period,year,amount,payoutDate,status\nAdubiaro Estate,A-01,Q4,2026,130000,15-Dec-26,pending\n');
  assert.equal(p.rows[0].action, 'update');
  assert.equal(p.rows[0].existingId, 'x1');
  assert.ok(p.rows[0].changes!.some(c => c.includes('date 2026-12-28 → 2026-12-15')));
});

test('a lump sum stored as "Paid before the portal" is matched by "To date", not doubled', () => {
  const withOld = { ...data, payouts: [...data.payouts, { id: 'old', plotId: 'p2', period: 'Paid before the portal', year: 2026, roiPercentage: 10, payoutAmount: 200_000, payoutDate: '2026-12-01', status: 'paid', notes: '' }] };
  const p = planPayoutImport('estate,plot,period,year,amount,payoutDate,status\nAdubiaro Estate,A-02,To date,2024,200000,30/06/2024,paid\n', withOld);
  assert.equal(p.rows[0].action, 'update');
  assert.equal(p.rows[0].existingId, 'old');
});
