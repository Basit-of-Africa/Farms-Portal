/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { ArrowLeft, Edit01, Mail01, Phone, Plus, Trash01 } from '@untitledui/icons';
import { User as UserType, UserRole, FinancialStatus } from '../types';
import { HoldingDialog, PayoutDialog, HoldingRecord, PayoutRecord } from './HoldingDialogs';
import { Avatar } from '@/components/base/avatar/avatar';
import { Badge, BadgeWithDot } from '@/components/base/badges/badges';
import { Dropdown } from '@/components/base/dropdown/dropdown';
import { cx } from '@/utils/cx';
import { Card, EmptyNote, MetricCard, SplitBar, compactNaira, percent } from './dashboard/kit';
import { formatNaira, plotLabel } from '../lib/utils';
import { useConfirm } from './ui/confirm';
import { toast } from './ui/sonner';

const secondaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
const primaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer';

interface InvestorProfileViewProps {
  investorId: string;
  token: string;
  onBack: () => void;
  onSelectFarm: (farmId: string) => void;
  refreshSignal: number;
}

interface InvestorProfileResponse {
  investor: UserType;
  summary: {
    totalFarms: number;
    totalPlots: number;
    totalInvested: number;
    totalPaidReturns: number;
    totalPendingReturns: number;
    totalReturnsAll: number;
    averageRoiPercentage: number;
    cumulativeRoiOnCapital: number;
  };
  farms: Array<{
    id: string | null;
    name: string;
    location: string;
    state: string;
    coverImage: string;
    description: string;
    dateEstablished: string;
    isActive: boolean;
    plotsCount: number;
    activePlotsCount: number;
    totalInvested: number;
    totalPaidReturns: number;
    totalPendingReturns: number;
    cropTypes: string[];
  }>;
  holdings: Array<{
    id: string;
    plotId: string;
    plotNumber: string;
    sizeHectares: number;
    sizeUnit: string;
    cropType: string;
    plotStatus: string;
    farmId: string | null;
    farmName: string;
    farmLocation: string;
    farmState: string;
    investmentAmount: number;
    ownershipPercentage: number;
    startDate: string;
    contractRef: string;
    isActive: boolean;
    paidReturns: number;
    pendingReturns: number;
  }>;
  financials: Array<{
    id: string;
    plotId: string;
    plotNumber: string;
    cropType: string;
    farmId: string | null;
    farmName: string;
    period: string;
    year: number;
    roiPercentage: number;
    payoutAmount: number;
    payoutDate: string;
    status: FinancialStatus;
    notes: string;
  }>;
}

