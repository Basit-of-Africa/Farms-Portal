/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AlertTriangle, Download01, File06, Upload01 } from '@untitledui/icons';
import PayoutImportDialog from './PayoutImportDialog';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from './ui/data-table';
import { formatNaira } from '../lib/utils';
import { User } from '../types';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from './ui/sonner';
import { PageTitle } from './ui/summary';
import { BadgeWithDot } from '@/components/base/badges/badges';
import {
  Card,
  EmptyNote,
  MetricCard,
  PeriodPayoutsChart,
  PeriodReturnChart,
  Segmented,
  SplitBar,
  compactNaira,
  percent,
  type Change,
  type PeriodPoint
} from './dashboard/kit';
import { useBranding, displayName, fileSlug } from '../lib/branding';
import { brandRgb } from '../lib/brandTheme';

const periodOrder: Record<string, number> = {
  'Q1': 1, 'Q2': 2, 'Q3': 3, 'Q4': 4,
  'JANUARY': 1, 'FEBRUARY': 2, 'MARCH': 3, 'APRIL': 4, 'MAY': 5, 'JUNE': 6,
  'JULY': 7, 'AUGUST': 8, 'SEPTEMBER': 9, 'OCTOBER': 10, 'NOVEMBER': 11, 'DECEMBER': 12,
  'JAN': 1, 'FEB': 2, 'MAR': 3, 'APR': 4, 'JUN': 6, 'JUL': 7, 'AUG': 8, 'SEP': 9, 'OCT': 10, 'NOV': 11, 'DEC': 12
};

const STATUS: Record<string, { label: string; color: 'success' | 'warning' | 'error' }> = {
  paid: { label: 'Paid', color: 'success' },
  pending: { label: 'Pending', color: 'warning' },
  partial: { label: 'Part paid', color: 'warning' },
  overdue: { label: 'Overdue', color: 'error' }
};

const change = (current: number, previous: number): Change => ({
  current,
  previous,
  percent: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null
});

const shortDateYear = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

const secondaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer';
const primaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer';

interface FinancialsViewProps {
  user: User;
  token: string;
  refreshSignal: number;
}

