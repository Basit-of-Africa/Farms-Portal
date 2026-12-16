import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { User as UserType, Farm } from '../types';
import { FormError } from './ui/form';
import { formatNaira, plotLabel } from '../lib/utils';
import { PageTitle, shortDate, todayLabel } from './ui/summary';
import { Badge, BadgeWithDot } from '@/components/base/badges/badges';
import { Card, EmptyNote, MetricCard, PayoutsChart, SplitBar, compactNaira, percent, type MonthPoint } from './dashboard/kit';

interface InvestorDashboardProps {
  user: UserType;
  token: string;
  onSelectFarm: (farmId: string) => void;
  onOpenPayouts?: () => void;
  refreshSignal: number;
}

interface Holding {
  id?: string;
  farmId?: string;
  farmName?: string;
  farmLocation?: string;
  farmState?: string;
  plotNumber?: string;
  cropType?: string;
  investmentAmount?: number;
  sizeHectares?: number;
  sizeUnit?: string;
  contractRef?: string;
  startDate?: string;
  paidReturns?: number;
}

interface PayoutGroup {
  period: string;
  year: number;
  amount: number;
  date: string;
  status: string;
  farmCount: number;
}

interface FarmUpdateSummary {
  id: string;
  farmId: string;
  farmName: string;
  title: string;
  body: string;
  updateType: string;
  postedByName: string;
  createdAt: string;
  photo?: string | null;
  commentCount?: number;
}

const unitLabel = (n: number, unit: string) => `${Number(n.toFixed(2))} ${unit}${n === 1 ? '' : 's'}`;

/** "3 acres · 2 plots" (sizes in different units are never added together) */
function landSummary(holdings: Holding[]): string {
  const totals = new Map<string, number>();
  for (const h of holdings) {
    const unit = (h.sizeUnit || 'acre').toLowerCase();
    totals.set(unit, (totals.get(unit) || 0) + (Number(h.sizeHectares) || 0));
  }
  if (totals.size === 0) return '—';
  return [...totals.entries()].map(([unit, n]) => unitLabel(n, unit)).join(' · ');
}

const STATUS_BADGES: Record<string, { label: string; color: 'success' | 'warning' | 'error' }> = {
  paid: { label: 'Paid', color: 'success' },
  pending: { label: 'Pending', color: 'warning' },
  partial: { label: 'Part paid', color: 'warning' },
  overdue: { label: 'Overdue', color: 'error' }
};

const holdingName = (h: Holding) => `${h.farmName}${plotLabel(h.plotNumber) !== '—' ? ` · ${h.plotNumber}` : ''}`;
const secondaryBtn = 'inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer';
const linkBtn = 'text-sm font-semibold text-brand-secondary hover:text-brand-secondary_hover cursor-pointer';

