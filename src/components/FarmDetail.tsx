/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download01, File06, MarkerPin01, UserPlus01 } from '@untitledui/icons';
import { Badge, BadgeWithDot } from '@/components/base/badges/badges';
import { cx } from '@/utils/cx';
import { Card, EmptyNote, MetricCard, compactNaira } from './dashboard/kit';
import { ColumnDef } from '@tanstack/react-table';
import { MapPin, X, Plus, Trash2, Loader2 } from 'lucide-react';
import { User as UserType, Farm, FarmPlot, FarmMapNote, FarmUpdate, Document, UserRole, PlotStatus } from '../types';
import CommentsSection from './CommentsSection';
import { getRelativeTime } from '../utils/time';
import { toast } from './ui/sonner';
import { useConfirm } from './ui/confirm';
import { Button } from './ui/button';
import { Textarea } from './ui/input';
import { Label } from './ui/label';
import { DataTable } from './ui/data-table';
import { formatNaira, plotLabel } from '../lib/utils';
import { HoldingDialog } from './HoldingDialogs';

interface FarmDetailProps {
  user: UserType;
  token: string;
  farmId: string;
  onBack: () => void;
  onSelectInvestor?: (investorId: string) => void;
  refreshSignal: number;
}

interface FarmData {
  farm: Farm;
  plots: FarmPlot[];
  updates: FarmUpdate[];
  documents: Document[];
  investorHoldings?: any[];
  farmInvestors?: any[];
  totalEstateInvestment?: number;
  mapNotes?: FarmMapNote[];
}

const STATUS_LABEL: Record<string, { label: string; color: 'success' | 'warning' | 'gray' | 'blue' }> = {
  [PlotStatus.ACTIVE]: { label: 'Growing', color: 'success' },
  [PlotStatus.HARVESTING]: { label: 'Harvesting', color: 'warning' },
  [PlotStatus.DORMANT]: { label: 'Resting', color: 'gray' },
  [PlotStatus.AVAILABLE]: { label: 'Available', color: 'blue' }
};
const UPDATE_TYPE_LABEL: Record<string, string> = {
  general: 'General update', planting: 'Planting', growth: 'Growth report', harvest: 'Harvest',
  maintenance: 'Maintenance', weather: 'Weather', pest: 'Pest control', milestone: 'Milestone'
};
const secondaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover disabled:opacity-50 cursor-pointer';
const primaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer';
const PLOT_FILL: Record<string, string> = {
  [PlotStatus.ACTIVE]: 'bg-emerald-600/15 border-emerald-600/40 text-emerald-900 dark:text-emerald-200',
  [PlotStatus.HARVESTING]: 'bg-amber-500/15 border-amber-500/40 text-amber-900 dark:text-amber-200',
  [PlotStatus.DORMANT]: 'bg-stone-500/15 border-stone-500/40 text-stone-700 dark:text-stone-300',
  [PlotStatus.AVAILABLE]: 'bg-sky-500/15 border-sky-500/40 text-sky-900 dark:text-sky-200'
};

const CATEGORY_LABEL: Record<string, string> = {
  contract: 'Contract',
  certificate: 'Certificate',
  report: 'Report',
  financial: 'Financial',
  legal: 'Legal',
  other: 'Other'
};

const sizeText = (n: number | string, unit?: string) => `${Number(n) || 0} ${unit || 'acre'}${Number(n) === 1 ? '' : 's'}`;

