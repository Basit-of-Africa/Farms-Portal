// Building blocks for the home dashboards, in Untitled UI's style:
// metric cards with a trend badge, titled cards, and the two charts.
import type { ReactNode } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { ArrowDown, ArrowUp } from '@untitledui/icons';
import { ChartLegendContent, ChartTooltipContent } from '@/components/application/charts/charts-base';
import { BadgeWithIcon } from '@/components/base/badges/badges';
import { ProgressBarBase } from '@/components/base/progress-indicators/progress-indicators';
import { cx } from '@/utils/cx';

export interface MonthPoint {
  month: string;
  paid: number;
  scheduled: number;
  capitalAdded: number;
  capitalTotal: number;
  returnsTotal: number;
}

export interface Change {
  current: number;
  previous: number;
  percent: number | null;
}

/** ₦4.25M, ₦850K, ₦12,000 */
export function compactNaira(n: number): string {
  const v = Number(n) || 0;
  const abs = Math.abs(v);
  if (abs >= 1e9) return `₦${trim(v / 1e9)}B`;
  if (abs >= 1e6) return `₦${trim(v / 1e6)}M`;
  if (abs >= 1e4) return `₦${trim(v / 1e3)}K`;
  return `₦${v.toLocaleString('en-NG')}`;
}
const trim = (n: number) => (Math.round(n * 100) / 100).toString();

export const percent = (ratio: number, digits = 1) => `${(Math.round(ratio * 100 * 10 ** digits) / 10 ** digits).toFixed(digits)}%`;

