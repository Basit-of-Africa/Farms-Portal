import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '../../lib/utils';

/** Shared look for plain inputs, selects and text areas in admin forms */
export const controlClass =
  'w-full h-11 rounded-lg border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60';
export const textareaClass = cn(controlClass, 'h-auto py-2.5 leading-relaxed');

/** A label above its control, with an optional hint underneath */
export function Field({
  id,
  label,
  hint,
  optional,
  className,
  children
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  optional?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Green confirmation shown after a form saves */
export function SavedNotice({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div role="status" className="flex items-start gap-2 rounded-lg border border-success/30 bg-secondary px-3 py-2.5 text-sm text-foreground">
      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-success" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

/** Right-aligned buttons at the end of a form */
export function FormActions({
  submitLabel,
  busy,
  busyLabel,
  onCancel,
  disabled
}: {
  submitLabel: string;
  busy?: boolean;
  busyLabel?: string;
  onCancel?: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2 pt-2">
      {onCancel && (
        <button type="button" onClick={onCancel} className="h-11 px-4 rounded-lg border border-input bg-card text-sm font-semibold text-foreground hover:bg-muted cursor-pointer">
          Cancel
        </button>
      )}
      <button
        type="submit"
        disabled={busy || disabled}
        className="h-11 px-5 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
      >
        {busy ? busyLabel || 'Saving…' : submitLabel}
      </button>
    </div>
  );
}