const periodLabel = (p: PayoutGroup) => {
  const period = String(p.period).toLowerCase();
  if (period === 'annual') return `${p.year} annual`;
  if (period === 'to date') return 'Paid before joining the portal';
  return `${p.period} ${p.year}`;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function InvestorDashboard({ token, onSelectFarm, onOpenPayouts, refreshSignal }: InvestorDashboardProps) {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [payouts, setPayouts] = useState<PayoutGroup[]>([]);
  const [nextPayout, setNextPayout] = useState<PayoutGroup | null>(null);
  const [updates, setUpdates] = useState<FarmUpdateSummary[]>([]);
  const [summary, setSummary] = useState<{ totalCapital: number; totalPaidReturns: number } | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch('/api/investor/portfolio', { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error('We could not load your portfolio. Please try again.');
        const data = await res.json();
        setFarms(data.farms || []);
        setHoldings(data.holdings || []);
        setPayouts(data.payouts || []);
        setNextPayout(data.nextPayout || null);
        setUpdates(data.recentUpdates || []);
        setSummary(data.summary || null);
        setAnalytics(data.analytics || null);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [token, refreshSignal]);

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-12" role="status" aria-label="Loading your portfolio">
        <Loader2 className="h-8 w-8 animate-spin text-fg-quaternary" />
      </div>
    );
  }

  const totalInvested = summary?.totalCapital ?? holdings.reduce((s, h) => s + (Number(h.investmentAmount) || 0), 0);
  const earliestStart = holdings.map(h => h.startDate).filter(Boolean).sort()[0];
  const sinceLabel = earliestStart
    ? `since ${new Date(earliestStart).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`
    : '';
  // Start the chart at the first month with a payout (keeping at least 6 months), so it isn't mostly empty
  const fullSeries: MonthPoint[] = analytics?.series || [];
  const firstActive = fullSeries.findIndex(p => p.paid || p.scheduled);
  const series = firstActive > 0 ? fullSeries.slice(Math.min(firstActive, Math.max(0, fullSeries.length - 6))) : fullSeries;
  const today = new Date().toISOString().slice(0, 10);
  const statusOf = (p: PayoutGroup) => (p.status !== 'paid' && p.date && p.date < today ? 'overdue' : p.status);
  const schedule = [
    ...payouts.filter(p => statusOf(p) !== 'paid').sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    ...payouts.filter(p => statusOf(p) === 'paid').sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  ].slice(0, 5);
  const toCome = payouts.filter(p => statusOf(p) !== 'paid');
  const thisMonth = analytics?.thisMonth || new Date().toISOString().slice(0, 7);
  const returnsPaid = analytics?.returnsPaid ?? summary?.totalPaidReturns ?? 0;
  const overdueNext = !!nextPayout && statusOf(nextPayout) === 'overdue';

  return (
    <div id="investor-dashboard-container" className="flex flex-col gap-6">
      <PageTitle title="Overview" subtitle={todayLabel()} />
      <FormError message={error} />

      <div id="investor-stats-grid" aria-label="Portfolio summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <MetricCard
          label="Total invested"
          value={compactNaira(totalInvested)}
          footnote={`${plural(holdings.length, 'farm')} in ${plural(farms.length, 'estate')}${sinceLabel ? `, ${sinceLabel}` : ''}`}
        />
        <MetricCard
          label="Returns paid to you"
          value={compactNaira(returnsPaid)}
          trend={analytics?.returnsTrend}
          trendLabel="vs previous 90 days"
          footnote={totalInvested > 0 ? `${percent(returnsPaid / totalInvested)} of what you invested` : undefined}
        />
        <MetricCard
          label="Next payout"
          value={nextPayout ? compactNaira(nextPayout.amount) : '—'}
          tone={overdueNext ? 'error' : undefined}
          footnote={nextPayout ? `${overdueNext ? 'Was due' : 'Due'} ${shortDate(nextPayout.date)} · ${periodLabel(nextPayout)}` : 'None scheduled yet'}
        />
        <MetricCard
          label="12-month return"
          value={totalInvested > 0 ? percent(analytics?.trailingYield ?? 0) : '—'}
          footnote={`Land held: ${landSummary(holdings)}`}
        />
      </div>

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className="order-2 flex min-w-0 flex-1 flex-col gap-6 xl:order-none">
          <Card
            title="Your payouts"
            subtitle="Paid to you each month, and what is still to come"
            action={onOpenPayouts && <button onClick={onOpenPayouts} className={secondaryBtn}>All payouts</button>}
          >
            {series.some(p => p.paid || p.scheduled) ? (
              <PayoutsChart series={series} thisMonth={thisMonth} />
            ) : (
              <EmptyNote>No payouts yet. They will appear here once your first one is scheduled.</EmptyNote>
            )}
          </Card>

          <Card id="investor-plots-table" title="Your farms" subtitle={plural(holdings.length, 'farm')} bodyClassName="p-0 md:p-0">
            {holdings.length === 0 ? (
              <EmptyNote>Your farms will appear here once they are allocated to you.</EmptyNote>
            ) : (
              <>
                <ul className="divide-y divide-secondary md:hidden">
                  {holdings.map((h, i) => (
                    <li key={h.id || i}>
                      <button onClick={() => h.farmId && onSelectFarm(h.farmId)} className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left hover:bg-primary_hover cursor-pointer">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-primary">{holdingName(h)}</p>
                          <p className="text-sm text-tertiary">{[h.cropType, unitLabel(Number(h.sizeHectares) || 0, h.sizeUnit || 'acre')].filter(Boolean).join(' · ')}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-semibold text-primary tabular-nums">{formatNaira(h.investmentAmount)}</p>
                          <p className="text-xs text-tertiary tabular-nums">{formatNaira(h.paidReturns)} returned</p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="hidden relative overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-secondary bg-secondary text-xs text-tertiary">
                        <th scope="col" className="px-6 py-3 text-left font-medium">Farm</th>
                        <th scope="col" className="px-4 py-3 text-left font-medium">Size</th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">Invested</th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">Returned</th>
                        <th scope="col" className="px-6 py-3 text-right font-medium">Return</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-secondary">
                      {holdings.map((h, i) => {
                        const invested = Number(h.investmentAmount) || 0;
                        const paid = Number(h.paidReturns) || 0;
                        return (
                          <tr key={h.id || i} className="hover:bg-primary_hover">
                            <th scope="row" className="px-6 py-4 text-left font-normal">
                              <button onClick={() => h.farmId && onSelectFarm(h.farmId)} className="text-left cursor-pointer">
                                <span className="block font-medium text-primary hover:underline">{holdingName(h)}</span>
                                <span className="block text-tertiary">{[h.cropType, h.contractRef].filter(Boolean).join(' · ')}</span>
                              </button>
                            </th>
                            <td className="px-4 py-4 text-tertiary whitespace-nowrap">{unitLabel(Number(h.sizeHectares) || 0, h.sizeUnit || 'acre')}</td>
                            <td className="px-4 py-4 text-right font-medium text-primary tabular-nums whitespace-nowrap">{formatNaira(invested)}</td>
                            <td className="px-4 py-4 text-right text-primary tabular-nums whitespace-nowrap">{formatNaira(paid)}</td>
                            <td className="px-6 py-4 text-right tabular-nums">
                              <Badge type="color" size="sm" color={paid > 0 ? 'success' : 'gray'}>{invested > 0 ? percent(paid / invested) : '—'}</Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>

          <Card title="Latest from your farms" subtitle="Posted by the farm managers" bodyClassName="p-0 md:p-0">
            {updates.length === 0 ? (
              <EmptyNote>No updates yet. Your farm manager's posts will appear here.</EmptyNote>
            ) : (
              <ul className="divide-y divide-secondary">
                {updates.map(u => (
                  <li key={u.id}>
                    <button onClick={() => onSelectFarm(u.farmId)} className="flex w-full items-start gap-4 px-4 py-4 text-left hover:bg-primary_hover cursor-pointer md:px-6">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-tertiary">{u.farmName} · {shortDate(u.createdAt)}</p>
                        <p className="mt-0.5 font-semibold text-primary">{u.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-sm text-secondary">{u.body}</p>
                        {!!u.commentCount && <p className="mt-1 text-xs text-tertiary">{plural(u.commentCount, 'comment')}</p>}
                      </div>
                      {u.photo && <img src={u.photo} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-lg object-cover ring-1 ring-secondary md:size-20" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="order-1 flex w-full min-w-0 flex-col gap-6 xl:order-none xl:w-[380px] xl:shrink-0">
          <Card
            title="Payout schedule"
            subtitle={toCome.length ? `${plural(toCome.length, 'payout')} still to come` : 'Nothing still to pay'}
            bodyClassName="p-0 md:p-0"
            action={onOpenPayouts && <button onClick={onOpenPayouts} className={linkBtn}>See all</button>}
          >
            {schedule.length === 0 ? (
              <EmptyNote>No payouts yet.</EmptyNote>
            ) : (
              <ul className="divide-y divide-secondary">
                {schedule.map(p => {
                  const st = statusOf(p);
                  const status = STATUS_BADGES[st] || STATUS_BADGES.pending;
                  return (
                    <li key={`${p.year}-${p.period}`} className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-6">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-primary">{periodLabel(p)}</p>
                        <p className="text-sm text-tertiary">{st === 'paid' ? 'Paid' : st === 'overdue' ? 'Was due' : 'Due'} {shortDate(p.date)} · {plural(p.farmCount, 'farm')}</p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-sm font-semibold text-primary tabular-nums">{formatNaira(p.amount)}</span>
                        <BadgeWithDot type="modern" size="sm" color={status.color}>{status.label}</BadgeWithDot>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card id="investor-farms-list" title="Your estates" subtitle="Where your money is invested">
            {farms.length === 0 ? (
              <EmptyNote>You don't own a farm yet.</EmptyNote>
            ) : (
              <SplitBar
                items={farms.map(farm => {
                  const invested = Number(farm.myTotalInvested) || 0;
                  const paid = Number(farm.myPaidReturns) || 0;
                  return {
                    id: farm.id,
                    label: farm.name,
                    value: invested,
                    detail: `${plural(farm.myPlotsCount ?? 1, 'farm')} · ${compactNaira(paid)} returned${invested > 0 ? ` (${percent(paid / invested)})` : ''}`
                  };
                })}
                onSelect={onSelectFarm}
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
