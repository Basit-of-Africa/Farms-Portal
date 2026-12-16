/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Eye, EyeOff, ChevronDown } from 'lucide-react';
import { User, Farm } from '../types';
import CSVDataImporter from './CSVDataImporter';
import { toast } from './ui/sonner';
import { PageTitle, shortDate, todayLabel } from './ui/summary';
import { AlertCircle, AlertTriangle, CheckCircle, Plus, Upload01 } from '@untitledui/icons';
import { BadgeWithDot } from '@/components/base/badges/badges';
import { FeaturedIcon } from '@/components/foundations/featured-icon/featured-icon';
import { Card, CardPagination, EmptyNote, MetricCard, PayoutsChart, SplitBar, TotalChart, compactNaira, percent, type MonthPoint } from './dashboard/kit';

const ESTATES_PER_PAGE = 5;
const secondaryBtn = 'inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover hover:text-secondary_hover cursor-pointer';
import { formatNaira, plotLabel } from '../lib/utils';
import { OPEN_FARM_UPDATE_EVENT } from './FarmUpdateDialog';
import { Field, FormActions, SavedNotice, controlClass, textareaClass } from './ui/fields';

/** "A-01 · Cassava · Adaeze Okafor" for a farm (plot) picker */
function plotOptionLabel(p: any): string {
  const number = plotLabel(p.plotNumber) === '—' ? 'Unnumbered farm' : p.plotNumber;
  return [number, p.cropType].filter(Boolean).join(' · ');
}

type FormTab = 'payout' | 'document' | 'user' | 'plot' | 'assign' | 'farms' | 'wizard';

const TOOL_TITLES: Record<FormTab, string> = {
  wizard: 'Import from a spreadsheet',
  payout: 'Record a payout',
  document: 'Upload a document',
  user: 'Add an account',
  plot: 'Give an investor a farm',
  assign: 'Assign a farm manager',
  farms: 'Add or edit an estate'
};

const NEW_MENU: { label: string; tab?: FormTab; farmUpdate?: boolean }[] = [
  { label: 'Investor or staff account', tab: 'user' },
  { label: 'Farm for an investor', tab: 'plot' },
  { label: 'Payout', tab: 'payout' },
  { label: 'Document', tab: 'document' },
  { label: 'Farm update', farmUpdate: true },
  { label: 'Manager assignment', tab: 'assign' },
  { label: 'Estate', tab: 'farms' }
];

interface AdminDashboardProps {
  user: User;
  token: string;
  onNavigate?: (tab: string) => void;
  onSelectFarm: (farmId: string) => void;
  onSelectInvestor?: (investorId: string) => void;
  triggerRefreshSignal: () => void;
  refreshSignal: number;
}

