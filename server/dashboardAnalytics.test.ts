import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminAnalytics, investorAnalytics, monthRange, change } from './dashboardAnalytics';

const today = new Date('2026-12-14T12:00:00Z');
const farms = [{ id: 'f1', name: 'North' }, { id: 'f2', name: 'South' }, { id: 'f3', name: 'Closed', isActive: false }];
const plots = [{ id: 'p1', farmId: 'f1' }, { id: 'p2', farmId: 'f1' }, { id: 'p3', farmId: 'f2' }];
const holdings = [
  { investorId: 'a', plotId: 'p1', investmentAmount: 1_000_000, startDate: '2024-01-10' },
  { investorId: 'b', plotId: 'p3', investmentAmount: 3_000_000, startDate: '2026-11-02' },
  { investorId: 'c', plotId: 'p2', investmentAmount: 9_000_000, startDate: '2026-10-01', isActive: false }
];
const payouts = [
  { plotId: 'p1', payoutAmount: 50_000, payoutDate: '2026-03-28', status: 'paid' },
  { plotId: 'p1', payoutAmount: 50_000, payoutDate: '2026-11-28', status: 'paid' },
  { plotId: 'p3', payoutAmount: 150_000, payoutDate: '2027-01-15', status: 'pending' }
];

test('month range covers the window around today', () => {
  const r = monthRange(today, 2, 1);
  assert.deepEqual(r, ['2026-10', '2026-11', '2026-12', '2027-01']);
});

test('percentage change is null with nothing to compare', () => {
  assert.equal(change(5, 0).percent, null);
  assert.equal(change(150, 100).percent, 50);
});

test('admin analytics ignores ended holdings and inactive estates', () => {
  const a = adminAnalytics({ holdings, payouts, plots, farms, today });
  assert.equal(a.capital, 4_000_000);
  assert.equal(a.returnsPaid, 100_000);
  assert.deepEqual(a.byEstate.map(e => e.name), ['South', 'North']);
  assert.equal(a.byEstate[1].plots, 2);
  assert.equal(a.byEstate[1].plotsTaken, 1);
  assert.equal(a.trends.newInvestors.current, 1);
  assert.equal(a.trends.capital.current, 3_000_000);
});

test('monthly series carries running totals from before the window', () => {
  const a = adminAnalytics({ holdings, payouts, plots, farms, today });
  const first = a.series[0];
  assert.equal(first.month, '2026-01');
  assert.equal(first.capitalTotal, 1_000_000);
  const nov = a.series.find(p => p.month === '2026-11')!;
  assert.equal(nov.capitalAdded, 3_000_000);
  assert.equal(nov.paid, 50_000);
  assert.equal(nov.returnsTotal, 100_000);
  const jan = a.series.find(p => p.month === '2027-01')!;
  assert.equal(jan.scheduled, 150_000);
});

test('investor analytics works out yields', () => {
  const older = { plotId: 'p1', payoutAmount: 50_000, payoutDate: '2025-06-28', status: 'paid' };
  const mine = investorAnalytics({ holdings: [holdings[0]], payouts: [older, ...payouts.slice(0, 2)], today });
  assert.ok(Math.abs(mine.cashYield - 0.15) < 1e-9);
  assert.equal(mine.trailingYield, 0.1);
  assert.equal(mine.series.at(-1)!.month, '2027-03');
});

test('imported "to date" totals count in totals but not in any month', () => {
  const lump = { plotId: 'p1', payoutAmount: 400_000, payoutDate: '2026-12-13', status: 'paid', period: 'To date' };
  const mine = investorAnalytics({ holdings: [holdings[0]], payouts: [lump, ...payouts.slice(0, 2)], today });
  assert.equal(mine.returnsPaid, 500_000);
  assert.equal(mine.trailingYield, 0.1);
  assert.equal(mine.series.find(p => p.month === '2026-12')!.paid, 0);
  assert.equal(mine.series.at(-1)!.returnsTotal, 500_000);
});