const monthShort = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
};
const monthLong = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/** White card with a title row, Untitled UI's standard container. */
export function Card({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
  id
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cx('flex min-w-0 flex-col rounded-xl bg-primary shadow-xs ring-1 ring-secondary ring-inset', className)}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-4 border-b border-secondary px-4 py-4 md:px-6 md:py-5">
          <div className="min-w-0">
            {title && <h2 className="text-md font-semibold text-primary md:text-lg">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-tertiary">{subtitle}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className={cx('px-4 py-5 md:px-6', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Green "↑ 12%" or red "↓ 4%" badge; nothing when there is no earlier period to compare with. */
export function TrendBadge({ change, invert = false }: { change?: Change | null; invert?: boolean }) {
  if (!change || change.percent === null) return null;
  const up = change.percent >= 0;
  const good = invert ? !up : up;
  return (
    <BadgeWithIcon type="modern" size="sm" color={good ? 'success' : 'error'} iconLeading={up ? ArrowUp : ArrowDown}>
      {Math.abs(change.percent)}%
    </BadgeWithIcon>
  );
}

/** A headline figure: label, big number, and a line of context underneath. */
export function MetricCard({
  label,
  value,
  trend,
  trendLabel,
  footnote,
  tone,
  id
}: {
  label: string;
  value: ReactNode;
  trend?: Change | null;
  trendLabel?: string;
  footnote?: ReactNode;
  tone?: 'warning' | 'error';
  id?: string;
}) {
  const hasTrend = Boolean(trend && trend.percent !== null && trend.percent !== 0);
  return (
    <div id={id} className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-primary px-3.5 py-4 shadow-xs ring-1 ring-secondary ring-inset sm:gap-2 sm:px-5 sm:py-5">
      <div className="flex items-center gap-2">
        {tone && <span className={cx('size-2 rounded-full', tone === 'error' ? 'bg-error-solid' : 'bg-warning-solid')} aria-hidden="true" />}
        <h3 className="text-sm font-medium text-tertiary">{label}</h3>
      </div>
      <p className="truncate text-xl font-semibold text-primary tabular-nums sm:text-display-xs">{value}</p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-tertiary sm:text-sm">
        {hasTrend && <TrendBadge change={trend} />}
        {hasTrend && trendLabel && <span>{trendLabel}</span>}
        {footnote && <span className={hasTrend ? 'basis-full' : undefined}>{footnote}</span>}
      </div>
    </div>
  );
}

const axisProps = {
  axisLine: false,
  tickLine: false,
  fill: 'currentColor'
} as const;

const tooltipLabel = (_: unknown, payload: any) => (payload?.[0]?.payload?.month ? monthLong(payload[0].payload.month) : '');

/** Monthly payouts: paid (solid) and still to pay (light), with a marker on the current month. */
export function PayoutsChart({ series, thisMonth, height = 'h-64 md:h-72' }: { series: MonthPoint[]; thisMonth: string; height?: string }) {
  const data = series.map(p => ({ ...p, label: monthShort(p.month) }));
  const current = data.find(p => p.month === thisMonth)?.label;
  return (
    <div className={cx('w-full', height)}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} className="text-tertiary [&_.recharts-text]:text-xs">
          <CartesianGrid vertical={false} stroke="currentColor" className="text-utility-neutral-100" />
          <Legend verticalAlign="top" align="right" height={36} content={<ChartLegendContent />} />
          <XAxis dataKey="label" {...axisProps} tickMargin={10} interval="preserveStartEnd" />
          <YAxis {...axisProps} width={56} tickFormatter={v => compactNaira(Number(v))} />
          <Tooltip content={<ChartTooltipContent />} cursor={{ className: 'fill-utility-neutral-200/30' }} formatter={v => compactNaira(Number(v))} labelFormatter={tooltipLabel} />
          {current && <ReferenceLine x={current} stroke="currentColor" className="text-utility-neutral-300" strokeDasharray="4 4" />}
          <Bar dataKey="paid" name="Paid" stackId="p" fill="currentColor" className="text-utility-brand-600" maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="scheduled" name="To be paid" stackId="p" fill="currentColor" className="text-utility-brand-200" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A running total over time (capital invested, or returns paid), as a filled line. */
export function TotalChart({ series, dataKey, name, height = 'h-64 md:h-72' }: {
  series: MonthPoint[];
  dataKey: 'capitalTotal' | 'returnsTotal';
  name: string;
  height?: string;
}) {
  const data = series.map(p => ({ ...p, label: monthShort(p.month) }));
  const gradientId = `fill-${dataKey}`;
  return (
    <div className={cx('w-full', height)}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} className="text-tertiary [&_.recharts-text]:text-xs">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="currentColor" className="text-utility-brand-600" stopOpacity={0.25} />
              <stop offset="95%" stopColor="currentColor" className="text-utility-brand-600" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="currentColor" className="text-utility-neutral-100" />
          <XAxis dataKey="label" {...axisProps} tickMargin={10} interval="preserveStartEnd" />
          <YAxis {...axisProps} width={56} tickFormatter={v => compactNaira(Number(v))} />
          <Tooltip content={<ChartTooltipContent />} cursor={{ className: 'stroke-utility-neutral-300' }} formatter={v => compactNaira(Number(v))} labelFormatter={tooltipLabel} />
          <Area
            type="monotone"
            dataKey={dataKey}
            name={name}
            stroke="currentColor"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            className="text-utility-brand-600"
            activeDot={{ r: 5, className: 'fill-bg-primary stroke-utility-brand-600 stroke-2' }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A labelled share bar, used for capital by estate. */
export function ShareRow({ label, detail, value, ratio, onClick }: {
  label: string;
  detail?: string;
  value: string;
  ratio: number;
  onClick?: () => void;
}) {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cx('flex w-full flex-col gap-2 text-left', onClick && 'cursor-pointer rounded-lg outline-focus-ring focus-visible:outline-2')}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-sm font-medium text-primary">{label}</span>
        <span className="shrink-0 text-sm font-semibold text-primary tabular-nums">{value}</span>
      </div>
      <ProgressBarBase value={Math.round(ratio * 1000) / 10} />
      {detail && <span className="text-xs text-tertiary">{detail}</span>}
    </Wrapper>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-tertiary">{children}</p>;
}
