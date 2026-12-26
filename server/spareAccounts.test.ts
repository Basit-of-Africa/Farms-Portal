import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSpareAccounts, removeSpareAccounts } from './spareAccounts';

const inv = (id: string, email: string, extra: any = {}) => ({ id, email, name: 'Ada Okafor', username: id, role: 'investor', ...extra });

function sample() {
  return {
    users: [
      { id: 'admin', email: 'admin@example.com', role: 'admin', name: 'Admin', username: 'admin' },
      inv('a1', 'ada@example.com'), // owns farms: kept
      inv('a2', 'Ada@Example.com '), // empty: spare
      inv('a3', 'ada@example.com', { password: 'x', mustChangePassword: false }), // signed in: review
      inv('a4', 'ada@example.com'), // owns a farm too: review
      inv('b1', 'bola@example.com'), // only account: untouched
      inv('c1', 'chi@example.com'),
      inv('c2', 'chi@example.com'), // neither owns farms: one kept, one spare
      inv('d1', 'dee@example.com'),
      inv('d2', 'dee@example.com') // open privacy request: review
    ],
    investorPlots: [
      { id: 'h1', investorId: 'a1', plotId: 'p1' },
      { id: 'h2', investorId: 'a1', plotId: 'p2' },
      { id: 'h3', investorId: 'a4', plotId: 'p3' },
      { id: 'h4', investorId: 'b1', plotId: 'p4' }
    ],
    dataRequests: [{ id: 'r1', userId: 'd2', status: 'open' }, { id: 'r2', userId: 'a2', status: 'completed' }],
    simulatedEmails: [{ id: 'e1', recipientId: 'a2' }],
    updates: [{ id: 'u1', targetInvestorIds: ['a2', 'a1'], comments: [{ id: 'k1', userId: 'a2' }] }],
    documents: []
  };
}

test('finds spare accounts and keeps the one that owns farms', () => {
  const r = findSpareAccounts(sample());
  const ada = r.groups.find(g => g.email === 'ada@example.com')!;
  assert.equal(ada.keep.id, 'a1');
  assert.deepEqual(ada.remove.map(x => x.id), ['a2']);
  assert.deepEqual(ada.review.map(x => x.id).sort(), ['a3', 'a4']);
  assert.ok(!r.groups.some(g => g.email === 'bola@example.com'));
  assert.equal(r.groups.find(g => g.email === 'chi@example.com')!.remove.length, 1);
  assert.deepEqual(r.groups.find(g => g.email === 'dee@example.com')!.review.map(x => x.id), ['d2']);
  assert.equal(r.removable, 2);
});

test('removes only re-checked spares and moves references to the kept account', () => {
  const db: any = sample();
  // a3 (signed in), a4 (owns a farm), b1 (only account) and admin must survive
  const out = removeSpareAccounts(db, ['a2', 'a3', 'a4', 'b1', 'admin', 'c2'], 'admin');
  assert.equal(out.removed, 2);
  const ids = db.users.map((u: any) => u.id);
  for (const keep of ['admin', 'a1', 'a3', 'a4', 'b1', 'c1', 'd1', 'd2']) assert.ok(ids.includes(keep), keep);
  assert.ok(!ids.includes('a2') && !ids.includes('c2'));
  assert.equal(db.simulatedEmails[0].recipientId, 'a1');
  assert.deepEqual(db.updates[0].targetInvestorIds, ['a1']);
  assert.equal(db.updates[0].comments[0].userId, 'a1');
  assert.equal(db.dataRequests.find((r: any) => r.id === 'r2').userId, 'a1');
  assert.equal(db.investorPlots.length, 4);
});
