/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHealthReport, buildOwnershipOverview } from './dataHealth';

test('data check finds broken links, duplicates and hidden holdings', () => {
  const db = {
    users: [
      { id: 'u1', username: 'ada@x.com', email: 'ada@x.com', name: 'Ada', role: 'investor' },
      { id: 'u2', username: 'ada@x.com', email: 'ada@x.com', name: 'Ada', role: 'investor' },
      { id: 'u3', username: 'glory e edo', email: 'Glory E Edo', name: 'gnliberty@yahoo.com', role: 'investor' },
      { id: 'u4', username: 'nobody', email: 'n@x.com', name: 'No Plots', role: 'investor' }
    ],
    farms: [
      { id: 'f1', name: 'Phase 1 Oil Palm Farm' },
      { id: 'f2', name: 'phase 1 oil palm' },
      { id: 'f3', name: 'Empty Farm' }
    ],
    plots: [
      { id: 'p1', farmId: 'f1', plotNumber: 'A' },
      { id: 'p2', farmId: 'f2', plotNumber: 'B' },
      { id: 'p3', farmId: 'gone', plotNumber: 'C' }
    ],
    investorPlots: [
      { id: 'h1', investorId: 'u1', plotId: 'p1' },
      { id: 'h2', investorId: 'u2', plotId: 'p2', isActive: true },
      { id: 'h3', investorId: 'ghost', plotId: 'p3', isActive: true },
      { id: 'h4', investorId: 'u3', plotId: 'missing', isActive: false }
    ],
    financials: [{ id: 'fin1', plotId: 'missing', period: 'Q1', year: 2025 }]
  };
  const r = buildHealthReport(db);
  const ids = new Map(r.issues.map(i => [i.id, i.count]));
  assert.equal(ids.get('holding-no-active-flag'), 1);
  assert.equal(ids.get('holding-missing-investor'), 1);
  assert.equal(ids.get('holding-missing-plot'), 1);
  assert.equal(ids.get('holding-inactive'), 1);
  assert.equal(ids.get('plot-missing-farm'), 1);
  assert.equal(ids.get('farm-duplicate'), 1);
  assert.equal(ids.get('farm-empty'), 1);
  assert.equal(ids.get('user-duplicate-username'), 1);
  assert.equal(ids.get('user-duplicate-email'), 1);
  assert.equal(ids.get('user-invalid-email'), 1);
  assert.equal(ids.get('investor-no-holdings'), 1);
  assert.equal(ids.get('payout-missing-plot'), 1);
  assert.equal(r.issues[0].severity, 'error');
  assert.equal(r.counts.holdings, 4);
});

test('estate summary counts paid returns, taken plots and active managers', () => {
  const db = {
    users: [
      { id: 'i1', name: 'Ada', email: 'a@x.com', role: 'investor' },
      { id: 'i2', name: 'Bo', email: 'b@x.com', role: 'investor' },
      { id: 'm1', name: 'Kunle', email: 'k@x.com', role: 'farm_manager' },
      { id: 'm2', name: 'Gone', email: 'g@x.com', role: 'farm_manager', isActive: false }
    ],
    farms: [{ id: 'f1', name: 'Ilora' }],
    plots: [
      { id: 'p1', farmId: 'f1', sizeHectares: 1, sizeUnit: 'acre' },
      { id: 'p2', farmId: 'f1', sizeHectares: 1, sizeUnit: 'acre' },
      { id: 'p3', farmId: 'f1', sizeHectares: 1, sizeUnit: 'acre' }
    ],
    investorPlots: [
      { id: 'h1', investorId: 'i1', plotId: 'p1', investmentAmount: 1000 },
      { id: 'h2', investorId: 'i2', plotId: 'p2', investmentAmount: 2000 },
      { id: 'h3', investorId: 'i2', plotId: 'p3', investmentAmount: 500, isActive: false }
    ],
    financials: [
      { id: 'x1', plotId: 'p1', payoutAmount: 100, status: 'paid' },
      { id: 'x2', plotId: 'p1', payoutAmount: 999, status: 'pending' },
      { id: 'x3', plotId: 'p2', payoutAmount: 50, status: 'paid' }
    ],
    assignments: [
      { id: 'a1', managerId: 'm1', farmId: 'f1' },
      { id: 'a2', managerId: 'm2', farmId: 'f1' }
    ]
  };
  const estate = buildOwnershipOverview(db).farms[0];
  assert.equal(estate.returnsPaid, 150);
  assert.equal(estate.takenPlots, 2);
  assert.deepEqual(estate.managers, ['Kunle']);
  assert.equal(estate.investors.find((i: any) => i.id === 'i1').returnsPaid, 100);
});