export default function InvestorProfileView({
  investorId,
  token,
  onBack,
  onSelectFarm,
  refreshSignal
}: InvestorProfileViewProps) {
  const [profile, setProfile] = useState<InvestorProfileResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [holdingDialog, setHoldingDialog] = useState<{ open: boolean; holding: HoldingRecord | null }>({ open: false, holding: null });
  const [payoutDialog, setPayoutDialog] = useState<{ open: boolean; payout: PayoutRecord | null }>({ open: false, payout: null });
  const confirmDialog = useConfirm();
  const reload = () => setReloadKey(k => k + 1);

  const deleteRecord = async (url: string, title: string, description: string) => {
    if (!(await confirmDialog({ title, description, confirmText: 'Delete', destructive: true }))) return;
    try {
      const res = await fetch(url, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not delete.');
      toast.success('Deleted.');
      reload();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  useEffect(() => {
    let isCancelled = false;

    const fetchProfile = async () => {
      try {
        if (reloadKey === 0) setLoading(true);
        setError(null);
        const res = await fetch(`/api/admin/investors/${encodeURIComponent(investorId)}/profile`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || 'Unable to load investor profile.');
        }
        const data: InvestorProfileResponse = await res.json();
        if (!isCancelled) {
          setProfile(data);
        }
      } catch (err: any) {
        if (!isCancelled) {
          setError(err.message || 'Failed to fetch investor profile.');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    fetchProfile();
    return () => {
      isCancelled = true;
    };
  }, [investorId, token, refreshSignal, reloadKey]);

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-12" role="status" aria-label="Loading">
        <Loader2 className="h-8 w-8 animate-spin text-fg-quaternary" />
      </div>
    );
  }

  const backLink = (
    <div>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-tertiary hover:text-secondary cursor-pointer">
        <ArrowLeft className="size-4" /> Back to investors
      </button>
    </div>
  );

  if (error || !profile) {
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <Card title="We could not open this profile" subtitle={error || 'The account was not found.'}>
          <button type="button" className={secondaryBtn} onClick={onBack}>Back to investors</button>
        </Card>
      </div>
    );
  }

  const { investor, summary, farms, holdings, financials } = profile;
  const initials = investor.name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = (f: { status: string; payoutDate: string }) =>
    f.status === FinancialStatus.OVERDUE || (f.status !== FinancialStatus.PAID && !!f.payoutDate && f.payoutDate < today);
  const overdue = financials.filter(isOverdue).reduce((n, f) => n + (f.payoutAmount || 0), 0);
  const nextDue = financials
    .filter(f => f.status !== FinancialStatus.PAID && !isOverdue(f) && f.payoutDate)
    .sort((x, y) => x.payoutDate.localeCompare(y.payoutDate))[0];
  const sortedPayouts = [...financials].sort((x, y) => (y.payoutDate || '').localeCompare(x.payoutDate || ''));
  const shortDay = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const th = 'px-4 py-3 text-left text-xs font-medium text-tertiary md:px-6';
  const td = 'px-4 py-3.5 text-sm text-tertiary md:px-6';

  const statusBadge = (f: { status: string; payoutDate: string }) => {
    if (f.status === FinancialStatus.PAID) return <BadgeWithDot type="modern" color="success" size="sm">Paid</BadgeWithDot>;
    if (isOverdue(f)) return <BadgeWithDot type="modern" color="error" size="sm">Overdue</BadgeWithDot>;
    if (f.status === FinancialStatus.PARTIAL) return <BadgeWithDot type="modern" color="blue" size="sm">Part paid</BadgeWithDot>;
    return <BadgeWithDot type="modern" color="warning" size="sm">Pending</BadgeWithDot>;
  };

  const rowMenu = (label: string, onEdit: () => void, onDelete: () => void) => (
    <Dropdown.Root>
      <Dropdown.DotsButton aria-label={`Actions for ${label}`} />
      <Dropdown.Popover className="w-44">
        <Dropdown.Menu onAction={key => (key === 'edit' ? onEdit() : onDelete())}>
          <Dropdown.Item id="edit" icon={Edit01} label="Edit" />
          <Dropdown.Separator />
          <Dropdown.Item id="delete" icon={Trash01} label="Delete" className="[&_*]:text-error-primary" />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );

  return (
    <div className="flex flex-col gap-6">
      {backLink}

      <header className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
        <Avatar size="xl" initials={initials} src={investor.profilePhoto || null} alt={investor.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-foreground">{investor.name}</h1>
            {investor.isActive !== false
              ? <BadgeWithDot type="modern" color="success" size="sm">Can sign in</BadgeWithDot>
              : <BadgeWithDot type="modern" color="gray" size="sm">Sign-in disabled</BadgeWithDot>}
            {investor.role !== UserRole.INVESTOR && (
              <Badge type="color" color="brand" size="sm">{investor.role === UserRole.ADMIN ? 'Admin' : 'Farm manager'}</Badge>
            )}
          </div>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><Mail01 className="size-4" aria-hidden="true" /> <a href={`mailto:${investor.email}`} className="hover:underline">{investor.email}</a></span>
            {investor.phone && <span className="inline-flex items-center gap-1.5"><Phone className="size-4" aria-hidden="true" /> <a href={`tel:${investor.phone}`} className="hover:underline">{investor.phone}</a></span>}
            <span>@{investor.username}</span>
          </p>
        </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryBtn} disabled={holdings.length === 0} title={holdings.length === 0 ? 'Add a farm first' : undefined} onClick={() => setPayoutDialog({ open: true, payout: null })}>
            <Plus className="size-4" /> Record payout
          </button>
          <button type="button" className={primaryBtn} onClick={() => setHoldingDialog({ open: true, holding: null })}>
            <Plus className="size-4" /> Add farm
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <MetricCard
          label="Invested"
          value={compactNaira(summary.totalInvested)}
          footnote={`${summary.totalPlots} ${summary.totalPlots === 1 ? 'farm' : 'farms'} on ${summary.totalFarms} ${summary.totalFarms === 1 ? 'estate' : 'estates'}`}
        />
        <MetricCard
          label="Returns paid"
          value={compactNaira(summary.totalPaidReturns)}
          footnote={summary.totalInvested > 0 ? `${percent(summary.totalPaidReturns / summary.totalInvested)} of capital` : undefined}
        />
        <MetricCard
          label="Still to pay"
          value={compactNaira(summary.totalPendingReturns)}
          footnote={nextDue ? `Next: ${compactNaira(nextDue.payoutAmount)} on ${shortDay(nextDue.payoutDate)}` : 'Nothing scheduled'}
        />
        <MetricCard
          label="Overdue"
          value={compactNaira(overdue)}
          tone={overdue > 0 ? 'error' : undefined}
          footnote={overdue > 0 ? 'Past the payout date and not marked paid' : 'Nothing overdue'}
        />
      </div>

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className="order-2 flex min-w-0 flex-1 flex-col gap-6 xl:order-none">
          <Card title="Farms" subtitle="Each farm this person owns" bodyClassName="p-0 md:p-0">
            {holdings.length === 0 ? (
              <EmptyNote>No farms yet. Use "Add farm" to record one.</EmptyNote>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[640px]">
                  <thead className="border-b border-secondary bg-secondary">
                    <tr>
                      <th className={th}>Farm</th>
                      <th className={th}>Started</th>
                      <th className={cx(th, 'text-right')}>Invested</th>
                      <th className={cx(th, 'text-right')}>Returns paid</th>
                      <th className={th}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-secondary">
                    {holdings.map(h => (
                      <tr key={h.id} className={h.isActive ? '' : 'opacity-60'}>
                        <td className={td}>
                          {h.farmId ? (
                            <button type="button" onClick={() => onSelectFarm(h.farmId!)} className="font-semibold text-primary hover:underline cursor-pointer">{h.farmName}</button>
                          ) : (
                            <span className="font-semibold text-primary">{h.farmName}</span>
                          )}
                          <span className="block">
                            {plotLabel(h.plotNumber)} · {h.cropType} · {h.sizeHectares} {h.sizeUnit}{Number(h.sizeHectares) === 1 ? '' : 's'}
                            {!h.isActive && ' · Inactive'}
                          </span>
                          {h.contractRef && <span className="block text-xs">Contract {h.contractRef}</span>}
                        </td>
                        <td className={cx(td, 'whitespace-nowrap')}>{shortDay(h.startDate)}</td>
                        <td className={cx(td, 'text-right font-medium whitespace-nowrap text-primary tabular-nums')}>{formatNaira(h.investmentAmount)}</td>
                        <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>
                          <span className="text-primary">{formatNaira(h.paidReturns)}</span>
                          {h.investmentAmount > 0 && <span className="block text-xs">{percent(h.paidReturns / h.investmentAmount)}</span>}
                        </td>
                        <td className={cx(td, 'w-12 text-right')}>
                          {rowMenu(
                            `${h.farmName} ${h.plotNumber}`,
                            () => setHoldingDialog({ open: true, holding: h }),
                            () => deleteRecord(`/api/admin/holdings/${h.id}`, `Remove ${h.farmName}, ${plotLabel(h.plotNumber)} from this person?`, 'They will no longer own this farm. Payouts already recorded for it are kept. To keep the record but hide it, edit the farm and untick "Active" instead.')
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Payouts" subtitle="Newest first" bodyClassName="p-0 md:p-0">
            {financials.length === 0 ? (
              <EmptyNote>No payouts recorded yet.</EmptyNote>
            ) : (
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[720px]">
                  <thead className="border-b border-secondary bg-secondary">
                    <tr>
                      <th className={th}>Period</th>
                      <th className={th}>Farm</th>
                      <th className={th}>Date</th>
                      <th className={cx(th, 'text-right')}>Amount</th>
                      <th className={th}>Status</th>
                      <th className={th}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-secondary">
                    {sortedPayouts.map(fin => (
                      <tr key={fin.id}>
                        <td className={cx(td, 'whitespace-nowrap font-medium text-primary')}>
                          {fin.period} {fin.year}
                          {fin.notes && <span className="block max-w-[160px] truncate text-xs font-normal text-tertiary" title={fin.notes}>{fin.notes}</span>}
                        </td>
                        <td className={cx(td, 'whitespace-nowrap')}>{fin.farmName} · {plotLabel(fin.plotNumber)}</td>
                        <td className={cx(td, 'whitespace-nowrap')}>{shortDay(fin.payoutDate)}</td>
                        <td className={cx(td, 'text-right whitespace-nowrap tabular-nums')}>
                          <span className="font-medium text-primary">{formatNaira(fin.payoutAmount || 0)}</span>
                          {fin.roiPercentage ? <span className="block text-xs">{fin.roiPercentage}% return</span> : null}
                        </td>
                        <td className={td}>{statusBadge(fin)}</td>
                        <td className={cx(td, 'w-12 text-right')}>
                          {rowMenu(
                            `${fin.period} ${fin.year}`,
                            () => setPayoutDialog({ open: true, payout: fin }),
                            () => deleteRecord(`/api/admin/payouts/${fin.id}`, `Delete the ${fin.period} ${fin.year} payout?`, "It will be removed from this person's payouts and statements.")
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="order-1 flex w-full min-w-0 flex-col gap-6 xl:order-none xl:w-[380px] xl:shrink-0">
          <Card title="By estate" subtitle="Where their money is invested">
            {farms.length === 0 ? (
              <EmptyNote>No estates yet.</EmptyNote>
            ) : (
              <SplitBar
                items={farms.map(f => ({
                  id: f.id || f.name,
                  label: f.name,
                  value: f.totalInvested,
                  detail: `${f.plotsCount} ${f.plotsCount === 1 ? 'farm' : 'farms'} · ${compactNaira(f.totalPaidReturns)} returned`
                }))}
                onSelect={id => farms.some(f => f.id === id) && onSelectFarm(id)}
              />
            )}
          </Card>
        </div>
      </div>

      <HoldingDialog
        token={token}
        open={holdingDialog.open}
        holding={holdingDialog.holding}
        investorId={investor.id}
        investorName={investor.name}
        onClose={() => setHoldingDialog({ open: false, holding: null })}
        onSaved={reload}
      />
      <PayoutDialog
        token={token}
        open={payoutDialog.open}
        payout={payoutDialog.payout}
        plots={holdings.map(h => ({ plotId: h.plotId, label: `${h.farmName} · plot ${h.plotNumber} (${h.sizeHectares} ${h.sizeUnit})` }))}
        onClose={() => setPayoutDialog({ open: false, payout: null })}
        onSaved={reload}
      />
    </div>
  );
}