export default function FinancialsView({ user, token, refreshSignal }: FinancialsViewProps) {
  const { branding } = useBranding();
  const [financials, setFinancials] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartView, setChartView] = useState<'amount' | 'return'>('amount');
  const [importOpen, setImportOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'overdue'>('all');
  const isAdmin = user.role === 'admin';

  const fetchFinancials = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/financials/my', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'You do not have access to payout records.');
      }
      const data = await res.json();
      setFinancials(data);
    } catch (e: any) {
      setError(e.message || 'Error occurred loading financials');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFinancials();
  }, [token, refreshSignal]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 min-h-[400px]" role="status" aria-label="Loading payouts">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-brand border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <div role="alert" className="flex gap-3">
          <AlertTriangle className="size-5 shrink-0 text-fg-error-primary" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-primary">We could not load payouts</h2>
            <p className="mt-1 text-sm text-tertiary">{error}</p>
            <button onClick={fetchFinancials} className={`${secondaryBtn} mt-3`}>Try again</button>
          </div>
        </div>
      </Card>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  // "Paid to date" totals imported from a spreadsheet carry the import date,
  // so they count in totals but not in any one period or average.
  const isLumpSum = (f: any) => ['to date', 'paid before the portal'].includes(String(f.period || '').toLowerCase());
  // An unpaid payout whose date has passed is overdue, even if it was saved as pending
  const statusOf = (f: any): string =>
    f.status === 'paid' ? 'paid' : f.status === 'overdue' || (f.payoutDate && f.payoutDate < today) ? 'overdue' : f.status === 'partial' ? 'partial' : 'pending';
  const amountOf = (f: any) => Number(f.payoutAmount) || 0;
  const sum = (list: any[]) => list.reduce((s, f) => s + amountOf(f), 0);

  const paidList = financials.filter(f => statusOf(f) === 'paid');
  const overdueList = financials.filter(f => statusOf(f) === 'overdue');
  const upcomingList = financials.filter(f => statusOf(f) === 'pending' || statusOf(f) === 'partial');
  const totalPaid = sum(paidList);
  const totalOverdue = sum(overdueList);
  const totalPending = sum(upcomingList) + totalOverdue; // everything not yet paid
  const roiRecords = financials.filter(f => !isLumpSum(f) && Number(f.roiPercentage) > 0);
  const avgRoi = roiRecords.length ? roiRecords.reduce((s, f) => s + Number(f.roiPercentage), 0) / roiRecords.length : 0;

  // Paid in the last 90 days against the 90 days before
  const dayMs = 86400000;
  const now = Date.now();
  const paidBetween = (from: number, to: number) =>
    sum(paidList.filter(f => !isLumpSum(f)).filter(f => { const t = new Date(f.payoutDate).getTime(); return t > from && t <= to; }));
  const paidTrend = change(paidBetween(now - 90 * dayMs, now), paidBetween(now - 180 * dayMs, now - 90 * dayMs));

  // One point per period, oldest first
  const periodMap = new Map<string, PeriodPoint & { sortKey: number; roiSum: number; roiCount: number }>();
  for (const f of financials) {
    if (isLumpSum(f)) continue;
    const year = parseInt(f.year) || 0;
    const period = String(f.period).toUpperCase();
    const key = `${year}-${period}`;
    const point = periodMap.get(key) || { label: `${f.period} ${f.year}`, paid: 0, scheduled: 0, roi: null, sortKey: year * 100 + (periodOrder[period] || 0), roiSum: 0, roiCount: 0 };
    if (statusOf(f) === 'paid') point.paid += amountOf(f);
    else point.scheduled += amountOf(f);
    if (Number(f.roiPercentage) > 0) { point.roiSum += Number(f.roiPercentage); point.roiCount += 1; }
    periodMap.set(key, point);
  }
  const periods: PeriodPoint[] = Array.from(periodMap.values())
    .sort((x, y) => x.sortKey - y.sortKey)
    .map(p => ({ label: p.label, paid: p.paid, scheduled: p.scheduled, roi: p.roiCount ? Math.round((p.roiSum / p.roiCount) * 10) / 10 : null }));
  const lumpSumTotal = sum(financials.filter(f => isLumpSum(f) && statusOf(f) === 'paid'));

  // Still to pay, grouped by due date (overdue first)
  type DueGroup = { date: string; amount: number; count: number; overdue: boolean; names: Set<string> };
  const dueMap = new Map<string, DueGroup>();
  for (const f of [...overdueList, ...upcomingList]) {
    const key = f.payoutDate || 'none';
    const g = dueMap.get(key) || { date: f.payoutDate, amount: 0, count: 0, overdue: false, names: new Set<string>() };
    g.amount += amountOf(f);
    g.count += 1;
    g.overdue = g.overdue || statusOf(f) === 'overdue';
    g.names.add(isAdmin ? f.investorName || '' : f.farmName || '');
    dueMap.set(key, g);
  }
  const dueGroups = [...dueMap.values()].sort((x, y) => (x.date || '9999').localeCompare(y.date || '9999'));
  const nextDue = dueGroups.find(g => !g.overdue);

  // Paid by estate
  const estateMap = new Map<string, { id: string; label: string; value: number; count: number }>();
  for (const f of paidList) {
    const name = f.farmName || 'No estate';
    const e = estateMap.get(name) || { id: name, label: name, value: 0, count: 0 };
    e.value += amountOf(f);
    e.count += 1;
    estateMap.set(name, e);
  }
  const byEstate = [...estateMap.values()].map(e => ({ ...e, detail: `${e.count} ${e.count === 1 ? 'payout' : 'payouts'}` }));

  const statusCounts: Record<string, number> = { all: financials.length, paid: paidList.length, pending: upcomingList.length, overdue: overdueList.length };
  // Newest first; column headers can still re-sort
  const tableRows = (statusFilter === 'all' ? financials : financials.filter(f => (statusFilter === 'pending' ? ['pending', 'partial'].includes(statusOf(f)) : statusOf(f) === statusFilter)))
    .slice()
    .sort((x, y) => String(y.payoutDate || '').localeCompare(String(x.payoutDate || '')));

  const handleExportToCSV = () => {
    if (financials.length === 0) return;

    // Helper to escape values for CSV formulation
    const escapeCSV = (val: any) => {
      if (val === null || val === undefined) return '';
      const str = String(val).replace(/"/g, '""');
      return str.includes(',') || str.includes('\n') || str.includes('"') ? `"${str}"` : str;
    };

    const headers = [
      'Period',
      ...(user.role === 'admin' ? ['Investor'] : []),
      'Plot',
      'Crop',
      'Payout (NGN)',
      'Return (%)',
      'Payout date',
      'Status',
      'Notes'
    ];

    const rows = financials.map(fin => [
      `${fin.period} ${fin.year}`,
      ...(user.role === 'admin' ? [fin.investorName || ''] : []),
      fin.plotNumber || '',
      fin.cropType || '',
      fin.payoutAmount || 0,
      fin.roiPercentage || 0,
      fin.payoutDate || '',
      fin.status || '',
      fin.notes || ''
    ]);

    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...rows.map(row => row.map(escapeCSV).join(','))
    ].join('\n');

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${fileSlug(branding)}_investment_payouts_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportToPDF = () => {
    if (financials.length === 0) return;

    try {
      const doc = new jsPDF();
      const brandDark = brandRgb(branding.brandColor, 'dark');

      // Set document properties
      doc.setProperties({
        title: `${displayName(branding)} - Payout Statement`,
        subject: 'Payout statement',
        author: displayName(branding),
      });

      // 1. Header decoration banner
      doc.setFillColor(...brandDark); // The brand's dark shade
      doc.rect(0, 0, 210, 35, 'F');

      // 2. Header text
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text(displayName(branding).toUpperCase(), 14, 18);
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(173, 223, 173); // Muted green-ish text
      doc.text('INVESTOR PORTAL • PAYOUT STATEMENT', 14, 25);

      // 3. Document Details & Stats
      doc.setTextColor(40, 40, 40);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('STATEMENT', 14, 48);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(80, 80, 80);
      doc.text(user.role === 'admin' ? 'All investors' : `Investor: ${user.name}`, 14, 55);
      doc.text(`Date of Issue: ${new Date().toLocaleDateString('en-GB')}`, 14, 61);
      doc.text('Figures as recorded in the investor portal on the date of issue.', 14, 67);

      // Investment totals Summary block
      doc.setFillColor(248, 248, 244); // Soft warm white/beige
      doc.rect(120, 42, 76, 28, 'F');
      doc.setDrawColor(212, 160, 23); // Accent gold border (#D4A017)
      doc.rect(120, 42, 76, 28, 'S');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...brandDark);
      doc.text('SUMMARY', 125, 48);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text(`Paid to date: NGN ${totalPaid.toLocaleString()}`, 125, 54);
      doc.text(`Still to pay: NGN ${totalPending.toLocaleString()}`, 125, 59);
      doc.text(`Average return: ${avgRoi.toFixed(1)}%`, 125, 64);

      // 4. Line divider
      doc.setDrawColor(230, 230, 230);
      doc.line(14, 76, 196, 76);

      // 5. Table Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...brandDark);
      doc.text('PAYOUTS', 14, 84);

      // 6. Build autoTable
      const tableHeaders = [
        'Period',
        ...(user.role === 'admin' ? ['Investor'] : []),
        'Plot',
        'Crop',
        'Payout',
        'Return %',
        'Payout date',
        'Status'
      ];

      const tableRows = financials.map(fin => [
        `${fin.period} ${fin.year}`,
        ...(user.role === 'admin' ? [fin.investorName || ''] : []),
        fin.plotNumber || '',
        fin.cropType || '',
        `NGN ${Number(fin.payoutAmount || 0).toLocaleString()}`,
        `${fin.roiPercentage}%`,
        fin.payoutDate || '',
        String(fin.status).toUpperCase()
      ]);

      autoTable(doc, {
        startY: 90,
        head: [tableHeaders],
        body: tableRows,
        theme: 'grid',
        headStyles: {
          fillColor: brandDark, // The brand's dark shade
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
          halign: 'center'
        },
        bodyStyles: {
          fontSize: 8,
          textColor: [50, 50, 50]
        },
        columnStyles: {
          0: { halign: 'left', fontStyle: 'bold' },
          1: user.role === 'admin' ? { halign: 'left' } : { halign: 'center' },
          2: user.role === 'admin' ? { halign: 'center' } : { halign: 'left' },
          3: { halign: 'left' },
          4: { halign: 'right' },
          5: { halign: 'center' },
          6: { halign: 'center' },
          7: { halign: 'center' }
        },
        alternateRowStyles: {
          fillColor: [250, 250, 248]
        },
        margin: { left: 14, right: 14 },
        didDrawPage: (data) => {
          // Footer
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(150, 150, 150);
          doc.text(
            `Page ${data.pageNumber} • ${displayName(branding)} payout statement`,
            14,
            doc.internal.pageSize.height - 10
          );
        }
      });

      // Save PDF
      doc.save(`${fileSlug(branding)}_payout_statement_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      console.error('Failed to export PDF:', err);
      toast.error('An error occurred during PDF generation. Please try again.');
    }
  };

  const columns: ColumnDef<any>[] = [
    {
      id: 'period',
      header: 'Period',
      accessorFn: f => (parseInt(f.year) || 0) * 100 + (periodOrder[String(f.period).toUpperCase()] || 0),
      cell: ({ row }) => <span className="font-medium text-primary whitespace-nowrap">{isLumpSum(row.original) ? 'Paid before the portal' : `${row.original.period} ${row.original.year}`}</span>
    },
    ...(isAdmin ? [{ accessorKey: 'investorName', header: 'Investor', cell: ({ getValue }: any) => <span className="whitespace-nowrap text-primary">{getValue()}</span> } as ColumnDef<any>] : []),
    {
      id: 'farm',
      header: 'Farm',
      accessorFn: f => `${f.farmName || ''} ${f.plotNumber || ''}`,
      cell: ({ row }) => (
        <span className="block whitespace-nowrap">
          <span className="block text-primary">{row.original.farmName || '—'}</span>
          <span className="block text-xs text-tertiary">{[row.original.plotNumber, row.original.cropType].filter(Boolean).join(' · ')}</span>
        </span>
      )
    },
    { accessorKey: 'payoutAmount', header: () => <span className="block text-right">Amount</span>, cell: ({ getValue }) => <span className="block text-right font-medium text-primary tabular-nums whitespace-nowrap">{formatNaira(getValue() as number)}</span> },
    { accessorKey: 'roiPercentage', header: () => <span className="block text-right">Return</span>, cell: ({ getValue }) => <span className="block text-right tabular-nums">{Number(getValue()) ? `${getValue()}%` : '—'}</span> },
    { accessorKey: 'payoutDate', header: 'Date', cell: ({ getValue }) => <span className="whitespace-nowrap">{getValue() ? shortDateYear(getValue() as string) : '—'}</span> },
    {
      id: 'status',
      header: 'Status',
      accessorFn: f => statusOf(f),
      cell: ({ getValue }) => {
        const st = STATUS[getValue() as string] || STATUS.pending;
        return <BadgeWithDot type="modern" size="sm" color={st.color}>{st.label}</BadgeWithDot>;
      }
    },
    { accessorKey: 'notes', header: 'Note', enableSorting: false, cell: ({ getValue }) => <span className="block max-w-[240px] whitespace-normal text-tertiary">{(getValue() as string) || '—'}</span> }
  ];

  return (
    <div id="financials-stage" className="flex flex-col gap-6">
      {isAdmin && <PayoutImportDialog open={importOpen} onOpenChange={setImportOpen} token={token} onImported={fetchFinancials} />}
      <PageTitle
        title="Payouts"
        subtitle={isAdmin ? 'Returns paid and due to investors.' : 'The returns paid and due to you.'}
        actions={(isAdmin || financials.length > 0) && (
          <>
            {isAdmin && (
              <button onClick={() => setImportOpen(true)} className={secondaryBtn}>
                <Upload01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Import payouts
              </button>
            )}
            {financials.length > 0 && <>
            <button onClick={handleExportToCSV} className={secondaryBtn}>
              <Download01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Download CSV
            </button>
            <button onClick={handleExportToPDF} className={primaryBtn}>
              <File06 className="size-5" aria-hidden="true" /> PDF statement
            </button>
            </>}
          </>
        )}
      />

      <section aria-label="Payout summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <MetricCard
          label="Paid to date"
          value={compactNaira(totalPaid)}
          trend={paidTrend}
          trendLabel="vs previous 90 days"
          footnote={`${paidList.length} ${paidList.length === 1 ? 'payout' : 'payouts'}`}
        />
        <MetricCard
          label="Still to pay"
          value={compactNaira(totalPending)}
          tone={totalPending > 0 ? 'warning' : undefined}
          footnote={nextDue ? `Next on ${shortDateYear(nextDue.date)}` : totalPending > 0 ? 'All of it is overdue' : 'Nothing scheduled'}
        />
        <MetricCard
          label="Overdue"
          value={compactNaira(totalOverdue)}
          tone={totalOverdue > 0 ? 'error' : undefined}
          footnote={overdueList.length ? `${overdueList.length} ${overdueList.length === 1 ? 'payout' : 'payouts'} past the due date` : 'Nothing overdue'}
        />
        <MetricCard
          label="Average return"
          value={avgRoi ? percent(avgRoi / 100) : '—'}
          footnote={periods.length ? `Per payout, across ${periods.length} ${periods.length === 1 ? 'period' : 'periods'}` : undefined}
        />
      </section>

      {financials.length > 0 && (
        <div id="financials-charts" className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
          <Card
            className="xl:col-span-2"
            title={chartView === 'amount' ? 'Payouts by period' : 'Average return by period'}
            subtitle={chartView === 'amount'
              ? (lumpSumTotal > 0 ? `Excludes ${compactNaira(lumpSumTotal)} paid before the portal` : 'Paid and still to pay in each period')
              : 'Return on the amount invested, averaged over the payouts in each period'}
            action={
              <Segmented<'amount' | 'return'>
                label="Chart"
                value={chartView}
                onChange={setChartView}
                options={[{ value: 'amount', label: 'Amount' }, { value: 'return', label: 'Return' }]}
              />
            }
          >
            {periods.length === 0 ? (
              <EmptyNote>No payouts by period yet.</EmptyNote>
            ) : chartView === 'amount' ? (
              <PeriodPayoutsChart data={periods} />
            ) : (
              <PeriodReturnChart data={periods} />
            )}
          </Card>

          <div className="flex min-w-0 flex-col gap-6">
            <Card title="Still to pay" subtitle={dueGroups.length ? `${compactNaira(totalPending)} on ${dueGroups.length} ${dueGroups.length === 1 ? 'date' : 'dates'}` : undefined} bodyClassName="p-0 md:p-0">
              {dueGroups.length === 0 ? (
                <EmptyNote>Nothing left to pay.</EmptyNote>
              ) : (
                <ul className="divide-y divide-secondary">
                  {dueGroups.slice(0, 5).map(g => {
                    const names = [...g.names].filter(Boolean);
                    return (
                      <li key={g.date || 'none'} className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-6">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-primary">{g.date ? shortDateYear(g.date) : 'No date set'}</p>
                          <p className="truncate text-sm text-tertiary">
                            {g.count} {g.count === 1 ? 'payout' : 'payouts'}
                            {names.length ? ` · ${names.slice(0, 2).join(', ')}${names.length > 2 ? ` +${names.length - 2}` : ''}` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-semibold text-primary tabular-nums">{formatNaira(g.amount)}</span>
                          <BadgeWithDot type="modern" size="sm" color={g.overdue ? 'error' : 'warning'}>{g.overdue ? 'Overdue' : 'Pending'}</BadgeWithDot>
                        </div>
                      </li>
                    );
                  })}
                  {dueGroups.length > 5 && (
                    <li className="px-4 py-3 text-sm text-tertiary md:px-6">And {dueGroups.length - 5} more {dueGroups.length - 5 === 1 ? 'date' : 'dates'} in the table below.</li>
                  )}
                </ul>
              )}
            </Card>

            {byEstate.length > 0 && (
              <Card title="Paid by estate" subtitle={`${compactNaira(totalPaid)} in total`}>
                <SplitBar items={byEstate} />
              </Card>
            )}
          </div>
        </div>
      )}

      <section aria-labelledby="payout-table-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="payout-table-heading" className="text-lg font-semibold text-primary">All payouts</h2>
            <p className="text-sm text-tertiary">{tableRows.length} of {financials.length} shown</p>
          </div>
          <Segmented<'all' | 'paid' | 'pending' | 'overdue'>
            label="Filter by status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={(['all', 'paid', 'pending', 'overdue'] as const).map(v => ({
              value: v,
              label: <>{v === 'all' ? 'All' : STATUS[v].label}<span className="text-xs font-medium text-tertiary tabular-nums">{statusCounts[v]}</span></>
            }))}
          />
        </div>
        <DataTable columns={columns} data={tableRows} searchPlaceholder={isAdmin ? 'Search by investor, farm or period…' : 'Search by farm or period…'} emptyMessage={statusFilter === 'all' ? 'No payouts have been recorded yet.' : `No ${STATUS[statusFilter].label.toLowerCase()} payouts.`} />
      </section>
    </div>
  );
}
