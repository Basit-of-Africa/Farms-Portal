// Import payouts from a spreadsheet: choose a CSV file, check every row,
// then save. Nothing is saved until the admin confirms on the review step.
import { useRef, useState } from 'react';
import { Download01, UploadCloud02 } from '@untitledui/icons';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { FormError } from './ui/form';
import { toast } from './ui/sonner';
import { Badge, BadgeWithDot } from '@/components/base/badges/badges';
import { Segmented } from './dashboard/kit';
import { formatNaira, readJsonResponse, emailOutcome } from '../lib/utils';
import { PAYOUT_IMPORT_TEMPLATE, type PayoutImportPlan, type PlannedRow } from '../../server/payoutImport';

const ACTION: Record<PlannedRow['action'], { label: string; color: 'success' | 'blue' | 'gray' | 'error' }> = {
  add: { label: 'New', color: 'success' },
  update: { label: 'Update', color: 'blue' },
  unchanged: { label: 'No change', color: 'gray' },
  error: { label: 'Problem', color: 'error' }
};

const secondaryBtn = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';
const primaryBtn = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-50';

const periodText = (r: PlannedRow) =>
  r.record ? (r.record.period === 'annual' ? `${r.record.year} annual` : `${r.record.period} ${r.record.year}`) : '—';

