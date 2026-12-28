/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Admin "Farm ownership": every farm with its investors, the land each holds
 * (per unit, never mixing acres and plots) and the amount invested, plus any
 * holdings that are not linked to a farm.
 */

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AlertCircle, AlertTriangle, ChevronDown, Copy01, RefreshCw01, SearchLg, UserPlus01 } from '@untitledui/icons';
import { Badge } from '@/components/base/badges/badges';
import { PageTitle } from './ui/summary';
import { Card, MetricCard, compactNaira, percent } from './dashboard/kit';

const secondaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { NativeSelect } from './ui/input';
import { FormField, FormError } from './ui/form';
import { useConfirm } from './ui/confirm';
import { Button } from './ui/button';
import { HoldingDialog } from './HoldingDialogs';
import { toast } from './ui/sonner';
import { formatNaira } from '../lib/utils';

interface InvestorRow { id: string | null; name: string; email: string; landText: string; invested: number; returnsPaid?: number; holdings: number }
interface FarmRow { id: string; name: string; location: string; duplicateName: boolean; plots: number; landText: string; holdings: number; investors: InvestorRow[]; invested: number; returnsPaid?: number; takenPlots?: number; managers?: string[] }
interface Overview {
  generatedAt: string;
  farms: FarmRow[];
  unlinked: Array<{ holdingId: string; investorId: string | null; investorName: string; email: string; reason: string; land: string; invested: number }>;
  totals: { farms: number; plots: number; activeHoldings: number; investorsWithHoldings: number; invested: number; holdingsWithAmount: number; landText: string; returnsPaid: number };
}

