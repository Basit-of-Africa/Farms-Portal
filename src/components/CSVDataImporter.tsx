import React, { useState, useEffect } from 'react';
import { UploadCloud, CheckCircle2, AlertTriangle, Download, FileText, Search } from 'lucide-react';
import { parseCsvRecords, INVESTOR_IMPORT_CSV_TEMPLATE } from '../utils/csvParser';
import { useImportReview } from './ImportReviewModal';
import { toast } from './ui/sonner';
import { useBranding, displayName, fileSlug } from '../lib/branding';

const ROLE_NAMES: Record<string, string> = { investor: 'Investor', farm_manager: 'Farm manager', admin: 'Admin' };

interface CSVDataImporterProps {
  token: string;
  onSuccess: () => void;
}

export default function CSVDataImporter({ token, onSuccess }: CSVDataImporterProps) {
  const { branding } = useBranding();
  const { reviewImport, reviewModal } = useImportReview(token);

  // Navigation tab State
  const [activeSubTab, setActiveSubTab] = useState<'import' | 'export'>('import');

  // ==================== IMPORT WIZARD STATE ====================
  const [file, setFile] = useState<File | null>(null);
  const [records, setRecords] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [results, setResults] = useState<any | null>(null);

  // ==================== EXPORT WIZARD STATE ====================
  const [exportPreviewData, setExportPreviewData] = useState<any[]>([]);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch system data for export preview
  const fetchExportData = async () => {
    try {
      setExportLoading(true);
      const res = await fetch('/api/export/data', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (!res.ok) throw new Error('Could not load the data to export.');
      const data = await res.json();
      setExportPreviewData(data);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Could not load the data to export.');
    } finally {
      setExportLoading(false);
    }
  };

  // Automatically fetch export preview when switching to the export tab
  useEffect(() => {
    if (activeSubTab === 'export') {
      fetchExportData();
    }
  }, [activeSubTab]);

  // Helper to convert array of objects to CSV formatted string safely
  const convertToCSV = (objArray: any[]) => {
    if (objArray.length === 0) return '';
    
    // Headers are consistent with the Import format
    const headers = [
      'username',
      'name',
      'email',
      'phone',
      'password',
      'farmEstate',
      'farmLocation',
      'farmState',
      'farmDescription',
      'farmDateEstablished',
      'plotNumber',
      'sizeHectares',
      'sizeUnit',
      'cropType',
      'investmentAmount'
    ];

    let str = headers.join(',') + '\r\n';

    for (let i = 0; i < objArray.length; i++) {
      let line = '';
      for (let j = 0; j < headers.length; j++) {
        if (line !== '') line += ',';
        
        const key = headers[j];
        let val = objArray[i][key];
        
        if (val === undefined || val === null) {
          val = '';
        } else {
          val = String(val).replace(/"/g, '""'); // escape double quotes
          // If value contains comma, quotes or newline, wrap in quotes
          if (val.search(/("|,|\n)/g) >= 0) {
            val = `"${val}"`;
          }
        }
        line += val;
      }
      str += line + '\r\n';
    }
    return str;
  };

  // Perform client-side filtering on preview data
  const getFilteredExportData = () => {
    let list = [...exportPreviewData];
    if (roleFilter !== 'ALL') {
      list = list.filter(item => String(item.role).toUpperCase() === roleFilter.toUpperCase());
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(item => 
        String(item.name).toLowerCase().includes(q) ||
        String(item.email).toLowerCase().includes(q) ||
        String(item.username).toLowerCase().includes(q) ||
        String(item.farmEstate).toLowerCase().includes(q)
      );
    }
    return list;
  };

  const handleExecuteExport = () => {
    const dataToExport = getFilteredExportData();
    if (dataToExport.length === 0) {
      toast.error('Nothing matches that search.');
      return;
    }

    const dateStr = new Date().toISOString().split('T')[0];
    const filename = `${fileSlug(branding)}_estates_export_${dateStr}`;

    if (exportFormat === 'json') {
      const jsonContent = JSON.stringify(dataToExport, null, 2);
      const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `${filename}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      const csvContent = convertToCSV(dataToExport);
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `${filename}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // Import functions
  const handleDownloadTemplate = () => {
    const csvContent = 
      INVESTOR_IMPORT_CSV_TEMPLATE;
      
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'investor-import-template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      parseCSV(selectedFile);
    }
  };

  const parseCSV = (selectedFile: File) => {
    setFile(selectedFile);
    setResults(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      if (!text) return;

      try {
        const { headers, records: parsed } = parseCsvRecords(text);
        if (headers.length === 0) {
          toast.error('CSV file is empty.');
          return;
        }
        setRecords(parsed);
      } catch (err: any) {
        console.error(err);
        toast.error('We couldn’t read that file. Save the sheet as CSV and try again.');
      }
    };
    reader.readAsText(selectedFile);
  };

  const handleSubmit = async () => {
    if (records.length === 0) {
      toast.error('The file has no rows to import.');
      return;
    }

    try {
      setUploading(true);
      setResults(null);

      const data = await reviewImport(records, { endpoint: '/api/import/data' });
      if (!data) return;

      setResults(data);
      if (data.successCount > 0) {
        setFile(null);
        setRecords([]);
        onSuccess();
      }
    } catch (err: any) {
      toast.error(err.message || 'An error occurred during CSV data import.');
    } finally {
      setUploading(false);
    }
  };

  const filteredExportData = getFilteredExportData();
  const naira = (v: any) => (v && !isNaN(parseFloat(v)) ? `₦${parseFloat(v).toLocaleString('en-NG')}` : '—');
  const tabClass = (on: boolean) =>
    `h-9 px-4 rounded-md text-sm font-semibold cursor-pointer transition ${on ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`;
  const secondaryButton = 'h-10 px-4 rounded-lg border border-input bg-card text-sm font-semibold text-foreground hover:bg-muted cursor-pointer inline-flex items-center gap-2 disabled:opacity-60';
  const primaryButton = 'h-10 px-4 rounded-lg bg-brand-solid text-white text-sm font-semibold hover:opacity-90 cursor-pointer inline-flex items-center gap-2 disabled:opacity-60';
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

  return (
    <div id="unified-data-console" className="flex flex-col gap-5">
      {reviewModal}
      <div role="tablist" aria-label="Import or export" className="inline-flex self-start rounded-lg bg-muted p-1">
        <button role="tab" aria-selected={activeSubTab === 'import'} onClick={() => setActiveSubTab('import')} className={tabClass(activeSubTab === 'import')}>
          Import
        </button>
        <button role="tab" aria-selected={activeSubTab === 'export'} onClick={() => setActiveSubTab('export')} className={tabClass(activeSubTab === 'export')}>
          Export
        </button>
      </div>

      {activeSubTab === 'import' && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <p className="text-sm text-muted-foreground max-w-xl">
              Add investors, estates and farms from a spreadsheet saved as CSV. Start from the template so the columns match. You can check every row before anything is saved.
            </p>
            <button onClick={handleDownloadTemplate} className={secondaryButton}>
              <Download className="h-4 w-4" aria-hidden="true" /> Download template
            </button>
          </div>

          {results && (
            <div role="status" className="rounded-lg border border-border bg-brand-primary p-4 flex flex-col gap-3">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 mt-0.5 text-success shrink-0" aria-hidden="true" />
                <p className="text-sm text-foreground">
                  Import finished: {plural(results.successCount || 0, 'account')} added, {plural(results.farmsCreatedCount || 0, 'estate')} and{' '}
                  {plural(results.plotsCreatedCount || 0, 'farm')} created
                  {results.failCount ? `, ${plural(results.failCount, 'row')} skipped` : ''}.
                </p>
              </div>
              {results.errors && results.errors.length > 0 && (
                <div>
                  <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" /> Rows that were skipped
                  </p>
                  <ul className="mt-1.5 max-h-40 overflow-y-auto text-sm text-foreground/90 space-y-1">
                    {results.errors.map((err: any, idx: number) => (
                      <li key={idx}>
                        Row {err.row}{err.username ? ` (${err.username})` : ''}: {err.error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div
            onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={e => {
              e.preventDefault();
              setIsDragging(false);
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile && droppedFile.name.toLowerCase().endsWith('.csv')) parseCSV(droppedFile);
              else toast.error('That isn’t a CSV file. In Excel or Google Sheets, save or download the sheet as CSV.');
            }}
            className={`rounded-lg border border-dashed p-6 flex flex-wrap items-center justify-between gap-4 transition ${isDragging ? 'border-brand bg-brand-primary' : 'border-input bg-card'}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="h-5 w-5 text-muted-foreground shrink-0" aria-hidden="true" />
              {file ? (
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{file.name}</p>
                  <p className="text-xs text-muted-foreground">{plural(records.length, 'row')} found</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Drop a CSV file here, or choose one.</p>
              )}
            </div>
            <label htmlFor="csv-file-importer-input" className={secondaryButton}>
              <UploadCloud className="h-4 w-4" aria-hidden="true" /> {file ? 'Choose another file' : 'Choose file'}
            </label>
            <input type="file" id="csv-file-importer-input" accept=".csv" className="sr-only" onChange={handleFileChange} />
          </div>

          {records.length > 0 && (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-border overflow-hidden">
                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="text-left font-semibold px-3 py-2.5">Investor</th>
                        <th scope="col" className="text-left font-semibold px-3 py-2.5">Estate</th>
                        <th scope="col" className="text-left font-semibold px-3 py-2.5">Farm</th>
                        <th scope="col" className="text-right font-semibold px-3 py-2.5">Invested</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border bg-card">
                      {records.map((rec, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-foreground">{rec.name || rec.username}</div>
                            <div className="text-xs text-muted-foreground">{rec.email}</div>
                          </td>
                          <td className="px-3 py-2.5">
                            {rec.farmEstate ? (
                              <>
                                <div className="text-foreground">{rec.farmEstate}</div>
                                {rec.farmLocation && <div className="text-xs text-muted-foreground">{[rec.farmLocation, rec.farmState].filter(Boolean).join(', ')}</div>}
                              </>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2.5">
                            {rec.plotNumber || rec.sizeHectares || rec.farmEstate ? (
                              <>
                                <div className="text-foreground">{rec.plotNumber || 'Number assigned on import'}</div>
                                <div className="text-xs text-muted-foreground">{[rec.sizeHectares && `${rec.sizeHectares} ${rec.sizeUnit || 'acre'}`, rec.cropType].filter(Boolean).join(' · ')}</div>
                              </>
                            ) : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{naira(rec.investmentAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button onClick={() => { setFile(null); setRecords([]); }} className={secondaryButton}>Clear</button>
                <button onClick={handleSubmit} disabled={uploading} className={primaryButton}>
                  {uploading ? 'Importing…' : `Review and import ${plural(records.length, 'row')}`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'export' && (
        <div className="flex flex-col gap-5">
          <p className="text-sm text-muted-foreground max-w-xl">
            Download accounts, estates and farms. A CSV file opens in Excel or Google Sheets and uses the same columns as the import template.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="export-role" className="text-sm font-medium text-foreground">Show</label>
              <select id="export-role" value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground">
                <option value="ALL">Everyone</option>
                <option value="INVESTOR">Investors</option>
                <option value="FARM_MANAGER">Farm managers</option>
                <option value="ADMIN">Admins</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5 flex-1 min-w-[220px]">
              <label htmlFor="export-search" className="text-sm font-medium text-foreground">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <input
                  id="export-search"
                  type="search"
                  placeholder="Name, email or estate"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm text-foreground"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="export-format" className="text-sm font-medium text-foreground">Format</label>
              <select id="export-format" value={exportFormat} onChange={e => setExportFormat(e.target.value as 'csv' | 'json')} className="h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground">
                <option value="csv">CSV (spreadsheet)</option>
                <option value="json">JSON</option>
              </select>
            </div>
            <button onClick={handleExecuteExport} disabled={exportLoading || filteredExportData.length === 0} className={primaryButton}>
              <Download className="h-4 w-4" aria-hidden="true" /> Download {plural(filteredExportData.length, 'row')}
            </button>
          </div>

          <div className="rounded-lg border border-border overflow-hidden">
            <div className="max-h-80 overflow-auto">
              {exportLoading ? (
                <p className="p-6 text-sm text-muted-foreground" role="status">Loading…</p>
              ) : filteredExportData.length === 0 ? (
                <p className="p-6 text-sm text-muted-foreground">Nothing matches that search.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="text-left font-semibold px-3 py-2.5">Name</th>
                      <th scope="col" className="text-left font-semibold px-3 py-2.5">Contact</th>
                      <th scope="col" className="text-left font-semibold px-3 py-2.5">Farm</th>
                      <th scope="col" className="text-right font-semibold px-3 py-2.5">Invested</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-card">
                    {filteredExportData.map((rec, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-foreground">{rec.name}</div>
                          <div className="text-xs text-muted-foreground">{ROLE_NAMES[String(rec.role || 'investor').toLowerCase()] || rec.role}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-foreground">{rec.email}</div>
                          <div className="text-xs text-muted-foreground">{rec.phone || '—'}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          {rec.farmEstate ? (
                            <>
                              <div className="text-foreground">{rec.farmEstate}{rec.plotNumber ? ` · ${rec.plotNumber}` : ''}</div>
                              <div className="text-xs text-muted-foreground">{[rec.sizeHectares && `${rec.sizeHectares} ${rec.sizeUnit || 'acre'}`, rec.cropType].filter(Boolean).join(' · ')}</div>
                            </>
                          ) : <span className="text-muted-foreground">No farm</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{naira(rec.investmentAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
