import test from 'node:test';
import assert from 'node:assert/strict';
import { FinancialStatus } from '../src/types';
import { buildDemoParts, DEMO_ACCOUNTS, isDemoAccount } from './demoData';

const today = new Date('2026-12-17T12:00:00Z');
const hash = (p: string) => `hashed:${p}`;

test('demo data is the same every time it is built', () => {
  assert.deepEqual(buildDemoParts(hash, today), buildDemoParts(hash, today));
});

test('demo data includes the three sign-in accounts', () => {
  const { users } = buildDemoParts(hash, today);
  for (const a of DEMO_ACCOUNTS) {
    const u = users.find(x => x.username === a.username);
    assert.ok(u, `missing ${a.username}`);
    assert.equal(u!.role, a.role);
    assert.ok(isDemoAccount(u!.id));
  }
});

test('demo payouts belong to real holdings and the showcase investor has none overdue', () => {
  const { investorPlots, financials } = buildDemoParts(hash, today);
  const plots = new Set(investorPlots.map(h => h.plotId));
  assert.ok(financials.length > 0);
  for (const f of financials) {
    assert.ok(plots.has(f.plotId));
    assert.ok(f.payoutAmount > 0);
  }
  const showcase = new Set(investorPlots.filter(h => h.investorId === 'demo-inv-01').map(h => h.plotId));
  const overdue = financials.filter(f => f.status === FinancialStatus.OVERDUE);
  assert.ok(overdue.length > 0 && overdue.length <= 2);
  assert.ok(overdue.every(f => !showcase.has(f.plotId)));
});
