import React, { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { User as UserType, Farm } from '../types';
import { FormError } from './ui/form';
import { formatNaira, plotLabel } from '../lib/utils';
import { FigureRow, ListPanel, PageTitle, SectionHeading, shortDate, todayLabel } from './ui/summary';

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

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  paid: { label: 'Paid', className: 'text-success' },
  pending: { label: 'Pending', className: 'text-warning' },
  partial: { label: 'Part paid', className: 'text-warning' },
  overdue: { label: 'Overdue', className: 'text-destructive' }
};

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
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [token, refreshSignal]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 min-h-[400px]" role="status" aria-label="Loading your portfolio">
        <div className="animate-spin rounded-full h-8 w-8 border-[3px] border-primary border-t-transparent" />
      </div>
    );
  }

  const totalInvested = summary?.totalCapital ?? holdings.reduce((s, h) => s + (Number(h.investmentAmount) || 0), 0);
  const earliestStart = holdings.map(h => h.startDate).filter(Boolean).sort()[0];
  const sinceLabel = earliestStart
    ? `Since ${new Date(earliestStart).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}`
    : undefined;

  return (
    <div id="investor-dashboard-container" className="flex flex-col gap-6">
      <PageTitle title="Overview" subtitle={todayLabel()} />
      <FormError message={error} />

      <FigureRow
        id="investor-stats-grid"
        label="Portfolio summary"
        figures={[
          { label: 'Total invested', value: formatNaira(totalInvested), note: `${plural(holdings.length, 'farm')} in ${plural(farms.length, 'estate')}` },
          { label: 'Returns paid to you', value: formatNaira(summary?.totalPaidReturns ?? 0) },
          nextPayout
            ? { label: 'Next payout', value: formatNaira(nextPayout.amount), note: `${nextPayout.status === 'overdue' ? 'Was due' : 'Due'} ${shortDate(nextPayout.date)}`, highlight: true }
            : { label: 'Next payout', value: '—', note: 'None scheduled yet' },
          { label: 'Land held', value: landSummary(holdings), note: sinceLabel }
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
        <div className="xl:col-span-3 flex flex-col gap-6 min-w-0">
          <section id="investor-plots-table" aria-labelledby="farms-heading" className="flex flex-col gap-3">
            <SectionHeading id="farms-heading" title="Your farms" />
            {holdings.length === 0 ? (
              <ListPanel><p className="p-6 text-sm text-muted-foreground">You don't own a farm yet. Your farms will appear here once they are allocated to you.</p></ListPanel>
            ) : (
              <ListPanel>
                {holdings.map((h, i) => (
                  <button
                    key={h.id || i}
                    onClick={() => h.farmId && onSelectFarm(h.farmId)}
                    className="w-full text-left flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-muted/50 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground">
                        {h.farmName}{plotLabel(h.plotNumber) !== '—' && ` · ${h.plotNumber}`}
                      </div>
                      <div className="text-[13px] text-muted-foreground mt-0.5">
                        {[h.cropType, unitLabel(Number(h.sizeHectares) || 0, h.sizeUnit || 'acre'), h.contractRef].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <div className="text-sm font-semibold text-foreground whitespace-nowrap">{formatNaira(h.investmentAmount)}</div>
                  </button>
                ))}
              </ListPanel>
            )}
          </section>

          <section aria-labelledby="updates-heading" className="flex flex-col gap-3">
            <SectionHeading id="updates-heading" title="Latest from the farms" />
            <ListPanel>
              {updates.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No updates yet. Your farm manager's posts will appear here.</p>
              ) : (
                updates.map(u => (
                  <button key={u.id} onClick={() => onSelectFarm(u.farmId)} className="w-full text-left px-4 sm:px-5 py-4 hover:bg-muted/50 transition cursor-pointer">
                    <div className="text-xs text-muted-foreground">{u.farmName} · {shortDate(u.createdAt)}</div>
                    <h3 className="mt-1 text-[15px] font-semibold text-foreground">{u.title}</h3>
                    <p className="mt-1 text-sm text-foreground/80 leading-relaxed line-clamp-2">{u.body}</p>
                  </button>
                ))
              )}
            </ListPanel>
          </section>
        </div>

        <div className="xl:col-span-2 flex flex-col gap-6 min-w-0">
          <section aria-labelledby="payouts-heading" className="flex flex-col gap-3">
            <SectionHeading id="payouts-heading" title="Payouts" action={onOpenPayouts ? { label: 'See all', onClick: onOpenPayouts } : undefined} />
            <ListPanel>
              {payouts.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">No payouts yet.</p>
              ) : (
                payouts.map(p => {
                  const status = STATUS_STYLES[p.status] || STATUS_STYLES.pending;
                  return (
                    <div key={`${p.year}-${p.period}`} className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5">
                      <div>
                        <div className="text-sm font-semibold text-foreground">{periodLabel(p)} · {plural(p.farmCount, 'farm')}</div>
                        <div className="text-[13px] text-muted-foreground">{p.status === 'paid' ? 'Paid' : 'Due'} {shortDate(p.date)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-semibold text-foreground">{formatNaira(p.amount)}</div>
                        <div className={`text-xs font-semibold ${status.className}`}>{status.label}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </ListPanel>
          </section>

          <section id="investor-farms-list" aria-labelledby="estates-heading" className="flex flex-col gap-3">
            <SectionHeading id="estates-heading" title="Your estates" />
            {farms.map(farm => (
              <button
                key={farm.id}
                onClick={() => onSelectFarm(farm.id)}
                className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 sm:px-5 py-4 hover:bg-muted/50 transition cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-foreground">{farm.name}</div>
                  <div className="text-[13px] text-muted-foreground mt-0.5">
                    {[farm.location, farm.state].filter(Boolean).join(', ')} · {plural(farm.myPlotsCount ?? 1, 'farm')} · {formatNaira(farm.myTotalInvested ?? 0)}
                  </div>
                  <div className="text-sm font-semibold text-primary mt-2">Updates and documents</div>
                </div>
                <ChevronRight className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              </button>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
