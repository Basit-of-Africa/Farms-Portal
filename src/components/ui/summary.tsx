import React from 'react';
import { cn } from '../../lib/utils';

export interface Figure {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  /** Draws attention to the one figure that needs it (e.g. the next payout) */
  highlight?: boolean;
}

/** One row of plain figures, divided by lines. Two columns on phones, four on wider screens. */
export function FigureRow({ figures, id, label }: { figures: Figure[]; id?: string; label: string }) {
  return (
    <section
      id={id}
      aria-label={label}
      // The 1px gap over a border-coloured background draws the dividers between figures
      className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-lg border border-border bg-border overflow-hidden"
    >
      {figures.map(f => (
        <div key={f.label} className={cn('px-4 py-4 sm:px-6 sm:py-5 min-w-0', f.highlight ? 'bg-brand-primary' : 'bg-card')}>
          <div className={cn('text-xs sm:text-[13px]', f.highlight ? 'text-brand-secondary font-semibold' : 'text-muted-foreground')}>{f.label}</div>
          <div className={cn('mt-1 text-lg sm:text-2xl font-bold break-words', f.highlight ? 'text-brand-secondary' : 'text-foreground')}>{f.value}</div>
          {f.note && <div className={cn('mt-0.5 text-xs sm:text-[13px]', f.highlight ? 'text-success' : 'text-muted-foreground')}>{f.note}</div>}
        </div>
      ))}
    </section>
  );
}

/** Section heading with an optional link-style action on the right */
export function SectionHeading({ id, title, action }: { id?: string; title: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 id={id} className="text-base font-semibold text-foreground">{title}</h2>
      {action && (
        <button onClick={action.onClick} className="text-sm font-semibold text-brand-secondary hover:underline cursor-pointer min-h-[32px]">
          {action.label}
        </button>
      )}
    </div>
  );
}

/** A bordered panel whose children are separated by lines */
export function ListPanel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-lg border border-border bg-card divide-y divide-border', className)}>{children}</div>;
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export const todayLabel = () =>
  new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** "28 Dec" (adds the year when it is not this year) */
export function shortDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}