export default function OwnershipOverview({ token, onSelectFarm, onSelectInvestor }: { token: string; onSelectFarm: (id: string) => void; onSelectInvestor: (id: string) => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [addFor, setAddFor] = useState<string | null>(null);
  const [mergeFrom, setMergeFrom] = useState<FarmRow | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/ownership-overview', { headers: { Authorization: `Bearer ${token}` } });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not load the overview.');
      setData(d);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const farms = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.farms;
    return data.farms.filter(f => f.name.toLowerCase().includes(q) || f.investors.some(i => i.name.toLowerCase().includes(q) || i.email.toLowerCase().includes(q)));
  }, [data, query]);

  const toggle = (id: string) => setOpen(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  /** Farm names and numbers only (no names or emails), safe to share for support */
  const copySummary = async () => {
    if (!data) return;
    const t = data.totals;
    const lines = [
      `Estates summary (${new Date(data.generatedAt).toLocaleString()})`,
      `Totals: ${t.farms} farms, ${t.plots} plots, ${t.activeHoldings} active holdings (${t.holdingsWithAmount} with an amount), ${t.investorsWithHoldings} investors with holdings, ${formatNaira(t.invested)} invested, ${formatNaira(t.returnsPaid)} ROI paid, land ${t.landText}`,
      ...data.farms.map(f => `- ${f.name}${f.duplicateName ? ' [DUPLICATE NAME]' : ''}: ${f.plots} plots (${f.landText}), ${f.holdings} holdings, ${f.investors.length} investors, ${formatNaira(f.invested)} invested, ${formatNaira(f.returnsPaid || 0)} ROI paid`),
      `Holdings not linked to any farm: ${data.unlinked.length} (${formatNaira(data.unlinked.reduce((s, u) => s + u.invested, 0))})`,
      ...Object.entries(data.unlinked.reduce((m: Record<string, number>, u) => ((m[u.reason.replace(/\(.*\)/, '').trim()] = (m[u.reason.replace(/\(.*\)/, '').trim()] || 0) + 1), m), {})).map(([r, n]) => `  - ${r}: ${n}`)
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Summary copied. It contains estate names and numbers only.');
    } catch {
      toast.error('Could not copy. Select the text manually instead.');
    }
  };

  if (loading && !data) {
    return (
      <p className="flex items-center gap-2 p-8 text-sm text-tertiary" role="status"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading estates…</p>
    );
  }
  if (!data) return null;
  const t = data.totals;
  const totalReturned = data.farms.reduce((s, f) => s + (f.returnsPaid || 0), 0);
  const takenPlots = data.farms.reduce((s, f) => s + (f.takenPlots || 0), 0);
  const duplicates = data.farms.filter(f => f.duplicateName);
  const unlinkedTotal = data.unlinked.reduce((s, u) => s + u.invested, 0);
  const allOpen = farms.length > 0 && farms.every(f => open.has(f.id));

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        title="Estates and owners"
        subtitle="Every estate, who owns land in it, how much they invested and what has been paid back."
        actions={
          <>
            <button onClick={load} disabled={loading} className={`${secondaryBtn} disabled:opacity-60`} aria-label="Refresh">
              <RefreshCw01 className={`size-5 text-fg-quaternary ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh
            </button>
            <button onClick={copySummary} className={secondaryBtn} title="Estate names and numbers only, with no names or emails">
              <Copy01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Copy summary
            </button>
          </>
        }
      />

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <MetricCard label="Estates" value={String(t.farms)} footnote={`${t.plots} ${t.plots === 1 ? 'farm' : 'farms'} · ${t.landText}`} />
        <MetricCard label="Capital invested" value={compactNaira(t.invested)} footnote={`${t.investorsWithHoldings} farm ${t.investorsWithHoldings === 1 ? 'owner' : 'owners'}`} />
        <MetricCard label="Returns paid" value={compactNaira(totalReturned)} footnote={t.invested ? `${percent(totalReturned / t.invested)} of capital returned` : undefined} />
        <MetricCard
          label="Farms taken"
          value={t.plots ? percent(takenPlots / t.plots, 0) : '—'}
          footnote={`${takenPlots} of ${t.plots} have an owner`}
        />
      </section>

      {(data.unlinked.length > 0 || duplicates.length > 0) && (
        <Card title="Needs attention" subtitle="Fix these so every owner sees their land." bodyClassName="p-0 md:p-0">
          <ul className="divide-y divide-secondary">
            {data.unlinked.length > 0 && (
              <li className="flex flex-col gap-3 px-4 py-4 md:px-6">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 size-5 shrink-0 text-fg-error-primary" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-primary">
                      {data.unlinked.length} {data.unlinked.length === 1 ? 'farm is' : 'farms are'} not in any estate ({formatNaira(unlinkedTotal)})
                    </p>
                    <p className="text-sm text-tertiary">The owner may not see these. Open the owner and edit the farm to choose its estate.</p>
                  </div>
                </div>
                <ul className="flex flex-col gap-2 pl-8">
                  {data.unlinked.map(u => (
                    <li key={u.holdingId} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
                      <span className="min-w-0">
                        {u.investorId ? (
                          <button className="cursor-pointer font-semibold text-brand-secondary hover:underline" onClick={() => onSelectInvestor(u.investorId!)}>{u.investorName}</button>
                        ) : <span className="font-medium text-primary">{u.investorName}</span>}
                        <span className="text-tertiary"> · {u.reason} · {u.land}</span>
                      </span>
                      <span className="font-medium tabular-nums text-primary">{formatNaira(u.invested)}</span>
                    </li>
                  ))}
                </ul>
              </li>
            )}
            {duplicates.length > 0 && (
              <li className="flex items-start gap-3 px-4 py-4 md:px-6">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-fg-warning-primary" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-primary">Some estates have the same name</p>
                  <p className="text-sm text-tertiary">
                    {duplicates.map(d => d.name).join(', ')}. If they are the same place, open one below and choose “Merge into another estate”.
                  </p>
                </div>
              </li>
            )}
          </ul>
        </Card>
      )}

      <section aria-labelledby="estates-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="estates-heading" className="text-lg font-semibold text-primary">Estates</h2>
            <p className="text-sm text-tertiary">{farms.length} of {data.farms.length} shown</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            {!query.trim() && farms.length > 0 && (
              <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(farms.map(f => f.id)))} className="h-10 cursor-pointer px-1 text-left text-sm font-semibold text-brand-secondary hover:underline">
                {allOpen ? 'Collapse all' : 'Expand all'}
              </button>
            )}
            <div className="relative w-full sm:w-72">
              <SearchLg className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-fg-quaternary" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search estates or farm owners"
                placeholder="Search an estate or owner"
                value={query}
                onChange={e => setQuery(e.target.value)}
                className="h-10 w-full rounded-lg bg-primary pl-10 pr-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>
        </div>

        {farms.length === 0 ? (
          <div className="rounded-xl bg-primary px-6 py-14 text-center shadow-xs ring-1 ring-secondary">
            <p className="text-sm font-medium text-primary">{data.farms.length === 0 ? 'No estates yet' : 'No estates match'}</p>
            <p className="mt-1 text-sm text-tertiary">{data.farms.length === 0 ? 'Add an estate from the New menu on the overview.' : 'Try another estate or owner name.'}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {farms.map(f => {
              const isOpen = open.has(f.id) || !!query.trim();
              const taken = f.plots ? (f.takenPlots || 0) / f.plots : 0;
              return (
                <section key={f.id} className="overflow-hidden rounded-xl bg-primary shadow-xs ring-1 ring-secondary">
                  <button
                    type="button"
                    onClick={() => toggle(f.id)}
                    aria-expanded={isOpen}
                    className="grid w-full cursor-pointer grid-cols-2 gap-x-6 gap-y-3 px-4 py-4 text-left hover:bg-primary_hover md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] md:items-center md:px-6"
                  >
                    <span className="col-span-2 min-w-0 md:col-span-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-md font-semibold text-primary">{f.name}</span>
                        {f.duplicateName && <Badge type="color" color="warning" size="sm">Same name as another estate</Badge>}
                      </span>
                      <span className="block truncate text-sm text-tertiary">
                        {[f.location, f.managers?.length ? `Managed by ${f.managers.join(', ')}` : 'No manager yet'].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-tertiary">Farms taken</span>
                      <span className="block text-sm font-medium tabular-nums text-primary">{f.takenPlots || 0} of {f.plots}</span>
                      <span className="mt-1.5 block h-1.5 w-full max-w-28 overflow-hidden rounded-full bg-tertiary" aria-hidden="true">
                        <span className="block h-full rounded-full bg-brand-solid" style={{ width: `${Math.round(taken * 100)}%` }} />
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-tertiary">Invested</span>
                      <span className="block text-sm font-medium tabular-nums text-primary">{compactNaira(f.invested)}</span>
                      <span className="block text-xs text-tertiary">{f.investors.length} {f.investors.length === 1 ? 'owner' : 'owners'}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs text-tertiary">Returns paid</span>
                      <span className="block text-sm font-medium tabular-nums text-primary">{compactNaira(f.returnsPaid || 0)}</span>
                      <span className="block text-xs text-tertiary">{f.invested ? `${percent((f.returnsPaid || 0) / f.invested)} of capital` : '—'}</span>
                    </span>
                    <ChevronDown className={`hidden size-5 text-fg-quaternary transition md:block ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>

                  {isOpen && (
                    <div className="border-t border-secondary">
                      {f.investors.length === 0 ? (
                        <p className="px-4 py-6 text-sm text-tertiary md:px-6">No farm owners in this estate yet.</p>
                      ) : (
                        <div className="relative overflow-x-auto">
                          <table className="w-full min-w-[640px] text-sm">
                            <thead className="bg-secondary text-left text-xs font-medium text-tertiary">
                              <tr>
                                <th className="px-4 py-3 font-medium md:px-6">Farm owner</th>
                                <th className="px-4 py-3 font-medium">Land</th>
                                <th className="px-4 py-3 text-right font-medium">Farms</th>
                                <th className="px-4 py-3 text-right font-medium">Invested</th>
                                <th className="px-4 py-3 text-right font-medium md:px-6">Returns paid</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-secondary">
                              {f.investors.map(i => (
                                <tr key={(i.id || i.name) + f.id}>
                                  <td className="px-4 py-3 md:px-6">
                                    {i.id ? (
                                      <button className="cursor-pointer text-left font-medium text-primary hover:underline" onClick={() => onSelectInvestor(i.id!)}>{i.name}</button>
                                    ) : <span className="font-medium text-error-primary">{i.name}</span>}
                                    <span className="block text-tertiary">{i.email}</span>
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3 text-secondary">{i.landText}</td>
                                  <td className="px-4 py-3 text-right tabular-nums text-secondary">{i.holdings}</td>
                                  <td className={`whitespace-nowrap px-4 py-3 text-right tabular-nums ${i.invested ? 'font-medium text-primary' : 'text-warning-primary'}`}>{i.invested ? formatNaira(i.invested) : 'No amount'}</td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-secondary md:px-6">{i.returnsPaid ? formatNaira(i.returnsPaid) : '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot className="border-t border-secondary bg-secondary font-medium text-primary">
                              <tr>
                                <td className="px-4 py-3 md:px-6">Total</td>
                                <td className="whitespace-nowrap px-4 py-3">{f.landText}</td>
                                <td className="px-4 py-3 text-right tabular-nums">{f.holdings}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatNaira(f.invested)}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums md:px-6">{formatNaira(f.returnsPaid || 0)}</td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 border-t border-secondary px-4 py-3 md:px-6">
                        <button className={secondaryBtn} onClick={() => onSelectFarm(f.id)}>Open estate</button>
                        <button className={secondaryBtn} onClick={() => setAddFor(f.id)}>
                          <UserPlus01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Add farm owner
                        </button>
                        <button className="h-10 cursor-pointer px-2 text-sm font-semibold text-tertiary hover:text-secondary" onClick={() => setMergeFrom(f)}>
                          Merge into another estate…
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </section>

      <HoldingDialog token={token} open={!!addFor} farmId={addFor || undefined} onClose={() => setAddFor(null)} onSaved={load} />
      <MergeEstateDialog token={token} source={mergeFrom} estates={data.farms} onClose={() => setMergeFrom(null)} onMerged={load} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Merge one estate into another (e.g. a misspelt duplicate)
// ---------------------------------------------------------------------------

const nameKey = (n: string) => n.toLowerCase().replace(/\b(farms?|estates?)\b/g, '').replace(/[^a-z0-9]/g, '');
function editDistance(a: string, b: string) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function MergeEstateDialog({ token, source, estates, onClose, onMerged }: { token: string; source: FarmRow | null; estates: FarmRow[]; onClose: () => void; onMerged: () => void }) {
  const confirmDialog = useConfirm();
  const [targetId, setTargetId] = useState('');
  const [preview, setPreview] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Most similar names first (same estate typed differently)
  const options = useMemo(() => {
    if (!source) return [];
    const k = nameKey(source.name);
    return estates.filter(e => e.id !== source.id).sort((a, b) => editDistance(nameKey(a.name), k) - editDistance(nameKey(b.name), k) || a.name.localeCompare(b.name));
  }, [source, estates]);

  useEffect(() => {
    if (source) {
      setTargetId(options[0]?.id || '');
      setError(null);
    }
  }, [source?.id]);

  useEffect(() => {
    if (!source || !targetId) return setPreview(null);
    fetch('/api/admin/farms/merge', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ sourceId: source.id, targetId, dryRun: true }) })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setPreview(d); setError(null); })
      .catch(err => { setPreview(null); setError(err.message); });
  }, [source?.id, targetId]);

  const merge = async () => {
    if (!source || !preview) return;
    const ok = await confirmDialog({
      title: `Merge "${source.name}" into "${preview.target.name}"?`,
      description: `Everything in "${source.name}" moves to "${preview.target.name}" and "${source.name}" is removed. This cannot be undone.`,
      confirmText: 'Merge estates',
      destructive: true,
      requireText: 'MERGE'
    });
    if (!ok) return;
    setBusy(true);
    try {
      const r = await fetch('/api/admin/farms/merge', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ sourceId: source.id, targetId }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'The merge failed.');
      toast.success(`Merged into ${d.target.name}: ${d.farms} farm(s) from ${d.farmOwners} owner(s) moved.`);
      onMerged();
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!source} onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge "{source?.name}" into another estate</DialogTitle>
          <DialogDescription>Use this when the same estate exists twice, for example because of a spelling mistake in an import.</DialogDescription>
        </DialogHeader>
        <FormError message={error} />
        <FormField id="merge-target" label="Move everything into">
          <NativeSelect value={targetId} onChange={e => setTargetId(e.target.value)}>
            {options.map(o => <option key={o.id} value={o.id}>{o.name}{o.location ? ` (${o.location})` : ''}</option>)}
          </NativeSelect>
        </FormField>
        {preview && (
          <div className="rounded-xl bg-muted p-4 text-sm space-y-1">
            <p className="font-semibold">This will move:</p>
            <ul className="list-disc pl-5 space-y-0.5">
              <li>{preview.farms} farm(s) owned by {preview.farmOwners} farm owner(s), {formatNaira(preview.invested)} invested</li>
              {preview.updates > 0 && <li>{preview.updates} update(s)</li>}
              {preview.documents > 0 && <li>{preview.documents} document(s)</li>}
              {preview.managers > 0 && <li>{preview.managers} farm manager assignment(s)</li>}
              {preview.renumbered > 0 && <li>{preview.renumbered} reference number(s) adjusted to avoid clashes</li>}
            </ul>
            <p className="pt-1">Then "{preview.source.name}" is removed.</p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={merge} disabled={!preview || busy}>{busy && <Loader2 className="animate-spin" />} Merge estates</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