export default function PayoutImportDialog({ open, onOpenChange, token, onImported }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  onImported: () => void;
}) {
  const [fileName, setFileName] = useState('');
  const [csv, setCsv] = useState('');
  const [plan, setPlan] = useState<PayoutImportPlan | null>(null);
  const [view, setView] = useState<'all' | 'problems'>('all');
  const [emailInvestors, setEmailInvestors] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFileName('');
    setCsv('');
    setPlan(null);
    setView('all');
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  };
  const close = (next: boolean) => {
    if (busy) return;
    if (!next) reset();
    onOpenChange(next);
  };

  const downloadTemplate = () => {
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), PAYOUT_IMPORT_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'payouts-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const send = (body: object) =>
    fetch('/api/financials/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    }).then(res => readJsonResponse<any>(res));

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') {
      setError('Choose a CSV file. In Excel or Google Sheets, use File → Download / Save as → CSV.');
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const result: PayoutImportPlan = await send({ csv: text, apply: false });
      if (result.missingColumns.length) {
        setError(`This file is missing columns: ${result.missingColumns.join(', ')}. Download the template to see the layout.`);
        return;
      }
      if (result.rows.length === 0) {
        setError('The file has no rows under the header.');
        return;
      }
      setFileName(file.name);
      setCsv(text);
      setPlan(result);
      setView(result.counts.error ? 'problems' : 'all');
    } catch (err: any) {
      setError(err.message || 'The file could not be checked.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await send({ csv, apply: true, emailInvestors });
      const parts = [
        r.added && `${r.added} ${r.added === 1 ? 'payout' : 'payouts'} added`,
        r.updated && `${r.updated} updated`
      ].filter(Boolean);
      toast.success(`${parts.join(', ') || 'Nothing changed'}.${emailInvestors && (r.emailsSent || r.emailsFailed) ? ` ${emailOutcome(r.emailsSent, r.emailsFailed)}` : ''}`);
      onImported();
      setBusy(false);
      close(false);
    } catch (err: any) {
      setError(err.message || 'The payouts could not be saved.');
      setBusy(false);
    }
  };

  const toSave = plan ? plan.counts.add + plan.counts.update : 0;
  const rows = plan ? (view === 'problems' ? plan.rows.filter(r => r.action === 'error') : plan.rows) : [];
  const investorsToEmail = plan ? new Set(plan.rows.filter(r => (r.action === 'add' || r.action === 'update') && r.investorId).map(r => r.investorId)).size : 0;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className={`${plan ? 'max-w-5xl' : 'max-w-xl'} max-h-[90vh] overflow-y-auto rounded-xl`}>
        <DialogHeader>
          <DialogTitle>Import payouts</DialogTitle>
          <DialogDescription>
            {plan ? `Check the rows from ${fileName}. Nothing is saved until you confirm.` : 'Add or update many payouts at once from a spreadsheet.'}
          </DialogDescription>
        </DialogHeader>

        <FormError message={error} />

        {!plan ? (
          <div className="flex flex-col gap-5">
            <div className="text-sm text-tertiary">
              <p>Each row is one payout to one farm. Say which farm with any of these:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>the <span className="font-medium text-secondary">estate</span> and <span className="font-medium text-secondary">plot</span>,</li>
                <li>the farm's <span className="font-medium text-secondary">contract reference</span>, or</li>
                <li>the <span className="font-medium text-secondary">estate</span> and the <span className="font-medium text-secondary">investor</span>'s email or username, if they own one farm there.</li>
              </ul>
              <p className="mt-3">
                Then give the <span className="font-medium text-secondary">period</span> (Q1–Q4, annual or a month), <span className="font-medium text-secondary">year</span>, <span className="font-medium text-secondary">amount</span> or
                return %, <span className="font-medium text-secondary">payout date</span> and, if you like, the status (paid or pending) and a note. A payout already in the portal for the same farm and period is updated.
              </p>
            </div>

            <button type="button" onClick={downloadTemplate} className={`${secondaryBtn} self-start`}>
              <Download01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Download template
            </button>

            <label
              className={`flex cursor-pointer flex-col items-center gap-3 rounded-xl border border-secondary bg-primary px-6 py-8 text-center hover:bg-primary_hover ${busy ? 'pointer-events-none opacity-60' : ''}`}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                chooseFile(e.dataTransfer.files?.[0]);
              }}
            >
              <span className="flex size-10 items-center justify-center rounded-lg shadow-xs ring-1 ring-primary ring-inset">
                <UploadCloud02 className="size-5 text-fg-quaternary" aria-hidden="true" />
              </span>
              <span className="text-sm">
                <span className="font-semibold text-brand-secondary">{busy ? 'Checking the file…' : 'Choose a CSV file'}</span>
                {!busy && <span className="text-tertiary"> or drag it here</span>}
              </span>
              <input ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={e => chooseFile(e.target.files?.[0])} disabled={busy} />
            </label>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(['add', 'update', 'unchanged', 'error'] as const).map(a =>
                  plan.counts[a] ? (
                    <Badge key={a} type="color" size="md" color={ACTION[a].color}>
                      {plan.counts[a]} {a === 'add' ? 'new' : a === 'update' ? 'to update' : a === 'unchanged' ? 'no change' : plan.counts[a] === 1 ? 'problem' : 'problems'}
                    </Badge>
                  ) : null
                )}
              </div>
              {plan.counts.error > 0 && (
                <Segmented<'all' | 'problems'>
                  label="Rows to show"
                  value={view}
                  onChange={setView}
                  options={[{ value: 'problems', label: 'Problems' }, { value: 'all', label: 'All rows' }]}
                />
              )}
            </div>

            {plan.counts.error > 0 && (
              <p className="text-sm text-tertiary">
                Rows with problems will be skipped. Fix them in the spreadsheet and import the file again: rows already saved won't be added twice.
              </p>
            )}

            <div className="overflow-x-auto rounded-xl ring-1 ring-secondary">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-secondary bg-secondary text-xs text-tertiary">
                    <th scope="col" className="px-3 py-2.5 text-left font-medium">Line</th>
                    <th scope="col" className="px-3 py-2.5 text-left font-medium">Farm</th>
                    <th scope="col" className="px-3 py-2.5 text-left font-medium">Period</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">Amount</th>
                    <th scope="col" className="px-3 py-2.5 text-left font-medium">Date</th>
                    <th scope="col" className="px-3 py-2.5 text-left font-medium">Status</th>
                    <th scope="col" className="px-3 py-2.5 text-left font-medium">What happens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-secondary">
                  {rows.map(r => (
                    <tr key={r.line} className="align-top">
                      <td className="px-3 py-3 text-tertiary tabular-nums">{r.line}</td>
                      <td className="px-3 py-3">
                        <span className="block whitespace-nowrap text-primary">{[r.farmName, r.plotNumber].filter(Boolean).join(', ') || '—'}</span>
                        {r.investorName && <span className="block text-xs text-tertiary">{r.investorName}</span>}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-primary">{periodText(r)}</td>
                      <td className="px-3 py-3 text-right whitespace-nowrap text-primary tabular-nums">{r.record ? formatNaira(r.record.payoutAmount) : '—'}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-tertiary">{r.record?.payoutDate || '—'}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-tertiary capitalize">{r.record?.status || '—'}</td>
                      <td className="min-w-[220px] px-3 py-3">
                        <BadgeWithDot type="modern" size="sm" color={ACTION[r.action].color === 'blue' ? 'brand' : ACTION[r.action].color}>
                          {ACTION[r.action].label}
                        </BadgeWithDot>
                        {r.errors.map(m => <p key={m} className="mt-1 text-xs text-error-primary">{m}</p>)}
                        {r.changes?.length ? <p className="mt-1 text-xs text-tertiary">{r.changes.join('; ')}</p> : null}
                        {r.warnings.map(m => <p key={m} className="mt-1 text-xs text-warning-primary">{m}</p>)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand-600)]" checked={emailInvestors} onChange={e => setEmailInvestors(e.target.checked)} />
              <span>
                <span className="font-medium text-secondary">Email investors about their payouts</span>
                <span className="block text-tertiary">
                  {investorsToEmail
                    ? `${investorsToEmail} ${investorsToEmail === 1 ? 'investor gets' : 'investors get'} one email listing their new or changed payouts.`
                    : 'No investors to email for these rows.'}
                </span>
              </span>
            </label>

            <div className="flex flex-col-reverse gap-3 border-t border-secondary pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={reset} disabled={busy} className={secondaryBtn}>Choose another file</button>
              <button type="button" onClick={apply} disabled={busy || toSave === 0} className={primaryBtn}>
                {busy ? 'Saving…' : toSave === 0 ? 'Nothing to import' : `Import ${toSave} ${toSave === 1 ? 'payout' : 'payouts'}`}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