export default function FarmDetail({ user, token, farmId, onBack, onSelectInvestor, refreshSignal }: FarmDetailProps) {
  const confirmDialog = useConfirm();
  const [data, setData] = useState<FarmData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('updates');
  const [filterStart, setFilterStart] = useState('');
  const [filterEnd, setFilterEnd] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [addHoldingOpen, setAddHoldingOpen] = useState(false);
  const [updateLimit, setUpdateLimit] = useState(10);

  const isStaff = user.role === UserRole.ADMIN || user.role === UserRole.FARM_MANAGER;
  const isAdmin = user.role === UserRole.ADMIN;

  const fetchFarmDetails = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      setError(null);
      const res = await fetch(`/api/farms/${farmId}`, { headers: { Authorization: `Bearer ${token}` } });
      const val = await res.json();
      if (!res.ok) throw new Error(val.error || 'We could not load this estate.');
      setData(val);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFarmDetails();
  }, [farmId, token, refreshSignal]);

  /**
   * Documents are served by the API (local files) or via a short-lived signed
   * link (private cloud storage). The session cookie authorises both.
   */
  const handleDownload = async (doc: Document) => {
    const url = `/api/documents/${doc.id}/download`;
    setDownloadingId(doc.id);
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, redirect: 'manual' });
      if (res.type === 'opaqueredirect') {
        window.location.assign(url);
        return;
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'You do not have access to this document.');
      }
      const blobUrl = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = doc.fileName;
      link.click();
      URL.revokeObjectURL(blobUrl);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setDownloadingId(null);
    }
  };

  const plotColumns = useMemo<ColumnDef<FarmPlot>[]>(() => {
    const holdings = data?.investorHoldings || [];
    const cols: ColumnDef<FarmPlot>[] = [
      { accessorKey: 'plotNumber', header: 'Farm no.', cell: ({ getValue }) => <span className="text-xs whitespace-nowrap">{plotLabel(getValue() as string)}</span> },
      { id: 'size', header: 'Size of farm', accessorFn: p => Number(p.sizeHectares) || 0, cell: ({ row }) => <span className="whitespace-nowrap">{sizeText(row.original.sizeHectares, row.original.sizeUnit)}</span> },
      { accessorKey: 'cropType', header: 'Crop' },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ getValue }) => {
          const s = STATUS_LABEL[getValue() as string] || { label: String(getValue()), color: 'gray' as const };
          return <BadgeWithDot type="modern" color={s.color} size="sm">{s.label}</BadgeWithDot>;
        }
      },
      {
        id: 'owner',
        header: 'Farm owner',
        enableSorting: false,
        cell: ({ row }) => {
          const p = row.original;
          const ph = holdings.filter((h: any) => h.plotId === p.id);
          if (ph.length === 0) return <span className="text-muted-foreground">{p.status === PlotStatus.AVAILABLE ? 'Available' : '—'}</span>;
          if (user.role === UserRole.INVESTOR) return <span className="font-semibold text-success-primary">Your farm</span>;
          return (
            <div className="flex flex-wrap gap-x-2">
              {ph.map((h: any, i: number) =>
                isAdmin && onSelectInvestor && h.investorId ? (
                  <button key={i} type="button" onClick={() => onSelectInvestor(h.investorId)} className="font-semibold text-brand-secondary hover:underline cursor-pointer">
                    {h.investorName || 'Investor'}
                  </button>
                ) : (
                  <span key={i} className="font-semibold">{h.investorName || 'Investor'}</span>
                )
              )}
            </div>
          );
        }
      }
    ];
    if (user.role !== UserRole.FARM_MANAGER) {
      cols.push({
        id: 'invested',
        header: 'Invested',
        accessorFn: p => holdings.filter((h: any) => h.plotId === p.id).reduce((s: number, h: any) => s + (Number(h.investmentAmount) || 0), 0),
        cell: ({ getValue }) => <span className="font-semibold whitespace-nowrap">{(getValue() as number) ? formatNaira(getValue() as number) : '—'}</span>
      });
    }
    return cols;
  }, [data, user.role]);

  const ownerColumns = useMemo<ColumnDef<any>[]>(() => {
    const cols: ColumnDef<any>[] = [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => {
          const inv = row.original;
          const label = (
            <span>
              <span className="block font-semibold">{inv.name}</span>
              <span className="block text-xs text-muted-foreground">@{inv.username}</span>
            </span>
          );
          return isAdmin && onSelectInvestor ? (
            <button type="button" onClick={() => onSelectInvestor(inv.id)} className="text-left hover:underline cursor-pointer">{label}</button>
          ) : (
            label
          );
        }
      },
      {
        accessorKey: 'email',
        header: 'Contact',
        cell: ({ row }) => (
          <div className="text-sm">
            <div>{row.original.email}</div>
            {row.original.phone && <div className="text-xs text-muted-foreground">{row.original.phone}</div>}
          </div>
        )
      },
      {
        accessorKey: 'plotsCount',
        header: 'Farms',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {(row.original.plotNumbers || []).map((pn: string) => (
              <Badge key={pn} type="color" color="gray" size="sm">{pn}</Badge>
            ))}
          </div>
        )
      },
      { id: 'area', header: 'Land', accessorFn: inv => Number(inv.totalSize) || 0, cell: ({ row }) => <span className="whitespace-nowrap">{row.original.landText || sizeText(row.original.totalSize, row.original.sizeUnit)}</span> }
    ];
    if (isAdmin) {
      cols.push({ accessorKey: 'totalInvested', header: 'Invested', cell: ({ getValue }) => <span className="font-semibold whitespace-nowrap">{formatNaira(getValue() as number)}</span> });
    }
    return cols;
  }, [isAdmin]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 min-h-[400px]" role="status" aria-label="Loading estate">
        <Loader2 className="h-8 w-8 animate-spin text-fg-quaternary" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card title="We could not open this estate" subtitle={error || 'You may not have access to it.'}>
        <button type="button" className={secondaryBtn} onClick={onBack}><ArrowLeft className="size-4" /> Back</button>
      </Card>
    );
  }

  const { farm, plots, updates, documents, farmInvestors = [], totalEstateInvestment = 0, mapNotes = [] } = data;
  const filteredUpdates = updates.filter(up => {
    if (!up.createdAt) return true;
    const d = new Date(up.createdAt);
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return (!filterStart || ds >= filterStart) && (!filterEnd || ds <= filterEnd);
  });
  const clearFilter = () => {
    setFilterStart('');
    setFilterEnd('');
  };

  // Land totals per unit (acres and plots are never added together)
  const landByUnit = new Map<string, number>();
  plots.forEach(p => landByUnit.set(p.sizeUnit || 'acre', (landByUnit.get(p.sizeUnit || 'acre') || 0) + (Number(p.sizeHectares) || 0)));
  const landText = [...landByUnit.entries()].map(([u, n]) => sizeText(Number(n.toFixed(2)), u)).join(' · ') || '—';

  const takenPlots = plots.filter(p => (data.investorHoldings || []).some((h: any) => h.plotId === p.id)).length;
  const lastUpdate = updates.reduce<string | null>((m, u) => (!m || u.createdAt > m ? u.createdAt : m), null);
  const tabs = [
    { id: 'updates', label: 'Updates', count: updates.length },
    { id: 'documents', label: 'Documents', count: documents.length },
    { id: 'plots', label: 'Farms', count: plots.length },
    ...(isStaff ? [{ id: 'owners', label: 'Owners', count: farmInvestors.length }] : []),
    { id: 'map', label: 'Map notes', count: mapNotes.length }
  ];
  const dateInput = 'h-10 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset focus:outline-hidden focus:ring-2 focus:ring-brand';

  return (
    <div id="farm-detail-stage" className="flex flex-col gap-6">
      <div>
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-tertiary hover:text-secondary cursor-pointer">
          <ArrowLeft className="size-4" /> Back
        </button>
      </div>

      <header className="flex flex-wrap items-center gap-4">
        <img src={farm.coverImage || '/farm-placeholder.svg'} alt="" className="size-16 shrink-0 rounded-xl object-cover ring-1 ring-secondary" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-foreground">{farm.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            <MarkerPin01 className="size-4" aria-hidden="true" /> {[farm.location, farm.state].filter(Boolean).join(', ')}
            {farm.dateEstablished && <> · Since {new Date(farm.dateEstablished).toLocaleDateString('en-GB', { year: 'numeric', month: 'short' })}</>}
          </p>
        </div>
        {isAdmin && (
          <button type="button" className={primaryBtn} onClick={() => { setTab('owners'); setAddHoldingOpen(true); }}>
            <UserPlus01 className="size-4" /> Add farm owner
          </button>
        )}
      </header>

      {farm.description && <p className="max-w-3xl text-sm text-secondary">{farm.description}</p>}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <MetricCard
          label="Farms"
          value={plots.length}
          footnote={isStaff ? `${takenPlots} owned · ${plots.length - takenPlots} available` : landText}
        />
        {isStaff ? <MetricCard label="Owners" value={farmInvestors.length} footnote={landText} /> : <MetricCard label="Your farms" value={(data.investorHoldings || []).length} />}
        {user.role !== UserRole.FARM_MANAGER ? (
          <MetricCard label={isAdmin ? 'Capital invested' : 'You invested'} value={compactNaira(totalEstateInvestment)} footnote={formatNaira(totalEstateInvestment)} />
        ) : (
          <MetricCard label="Documents" value={documents.length} />
        )}
        <MetricCard
          label="Last update"
          value={lastUpdate ? getRelativeTime(lastUpdate) : 'None yet'}
          footnote={`${updates.length} ${updates.length === 1 ? 'update' : 'updates'} in total`}
        />
      </div>

      <div className="relative overflow-x-auto border-b border-secondary" role="tablist" aria-label="Estate sections">
        <div className="flex gap-6">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cx(
                '-mb-px flex shrink-0 items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold whitespace-nowrap cursor-pointer',
                tab === t.id ? 'border-brand-solid text-brand-secondary' : 'border-transparent text-tertiary hover:text-secondary'
              )}
            >
              {t.label}
              <span className={cx('rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', tab === t.id ? 'bg-brand-primary_alt ring-brand' : 'bg-secondary ring-secondary')}>{t.count}</span>
            </button>
          ))}
        </div>
      </div>

      {tab === 'updates' && (
        <Card
          title="Updates"
          subtitle={filterStart || filterEnd ? `Showing ${filteredUpdates.length} of ${updates.length}` : 'Newest first'}
          action={updates.length > 0 && (
            <div className="hidden items-center gap-2 sm:flex">
              <input type="date" aria-label="From" value={filterStart} onChange={e => setFilterStart(e.target.value)} className={dateInput} />
              <span className="text-sm text-tertiary">to</span>
              <input type="date" aria-label="To" value={filterEnd} onChange={e => setFilterEnd(e.target.value)} className={dateInput} />
              {(filterStart || filterEnd) && <button type="button" className={secondaryBtn} onClick={clearFilter}>Clear</button>}
            </div>
          )}
          bodyClassName="p-0 md:p-0"
        >
          {updates.length === 0 ? (
            <EmptyNote>No updates have been posted for this estate yet.</EmptyNote>
          ) : filteredUpdates.length === 0 ? (
            <EmptyNote>No updates between those dates. <button type="button" className="font-semibold text-brand-secondary hover:underline cursor-pointer" onClick={clearFilter}>Show all</button></EmptyNote>
          ) : (
            <ul className="divide-y divide-secondary">
              {filteredUpdates.slice(0, updateLimit).map(up => (
                <li key={up.id} className="flex flex-col gap-3 px-4 py-5 md:px-6">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <time dateTime={up.createdAt} title={new Date(up.createdAt).toLocaleString()} className="text-tertiary">{getRelativeTime(up.createdAt)}</time>
                    <span className="text-tertiary">· {up.postedByName}</span>
                    <span className="ml-auto flex gap-1.5">
                      <Badge type="color" color="gray" size="sm">{UPDATE_TYPE_LABEL[up.updateType] || String(up.updateType).replace(/_/g, ' ')}</Badge>
                      {isStaff && up.targetInvestorIds && up.targetInvestorIds.length > 0 && (
                        <Badge type="color" color="brand" size="sm">{up.targetInvestorIds.length} selected {up.targetInvestorIds.length === 1 ? 'owner' : 'owners'}</Badge>
                      )}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-semibold text-primary">{up.title}</h3>
                    <p className="mt-1 whitespace-pre-line text-sm text-secondary">{up.body}</p>
                  </div>
                  {up.photos && up.photos.length > 0 && (
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                      {up.photos.map(p => (
                        <figure key={p.id}>
                          <img src={p.image} alt={p.caption || `Photo from ${up.title}`} className="h-36 w-full rounded-lg object-cover ring-1 ring-secondary" loading="lazy" referrerPolicy="no-referrer" />
                          {p.caption && <figcaption className="mt-1 truncate text-xs text-tertiary">{p.caption}</figcaption>}
                        </figure>
                      ))}
                    </div>
                  )}
                  {up.updatedAt && up.updatedAt !== up.createdAt && <p className="text-xs text-tertiary">Edited {getRelativeTime(up.updatedAt)}</p>}
                  <CommentsSection updateId={up.id} comments={up.comments} currentUser={user} token={token} onCommentAdded={() => fetchFarmDetails(false)} />
                </li>
              ))}
            </ul>
          )}
          {filteredUpdates.length > updateLimit && (
            <div className="border-t border-secondary px-4 py-3 md:px-6">
              <button type="button" className={secondaryBtn} onClick={() => setUpdateLimit(n => n + 10)}>Show older updates</button>
            </div>
          )}
        </Card>
      )}

      {tab === 'documents' && (
        <Card title="Documents" subtitle="Files shared with owners on this estate" bodyClassName="p-0 md:p-0">
          {documents.length === 0 ? (
            <EmptyNote>No documents have been shared for this estate yet.</EmptyNote>
          ) : (
            <ul className="divide-y divide-secondary">
              {documents.map(doc => (
                <li key={doc.id} className="flex flex-wrap items-center gap-3 px-4 py-4 md:px-6">
                  <File06 className="size-5 shrink-0 text-fg-quaternary" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-primary">
                      {doc.title}
                      <Badge type="color" color="gray" size="sm">{CATEGORY_LABEL[doc.category] || doc.category}</Badge>
                    </p>
                    <p className="truncate text-sm text-tertiary">
                      {new Date(doc.uploadedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                      {doc.visibility === 'plot' ? 'Owner of that farm only' : 'All owners on this estate'}
                    </p>
                    {doc.description && <p className="mt-1 text-sm text-secondary">{doc.description}</p>}
                  </div>
                  <button type="button" className={secondaryBtn} onClick={() => handleDownload(doc)} disabled={downloadingId === doc.id}>
                    {downloadingId === doc.id ? <Loader2 className="size-4 animate-spin" /> : <Download01 className="size-4" />} Download
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === 'plots' && (
        <DataTable columns={plotColumns} data={plots} hideSearch={plots.length < 10} searchPlaceholder="Search farms" emptyMessage="No farms in this estate yet." />
      )}

      {isStaff && tab === 'owners' && (
        <div className="flex flex-col gap-3">
          {isAdmin && onSelectInvestor && <p className="text-sm text-tertiary">Select a name to open that owner's profile, where their farms and payouts can be edited.</p>}
          <DataTable columns={ownerColumns} data={farmInvestors} searchPlaceholder="Search owners" emptyMessage="No farm owners in this estate yet." />
        </div>
      )}

      {tab === 'map' && (
        <FarmMapNotes
          farmId={farmId}
          token={token}
          user={user}
          plots={plots}
          notes={mapNotes}
          onChanged={() => fetchFarmDetails(false)}
          confirmDelete={() => confirmDialog({ title: 'Delete this map note?', confirmText: 'Delete', destructive: true })}
        />
      )}

      {isAdmin && (
        <HoldingDialog token={token} open={addHoldingOpen} farmId={farmId} onClose={() => setAddHoldingOpen(false)} onSaved={() => fetchFarmDetails(false)} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Map notes: a schematic plot layout where staff can pin notes
// ---------------------------------------------------------------------------

function FarmMapNotes({
  farmId,
  token,
  user,
  plots,
  notes,
  onChanged,
  confirmDelete
}: {
  farmId: string;
  token: string;
  user: UserType;
  plots: FarmPlot[];
  notes: FarmMapNote[];
  onChanged: () => void;
  confirmDelete: () => Promise<boolean>;
}) {
  const canPin = user.role === UserRole.ADMIN || user.role === UserRole.FARM_MANAGER;
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<FarmMapNote | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !text.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/farms/${farmId}/map-notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...draft, note: text })
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Could not save the note.');
      setDraft(null);
      setText('');
      toast.success('Note pinned.');
      onChanged();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (note: FarmMapNote) => {
    if (!(await confirmDelete())) return;
    try {
      const res = await fetch(`/api/farms/${farmId}/map-notes/${note.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error((await res.json()).error || 'Could not delete the note.');
      setSelected(null);
      onChanged();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card
        className="lg:col-span-2"
        title="Estate layout"
        subtitle={`A rough plan of the farms, not to scale. ${canPin ? 'Click anywhere to pin a note for the team and owners.' : 'Select a pin to read its note.'}`}
      >
          <div
            id="farm-estate-map-canvas"
            role={canPin ? 'button' : undefined}
            aria-label={canPin ? 'Estate layout. Click to place a note.' : 'Estate layout'}
            onClick={e => {
              if (!canPin) return;
              const target = e.target as HTMLElement;
              if (target.closest('.map-pin-element') || target.closest('.map-pin-tooltip') || target.closest('form')) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setDraft({
                x: Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10,
                y: Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10
              });
              setText('');
              setSelected(null);
            }}
            className={`relative h-[420px] w-full rounded-xl overflow-hidden border border-border bg-secondary select-none ${canPin ? 'cursor-crosshair' : ''}`}
          >
            <div className="absolute inset-0 p-6 grid grid-cols-2 sm:grid-cols-3 gap-3 pointer-events-none">
              {plots.map(plot => (
                <div key={plot.id} className={`rounded-lg border border-dashed p-3 flex flex-col justify-between ${PLOT_FILL[plot.status] || PLOT_FILL[PlotStatus.DORMANT]}`}>
                  <span className="text-xs font-semibold">{plot.plotNumber}</span>
                  <span className="text-xs">
                    {plot.cropType} · {sizeText(plot.sizeHectares, plot.sizeUnit)}
                  </span>
                </div>
              ))}
            </div>

            {notes.map(note => (
              <button
                key={note.id}
                type="button"
                className="map-pin-element absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer"
                style={{ left: `${note.x}%`, top: `${note.y}%` }}
                onClick={e => {
                  e.stopPropagation();
                  setSelected(note);
                  setDraft(null);
                }}
                aria-label={`Note by ${note.authorName}: ${note.note}`}
              >
                <span className={`flex p-1.5 rounded-full shadow border transition ${focusedId === note.id ? 'bg-brand-solid border-transparent text-white scale-125' : 'bg-card border-border text-brand-secondary hover:scale-110'}`}>
                  <MapPin className="h-4 w-4 fill-current" />
                </span>
              </button>
            ))}

            {draft && (
              <span className="absolute z-30 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 border-brand bg-brand-solid/20 flex items-center justify-center pointer-events-none" style={{ left: `${draft.x}%`, top: `${draft.y}%` }}>
                <Plus className="h-4 w-4 text-brand-secondary" />
              </span>
            )}

            {selected && (
              <div
                className="map-pin-tooltip absolute z-40 w-72 max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-xl bg-primary p-4 shadow-lg ring-1 ring-secondary flex flex-col gap-2"
                style={{ left: `${Math.min(Math.max(selected.x, 20), 80)}%`, top: selected.y > 60 ? `${selected.y - 30}%` : `${selected.y + 4}%` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{selected.authorName}</p>
                    <p className="text-xs text-muted-foreground">{getRelativeTime(selected.createdAt)}</p>
                  </div>
                  <button type="button" onClick={() => setSelected(null)} className="p-1 rounded-full hover:bg-muted cursor-pointer" aria-label="Close note">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-sm max-h-28 overflow-y-auto whitespace-pre-line">{selected.note}</p>
                {(user.role === UserRole.ADMIN || selected.authorId === user.id) && (
                  <div>
                    <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 -ml-2" onClick={() => remove(selected)}>
                      <Trash2 /> Delete
                    </Button>
                  </div>
                )}
              </div>
            )}

            {draft && (
              <form onSubmit={save} className="absolute bottom-3 left-3 right-3 z-40 rounded-xl bg-primary p-4 shadow-lg ring-1 ring-secondary flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 flex flex-col gap-1.5">
                  <Label htmlFor="pin-note">New note</Label>
                  <Textarea id="pin-note" autoFocus rows={2} required placeholder="e.g. Irrigation line repaired here on Monday" value={text} onChange={e => setText(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
                  <Button type="submit" disabled={saving || !text.trim()}>{saving ? 'Saving…' : 'Pin note'}</Button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            {Object.entries(STATUS_LABEL).map(([status, s]) => (
              <span key={status} className="inline-flex items-center gap-1.5">
                <span className={`w-3.5 h-3.5 rounded border border-dashed ${PLOT_FILL[status]}`} /> {s.label}
              </span>
            ))}
          </div>
      </Card>

      <Card title="Notes" subtitle={`${notes.length} ${notes.length === 1 ? 'note' : 'notes'} on this estate`}>
          {notes.length === 0 ? (
            <p className="text-sm text-tertiary">No notes yet.</p>
          ) : (
            <ul className="flex flex-col gap-3 max-h-[420px] overflow-y-auto pr-1">
              {notes.map(note => (
                <li key={note.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setFocusedId(note.id)}
                    onMouseLeave={() => setFocusedId(null)}
                    onFocus={() => setFocusedId(note.id)}
                    onBlur={() => setFocusedId(null)}
                    onClick={() => {
                      setSelected(note);
                      setDraft(null);
                      document.getElementById('farm-estate-map-canvas')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }}
                    className="w-full text-left rounded-lg p-3 ring-1 ring-secondary ring-inset hover:bg-primary_hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                  >
                    <p className="text-sm line-clamp-2">{note.note}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {note.authorName} · {getRelativeTime(note.createdAt)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Card>
    </div>
  );
}
