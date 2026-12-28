/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Spare accounts: when one person (one email) has several investor accounts,
 * keep the one that owns farms and remove the empty extras. An earlier import
 * created one account per spreadsheet row, so an owner with farms in three
 * estates got three accounts.
 *
 * An account is only removed when ALL of these hold:
 *  - another account has the same email (the one that is kept),
 *  - it owns no farms, active or ended,
 *  - it has never signed in,
 *  - it has no open privacy request,
 *  - it is an investor account (never admin or manager) and not erased.
 * Accounts sharing an email that fail any check are listed for a manual look.
 */

import express from 'express';
import { User, UserRole } from '../src/types';
import { recordAudit } from './privacy';

export interface SpareAccountRow {
  id: string;
  name: string;
  username: string;
  farms: number;
}
export interface SpareGroup {
  email: string;
  keep: SpareAccountRow;
  remove: SpareAccountRow[];
  /** Same email but not safe to remove automatically, with the reason */
  review: Array<SpareAccountRow & { reason: string }>;
}
export interface SpareReport {
  groups: SpareGroup[];
  removable: number;
  needsReview: number;
}

const emailKey = (u: any) => String(u.email || '').trim().toLowerCase();
const hasSignedIn = (u: any) => Boolean(u.privacy?.noticeAcknowledgedAt) || (Boolean(u.password) && u.mustChangePassword === false);

export function findSpareAccounts(db: any): SpareReport {
  const users: any[] = db.users || [];
  const holdings: any[] = db.investorPlots || [];
  const farmsOf = (id: string) => holdings.filter(h => h.investorId === id).length;
  const openRequest = (id: string) => (db.dataRequests || []).some((r: any) => r.userId === id && (r.status === 'open' || r.status === 'in_progress'));

  const byEmail = new Map<string, any[]>();
  users.forEach(u => {
    const k = emailKey(u);
    if (k && k.includes('@')) byEmail.set(k, [...(byEmail.get(k) || []), u]);
  });

  const groups: SpareGroup[] = [];
  for (const [email, list] of byEmail) {
    if (list.length < 2) continue;
    const investors = list.filter(u => u.role === UserRole.INVESTOR && !u.privacy?.anonymisedAt);
    if (investors.length < 2) continue;
    // Keep the account with the most farms; then one that has signed in; then the oldest
    const keep = [...investors].sort((a, b) => farmsOf(b.id) - farmsOf(a.id) || Number(hasSignedIn(b)) - Number(hasSignedIn(a)))[0];
    const row = (u: any): SpareAccountRow => ({ id: u.id, name: u.name || '', username: u.username || '', farms: farmsOf(u.id) });
    const group: SpareGroup = { email, keep: row(keep), remove: [], review: [] };
    for (const u of investors) {
      if (u.id === keep.id) continue;
      const reason = farmsOf(u.id) > 0
        ? 'Owns farms too. Move them to one account first (edit each farm and choose the other owner).'
        : hasSignedIn(u)
          ? 'This account has been signed in to, so the person may be using it. Check with them, then remove the one they do not use under Investors.'
          : openRequest(u.id)
            ? 'Has an open privacy request. Resolve it first.'
            : '';
      if (reason) group.review.push({ ...row(u), reason });
      else group.remove.push(row(u));
    }
    if (group.remove.length || group.review.length) groups.push(group);
  }
  groups.sort((a, b) => a.email.localeCompare(b.email));
  return {
    groups,
    removable: groups.reduce((s, g) => s + g.remove.length, 0),
    needsReview: groups.reduce((s, g) => s + g.review.length, 0)
  };
}

/**
 * Removes the given accounts, but only those the current report still marks
 * as removable (ids are re-checked, never trusted). Anything that points at a
 * removed account is moved to the account that is kept.
 */
export function removeSpareAccounts(db: any, ids: string[], actingUserId?: string) {
  const report = findSpareAccounts(db);
  const keeperOf = new Map<string, string>();
  report.groups.forEach(g => g.remove.forEach(r => keeperOf.set(r.id, g.keep.id)));
  const toRemove = [...new Set(ids)].filter(id => keeperOf.has(id) && id !== actingUserId);
  if (toRemove.length === 0) return { removed: 0, skipped: ids.length };

  const move = (id: string) => keeperOf.get(id) || id;
  const gone = new Set(toRemove);
  const swapList = (list?: string[]) => (Array.isArray(list) ? [...new Set(list.map(move))] : list);

  (db.updates || []).forEach((up: any) => {
    up.targetInvestorIds = swapList(up.targetInvestorIds);
    (up.comments || []).forEach((c: any) => { if (gone.has(c.userId)) c.userId = move(c.userId); });
  });
  (db.documents || []).forEach((d: any) => { if (d.targetInvestorIds) d.targetInvestorIds = swapList(d.targetInvestorIds); });
  (db.simulatedEmails || []).forEach((e: any) => { if (gone.has(e.recipientId)) e.recipientId = move(e.recipientId); });
  (db.dataRequests || []).forEach((r: any) => { if (gone.has(r.userId)) r.userId = move(r.userId); });
  (db.inboundMessages || []).forEach((m: any) => { if (gone.has(m.userId)) m.userId = move(m.userId); });
  // Belt and braces: nothing removable owns farms, but never orphan a holding
  (db.investorPlots || []).forEach((h: any) => { if (gone.has(h.investorId)) h.investorId = move(h.investorId); });

  db.users = (db.users || []).filter((u: any) => !gone.has(u.id));
  return { removed: toRemove.length, skipped: ids.length - toRemove.length };
}

export function registerSpareAccountRoutes(
  app: express.Express,
  ctx: { getDb(): any; saveDb(): void; requireAuth: express.RequestHandler }
) {
  const adminOnly = (req: express.Request, res: express.Response): User | null => {
    const user = (req as any).user as User;
    if (user.role !== UserRole.ADMIN) {
      res.status(403).json({ error: 'Admin access required.' });
      return null;
    }
    return user;
  };

  app.get('/api/admin/spare-accounts', ctx.requireAuth, (req, res) => {
    if (!adminOnly(req, res)) return;
    res.json(findSpareAccounts(ctx.getDb()));
  });

  app.post('/api/admin/spare-accounts/remove', ctx.requireAuth, (req, res) => {
    const admin = adminOnly(req, res);
    if (!admin) return;
    const { ids, confirm } = req.body || {};
    if (confirm !== 'REMOVE') return res.status(400).json({ error: 'Type REMOVE to confirm.' });
    if (!Array.isArray(ids) || ids.some(i => typeof i !== 'string')) return res.status(400).json({ error: 'No accounts were chosen.' });
    const db = ctx.getDb();
    const result = removeSpareAccounts(db, ids, admin.id);
    if (result.removed > 0) {
      recordAudit(db, admin, 'user.spare_accounts_removed', { targetType: 'user', details: `removed=${result.removed}; skipped=${result.skipped}`, req });
      ctx.saveDb();
    }
    res.json(result);
  });
}
