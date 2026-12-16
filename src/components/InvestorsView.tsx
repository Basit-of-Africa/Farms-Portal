import React, { useState, useEffect } from 'react';
import {
  Trash2,
  X,
  ShieldAlert,
  Loader2,
  ToggleLeft,
  ToggleRight,
  AlertCircle,
  Paperclip,
  FileVideo,
  Upload,
  FileText,
  Undo
} from 'lucide-react';
import { User as UserType, UserRole } from '../types';
import { parseCsvRecords, INVESTOR_IMPORT_CSV_TEMPLATE } from '../utils/csvParser';
import { readJsonResponse, shrinkImage, emailOutcome } from '../lib/utils';
import { useImportReview } from './ImportReviewModal';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from './ui/data-table';
import { Button as AriaButton } from 'react-aria-components';
import { CheckCircle, ChevronDown, Download01, Edit01, Eye, Key01, Mail01, Plus, SearchLg, SlashCircle01, Trash01, Upload01 } from '@untitledui/icons';
import { Avatar } from '@/components/base/avatar/avatar';
import { Badge, BadgeWithDot } from '@/components/base/badges/badges';
import { Dropdown } from '@/components/base/dropdown/dropdown';
import { PageTitle } from './ui/summary';
import { MetricCard, Segmented, compactNaira, percent } from './dashboard/kit';
import { formatNaira } from '../lib/utils';
import { useConfirm } from './ui/confirm';
import { useBranding, displayName, fileSlug } from '../lib/branding';

interface InvestorsViewProps {
  user: UserType;
  token: string;
  refreshSignal: number;
  triggerRefreshSignal?: () => void;
  onSelectInvestor?: (investorId: string) => void;
}

interface Insight {
  invested: number;
  returnsPaid: number;
  toPay: number;
  overdue: number;
  farms: number;
  estates: string[];
  since: string | null;
}
const NO_INSIGHT: Insight = { invested: 0, returnsPaid: 0, toPay: 0, overdue: 0, farms: 0, estates: [], since: null };

const initialsOf = (name: string) => name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase();

const secondaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer';
const primaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer';

