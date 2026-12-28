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
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from '@untitledui/icons';
import { Button } from '@/components/base/buttons/button';
import { ChartLegendContent, ChartTooltipContent } from '@/components/application/charts/charts-base';
import { BadgeWithIcon } from '@/components/base/badges/badges';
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

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-tertiary">{children}</p>;
}

// Shades for the estate split, darkest first; anything past the fifth estate is grouped as "Other".
const SPLIT_SHADES = ['bg-utility-brand-700', 'bg-utility-brand-500', 'bg-utility-brand-300', 'bg-utility-brand-200', 'bg-utility-neutral-300', 'bg-utility-neutral-200'];

export interface SplitItem {
  id: string;
  label: string;
  value: number;
  detail?: string;
}

/**
 * One bar split by share, with a compact row per item underneath:
 * a short way to show how money is spread across estates.
 */
export function SplitBar({ items, format = compactNaira, onSelect, max = 5 }: {
  items: SplitItem[];
  format?: (n: number) => string;
  onSelect?: (id: string) => void;
  max?: number;
}) {
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const shown = sorted.slice(0, max);
  const rest = sorted.slice(max);
  const rows: (SplitItem & { other?: boolean })[] = rest.length
    ? [...shown, { id: '__other', label: `${rest.length} other ${rest.length === 1 ? 'estate' : 'estates'}`, value: rest.reduce((s, i) => s + i.value, 0), other: true }]
    : shown;
  const total = rows.reduce((s, r) => s + r.value, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-tertiary" aria-hidden="true">
        {total > 0 && rows.map((r, i) => (
          <div key={r.id} className={cx('h-full first:rounded-l-full last:rounded-r-full', SPLIT_SHADES[r.other ? SPLIT_SHADES.length - 1 : i])} style={{ width: `${(r.value / total) * 100}%` }} />
        ))}
      </div>
      <ul className="flex flex-col">
        {rows.map((r, i) => {
          const share = total > 0 ? r.value / total : 0;
          const clickable = onSelect && !r.other;
          const inner = (
            <>
              <span className={cx('size-2 shrink-0 rounded-full', SPLIT_SHADES[r.other ? SPLIT_SHADES.length - 1 : i])} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-primary">{r.label}</span>
                {r.detail && <span className="block truncate text-xs text-tertiary">{r.detail}</span>}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold text-primary tabular-nums">{format(r.value)}</span>
                <span className="block text-xs text-tertiary tabular-nums">{percent(share, 0)}</span>
              </span>
            </>
          );
          return (
            <li key={r.id}>
              {clickable ? (
                <button type="button" onClick={() => onSelect!(r.id)} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-primary_hover cursor-pointer">
                  {inner}
                </button>
              ) : (
                <div className="flex items-center gap-3 py-2">{inner}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface PeriodPoint {
  label: string; // e.g. "Q3 2026"
  paid: number;
  scheduled: number;
  roi: number | null; // average return for the period, in percent
}

/** Payouts per period (quarter, month or year): paid and still to pay. */
export function PeriodPayoutsChart({ data, height = 'h-64 md:h-72' }: { data: PeriodPoint[]; height?: string }) {
  return (
    <div className={cx('w-full', height)}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} className="text-tertiary [&_.recharts-text]:text-xs">
          <CartesianGrid vertical={false} stroke="currentColor" className="text-utility-neutral-100" />
          <Legend verticalAlign="top" align="right" height={36} content={<ChartLegendContent />} />
          <XAxis dataKey="label" {...axisProps} tickMargin={10} interval="preserveStartEnd" />
          <YAxis {...axisProps} width={56} tickFormatter={v => compactNaira(Number(v))} />
          <Tooltip content={<ChartTooltipContent />} cursor={{ className: 'fill-utility-neutral-200/30' }} formatter={v => compactNaira(Number(v))} />
          <Bar dataKey="paid" name="Paid" stackId="p" fill="currentColor" className="text-utility-brand-600" maxBarSize={40} isAnimationActive={false} />
          <Bar dataKey="scheduled" name="To be paid" stackId="p" fill="currentColor" className="text-utility-brand-200" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Average return per period, as a line. */
export function PeriodReturnChart({ data, height = 'h-64 md:h-72' }: { data: PeriodPoint[]; height?: string }) {
  return (
    <div className={cx('w-full', height)}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} className="text-tertiary [&_.recharts-text]:text-xs">
          <CartesianGrid vertical={false} stroke="currentColor" className="text-utility-neutral-100" />
          <XAxis dataKey="label" {...axisProps} tickMargin={10} interval="preserveStartEnd" />
          <YAxis {...axisProps} width={44} tickFormatter={v => `${v}%`} />
          <Tooltip content={<ChartTooltipContent />} cursor={{ className: 'stroke-utility-neutral-300' }} formatter={v => `${v}%`} />
          <Area
            type="linear"
            dataKey="roi"
            name="Average return"
            connectNulls
            stroke="currentColor"
            strokeWidth={2}
            fill="none"
            className="text-utility-brand-600"
            dot={{ r: 3, className: 'fill-bg-primary stroke-utility-brand-600 stroke-2' }}
            activeDot={{ r: 5, className: 'fill-bg-primary stroke-utility-brand-600 stroke-2' }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A row of joined buttons where one is selected (Untitled UI's button group). */
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex shrink-0 overflow-hidden rounded-lg shadow-xs ring-1 ring-primary ring-inset">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'inline-flex h-9 items-center gap-1.5 px-3.5 text-sm font-semibold whitespace-nowrap cursor-pointer',
            i > 0 && 'border-l border-primary',
            value === o.value ? 'bg-secondary text-primary' : 'bg-primary text-secondary hover:bg-primary_hover'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Footer for a paged table inside a card ("Page 1 of 3", Previous, Next),
 * after Untitled UI's minimal card pagination.
 */
export function CardPagination({ page, total, onPageChange, label = 'Pagination' }: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
  label?: string;
}) {
  if (total <= 1) return null;
  return (
    <nav aria-label={label} className="flex items-center justify-between gap-3 border-t border-secondary px-4 py-3 md:px-6">
      <Button color="secondary" size="sm" iconLeading={ArrowLeft} isDisabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        <span className="max-sm:sr-only">Previous</span>
      </Button>
      <span className="text-sm font-medium text-secondary" aria-live="polite">
        Page {page} of {total}
      </span>
      <Button color="secondary" size="sm" iconTrailing={ArrowRight} isDisabled={page >= total} onClick={() => onPageChange(page + 1)}>
        <span className="max-sm:sr-only">Next</span>
      </Button>
    </nav>
  );
}
