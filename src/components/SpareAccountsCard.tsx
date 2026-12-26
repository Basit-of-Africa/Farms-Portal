/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Admin "Spare accounts": one person (one email) with several investor
 * accounts. Lists the account that is kept and the empty extras, and removes
 * the extras after a typed confirmation. The server re-checks every account.
 */

import React, { useState } from 'react';
import { UserMinus, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Checkbox } from './ui/checkbox';
import { toast } from './ui/sonner';
import { useConfirm } from './ui/confirm';

interface Row { id: string; name: string; username: string; farms: number }
interface Group { email: string; keep: Row; remove: Row[]; review: Array<Row & { reason: string }> }
interface Report { groups: Group[]; removable: number; needsReview: number }

const farmsText = (n: number) => `${n} farm${n === 1 ? '' : 's'}`;

export default function SpareAccountsCard({ token }: { token: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const confirmDialog = useConfirm();

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/spare-accounts', { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not look for spare accounts.');
      setReport(data);
      setSelected(new Set(data.groups.flatMap((g: Group) => g.remove.map(r => r.id))));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggle = (id: string, on: boolean) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const remove = async () => {
    const ids = [...selected];
    if (!ids.length) return;
    const ok = await confirmDialog({
      title: `Remove ${ids.length} spare account(s)?`,
      description: 'Each one shares an email with an account that is kept, owns no farms and has never been signed in to. Messages and comments linked to them move to the kept account. This cannot be undone, so download a backup first if you have not.',
      confirmText: 'Remove accounts',
      destructive: true,
      requireText: 'REMOVE'
    });
    if (!ok) return;
    setRemoving(true);
    try {
      const res = await fetch('/api/admin/spare-accounts/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids, confirm: 'REMOVE' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The accounts could not be removed.');
      toast.success(`Removed ${data.removed} spare account(s).${data.skipped ? ` ${data.skipped} were left because they no longer qualify.` : ''}`);
      await load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Card id="spare-accounts">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><UserMinus className="h-5 w-5" /> Spare accounts</CardTitle>
        <CardDescription>
          Finds people who have more than one account under the same email. The account that owns farms is kept. Extra accounts are removed only if they own no farms and have never been signed in to.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={load} disabled={loading || removing}>
            {loading ? <Loader2 className="animate-spin" /> : <UserMinus />} {report ? 'Check again' : 'Find spare accounts'}
          </Button>
          {report && report.removable > 0 && (
            <Button variant="destructive" onClick={remove} disabled={removing || selected.size === 0}>
              {removing ? <Loader2 className="animate-spin" /> : <UserMinus />} Remove {selected.size} selected
            </Button>
          )}
        </div>

        {report && report.groups.length === 0 && (
          <p className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4" /> No spare accounts. Every person has one account.</p>
        )}

        {report && report.groups.length > 0 && (
          <>
            <p className="text-sm text-muted-foreground">
              {report.removable} spare account(s) can be removed{report.needsReview ? `; ${report.needsReview} need a look first` : ''}. People affected: {report.groups.length}.
            </p>
            <div className="flex flex-col gap-3">
              {report.groups.map(g => (
                <div key={g.email} className="rounded-2xl border border-border p-4 text-sm">
                  <div className="font-semibold break-all">{g.email}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant="success">Keep</Badge>
                    <span>{g.keep.name} <span className="text-muted-foreground">({g.keep.username}, {farmsText(g.keep.farms)})</span></span>
                  </div>
                  {g.remove.map(r => (
                    <label key={r.id} className="mt-2 flex flex-wrap items-center gap-2 cursor-pointer">
                      <Checkbox checked={selected.has(r.id)} onCheckedChange={v => toggle(r.id, v === true)} aria-label={`Remove ${r.username}`} />
                      <Badge variant="muted">Remove</Badge>
                      <span>{r.name} <span className="text-muted-foreground">({r.username}, no farms, never signed in)</span></span>
                    </label>
                  ))}
                  {g.review.map(r => (
                    <div key={r.id} className="mt-2 flex flex-wrap items-start gap-2">
                      <Badge variant="warning"><AlertTriangle className="h-3 w-3" /> Look first</Badge>
                      <span>{r.name} <span className="text-muted-foreground">({r.username}, {farmsText(r.farms)})</span>: {r.reason}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