export default function AdminDashboard({ user, token, onNavigate, onSelectFarm, onSelectInvestor, triggerRefreshSignal, refreshSignal }: AdminDashboardProps) {

  // Stats
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Lists
  const [farms, setFarms] = useState<Farm[]>([]);
  const [estatePage, setEstatePage] = useState(1);
  const [systemUsers, setSystemUsers] = useState<User[]>([]);
  const [systemPlots, setSystemPlots] = useState<any[]>([]);

  // Form states
  // The open tool form, if any. Tools open from the "Import spreadsheet" and "New" buttons.
  const [activeFormTab, setActiveFormTab] = useState<FormTab | null>(null);
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);
  const newMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isNewMenuOpen) return;
    const close = (e: MouseEvent) => {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) setIsNewMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsNewMenuOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [isNewMenuOpen]);

  const openTool = (tab: FormTab) => {
    setActiveFormTab(tab);
    setIsNewMenuOpen(false);
    setTimeout(() => document.getElementById('admin-actions-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  // Backups and Maintenance Settings state

  // Administrative Control & Feature custom-styling states
  const [sysSettings, setSysSettings] = useState<any>(null);

  // 6. Manage Farm Estates (Add/Edit)
  const [selectedFarmToEdit, setSelectedFarmToEdit] = useState<string>('new'); // 'new' or specific farm.id
  const [farmName, setFarmName] = useState('');
  const [farmLocation, setFarmLocation] = useState('');
  const [farmState, setFarmState] = useState('');
  const [farmCoverImage, setFarmCoverImage] = useState('');
  const [farmDescription, setFarmDescription] = useState('');
  const [farmDateEstablished, setFarmDateEstablished] = useState('');
  const [farmIsActive, setFarmIsActive] = useState(true);
  const [farmSuccessMessage, setFarmSuccessMessage] = useState<string | null>(null);

  // 1. Create User
  const [newUsername, setNewUsername] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState('investor');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [userSuccessMessage, setUserSuccessMessage] = useState<string | null>(null);

  // 1b. Bulk CSV Import States

  // 1c. Unified Import/Export Wizard States

  // 2. Allocate Plot
  const [allocFarmId, setAllocFarmId] = useState('');
  const [allocPlotNumber, setAllocPlotNumber] = useState('');
  const [allocSize, setAllocSize] = useState('');
  const [allocSizeUnit, setAllocSizeUnit] = useState<'acre' | 'plot'>('acre');
  const [allocCrop, setAllocCrop] = useState('Oil Palm (Tenera Hybrid)');
  const [allocInvestorId, setAllocInvestorId] = useState('');
  const [allocAmount, setAllocAmount] = useState('');
  const [plotSuccessMessage, setPlotSuccessMessage] = useState<string | null>(null);

  // 3. Assign Manager
  const [assignFarmId, setAssignFarmId] = useState('');
  const [assignManagerId, setAssignManagerId] = useState('');
  const [assignSuccessMessage, setAssignSuccessMessage] = useState<string | null>(null);

  // 4. Upload Financial Record
  const [finPlotId, setFinPlotId] = useState('');
  const [finPeriod, setFinPeriod] = useState('Q1');
  const [finYear, setFinYear] = useState('2026');
  const [finRoi, setFinRoi] = useState('');
  const [finAmount, setFinAmount] = useState('');
  const [finDate, setFinDate] = useState('');
  const [finNotes, setFinNotes] = useState('');
  const [finStatus, setFinStatus] = useState('pending');
  const [finSuccessMessage, setFinSuccessMessage] = useState<string | null>(null);

  // 5. Upload document
  const [docFarmId, setDocFarmId] = useState('');
  const [docPlotId, setDocPlotId] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('contract');
  const [docVisibility, setDocVisibility] = useState('farm');
  const [docDescription, setDocDescription] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docSuccessMessage, setDocSuccessMessage] = useState<string | null>(null);

  const fetchStatsAndLists = async () => {
    try {
      setLoading(true);
      setError(null);

      // Stats
      const statsRes = await fetch('/api/admin/system-stats', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!statsRes.ok) {
        const body = await statsRes.json().catch(() => ({}));
        if (statsRes.status === 401) throw new Error('Your session has expired. Please sign in again.');
        throw new Error(`${body.error || 'The server could not load the dashboard'} (error ${statsRes.status}). Refresh the page to try again.`);
      }
      const statsData = await statsRes.json();
      setStats(statsData);

      // Farms
      const farmsRes = await fetch('/api/farms', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const farmsData = await farmsRes.json();
      setFarms(farmsData);
      if (farmsData.length > 0) {
        setAllocFarmId(farmsData[0].id);
        setAssignFarmId(farmsData[0].id);
        setDocFarmId(farmsData[0].id);
      }

      // Users
      const usersRes = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const usersData = await usersRes.json();
      setSystemUsers(usersData);
      
      const managers = usersData.filter((u: any) => u.role === 'farm_manager');
      if (managers.length > 0) setAssignManagerId(managers[0].id);

      const investors = usersData.filter((u: any) => u.role === 'investor');
      if (investors.length > 0) setAllocInvestorId(investors[0].id);

      // Every farm (plot) in every estate, for the payout and document forms
      const allPlots: any[] = statsData.plots || [];
      setSystemPlots(allPlots);
      if (allPlots.length > 0) setFinPlotId(id => id || allPlots[0].id);
      if (farmsData.length > 0) {
        const firstEstatePlot = allPlots.find(p => p.farmId === farmsData[0].id);
        setDocPlotId(firstEstatePlot?.id || '');
      }

    } catch (err: any) {
      setError(err.message || 'Stats retrieval error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatsAndLists();
  }, [token, refreshSignal]);

  const fetchSysSettings = async () => {
    try {
      const res = await fetch('/api/admin/settings', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Could not load system settings');
      const data = await res.json();
      setSysSettings(data);
    } catch {
      // Falls back to the default crop list
    }
  };

  // The crop list for new farms comes from the portal settings
  useEffect(() => {
    if (activeFormTab === 'plot' && !sysSettings) fetchSysSettings();
  }, [activeFormTab]);

  useEffect(() => {
    if (sysSettings?.allowedCrops && sysSettings.allowedCrops.length > 0) {
      setAllocCrop(sysSettings.allowedCrops[0]);
    }
  }, [sysSettings]);

  // Handle farm change in doc upload or plot allocations to fetch appropriate plot numbers
  const handleDocFarmChange = (fId: string) => {
    setDocFarmId(fId);
    setDocPlotId(systemPlots.find(p => p.farmId === fId)?.id || '');
  };

  // Submit User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserSuccessMessage(null);
    try {
      const res = await fetch('/api/users/create', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          username: newUsername,
          name: newName,
          email: newEmail,
          phone: newPhone,
          role: newRole,
          password: newPassword
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'User setup error');

      setUserSuccessMessage(data.emailSent
        ? `Account created for ${data.name}. Temporary password: ${data.temporaryPassword}. It was also emailed to them, and they must change it when they first sign in.`
        : `Account created for ${data.name}. Temporary password: ${data.temporaryPassword}. The email to them could not be sent (see Messages → Sent emails), so give them this password yourself. They must change it when they first sign in.`);
      setNewUsername('');
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      triggerRefreshSignal();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // Handle CSV file processing and parsing
  // Submit Plot
  const handleAllocatePlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlotSuccessMessage(null);
    try {
      const res = await fetch('/api/admin/plots/create', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          farmId: allocFarmId,
          plotNumber: allocPlotNumber,
          sizeHectares: allocSize,
          sizeUnit: allocSizeUnit,
          cropType: allocCrop,
          InvestorId: allocInvestorId,
          investmentAmount: allocAmount
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Plot allotment error');

      setPlotSuccessMessage(allocInvestorId ? `Farm ${allocPlotNumber} added and given to the investor.` : `Farm ${allocPlotNumber} added. It has no owner yet.`);
      setAllocPlotNumber('');
      setAllocSize('');
      setAllocAmount('');
      triggerRefreshSignal();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // Assign Manager
  const handleAssignManager = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignSuccessMessage(null);
    try {
      const res = await fetch('/api/admin/assignments/create', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          managerId: assignManagerId,
          farmId: assignFarmId
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Assignment error');

      setAssignSuccessMessage('Manager assigned. They can now post updates for this estate.');
      triggerRefreshSignal();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // Submit Financials
  const handleCreateFinancials = async (e: React.FormEvent) => {
    e.preventDefault();
    setFinSuccessMessage(null);
    try {
      const res = await fetch('/api/financials/upload', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          plotId: finPlotId,
          period: finPeriod,
          year: finYear,
          roiPercentage: finRoi,
          payoutAmount: finAmount,
          payoutDate: finDate,
          notes: finNotes,
          status: finStatus
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The payout could not be saved. Please try again.');

      setFinSuccessMessage(`Payout for ${finPeriod} ${finYear} saved. The investor has been emailed.`);
      setFinRoi('');
      setFinAmount('');
      setFinNotes('');
      triggerRefreshSignal();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  // Document Upload Submit Form
  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setDocSuccessMessage(null);
    if (!docFile) {
      toast.error('Choose a file to upload.');
      return;
    }

    try {
      const formData = new FormData();
      formData.append('file', docFile);
      formData.append('title', docTitle);
      formData.append('category', docCategory);
      formData.append('visibility', docVisibility);
      formData.append('description', docDescription);
      if (docVisibility === 'plot') {
        formData.append('plotId', docPlotId);
      }

      const res = await fetch(`/api/documents/farm/${docFarmId}/upload`, {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Server file upload error');

      setDocSuccessMessage(`"${data.title}" uploaded.`);
      setDocTitle('');
      setDocDescription('');
      setDocFile(null);
      triggerRefreshSignal();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const parseAndSetCoverPhoto = (file: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("That image is too large. Choose one under 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setFarmCoverImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle select farm to edit changes or load initial values
  const handleSelectFarmToEditChange = (farmId: string) => {
    setSelectedFarmToEdit(farmId);
    setFarmSuccessMessage(null);
    if (farmId === 'new') {
      setFarmName('');
      setFarmLocation('');
      setFarmState('');
      setFarmCoverImage('');
      setFarmDescription('');
      setFarmDateEstablished(new Date().toISOString().split('T')[0]);
      setFarmIsActive(true);
    } else {
      const farm = farms.find(f => f.id === farmId);
      if (farm) {
        setFarmName(farm.name);
        setFarmLocation(farm.location);
        setFarmState(farm.state);
        setFarmCoverImage(farm.coverImage || '');
        setFarmDescription(farm.description || '');
        setFarmDateEstablished(farm.dateEstablished || '');
        setFarmIsActive(farm.isActive);
      }
    }
  };

  // Submit Farm addition or edit
  const handleSaveFarmEstate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFarmSuccessMessage(null);

    try {
      const isNew = selectedFarmToEdit === 'new';
      const endpoint = isNew ? '/api/admin/farms/create' : `/api/admin/farms/${selectedFarmToEdit}/update`;
      
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          name: farmName,
          location: farmLocation,
          state: farmState,
          coverImage: farmCoverImage,
          description: farmDescription,
          dateEstablished: farmDateEstablished,
          isActive: farmIsActive
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save estate details');

      if (isNew) {
        setFarmSuccessMessage(`${data.name} added.`);
        // Reset state
        setFarmName('');
        setFarmLocation('');
        setFarmState('');
        setFarmCoverImage('');
        setFarmDescription('');
        setFarmDateEstablished('');
      } else {
        setFarmSuccessMessage(`${data.name} saved.`);
      }

      triggerRefreshSignal();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleQuickEditFarm = (farm: Farm, e: React.MouseEvent) => {
    e.stopPropagation(); // prevent clicking cards to also explore
    openTool('farms');
    setSelectedFarmToEdit(farm.id);
    setFarmName(farm.name);
    setFarmLocation(farm.location);
    setFarmState(farm.state);
    setFarmCoverImage(farm.coverImage || '');
    setFarmDescription(farm.description || '');
    setFarmDateEstablished(farm.dateEstablished || '');
    setFarmIsActive(farm.isActive);
    setFarmSuccessMessage(null);
  };


  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-(--brand-dark) border-t-transparent" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="p-6 bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500 rounded-lg flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-bold text-red-800 dark:text-red-300">The dashboard could not load</h3>
          <p className="text-sm text-red-700 dark:text-red-300 mt-1">{error}</p>
        </div>
        <div>
          <button onClick={fetchStatsAndLists} className="px-4 py-2 rounded-lg bg-(--brand-dark) text-white text-sm font-semibold cursor-pointer hover:bg-(--brand-mid)">Try again</button>
        </div>
      </div>
    );
  }

  return (
    <div id="admin-dashboard-container" className="flex flex-col gap-6">
      <div className="order-1">
        <PageTitle
          title="Overview"
          subtitle={todayLabel()}
          actions={
            <>
              <button
                onClick={() => openTool('wizard')}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer"
              >
                <Upload01 className="size-5 text-fg-quaternary" aria-hidden="true" />
                Import spreadsheet
              </button>
              <div className="relative" ref={newMenuRef}>
                <button
                  id="admin-new-menu"
                  onClick={() => setIsNewMenuOpen(o => !o)}
                  aria-haspopup="menu"
                  aria-expanded={isNewMenuOpen}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer"
                >
                  <Plus className="size-5" aria-hidden="true" />
                  New <ChevronDown className="size-4" aria-hidden="true" />
                </button>
                {isNewMenuOpen && (
                  <div role="menu" aria-labelledby="admin-new-menu" className="absolute right-0 z-30 mt-2 w-60 rounded-lg bg-primary py-1 shadow-lg ring-1 ring-secondary_alt">
                    {NEW_MENU.map(item => (
                      <button
                        key={item.label}
                        role="menuitem"
                        onClick={() => {
                          if (item.tab === 'farms') handleSelectFarmToEditChange('new');
                          if (item.tab) openTool(item.tab);
                          else {
                            setIsNewMenuOpen(false);
                            window.dispatchEvent(new Event(OPEN_FARM_UPDATE_EVENT));
                          }
                        }}
                        className="w-full min-h-[40px] px-4 text-left text-sm font-medium text-secondary hover:bg-primary_hover cursor-pointer"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          }
        />
      </div>

      {(() => {
        const attention = stats?.attention;
        const analytics = stats?.analytics;
        const due = attention?.dueThisMonth;
        const overdue = attention?.overdue;
        const noManager: { id: string; name: string }[] = attention?.farmsWithoutManager || [];
        const noDocs: { id: string; name: string }[] = attention?.farmsWithoutDocuments || [];
        const updates: any[] = stats?.recentUpdates || [];
        const series: MonthPoint[] = analytics?.series || [];
        const byEstate: any[] = analytics?.byEstate || [];
        const trends = analytics?.trends;
        const thisMonth = new Date().toISOString().slice(0, 7);
        const names = (list: { name: string }[]) => list.map(f => f.name).join(', ');

        const items: { title: string; detail: string; action: string; tone: 'error' | 'warning' | 'gray'; onClick: () => void }[] = [];
        if (overdue?.count) items.push({
          title: `${overdue.count} ${overdue.count === 1 ? 'payout is' : 'payouts are'} overdue`,
          detail: `${formatNaira(overdue.amount)} in total.`,
          action: 'Review payouts',
          tone: 'error',
          onClick: () => onNavigate?.('financials')
        });
        if (due?.count) items.push({
          title: `${due.count} ${due.count === 1 ? 'payout' : 'payouts'} due ${shortDate(due.nextDate)}`,
          detail: `${formatNaira(due.amount)} still to pay this month.`,
          action: 'Review payouts',
          tone: 'warning',
          onClick: () => onNavigate?.('financials')
        });
        if (noDocs.length) items.push({
          title: noDocs.length === 1 ? `No documents for ${noDocs[0].name}` : `${noDocs.length} estates have no documents`,
          detail: noDocs.length === 1 ? 'Its owners have no contract or certificate to download.' : names(noDocs),
          action: 'Upload a document',
          tone: 'gray',
          onClick: () => openTool('document')
        });
        if (noManager.length) items.push({
          title: noManager.length === 1 ? `${noManager[0].name} has no manager` : `${noManager.length} estates have no manager`,
          detail: noManager.length === 1 ? 'Nobody can post updates for its owners.' : names(noManager),
          action: 'Assign a manager',
          tone: 'gray',
          onClick: () => openTool('assign')
        });

        // Estates table, a page at a time (the page is kept in range if estates are removed)
        const estatePages = Math.max(1, Math.ceil(farms.length / ESTATES_PER_PAGE));
        const currentEstatePage = Math.min(estatePage, estatePages);
        const pagedEstates = farms.slice((currentEstatePage - 1) * ESTATES_PER_PAGE, currentEstatePage * ESTATES_PER_PAGE);
        const capital = analytics?.capital ?? stats?.totalActiveInvestmentAmount ?? 0;
        const returnsPaid = analytics?.returnsPaid ?? stats?.totalPaidPayouts ?? 0;
        const last12 = series.filter(p => p.month <= thisMonth).slice(-12);
        const paidLast12 = last12.reduce((s, p) => s + p.paid, 0);
        const upcoming = series.filter(p => p.month >= thisMonth).reduce((s, p) => s + p.scheduled, 0);
        const capitalAdded = trends?.capital?.current ?? 0;
        const newInvestors = trends?.newInvestors?.current ?? 0;

        return (
          <div className="order-3 flex flex-col gap-6">
            <div id="admin-dashboard-stats-section" aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <MetricCard
                label="Capital invested"
                value={compactNaira(capital)}
                trend={trends?.capital}
                trendLabel={capitalAdded ? `${compactNaira(capitalAdded)} added in 90 days` : undefined}
                footnote={`${stats?.totalActiveInvestmentCount ?? 0} farms across ${stats?.totalActiveFarms ?? 0} estates`}
              />
              <MetricCard
                label="Investors"
                value={(stats?.totalInvestors ?? 0).toLocaleString('en-NG')}
                trend={trends?.newInvestors}
                trendLabel="vs previous 90 days"
                footnote={newInvestors ? `${newInvestors} joined in the last 90 days` : 'No one new in the last 90 days'}
              />
              <MetricCard
                label="Returns paid to date"
                value={compactNaira(returnsPaid)}
                trend={trends?.returnsPaid}
                trendLabel="vs previous 90 days"
                footnote={capital > 0 ? `${percent(returnsPaid / capital)} of capital invested` : undefined}
              />
              {overdue?.count ? (
                <MetricCard
                  label="Overdue payouts"
                  value={compactNaira(overdue.amount)}
                  tone="error"
                  footnote={`${overdue.count} ${overdue.count === 1 ? 'payout' : 'payouts'} past the due date`}
                />
              ) : (
                <MetricCard
                  label="Due this month"
                  value={compactNaira(due?.amount ?? 0)}
                  tone={due?.count ? 'warning' : undefined}
                  footnote={due?.count ? `${due.count} ${due.count === 1 ? 'payout' : 'payouts'}, next on ${shortDate(due.nextDate)}` : 'Nothing left to pay this month'}
                />
              )}
            </div>

            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
              <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
                <Card
                  title="Payouts"
                  subtitle={`${compactNaira(paidLast12)} paid in the last 12 months · ${compactNaira(upcoming)} still to pay`}
                  action={onNavigate && (
                    <button onClick={() => onNavigate('financials')} className={secondaryBtn}>View payouts</button>
                  )}
                >
                  {series.length ? <PayoutsChart series={series} thisMonth={thisMonth} /> : <EmptyNote>No payouts recorded yet.</EmptyNote>}
                </Card>

                <Card
                  title="Capital invested"
                  subtitle="Total invested by clients at the end of each month"
                >
                  {series.length ? <TotalChart series={series.filter(p => p.month <= thisMonth)} dataKey="capitalTotal" name="Capital invested" /> : <EmptyNote>No investments yet.</EmptyNote>}
                </Card>

                <Card
                  title="Estates"
                  subtitle={`${farms.length} ${farms.length === 1 ? 'estate' : 'estates'}`}
                  bodyClassName="p-0 md:p-0"
                  action={onNavigate && (
                    <button onClick={() => onNavigate('ownership')} className={secondaryBtn}>Estates and owners</button>
                  )}
                >
                  <div className="relative overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-secondary bg-secondary text-xs font-medium text-tertiary">
                          <th scope="col" className="px-4 py-3 text-left font-medium md:px-6">Estate</th>
                          <th scope="col" className="px-4 py-3 text-right font-medium">Investors</th>
                          <th scope="col" className="px-4 py-3 text-right font-medium">Capital</th>
                          <th scope="col" className="px-4 py-3 text-right font-medium">Returns paid</th>
                          <th scope="col" className="px-4 py-3 text-left font-medium">Status</th>
                          <th scope="col" className="px-4 py-3 md:pr-6"><span className="sr-only">Actions</span></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-secondary">
                        {farms.length === 0 && (
                          <tr><td colSpan={6} className="px-6 py-8 text-center text-tertiary">No estates yet. Use New → Estate to add one.</td></tr>
                        )}
                        {pagedEstates.map(farm => {
                          const e = byEstate.find(x => x.id === farm.id);
                          const estateCapital = e?.capital ?? farm.totalInvestmentReceived ?? 0;
                          return (
                            <tr key={farm.id} className="hover:bg-primary_hover">
                              <th scope="row" className="px-4 py-4 text-left font-normal md:px-6">
                                <button onClick={() => onSelectFarm(farm.id)} className="text-left cursor-pointer">
                                  <span className="block font-medium text-primary hover:underline">{farm.name}</span>
                                  <span className="block text-tertiary">{[farm.location, farm.state].filter(Boolean).join(', ')}</span>
                                </button>
                              </th>
                              <td className="px-4 py-4 text-right text-tertiary tabular-nums">{e?.investors ?? farm.investorCount ?? 0}</td>
                              <td className="px-4 py-4 text-right font-medium text-primary tabular-nums whitespace-nowrap">{formatNaira(estateCapital)}</td>
                              <td className="px-4 py-4 text-right tabular-nums whitespace-nowrap">
                                <span className="block text-primary">{formatNaira(e?.returnsPaid ?? 0)}</span>
                                {estateCapital > 0 && <span className="block text-xs text-tertiary">{percent((e?.returnsPaid ?? 0) / estateCapital)}</span>}
                              </td>
                              <td className="px-4 py-4">
                                <BadgeWithDot type="modern" size="sm" color={farm.isActive !== false ? 'success' : 'gray'}>
                                  {farm.isActive !== false ? 'Active' : 'Inactive'}
                                </BadgeWithDot>
                              </td>
                              <td className="px-4 py-4 text-right md:pr-6">
                                <button onClick={ev => handleQuickEditFarm(farm, ev)} className="text-sm font-semibold text-tertiary hover:text-secondary cursor-pointer">
                                  Edit
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <CardPagination label="Estates pages" page={currentEstatePage} total={estatePages} onPageChange={setEstatePage} />
                </Card>
              </div>

              <div className="order-first flex min-w-0 flex-col gap-6 xl:order-none">
                <Card title="Needs attention" subtitle={items.length ? `${items.length} ${items.length === 1 ? 'item' : 'items'}` : 'All clear'} bodyClassName="p-0 md:p-0">
                  {items.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                      <FeaturedIcon icon={CheckCircle} color="success" theme="light" size="lg" />
                      <p className="text-sm text-tertiary">Nothing needs your attention right now.</p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-secondary">
                      {items.map(item => (
                        <li key={item.title} className="flex gap-3 px-4 py-4 md:px-6">
                          <FeaturedIcon
                            icon={item.tone === 'gray' ? AlertCircle : AlertTriangle}
                            color={item.tone === 'gray' ? 'gray' : item.tone}
                            theme="light"
                            size="sm"
                          />
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <p className="text-sm font-semibold text-primary">{item.title}</p>
                            <p className="text-sm text-tertiary">{item.detail}</p>
                            <button onClick={item.onClick} className="mt-1 self-start text-sm font-semibold text-brand-secondary hover:text-brand-secondary_hover cursor-pointer">
                              {item.action}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card title="Capital by estate" subtitle={`${compactNaira(capital)} across ${byEstate.length} active ${byEstate.length === 1 ? 'estate' : 'estates'}`}>
                  {byEstate.length === 0 ? (
                    <EmptyNote>No estates yet.</EmptyNote>
                  ) : (
                    <SplitBar
                      items={byEstate.map(e => ({
                        id: e.id,
                        label: e.name,
                        value: e.capital,
                        detail: `${e.investors} ${e.investors === 1 ? 'investor' : 'investors'} · ${e.plotsTaken}/${e.plots} plots taken`
                      }))}
                      onSelect={onSelectFarm}
                    />
                  )}
                </Card>

                <Card title="Recent farm updates" bodyClassName="p-0 md:p-0">
                  {updates.length === 0 ? (
                    <EmptyNote>No updates posted yet.</EmptyNote>
                  ) : (
                    <ul className="divide-y divide-secondary">
                      {updates.map(u => (
                        <li key={u.id}>
                          <button onClick={() => onSelectFarm(u.farmId)} className="w-full px-4 py-4 text-left hover:bg-primary_hover cursor-pointer md:px-6">
                            <p className="text-sm font-medium text-primary">{u.title}</p>
                            <p className="mt-0.5 text-sm text-tertiary">{[u.farmName, u.postedByName, shortDate(u.createdAt)].filter(Boolean).join(' · ')}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </div>
          </div>
        );
      })()}

      {activeFormTab && (
        <div id="admin-actions-section" className="order-2 scroll-mt-6 rounded-lg border border-border bg-card overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-border">
            <h2 className="text-base font-semibold text-foreground">
              {activeFormTab === 'farms' && selectedFarmToEdit !== 'new'
                ? `Edit ${farms.find(f => f.id === selectedFarmToEdit)?.name || 'estate'}`
                : TOOL_TITLES[activeFormTab]}
            </h2>
            <button
              onClick={() => setActiveFormTab(null)}
              className="h-9 px-3 rounded-lg text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="p-6">
            
            {/* UNIFIED SETUP WIZARD */}
            {activeFormTab === 'wizard' && (
              <CSVDataImporter token={token} onSuccess={triggerRefreshSignal} />
            )}

            {/* PAYOUT FORM */}
            {activeFormTab === 'payout' && (
              <form onSubmit={handleCreateFinancials} className="flex flex-col gap-5 max-w-3xl">
                <SavedNotice message={finSuccessMessage} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field id="fin-plot" label="Farm" className="sm:col-span-2">
                    <select id="fin-plot" value={finPlotId} onChange={e => setFinPlotId(e.target.value)} className={controlClass}>
                      {farms.map(f => {
                        const plots = systemPlots.filter(p => p.farmId === f.id);
                        if (plots.length === 0) return null;
                        return (
                          <optgroup key={f.id} label={f.name}>
                            {plots.map(p => (
                              <option key={p.id} value={p.id}>{plotOptionLabel(p)}</option>
                            ))}
                          </optgroup>
                        );
                      })}
                    </select>
                  </Field>
                  <Field id="fin-period" label="Period">
                    <select id="fin-period" value={finPeriod} onChange={e => setFinPeriod(e.target.value)} className={controlClass}>
                      <option value="Q1">Q1</option>
                      <option value="Q2">Q2</option>
                      <option value="Q3">Q3</option>
                      <option value="Q4">Q4</option>
                      <option value="Annual">Whole year</option>
                    </select>
                  </Field>
                  <Field id="fin-year" label="Year">
                    <input id="fin-year" type="number" required value={finYear} onChange={e => setFinYear(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="fin-amount" label="Amount (₦)">
                    <input id="fin-amount" type="number" min="0" required value={finAmount} onChange={e => setFinAmount(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="fin-roi" label="Return (%)" hint="The return this payout represents, e.g. 12.5">
                    <input id="fin-roi" type="number" step="0.01" required value={finRoi} onChange={e => setFinRoi(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="fin-date" label="Payout date">
                    <input id="fin-date" type="date" required value={finDate} onChange={e => setFinDate(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="fin-status" label="Status">
                    <select id="fin-status" value={finStatus} onChange={e => setFinStatus(e.target.value)} className={controlClass}>
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                      <option value="partial">Part paid</option>
                      <option value="overdue">Overdue</option>
                    </select>
                  </Field>
                  <Field id="fin-notes" label="Note" optional className="sm:col-span-2">
                    <textarea id="fin-notes" rows={2} value={finNotes} onChange={e => setFinNotes(e.target.value)} className={textareaClass} />
                  </Field>
                </div>
                <FormActions submitLabel="Save payout and email investor" onCancel={() => setActiveFormTab(null)} />
              </form>
            )}

            {/* DOCUMENT UPLOAD FORM */}
            {activeFormTab === 'document' && (
              <form onSubmit={handleUploadDocument} className="flex flex-col gap-5 max-w-3xl">
                <SavedNotice message={docSuccessMessage} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field id="doc-title" label="Title" className="sm:col-span-2">
                    <input id="doc-title" type="text" required placeholder="e.g. Certificate of ownership, A-01" value={docTitle} onChange={e => setDocTitle(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="doc-farm" label="Estate">
                    <select id="doc-farm" value={docFarmId} onChange={e => handleDocFarmChange(e.target.value)} className={controlClass}>
                      {farms.map(f => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field id="doc-category" label="Type">
                    <select id="doc-category" value={docCategory} onChange={e => setDocCategory(e.target.value)} className={controlClass}>
                      <option value="contract">Contract</option>
                      <option value="certificate">Certificate</option>
                      <option value="report">Farm report</option>
                      <option value="financial">Financial report</option>
                      <option value="legal">Legal document</option>
                      <option value="other">Other</option>
                    </select>
                  </Field>
                </div>

                <fieldset className="flex flex-col gap-2">
                  <legend className="text-sm font-medium text-foreground mb-1.5">Who can see it</legend>
                  <label className="flex items-center gap-2.5 text-sm text-foreground min-h-[32px] cursor-pointer">
                    <input type="radio" name="doc-visibility" value="farm" checked={docVisibility === 'farm'} onChange={() => setDocVisibility('farm')} className="h-4 w-4 accent-[var(--color-brand-600)]" />
                    Everyone who owns a farm in this estate
                  </label>
                  <label className="flex items-center gap-2.5 text-sm text-foreground min-h-[32px] cursor-pointer">
                    <input type="radio" name="doc-visibility" value="plot" checked={docVisibility === 'plot'} onChange={() => setDocVisibility('plot')} className="h-4 w-4 accent-[var(--color-brand-600)]" />
                    Only the owner of one farm
                  </label>
                </fieldset>

                {docVisibility === 'plot' && (
                  <Field id="doc-plot" label="Farm">
                    <select id="doc-plot" value={docPlotId} onChange={e => setDocPlotId(e.target.value)} className={controlClass}>
                      {systemPlots.filter(p => p.farmId === docFarmId).map(p => (
                        <option key={p.id} value={p.id}>{plotOptionLabel(p)}</option>
                      ))}
                    </select>
                  </Field>
                )}

                <Field id="doc-file" label="File" hint="PDF, Word document or image">
                  <input
                    id="doc-file"
                    type="file"
                    required
                    onChange={e => setDocFile(e.target.files?.[0] || null)}
                    className="w-full text-sm text-foreground file:mr-3 file:h-9 file:px-3 file:rounded-md file:border file:border-input file:bg-card file:text-sm file:font-semibold file:text-foreground hover:file:bg-muted file:cursor-pointer"
                  />
                </Field>
                <Field id="doc-description" label="Description" optional>
                  <textarea id="doc-description" rows={2} value={docDescription} onChange={e => setDocDescription(e.target.value)} className={textareaClass} />
                </Field>
                <FormActions submitLabel="Upload document" onCancel={() => setActiveFormTab(null)} />
              </form>
            )}

            {/* ADD ACCOUNT FORM */}
            {activeFormTab === 'user' && (
              <form onSubmit={handleCreateUser} className="flex flex-col gap-5 max-w-3xl">
                <SavedNotice message={userSuccessMessage} />
                <p className="text-sm text-muted-foreground">
                  Adding several investors at once?{' '}
                  <button type="button" onClick={() => openTool('wizard')} className="font-semibold text-brand-secondary hover:underline cursor-pointer">
                    Import a spreadsheet
                  </button>{' '}
                  instead.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field id="user-name" label="Full name">
                    <input id="user-name" type="text" required autoComplete="off" value={newName} onChange={e => setNewName(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="user-role" label="Role">
                    <select id="user-role" value={newRole} onChange={e => setNewRole(e.target.value)} className={controlClass}>
                      <option value="investor">Investor</option>
                      <option value="farm_manager">Farm manager</option>
                      <option value="admin">Admin</option>
                    </select>
                  </Field>
                  <Field id="user-email" label="Email">
                    <input id="user-email" type="email" required autoComplete="off" value={newEmail} onChange={e => setNewEmail(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="user-phone" label="Phone">
                    <input id="user-phone" type="tel" required placeholder="+234…" value={newPhone} onChange={e => setNewPhone(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="user-username" label="Username" hint="What they type to sign in">
                    <input id="user-username" type="text" required autoComplete="off" value={newUsername} onChange={e => setNewUsername(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="user-password" label="Temporary password" optional hint="Leave blank to create a random one. They must change it when they first sign in.">
                    <div className="relative">
                      <input
                        id="user-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        className={`${controlClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </Field>
                </div>
                <FormActions submitLabel="Create account" onCancel={() => setActiveFormTab(null)} />
              </form>
            )}

            {/* GIVE AN INVESTOR A FARM */}
            {activeFormTab === 'plot' && (
              <form onSubmit={handleAllocatePlot} className="flex flex-col gap-5 max-w-3xl">
                <SavedNotice message={plotSuccessMessage} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field id="alloc-investor" label="Investor" hint="Leave as “No owner yet” to add a farm that is still available.">
                    <select id="alloc-investor" value={allocInvestorId} onChange={e => setAllocInvestorId(e.target.value)} className={controlClass}>
                      <option value="">No owner yet</option>
                      {systemUsers.filter(u => u.role === 'investor').map(u => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field id="alloc-amount" label="Amount invested (₦)" optional>
                    <input id="alloc-amount" type="number" min="0" value={allocAmount} onChange={e => setAllocAmount(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="alloc-farm" label="Estate">
                    <select id="alloc-farm" value={allocFarmId} onChange={e => setAllocFarmId(e.target.value)} className={controlClass}>
                      {farms.map(f => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field id="alloc-number" label="Farm number" hint="As it appears on the survey plan, e.g. C-04">
                    <input id="alloc-number" type="text" required value={allocPlotNumber} onChange={e => setAllocPlotNumber(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="alloc-size" label="Size">
                    <div className="flex gap-2">
                      <input id="alloc-size" type="number" step="0.01" min="0" required value={allocSize} onChange={e => setAllocSize(e.target.value)} className={`${controlClass} flex-1`} />
                      <select aria-label="Unit" value={allocSizeUnit} onChange={e => setAllocSizeUnit(e.target.value as 'acre' | 'plot')} className={`${controlClass} w-28`}>
                        <option value="acre">acres</option>
                        <option value="plot">plots</option>
                      </select>
                    </div>
                  </Field>
                  <Field id="alloc-crop" label="Crop">
                    {sysSettings?.allowedCrops && sysSettings.allowedCrops.length > 0 ? (
                      <select id="alloc-crop" value={allocCrop} onChange={e => setAllocCrop(e.target.value)} className={controlClass}>
                        {sysSettings.allowedCrops.map((c: string) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    ) : (
                      <input id="alloc-crop" type="text" required value={allocCrop} onChange={e => setAllocCrop(e.target.value)} className={controlClass} />
                    )}
                  </Field>
                </div>
                <FormActions submitLabel={allocInvestorId ? 'Add farm and give to investor' : 'Add farm'} onCancel={() => setActiveFormTab(null)} />
              </form>
            )}

            {/* ASSIGN FARM MANAGERS FORM */}
            {activeFormTab === 'assign' && (
              <form onSubmit={handleAssignManager} className="flex flex-col gap-5 max-w-3xl">
                <SavedNotice message={assignSuccessMessage} />
                {systemUsers.some(u => u.role === 'farm_manager') ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field id="assign-manager" label="Manager">
                        <select id="assign-manager" value={assignManagerId} onChange={e => setAssignManagerId(e.target.value)} className={controlClass}>
                          {systemUsers.filter(u => u.role === 'farm_manager').map(u => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                          ))}
                        </select>
                      </Field>
                      <Field id="assign-farm" label="Estate" hint="The manager can post updates and documents for this estate.">
                        <select id="assign-farm" value={assignFarmId} onChange={e => setAssignFarmId(e.target.value)} className={controlClass}>
                          {farms.map(f => (
                            <option key={f.id} value={f.id}>{f.name}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <FormActions submitLabel="Assign manager" onCancel={() => setActiveFormTab(null)} />
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    There are no farm managers yet.{' '}
                    <button type="button" onClick={() => { setNewRole('farm_manager'); openTool('user'); }} className="font-semibold text-brand-secondary hover:underline cursor-pointer">
                      Add a manager account
                    </button>{' '}
                    first.
                  </p>
                )}
              </form>
            )}

            {/* ADD OR EDIT AN ESTATE */}
            {activeFormTab === 'farms' && (
              <form onSubmit={handleSaveFarmEstate} className="flex flex-col gap-5 max-w-3xl">
                <SavedNotice message={farmSuccessMessage} />
                <Field id="estate-select" label="Estate">
                  <select id="estate-select" value={selectedFarmToEdit} onChange={e => handleSelectFarmToEditChange(e.target.value)} className={controlClass}>
                    <option value="new">New estate</option>
                    {farms.map(f => (
                      <option key={f.id} value={f.id}>Edit {f.name}</option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field id="estate-name" label="Name">
                    <input id="estate-name" type="text" required value={farmName} onChange={e => setFarmName(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="estate-established" label="Date established">
                    <input id="estate-established" type="date" required value={farmDateEstablished} onChange={e => setFarmDateEstablished(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="estate-location" label="Town or area">
                    <input id="estate-location" type="text" required placeholder="e.g. Ogbomoso" value={farmLocation} onChange={e => setFarmLocation(e.target.value)} className={controlClass} />
                  </Field>
                  <Field id="estate-state" label="State">
                    <input id="estate-state" type="text" required placeholder="e.g. Oyo" value={farmState} onChange={e => setFarmState(e.target.value)} className={controlClass} />
                  </Field>
                </div>
                <Field id="estate-description" label="Description" hint="What is grown here and anything investors should know.">
                  <textarea id="estate-description" rows={3} required value={farmDescription} onChange={e => setFarmDescription(e.target.value)} className={textareaClass} />
                </Field>

                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium text-foreground">Cover photo <span className="font-normal text-muted-foreground">(optional)</span></span>
                  <div className="flex flex-wrap items-center gap-4">
                    {farmCoverImage ? (
                      <img src={farmCoverImage} alt="" className="h-20 w-32 rounded-lg object-cover border border-border" />
                    ) : (
                      <div className="h-20 w-32 rounded-lg border border-dashed border-input bg-muted/40 flex items-center justify-center text-xs text-muted-foreground">No photo</div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <label htmlFor="estate-cover-file-input" className="h-10 px-4 inline-flex items-center rounded-lg border border-input bg-card text-sm font-semibold text-foreground hover:bg-muted cursor-pointer">
                        {farmCoverImage ? 'Change photo' : 'Choose photo'}
                      </label>
                      <input
                        id="estate-cover-file-input"
                        type="file"
                        accept="image/*"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (file) parseAndSetCoverPhoto(file);
                        }}
                        className="sr-only"
                      />
                      {farmCoverImage && (
                        <button type="button" onClick={() => setFarmCoverImage('')} className="h-10 px-4 rounded-lg text-sm font-semibold text-destructive hover:bg-destructive/10 cursor-pointer">
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">JPG, PNG or WebP, under 5 MB. A real photo of the estate works best.</p>
                </div>

                <label className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={farmIsActive} onChange={e => setFarmIsActive(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-brand-600)]" />
                  <span>
                    <span className="block text-sm font-medium text-foreground">Active</span>
                    <span className="block text-xs text-muted-foreground">Inactive estates are hidden from new allocations.</span>
                  </span>
                </label>
                <FormActions submitLabel={selectedFarmToEdit === 'new' ? 'Add estate' : 'Save changes'} onCancel={() => setActiveFormTab(null)} />
              </form>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