export default function InvestorsView({ user, token, refreshSignal, triggerRefreshSignal, onSelectInvestor }: InvestorsViewProps) {
  const { branding } = useBranding();
  const confirmDialog = useConfirm();
  const { reviewImport, reviewModal } = useImportReview(token);

  const [investors, setInvestors] = useState<UserType[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [insights, setInsights] = useState<Record<string, Insight>>({});
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState<boolean>(false);
  const [isMessageModalOpen, setIsMessageModalOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);

  // Bulk upload & export states
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [parsedInvestors, setParsedInvestors] = useState<any[]>([]);
  const [bulkUploading, setBulkUploading] = useState<boolean>(false);
  const [isDraggingCsv, setIsDraggingCsv] = useState<boolean>(false);
  const [bulkResults, setBulkResults] = useState<{
    successCount: number;
    failCount: number;
    total: number;
    errors: any[];
  } | null>(null);

  // Active investor being edited/deleted/messaged
  const [selectedInvestor, setSelectedInvestor] = useState<UserType | null>(null);

  // Form states
  const [createForm, setCreateForm] = useState({
    username: '',
    name: '',
    email: '',
    phone: '',
    password: '',
    role: UserRole.INVESTOR
  });

  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    username: '',
    isActive: true,
    role: UserRole.INVESTOR,
    password: ''
  });

  const [messageForm, setMessageForm] = useState({
    subject: '',
    body: ''
  });

  const [messageAttachment, setMessageAttachment] = useState<File | null>(null);
  const [messageAttachmentPreview, setMessageAttachmentPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Batch edit states
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [isBulkMessageModalOpen, setIsBulkMessageModalOpen] = useState<boolean>(false);
  const [isMarketingBulk, setIsMarketingBulk] = useState(false);
  const [bulkMessageForm, setBulkMessageForm] = useState({
    subject: '',
    body: ''
  });
  const [bulkMessageAttachment, setBulkMessageAttachment] = useState<File | null>(null);
  const [bulkMessageAttachmentPreview, setBulkMessageAttachmentPreview] = useState<string | null>(null);
  const [bulkMessageLoading, setBulkMessageLoading] = useState<boolean>(false);
  const [isBulkDragging, setIsBulkDragging] = useState<boolean>(false);

  // Recent Action Toast State (for Undo support)
  const [recentActionToast, setRecentActionToast] = useState<{
    message: string;
    previousStates: Array<{ id: string; role: UserRole; isActive: boolean }>;
    actionLabel: string;
  } | null>(null);
  const [undoLoading, setUndoLoading] = useState<boolean>(false);

  const handleBulkAction = async (action: 'update-role' | 'disable-account' | 'enable-account' | 'send-login-details', value?: string) => {
    if (selectedUserIds.length === 0) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users/bulk-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          userIds: selectedUserIds,
          action,
          value
        })
      });

      const data = await readJsonResponse(res);
      {
        if (action === 'send-login-details') {
          const sentText = `Login details emailed to ${data.count} ${data.count === 1 ? 'person' : 'people'}. They will choose their own password when they sign in.`;
          if (data.failed) {
            setError(`${data.failed} ${data.failed === 1 ? 'email' : 'emails'} could not be sent, so ${data.failed === 1 ? 'that person keeps their' : 'those people keep their'} old password. See Messages → Sent emails for the reason.`);
          }
          if (data.count) showSuccess(sentText);
        } else {
          showSuccess(`Updated ${data.count} ${data.count === 1 ? 'account' : 'accounts'}.`);
        }
        
        // Save to Recent Actions Toast for Undo functionality
        if (data.previousStates && data.previousStates.length > 0) {
          let actionLabel = 'bulk operation';
          if (action === 'update-role') actionLabel = `Updated Role to ${value}`;
          else if (action === 'disable-account') actionLabel = 'Disabled Accounts';
          else if (action === 'enable-account') actionLabel = 'Enabled Accounts';

          setRecentActionToast({
            message: `Batch action "${actionLabel}" affected ${data.count} investor accounts.`,
            previousStates: data.previousStates,
            actionLabel
          });
        } else {
          setRecentActionToast(null);
        }

        setSelectedUserIds([]); // Clear selection
        fetchInvestors(); // Refresh list
        if (triggerRefreshSignal) triggerRefreshSignal();
      }
    } catch (err: any) {
      setError(err.message || 'That could not be completed. Please try again.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUndoBulkAction = async () => {
    if (!recentActionToast || recentActionToast.previousStates.length === 0) return;
    setUndoLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users/bulk-undo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          previousStates: recentActionToast.previousStates
        })
      });

      if (res.ok) {
        const data = await res.json();
        showSuccess(`Reverted batch change! Successfully restored ${data.count} investor accounts to their previous states.`);
        setRecentActionToast(null); // Clear toast after successful undo
        fetchInvestors(); // Refresh list
        if (triggerRefreshSignal) triggerRefreshSignal();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to revert the batch operation.');
      }
    } catch (err) {
      setError('Failed to execute bulk undo operation.');
    } finally {
      setUndoLoading(false);
    }
  };

  // Bulk attachment handlers
  const handleBulkFileChange = (file: File) => {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      setError("File size exceeds 50MB limit. Please choose a file smaller than 50MB.");
      return;
    }
    setBulkMessageAttachment(file);
    const previewUrl = URL.createObjectURL(file);
    setBulkMessageAttachmentPreview(previewUrl);
  };

  const handleBulkDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsBulkDragging(true);
  };

  const handleBulkDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsBulkDragging(false);
  };

  const handleBulkDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsBulkDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleBulkFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveBulkAttachment = () => {
    setBulkMessageAttachment(null);
    if (bulkMessageAttachmentPreview) {
      if (bulkMessageAttachmentPreview.startsWith('blob:')) {
        URL.revokeObjectURL(bulkMessageAttachmentPreview);
      }
      setBulkMessageAttachmentPreview(null);
    }
  };

  const handleSendBulkNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUserIds.length === 0 || !bulkMessageForm.subject || !bulkMessageForm.body) return;
    setBulkMessageLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('recipientIds', selectedUserIds.join(','));
      formData.append('subject', bulkMessageForm.subject);
      formData.append('body', bulkMessageForm.body);
      formData.append('isMarketing', String(isMarketingBulk));
      if (bulkMessageAttachment) {
        formData.append('attachment', await shrinkImage(bulkMessageAttachment));
      }

      const res = await fetch('/api/admin/broadcast', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      const data = await readJsonResponse(res);
      {
        setIsBulkMessageModalOpen(false);
        setBulkMessageForm({ subject: '', body: '' });
        setBulkMessageAttachment(null);
        if (bulkMessageAttachmentPreview) {
          if (bulkMessageAttachmentPreview.startsWith('blob:')) {
            URL.revokeObjectURL(bulkMessageAttachmentPreview);
          }
          setBulkMessageAttachmentPreview(null);
        }
        showSuccess(`Message sent. ${emailOutcome(data.count, data.failed)}${data.skippedNoConsent ? ` ${data.skippedNoConsent} skipped (no marketing consent).` : ''}`);
        setSelectedUserIds([]); // Clear selection
        if (triggerRefreshSignal) triggerRefreshSignal();
      }
    } catch (err: any) {
      setError(err.message || 'The message could not be sent. Please try again.');
    } finally {
      setBulkMessageLoading(false);
    }
  };

  // Fetch investors list
  const fetchInvestors = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        const data: UserType[] = await res.json();
        setInvestors(data);
        // Figures are a bonus: the list still works if they fail to load
        fetch('/api/admin/users/insights', { headers: { 'Authorization': `Bearer ${token}` } })
          .then(r => (r.ok ? r.json() : {}))
          .then(setInsights)
          .catch(() => setInsights({}));
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to fetch investors list.');
      }
    } catch (err) {
      setError('Network error: Unable to connect to server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvestors();
  }, [refreshSignal, token]);

  // Auto-dismiss recent action toast after 15 seconds
  useEffect(() => {
    if (!recentActionToast) return;
    const timer = setTimeout(() => {
      setRecentActionToast(null);
    }, 15000);
    return () => clearTimeout(timer);
  }, [recentActionToast]);

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  // Create Investor handler
  const handleCreateInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.username || !createForm.name || !createForm.email) {
      setError('Please fill in all required fields.');
      return;
    }
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/users/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(createForm)
      });

      if (res.ok) {
        const created = await res.json();
        setIsCreateModalOpen(false);
        setCreateForm({ username: '', name: '', email: '', phone: '', password: '', role: UserRole.INVESTOR });
        showSuccess(`Account created. Temporary password: ${created.temporaryPassword} (also sent in the welcome email; must be changed at first sign-in).`);
        fetchInvestors();
        if (triggerRefreshSignal) triggerRefreshSignal();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to create investor profile.');
      }
    } catch (err) {
      setError('Failed to reach server.');
    } finally {
      setActionLoading(false);
    }
  };

  // Edit Investor handler
  const handleEditInvestor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvestor) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${selectedInvestor.id}/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(editForm)
      });

      if (res.ok) {
        setIsEditModalOpen(false);
        showSuccess(`Investor "${editForm.name}" updated successfully!`);
        fetchInvestors();
        if (triggerRefreshSignal) triggerRefreshSignal();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to update investor profile.');
      }
    } catch (err) {
      setError('Failed to update investor.');
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle active directly
  const handleToggleActive = async (investor: UserType) => {
    try {
      const res = await fetch(`/api/admin/users/${investor.id}/toggle-active`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (res.ok) {
        showSuccess(`Status toggled for ${investor.name}`);
        fetchInvestors();
        if (triggerRefreshSignal) triggerRefreshSignal();
      }
    } catch (err) {
      console.error('Failed to toggle user status', err);
    }
  };

  // Delete Investor handler
  const handleDeleteInvestor = async () => {
    if (!selectedInvestor) return;
    setActionLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${selectedInvestor.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (res.ok) {
        setIsDeleteModalOpen(false);
        showSuccess(`Investor "${selectedInvestor.name}" has been permanently removed.`);
        fetchInvestors();
        if (triggerRefreshSignal) triggerRefreshSignal();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to delete investor.');
      }
    } catch (err) {
      setError('Failed to complete delete request.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleFileChange = (file: File) => {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      setError("File size exceeds 50MB limit. Please choose a file smaller than 50MB.");
      return;
    }
    setMessageAttachment(file);
    const previewUrl = URL.createObjectURL(file);
    setMessageAttachmentPreview(previewUrl);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveAttachment = () => {
    setMessageAttachment(null);
    if (messageAttachmentPreview) {
      if (messageAttachmentPreview.startsWith('blob:')) {
        URL.revokeObjectURL(messageAttachmentPreview);
      }
      setMessageAttachmentPreview(null);
    }
  };

  // Send Direct Message handler
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvestor || !messageForm.subject || !messageForm.body) return;
    setActionLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('subject', messageForm.subject);
      formData.append('body', messageForm.body);
      if (messageAttachment) {
        formData.append('attachment', messageAttachment);
      }

      const res = await fetch(`/api/admin/users/${selectedInvestor.id}/message`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      if (res.ok) {
        setIsMessageModalOpen(false);
        setMessageForm({ subject: '', body: '' });
        setMessageAttachment(null);
        if (messageAttachmentPreview) {
          if (messageAttachmentPreview.startsWith('blob:')) {
            URL.revokeObjectURL(messageAttachmentPreview);
          }
          setMessageAttachmentPreview(null);
        }
        showSuccess(`Mailing successfully sent to ${selectedInvestor.name}!`);
        if (triggerRefreshSignal) triggerRefreshSignal();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to dispatch mailing.');
      }
    } catch (err) {
      setError('Failed to send mailing.');
    } finally {
      setActionLoading(false);
    }
  };

  // Open modals with pre-populated data
  const openEditModal = (investor: UserType) => {
    setSelectedInvestor(investor);
    setEditForm({
      name: investor.name,
      email: investor.email,
      phone: investor.phone || '',
      username: investor.username,
      isActive: investor.isActive !== false,
      role: investor.role,
      password: ''
    });
    setIsEditModalOpen(true);
  };

  const openDeleteModal = (investor: UserType) => {
    setSelectedInvestor(investor);
    setIsDeleteModalOpen(true);
  };

  const openMessageModal = (investor: UserType) => {
    setSelectedInvestor(investor);
    setMessageForm({
      subject: `${displayName(branding)} update for ${investor.name}`,
      body: `Dear ${investor.name},\n\nWe wanted to share an update about your investment with ${displayName(branding)}.`
    });
    setIsMessageModalOpen(true);
  };

  // Export to CSV
  const handleExportCsv = () => {
    if (investors.length === 0) {
      setError('No investor data available to export.');
      return;
    }

    const headers = ['ID', 'Username', 'Name', 'Email', 'Phone', 'Status'];
    const rows = investors.map(inv => [
      inv.id,
      inv.username,
      inv.name,
      inv.email,
      inv.phone || '',
      inv.isActive !== false ? 'Active' : 'Inactive'
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${fileSlug(branding)}_investors_directory_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showSuccess('Investors directory exported successfully!');
  };

  // Download template
  const handleDownloadSampleCsv = () => {
    const csvContent = 
      INVESTOR_IMPORT_CSV_TEMPLATE;
      
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `${fileSlug(branding)}_investors_bulk_import_template.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Select/parse CSV file
  const handleCsvSelect = (file: File) => {
    if (!file) return;
    setCsvFile(file);
    setBulkResults(null);
    setError(null);
    
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      if (!text) return;
      
      try {
        const { headers, records } = parseCsvRecords(text);
        if (headers.length === 0) {
          setError('CSV file is empty.');
          return;
        }
        
        // Usernames are optional: they are created from email addresses when missing
        const hasName = headers.some(h => h === 'name' || h === 'fullname' || h === 'investorname');
        const hasEmail = headers.some(h => h === 'email' || h === 'emailaddress');
        
        if (!hasName || !hasEmail) {
          setError('CSV file must have at least "name" and "email" columns.');
          return;
        }
        
        setParsedInvestors(records);
      } catch (err) {
        console.error(err);
        setError('Failed to parse CSV file. Ensure it is a valid comma-separated format.');
      }
    };
    reader.readAsText(file);
  };

  // Run Bulk Upload
  const handleBulkUploadInvestors = async () => {
    if (parsedInvestors.length === 0) {
      setError('No parsed investor records to upload.');
      return;
    }
    
    try {
      setBulkUploading(true);
      setBulkResults(null);
      setError(null);
      
      const data = await reviewImport(parsedInvestors);
      if (!data) return;
      
      setBulkResults(data);
      if (data.successCount > 0) {
        setCsvFile(null);
        setParsedInvestors([]);
        fetchInvestors();
        if (triggerRefreshSignal) triggerRefreshSignal();
        showSuccess(`Imported ${data.successCount} holding(s) for ${data.usersCreatedCount} new and ${data.existingUsersMatchedCount} existing investor(s).`);
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during bulk import.');
    } finally {
      setBulkUploading(false);
    }
  };

  // Per-person capital, returns and estates (from /api/admin/users/insights)
  const insightOf = (id: string): Insight => insights[id] || NO_INSIGHT;

  const roleCounts = {
    ALL: investors.length,
    INVESTOR: investors.filter(u => u.role === UserRole.INVESTOR).length,
    FARM_MANAGER: investors.filter(u => u.role === UserRole.FARM_MANAGER).length,
    ADMIN: investors.filter(u => u.role === UserRole.ADMIN).length
  };
  const roleOptions = (['ALL', 'INVESTOR', 'FARM_MANAGER', 'ADMIN'] as const).filter(r => r === 'ALL' || roleCounts[r] > 0);

  // Filtered accounts
  const filteredInvestors = investors.filter(inv => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q || (
      inv.name.toLowerCase().includes(q) ||
      inv.username.toLowerCase().includes(q) ||
      inv.email.toLowerCase().includes(q) ||
      (inv.phone && inv.phone.includes(q)) ||
      insightOf(inv.id).estates.some(e => e.toLowerCase().includes(q))
    );
    const matchesRole = roleFilter === 'ALL' || inv.role === UserRole[roleFilter as keyof typeof UserRole];
    return matchesSearch && matchesRole;
  });

  // Headline figures, for investor accounts only
  const investorAccounts = investors.filter(u => u.role === UserRole.INVESTOR);
  const activeInvestors = investorAccounts.filter(u => u.isActive !== false).length;
  const totalInvested = investorAccounts.reduce((s, u) => s + insightOf(u.id).invested, 0);
  const totalReturned = investorAccounts.reduce((s, u) => s + insightOf(u.id).returnsPaid, 0);
  const withHoldings = investorAccounts.filter(u => insightOf(u.id).farms > 0).length;
  const withoutFarm = investorAccounts.length - withHoldings;
  const newThisQuarter = (() => {
    const cutoff = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    return investorAccounts.filter(u => (insightOf(u.id).since || '') >= cutoff).length;
  })();

  const canOpenPortfolio = (inv: UserType) => user.role === UserRole.ADMIN && !!onSelectInvestor && inv.role === UserRole.INVESTOR;
  const roleLabel = (role: UserRole) => (role === UserRole.ADMIN ? 'Admin' : role === UserRole.FARM_MANAGER ? 'Farm manager' : 'Investor');
  const roleColor = (role: UserRole) => (role === UserRole.ADMIN ? 'purple' : role === UserRole.FARM_MANAGER ? 'blue' : 'gray');
  const estatesText = (list: string[]) => (list.length === 0 ? '—' : list.length === 1 ? list[0] : `${list[0]} +${list.length - 1}`);

  const RowMenu = ({ inv }: { inv: UserType }) => (
    <Dropdown.Root>
      <Dropdown.DotsButton aria-label={`Actions for ${inv.name}`} />
      <Dropdown.Popover className="w-56">
        <Dropdown.Menu
          onAction={key => {
            if (key === 'portfolio') onSelectInvestor?.(inv.id);
            else if (key === 'message') openMessageModal(inv);
            else if (key === 'edit') openEditModal(inv);
            else if (key === 'toggle') handleToggleActive(inv);
            else if (key === 'delete') openDeleteModal(inv);
          }}
        >
          {canOpenPortfolio(inv) && <Dropdown.Item id="portfolio" icon={Eye} label="View portfolio" />}
          <Dropdown.Item id="message" icon={Mail01} label="Send a message" />
          <Dropdown.Item id="edit" icon={Edit01} label="Edit details" />
          <Dropdown.Item id="toggle" icon={inv.isActive !== false ? SlashCircle01 : CheckCircle} label={inv.isActive !== false ? 'Disable sign-in' : 'Enable sign-in'} />
          <Dropdown.Separator />
          <Dropdown.Item id="delete" icon={Trash01} label="Delete account" className="[&_*]:text-error-primary" />
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown.Root>
  );

  const PersonCell = ({ inv }: { inv: UserType }) => {
    const body = (
      <span className="flex min-w-[200px] items-center gap-3">
        <Avatar size="md" initials={initialsOf(inv.name)} src={inv.profilePhoto || null} alt={inv.name} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-primary">{inv.name}</span>
          <span className="block max-w-[240px] truncate text-sm text-tertiary">{inv.email}</span>
        </span>
      </span>
    );
    return canOpenPortfolio(inv) ? (
      <button type="button" onClick={() => onSelectInvestor!(inv.id)} className="cursor-pointer text-left hover:[&_span.text-primary]:underline" title={`Open ${inv.name}'s portfolio`}>
        {body}
      </button>
    ) : body;
  };

  const StatusBadge = ({ inv }: { inv: UserType }) => (
    inv.isActive !== false
      ? <BadgeWithDot type="modern" color="success" size="sm">Active</BadgeWithDot>
      : <BadgeWithDot type="modern" color="gray" size="sm">Disabled</BadgeWithDot>
  );

  const investorColumns: ColumnDef<UserType>[] = [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => <PersonCell inv={row.original} />
    },
    ...(roleFilter === 'ALL' && roleOptions.length > 2 ? [{
      accessorKey: 'role',
      header: 'Role',
      cell: ({ getValue }: any) => <Badge type="color" color={roleColor(getValue() as UserRole)} size="sm">{roleLabel(getValue() as UserRole)}</Badge>
    } as ColumnDef<UserType>] : []),
    {
      id: 'estates',
      header: 'Estates',
      accessorFn: inv => insightOf(inv.id).estates.join(', '),
      cell: ({ row }) => {
        const i = insightOf(row.original.id);
        return (
          <span className="block min-w-[140px]">
            <span className="block truncate text-sm text-secondary" title={i.estates.join(', ')}>{estatesText(i.estates)}</span>
            <span className="block text-xs text-tertiary">{i.farms === 0 ? (row.original.role === UserRole.INVESTOR ? 'No farm yet' : '') : `${i.farms} ${i.farms === 1 ? 'farm' : 'farms'}`}</span>
          </span>
        );
      }
    },
    {
      id: 'invested',
      header: () => <span className="block text-right">Invested</span>,
      accessorFn: inv => insightOf(inv.id).invested,
      cell: ({ row }) => {
        const v = insightOf(row.original.id).invested;
        return <span className="block text-right text-sm font-medium tabular-nums text-primary">{v ? formatNaira(v) : '—'}</span>;
      }
    },
    {
      id: 'returns',
      header: () => <span className="block text-right">Returns paid</span>,
      accessorFn: inv => insightOf(inv.id).returnsPaid,
      cell: ({ row }) => {
        const i = insightOf(row.original.id);
        return (
          <span className="block text-right tabular-nums">
            <span className="block text-sm text-secondary">{i.returnsPaid ? formatNaira(i.returnsPaid) : '—'}</span>
            {i.invested > 0 && i.returnsPaid > 0 && <span className="block text-xs text-tertiary">{percent(i.returnsPaid / i.invested)} of capital</span>}
            {i.overdue > 0 && <span className="block text-xs font-medium text-error-primary">{formatNaira(i.overdue)} overdue</span>}
          </span>
        );
      }
    },
    {
      id: 'status',
      header: 'Status',
      accessorFn: inv => (inv.isActive !== false ? 'Active' : 'Disabled'),
      cell: ({ row }) => <StatusBadge inv={row.original} />
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      enableSorting: false,
      cell: ({ row }) => <div className="flex justify-end"><RowMenu inv={row.original} /></div>
    }
  ];

  const pageTitle = 'Investors';
  const listTitle = roleFilter === 'ALL' ? 'All accounts' : roleFilter === 'INVESTOR' ? 'Investors' : roleFilter === 'FARM_MANAGER' ? 'Farm managers' : 'Admins';

  return (
    <div className={`flex flex-col gap-6 ${selectedUserIds.length > 0 ? 'pb-56 md:pb-28' : ''}`}>
      {reviewModal}

      <PageTitle
        title={pageTitle}
        subtitle={user.role === UserRole.ADMIN ? 'Everyone with access to the portal, and what each investor holds.' : 'Investors on the estates you manage.'}
        actions={
          <>
            <button onClick={handleExportCsv} className={secondaryBtn}>
              <Download01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Export CSV
            </button>
            <button
              onClick={() => {
                setCsvFile(null);
                setParsedInvestors([]);
                setBulkResults(null);
                setIsImportModalOpen(true);
              }}
              className={secondaryBtn}
            >
              <Upload01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Import
            </button>
            <button onClick={() => setIsCreateModalOpen(true)} className={primaryBtn}>
              <Plus className="size-5" aria-hidden="true" /> Add account
            </button>
          </>
        }
      />

      {successMessage && (
        <div role="status" className="flex items-start gap-3 rounded-xl bg-primary p-4 text-sm text-secondary shadow-xs ring-1 ring-secondary">
          <CheckCircle className="mt-0.5 size-5 shrink-0 text-fg-success-primary" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl bg-primary p-4 text-sm text-secondary shadow-xs ring-1 ring-secondary">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-fg-error-primary" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!loading && investorAccounts.length > 0 && (
        <section aria-label="Investor summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <MetricCard
            label="Investors"
            value={String(investorAccounts.length)}
            footnote={`${activeInvestors} active${investorAccounts.length - activeInvestors ? ` · ${investorAccounts.length - activeInvestors} disabled` : ''}`}
          />
          <MetricCard
            label="Capital invested"
            value={compactNaira(totalInvested)}
            footnote={withHoldings ? `${compactNaira(totalInvested / withHoldings)} average per investor` : 'No holdings yet'}
          />
          <MetricCard
            label="Returns paid"
            value={compactNaira(totalReturned)}
            footnote={totalInvested ? `${percent(totalReturned / totalInvested)} of capital returned` : undefined}
          />
          <MetricCard
            label="Without a farm"
            value={String(withoutFarm)}
            tone={withoutFarm > 0 ? 'warning' : undefined}
            footnote={withoutFarm > 0 ? 'Accounts with nothing assigned' : `${newThisQuarter} joined in the last 90 days`}
          />
        </section>
      )}

      <section aria-labelledby="accounts-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="accounts-heading" className="text-lg font-semibold text-primary">{listTitle}</h2>
            <p className="text-sm text-tertiary">
              {filteredInvestors.length} of {investors.length} shown{selectedUserIds.length ? ` · ${selectedUserIds.length} selected` : ''}
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            {roleOptions.length > 2 && (
              <div className="-mx-1 max-w-full relative overflow-x-auto px-1 pb-1 sm:pb-0">
              <Segmented<typeof roleOptions[number]>
                label="Filter by role"
                value={roleFilter as typeof roleOptions[number]}
                onChange={v => { setRoleFilter(v); setSelectedUserIds([]); }}
                options={roleOptions.map(r => ({
                  value: r,
                  label: <>{r === 'ALL' ? 'All' : r === 'INVESTOR' ? 'Investors' : r === 'FARM_MANAGER' ? 'Managers' : 'Admins'}<span className="text-xs font-medium text-tertiary tabular-nums">{roleCounts[r]}</span></>
                }))}
              />
              </div>
            )}
            <div className="relative w-full sm:w-64">
              <SearchLg className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-fg-quaternary" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search accounts"
                placeholder="Search name, email or estate"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="h-10 w-full rounded-lg bg-primary pl-10 pr-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl bg-primary py-16 text-sm text-tertiary ring-1 ring-secondary">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading accounts…
          </div>
        ) : filteredInvestors.length === 0 ? (
          <div className="rounded-xl bg-primary px-6 py-14 text-center ring-1 ring-secondary">
            <p className="text-sm font-medium text-primary">{investors.length === 0 ? 'No accounts yet' : 'No accounts match'}</p>
            <p className="mt-1 text-sm text-tertiary">{investors.length === 0 ? 'Add an account or import a spreadsheet to get started.' : 'Try a different name, email or estate, or clear the role filter.'}</p>
          </div>
        ) : (
          <>
            {/* Phones: a simple list */}
            <ul className="divide-y divide-secondary overflow-hidden rounded-xl bg-primary shadow-xs ring-1 ring-secondary md:hidden">
              {filteredInvestors.map(inv => {
                const i = insightOf(inv.id);
                return (
                  <li key={inv.id} className="flex items-start gap-3 px-4 py-4">
                    <div className="min-w-0 flex-1">
                      <PersonCell inv={inv} />
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[52px] text-sm">
                        {inv.role !== UserRole.INVESTOR && <Badge type="color" color={roleColor(inv.role)} size="sm">{roleLabel(inv.role)}</Badge>}
                        {inv.role === UserRole.INVESTOR && <span className="font-medium tabular-nums text-primary">{i.invested ? formatNaira(i.invested) : 'No farm yet'}</span>}
                        {i.estates.length > 0 && <span className="truncate text-tertiary">{estatesText(i.estates)}</span>}
                        {inv.isActive === false && <StatusBadge inv={inv} />}
                        {i.overdue > 0 && <span className="text-xs font-medium text-error-primary">{formatNaira(i.overdue)} overdue</span>}
                      </div>
                    </div>
                    <RowMenu inv={inv} />
                  </li>
                );
              })}
            </ul>
            {/* Larger screens: a sortable table with selection for bulk actions */}
            <div className="hidden md:block">
              <DataTable
                columns={investorColumns}
                data={filteredInvestors}
                hideSearch
                pageSize={25}
                getRowId={inv => inv.id}
                selectedIds={selectedUserIds}
                onSelectedIdsChange={setSelectedUserIds}
                emptyMessage="No accounts match your filters."
              />
            </div>
          </>
        )}
      </section>

      {/* 1. Create Investor Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-primary rounded-xl ring-1 ring-secondary max-w-md w-full shadow-xl p-6 overflow-hidden animate-fade-in">
            <div className="flex items-center justify-between pb-4">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-primary">Add account</h3>
              </div>
              <button 
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-fg-quaternary hover:text-fg-quaternary_hover rounded-md cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateInvestor} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Alaba Michael"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-secondary mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. alaba_m"
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary mb-1.5">
                    Temporary password (optional)
                  </label>
                  <input
                    type="password"
                    placeholder="Auto generated if blank"
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. alaba@example.com"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Phone (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. +234 801 234 5678"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Role
                </label>
                <select
                  value={createForm.role}
                  onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as UserRole })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                >
                  <option value={UserRole.INVESTOR}>Investor</option>
                  <option value={UserRole.FARM_MANAGER}>Farm manager</option>
                  <option value={UserRole.ADMIN}>Admin</option>
                </select>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-4 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {actionLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>Add account</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Edit/Modify Investor Modal */}
      {isEditModalOpen && selectedInvestor && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-primary rounded-xl ring-1 ring-secondary max-w-md w-full shadow-xl p-6 overflow-hidden animate-fade-in">
            <div className="flex items-center justify-between pb-4">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-primary">Edit account</h3>
              </div>
              <button 
                onClick={() => setIsEditModalOpen(false)}
                className="p-1.5 text-fg-quaternary hover:text-fg-quaternary_hover rounded-md cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditInvestor} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={editForm.username}
                  onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Phone (optional)
                </label>
                <input
                  type="text"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Role
                </label>
                <select
                  value={editForm.role}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as UserRole })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                >
                  <option value={UserRole.INVESTOR}>Investor</option>
                  <option value={UserRole.FARM_MANAGER}>Farm manager</option>
                  <option value={UserRole.ADMIN}>Admin</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  New password (optional)
                </label>
                <input
                  type="password"
                  placeholder="Leave blank to keep current"
                  value={editForm.password || ''}
                  onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div className="flex items-center justify-between bg-muted/50 dark:bg-stone-800/60 p-3 rounded-lg">
                <div>
                  <h4 className="text-xs font-bold text-brand-secondary dark:text-stone-200">Can sign in</h4>
                  <p className="text-[9px] text-muted-foreground">Turn off to stop this person signing in.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditForm({ ...editForm, isActive: !editForm.isActive })}
                  className="text-muted-foreground hover:text-(--brand-light)"
                >
                  {editForm.isActive ? (
                    <ToggleRight className="h-7 w-7 text-emerald-500 cursor-pointer" />
                  ) : (
                    <ToggleLeft className="h-7 w-7 text-muted-foreground cursor-pointer" />
                  )}
                </button>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-4 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {actionLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>Save changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Delete Confirmation Modal */}
      {isDeleteModalOpen && selectedInvestor && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-card dark:bg-stone-900 rounded-2xl border border-red-100 dark:border-stone-800 max-w-sm w-full shadow-xs p-6 overflow-hidden animate-fade-in">
            <div className="text-center">
              <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-50 text-red-600 mb-4">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-foreground dark:text-stone-100">Delete this account?</h3>
              <p className="text-xs text-muted-foreground mt-2">
                Are you absolutely sure you want to remove <strong>{selectedInvestor.name}</strong> from your estates investor registry? This action is non-reversible.
              </p>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="flex-1 py-2.5 border border-border dark:border-stone-700 rounded-lg text-xs font-semibold text-foreground/80 dark:text-stone-300 hover:bg-muted/60 cursor-pointer"
              >
                No, Keep Profile
              </button>
              <button
                type="button"
                onClick={handleDeleteInvestor}
                disabled={actionLoading}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold shadow-md cursor-pointer flex items-center justify-center gap-1"
              >
                {actionLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>Delete account</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Message / Direct Mail Modal */}
      {isMessageModalOpen && selectedInvestor && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-primary rounded-xl ring-1 ring-secondary max-w-lg w-full shadow-xl p-6 overflow-hidden animate-fade-in">
            <div className="flex items-center justify-between pb-4">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-primary">Send a message</h3>
              </div>
              <button 
                onClick={() => setIsMessageModalOpen(false)}
                className="p-1.5 text-fg-quaternary hover:text-fg-quaternary_hover rounded-md cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 p-3 bg-muted/50 dark:bg-stone-800 border border-border dark:border-stone-800 rounded-xl flex items-center justify-between text-[11px] text-muted-foreground">
              <span>To:</span>
              <span className="font-bold text-brand-secondary dark:text-(--brand-light)">{selectedInvestor.name} ({selectedInvestor.email})</span>
            </div>

            <form onSubmit={handleSendMessage} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Subject
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Farm update for Q3"
                  value={messageForm.subject}
                  onChange={(e) => setMessageForm({ ...messageForm, subject: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Message
                </label>
                <textarea
                  required
                  rows={6}
                  value={messageForm.body}
                  onChange={(e) => setMessageForm({ ...messageForm, body: e.target.value })}
                  className="w-full h-11 rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand font-sans leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Photo or video (optional)
                </label>
                {messageAttachmentPreview ? (
                  <div className="relative border border-border dark:border-stone-800 rounded-xl p-2 bg-muted/40 dark:bg-stone-800 flex items-center gap-3">
                    {messageAttachment?.type.startsWith('video/') ? (
                      <div className="h-14 w-14 bg-muted dark:bg-stone-700 rounded-lg flex items-center justify-center text-(--brand-mid) shrink-0">
                        <FileVideo className="h-6 w-6" />
                      </div>
                    ) : (
                      <img
                        src={messageAttachmentPreview}
                        alt="Attachment preview"
                        className="h-14 w-14 object-cover rounded-lg border border-border dark:border-stone-700 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-stone-800 dark:text-stone-200 truncate">{messageAttachment?.name}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {(messageAttachment ? (messageAttachment.size / (1024 * 1024)).toFixed(2) : '0')} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveAttachment}
                      className="p-1.5 hover:bg-stone-150 dark:hover:bg-stone-700 rounded-lg text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => document.getElementById('message-attachment-input')?.click()}
                    className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                      isDragging
                        ? 'border-(--brand-mid) bg-(--brand-mid)/5 dark:border-(--brand-light) dark:bg-(--brand-light)/5'
                        : 'border-border hover:border-(--brand-mid) bg-muted/40 hover:bg-stone-50/50 dark:border-stone-700 dark:bg-stone-800 dark:hover:border-(--brand-light)'
                    }`}
                  >
                    <input
                      type="file"
                      id="message-attachment-input"
                      accept="image/*,video/*"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleFileChange(e.target.files[0]);
                        }
                      }}
                    />
                    <Paperclip className="h-5 w-5 mx-auto text-muted-foreground mb-1" />
                    <p className="text-xs font-semibold text-foreground/80 dark:text-stone-300">
                      Drag & drop an image or video, or browse
                    </p>
                    <p className="text-[9px] text-muted-foreground mt-0.5">
                      Supports PNG, JPG, WEBP, MP4, MOV up to 50MB
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsMessageModalOpen(false)}
                  className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-4 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {actionLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>Send message</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Bulk Import Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-primary rounded-xl ring-1 ring-secondary max-w-lg w-full shadow-xl p-6 overflow-hidden animate-fade-in flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 shrink-0">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-semibold text-primary">Import accounts</h3>
              </div>
              <button 
                onClick={() => setIsImportModalOpen(false)}
                className="p-1 text-muted-foreground hover:text-gray-600 dark:hover:text-stone-300 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {/* Instructions and Template Download */}
              <div className="p-4 bg-muted/50 dark:bg-stone-800 border border-border dark:border-stone-800 rounded-xl text-xs space-y-2.5">
                <p className="font-semibold text-foreground dark:text-stone-300">How the CSV upload works:</p>
                <p className="text-muted-foreground dark:text-stone-400 leading-relaxed">
                  Import multiple investors at once by uploading a standard comma-separated values (CSV) file. 
                  The CSV header must strictly contain <code className="bg-stone-200 dark:bg-stone-800 px-1 py-0.5 rounded text-red-700 dark:text-red-400 font-mono">username</code>, 
                  <code className="bg-stone-200 dark:bg-stone-800 px-1 py-0.5 rounded text-red-700 dark:text-red-400 font-mono">name</code>, and 
                  <code className="bg-stone-200 dark:bg-stone-800 px-1 py-0.5 rounded text-red-700 dark:text-red-400 font-mono">email</code> columns.
                </p>
                <p className="text-muted-foreground dark:text-stone-400 leading-relaxed text-[11px] bg-card dark:bg-stone-900 p-2.5 rounded-lg border border-stone-200/40">
                  ⚡ <b>Register User & Link Plot</b>:<br />
                  Optionally supply <code className="font-mono text-[10px] text-emerald-700 dark:text-(--brand-light)">farmEstate</code>, <code className="font-mono text-[10px] text-emerald-700 dark:text-(--brand-light)">plotNumber</code>, <code className="font-mono text-[10px] text-emerald-700 dark:text-(--brand-light)">sizeHectares</code>, <code className="font-mono text-[10px] text-emerald-700 dark:text-(--brand-light)">sizeUnit</code>, <code className="font-mono text-[10px] text-emerald-700 dark:text-(--brand-light)">cropType</code>, and <code className="font-mono text-[10px] text-emerald-700 dark:text-(--brand-light)">investmentAmount</code> columns to automatically create and allocate a deeded plot inside the designated farm.
                </p>
                <div className="flex justify-between items-center pt-2">
                  <span className="text-[10px] text-muted-foreground font-mono">Optional: phone, password, plot fields</span>
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="text-[10px] text-(--brand-mid) hover:text-brand-secondary dark:text-(--brand-light) dark:hover:text-(--brand-hover) flex items-center gap-1.5 bg-(--brand-light)/10 hover:bg-(--brand-light)/20 px-3 py-1.5 rounded-lg transition duration-200 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Download CSV Template
                  </button>
                </div>
              </div>

              {/* File Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingCsv(true);
                }}
                onDragLeave={() => setIsDraggingCsv(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingCsv(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file && file.name.endsWith('.csv')) {
                    handleCsvSelect(file);
                  } else {
                    setError('Please drop a valid CSV file.');
                  }
                }}
                onClick={() => document.getElementById('investor-bulk-csv-input')?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all duration-300 ${
                  isDraggingCsv
                    ? 'border-(--brand-mid) bg-emerald-50/20 dark:border-(--brand-light) dark:bg-stone-800/40'
                    : 'border-border hover:border-(--brand-mid) bg-muted/40 hover:bg-stone-50/50 dark:border-stone-700 dark:bg-stone-800 dark:hover:border-(--brand-light)'
                }`}
              >
                <input
                  id="investor-bulk-csv-input"
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleCsvSelect(file);
                  }}
                />
                <Upload className={`h-8 w-8 mx-auto mb-2 transition-transform duration-300 ${isDraggingCsv ? 'scale-110 text-(--brand-mid)' : 'text-muted-foreground'}`} />
                <p className="text-xs font-semibold text-foreground/80 dark:text-stone-300">
                  {csvFile ? `Selected: ${csvFile.name}` : 'Drag & drop your investor CSV file here, or browse'}
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {csvFile ? `${(csvFile.size / 1024).toFixed(1)} KB` : 'Supports standard .csv file format'}
                </p>
              </div>

              {/* Parse preview table */}
              {parsedInvestors.length > 0 && (
                <div className="border border-border dark:border-stone-800 rounded-xl overflow-hidden shadow-inner bg-stone-50/40 dark:bg-stone-800 p-3 space-y-2">
                  <div className="flex justify-between items-center border-b border-stone-250 dark:border-stone-800 pb-2">
                    <h4 className="font-sans font-bold text-xs text-stone-800 dark:text-stone-200">
                      {parsedInvestors.length} rows found
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        setCsvFile(null);
                        setParsedInvestors([]);
                        setBulkResults(null);
                      }}
                      className="text-[10px] text-red-600 hover:underline cursor-pointer"
                    >
                      Clear File
                    </button>
                  </div>
                  <div className="max-h-40 overflow-y-auto text-[11px] divide-y divide-stone-100 dark:divide-stone-800">
                    {parsedInvestors.slice(0, 5).map((p, i) => (
                      <div key={i} className="py-2 flex items-center justify-between text-foreground/80 dark:text-stone-400">
                        <div className="truncate pr-3">
                          <span className="font-bold text-stone-800 dark:text-stone-200 font-sans">{p.name}</span>
                          <span className="text-[9px] text-muted-foreground ml-1.5">@{p.username}</span>
                        </div>
                        <span className="text-muted-foreground shrink-0">{p.email}</span>
                      </div>
                    ))}
                    {parsedInvestors.length > 5 && (
                      <div className="text-center py-1 text-[10px] text-muted-foreground">
                        And {parsedInvestors.length - 5} more records...
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Bulk Results Overview */}
              {bulkResults && (
                <div className="p-4 bg-emerald-50/30 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 rounded-xl text-xs space-y-2">
                  <p className="font-bold text-emerald-800 dark:text-emerald-300">Import Session Summary:</p>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
                    <div className="p-2 bg-emerald-50 dark:bg-emerald-900/40 rounded-lg">
                      <div className="text-emerald-800 dark:text-emerald-300">{bulkResults.total}</div>
                      <div className="text-[9px] text-emerald-600 dark:text-emerald-400">Processed</div>
                    </div>
                    <div className="p-2 bg-emerald-100 dark:bg-emerald-850 rounded-lg">
                      <div className="text-emerald-800 dark:text-emerald-200">{bulkResults.successCount}</div>
                      <div className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold">Imported</div>
                    </div>
                    <div className="p-2 bg-rose-50 dark:bg-rose-950/30 rounded-lg">
                      <div className="text-rose-800 dark:text-rose-400">{bulkResults.failCount}</div>
                      <div className="text-[9px] text-rose-500 dark:text-rose-400 font-bold">Failed</div>
                    </div>
                  </div>

                  {bulkResults.errors && bulkResults.errors.length > 0 && (
                    <div className="mt-2 text-[10px] space-y-1">
                      <p className="font-bold text-rose-700 dark:text-rose-400">Errors encountered:</p>
                      <div className="max-h-24 overflow-y-auto p-2 bg-rose-50/50 dark:bg-rose-950/20 rounded-lg border border-rose-100 dark:border-rose-900 divide-y divide-rose-100/55">
                        {bulkResults.errors.map((err, i) => (
                          <p key={i} className="py-1 text-rose-800 dark:text-rose-300">
                            Line {err.row}: {err.error}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-4 flex justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={bulkUploading || parsedInvestors.length === 0}
                onClick={handleBulkUploadInvestors}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-4 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
              >
                {bulkUploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Import accounts</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk actions for the selected accounts */}
      {selectedUserIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 w-full max-w-4xl -translate-x-1/2 px-4">
          <div role="toolbar" aria-label="Actions for selected accounts" className="flex flex-col gap-3 rounded-xl bg-primary p-3 shadow-lg ring-1 ring-secondary md:flex-row md:items-center md:justify-between">
            <p className="px-1 text-sm font-semibold text-primary">
              {selectedUserIds.length} selected
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  setBulkMessageForm({ subject: '', body: '' });
                  setIsBulkMessageModalOpen(true);
                }}
                className={secondaryBtn}
              >
                <Mail01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Message
              </button>
              {user.role === UserRole.ADMIN && (
                <button
                  onClick={async () => {
                    if (await confirmDialog({ title: `Send login details to ${selectedUserIds.length} ${selectedUserIds.length === 1 ? 'person' : 'people'}?`, description: 'Each person gets a new temporary password by email. Any password they use now stops working.', confirmText: 'Send login details' })) {
                      handleBulkAction('send-login-details');
                    }
                  }}
                  className={secondaryBtn}
                >
                  <Key01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Send login details
                </button>
              )}
              <button onClick={() => handleBulkAction('enable-account')} className={secondaryBtn}>Enable</button>
              <button
                onClick={async () => {
                  if (await confirmDialog({ title: `Disable ${selectedUserIds.length} ${selectedUserIds.length === 1 ? 'account' : 'accounts'}?`, description: 'They will not be able to sign in until re-enabled.', confirmText: 'Disable', destructive: true })) {
                    handleBulkAction('disable-account');
                  }
                }}
                className={secondaryBtn}
              >
                Disable
              </button>
              {user.role === UserRole.ADMIN && (
                <Dropdown.Root>
                  <AriaButton className={secondaryBtn}>Change role <ChevronDown className="size-4 text-fg-quaternary" aria-hidden="true" /></AriaButton>
                  <Dropdown.Popover placement="top right" className="w-48">
                    <Dropdown.Menu
                      onAction={async key => {
                        const role = String(key);
                        if (await confirmDialog({ title: `Make ${selectedUserIds.length} ${selectedUserIds.length === 1 ? 'person' : 'people'} ${roleLabel(role as UserRole).toLowerCase()}?`, description: 'This changes what they can see and do in the portal.', confirmText: 'Change role' })) {
                          handleBulkAction('update-role', role);
                        }
                      }}
                    >
                      <Dropdown.Item id={UserRole.INVESTOR} label="Investor" />
                      <Dropdown.Item id={UserRole.FARM_MANAGER} label="Farm manager" />
                      <Dropdown.Item id={UserRole.ADMIN} label="Admin" />
                    </Dropdown.Menu>
                  </Dropdown.Popover>
                </Dropdown.Root>
              )}
              <button onClick={() => setSelectedUserIds([])} className="h-10 cursor-pointer rounded-lg px-3 text-sm font-semibold text-tertiary hover:text-secondary">
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Notification Modal */}
      {isBulkMessageModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-primary rounded-xl ring-1 ring-secondary max-w-lg w-full shadow-xl p-6 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 shrink-0">
              <div className="flex items-center gap-2">
                <div>
                  <h3 className="text-lg font-semibold text-primary">Message selected people</h3>
                  <p className="text-[10px] text-muted-foreground mt-0.5">To {selectedUserIds.length} selected {selectedUserIds.length === 1 ? 'person' : 'people'}</p>
                </div>
              </div>
              <button 
                onClick={() => setIsBulkMessageModalOpen(false)}
                className="p-1 text-muted-foreground hover:text-gray-600 dark:hover:text-stone-300 rounded-lg cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSendBulkNotification} className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Notification Subject
                </label>
                <input
                  type="text"
                  required
                  value={bulkMessageForm.subject}
                  onChange={(e) => setBulkMessageForm(prev => ({ ...prev, subject: e.target.value }))}
                  placeholder="e.g. Q3 Farm Estate Yield Distribution Update"
                  className="w-full px-3 py-2.5 bg-muted/40 dark:bg-stone-800 border border-border dark:border-stone-700 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-ring text-foreground dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Message Body (Markdown/Text)
                </label>
                <textarea
                  required
                  rows={6}
                  value={bulkMessageForm.body}
                  onChange={(e) => setBulkMessageForm(prev => ({ ...prev, body: e.target.value }))}
                  placeholder="Write the broadcast message content here..."
                  className="w-full px-3 py-2.5 bg-muted/40 dark:bg-stone-800 border border-border dark:border-stone-700 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-ring text-foreground dark:text-stone-100 font-sans"
                />
              </div>

              <label className="flex items-start gap-2 text-xs text-foreground/80 dark:text-stone-300 cursor-pointer">
                <input type="checkbox" className="mt-0.5" checked={isMarketingBulk} onChange={(e) => setIsMarketingBulk(e.target.checked)} />
                <span>Promotional / marketing message (only sent to people who opted in to marketing)</span>
              </label>

              {/* Drag & Drop Attachment */}
              <div>
                <label className="block text-sm font-medium text-secondary mb-1.5">
                  Optional Document or Media Attachment
                </label>
                <div
                  onDragOver={handleBulkDragOver}
                  onDragLeave={handleBulkDragLeave}
                  onDrop={handleBulkDrop}
                  onClick={() => document.getElementById('bulk-msg-attachment-input')?.click()}
                  className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all duration-300 ${
                    isBulkDragging
                      ? 'border-(--brand-mid) bg-emerald-50/20 dark:border-(--brand-light) dark:bg-stone-800/40'
                      : 'border-border hover:border-(--brand-mid) bg-muted/40 hover:bg-stone-50/50 dark:border-stone-700 dark:bg-stone-800 dark:hover:border-(--brand-light)'
                  }`}
                >
                  <input
                    id="bulk-msg-attachment-input"
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleBulkFileChange(file);
                    }}
                  />
                  <Paperclip className={`h-6 w-6 mx-auto mb-1.5 transition-transform duration-300 ${isBulkDragging ? 'scale-110 text-(--brand-mid)' : 'text-muted-foreground'}`} />
                  <p className="text-[11px] font-semibold text-foreground/80 dark:text-stone-300">
                    {bulkMessageAttachment ? `Selected: ${bulkMessageAttachment.name}` : 'Drag & drop any PDF, image or spreadsheet here, or click to browse'}
                  </p>
                  <p className="text-[9px] text-muted-foreground mt-0.5">
                    {bulkMessageAttachment ? `${(bulkMessageAttachment.size / 1024).toFixed(1)} KB` : 'Supports images, documents and media up to 50MB'}
                  </p>
                </div>

                {bulkMessageAttachmentPreview && (
                  <div className="mt-3 p-3 bg-muted/50 dark:bg-stone-800 rounded-lg border border-stone-200/50 dark:border-stone-800 flex items-center justify-between">
                    <div className="flex items-center gap-2 overflow-hidden">
                      <FileText className="h-4 w-4 text-(--brand-mid) shrink-0" />
                      <span className="text-[11px] text-foreground/80 dark:text-stone-300 truncate">{bulkMessageAttachment?.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveBulkAttachment();
                      }}
                      className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg cursor-pointer transition"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-4 flex justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsBulkMessageModalOpen(false)}
                  className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkMessageLoading || selectedUserIds.length === 0}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-4 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {bulkMessageLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Send message</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Undo for the last bulk action */}
      {recentActionToast && (
        <div role="status" className="fixed bottom-6 right-6 z-50 w-full max-w-sm rounded-xl bg-primary p-4 shadow-lg ring-1 ring-secondary">
          <div className="flex items-start gap-3">
            <p className="flex-1 text-sm text-secondary">{recentActionToast.message}</p>
            <button onClick={() => setRecentActionToast(null)} className="cursor-pointer rounded-md p-1 text-fg-quaternary hover:text-fg-quaternary_hover" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-3 flex justify-end">
            <button onClick={handleUndoBulkAction} disabled={undoLoading} className={`${secondaryBtn} disabled:cursor-not-allowed disabled:opacity-60`}>
              {undoLoading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Undo className="size-4 text-fg-quaternary" aria-hidden="true" />} Undo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
