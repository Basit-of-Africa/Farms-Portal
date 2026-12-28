/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { INVESTOR_IMPORT_CSV_TEMPLATE } from '../utils/csvParser';
import React, { useState, useEffect } from 'react';
import { AlertCircle, CheckCircle, Download01, Edit01, Eye, EyeOff, Plus, RefreshCw01 as RefreshCw, Send01, SlashCircle01, Trash01, Upload01, X } from '@untitledui/icons';
import { Avatar } from '@/components/base/avatar/avatar';
import { Badge, BadgeWithDot } from '@/components/base/badges/badges';
import { Dropdown } from '@/components/base/dropdown/dropdown';
import { cx } from '@/utils/cx';
import { PageTitle } from './ui/summary';
import { Card, EmptyNote } from './dashboard/kit';
import { User, UserRole, SystemSettings } from '../types';
import { useConfirm } from './ui/confirm';
import DangerZone from './DangerZone';
import DataHealthCard from './DataHealthCard';
import SpareAccountsCard from './SpareAccountsCard';
import RepliesSettingsCard from './RepliesSettingsCard';
import BrandingSettingsCard from './BrandingSettingsCard';
import { useBranding, fileSlug } from '../lib/branding';

interface SettingsViewProps {
  user: User;
  token: string;
  triggerRefreshSignal?: () => void;
  refreshSignal?: number;
}

type SettingsTab = 'config' | 'backups' | 'roles' | 'branding' | 'emails';

export default function SettingsView({ user, token, triggerRefreshSignal, refreshSignal }: SettingsViewProps) {
  const { branding } = useBranding();
  const confirmDialog = useConfirm();
  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>('config');

  // --- Theme / Settings State ---
  const [sysSettings, setSysSettings] = useState<SystemSettings | null>(null);
  const [loadingSysSettings, setLoadingSysSettings] = useState<boolean>(false);
  const [saveSysSuccess, setSaveSysSuccess] = useState<string | null>(null);
  const [saveSysError, setSaveSysError] = useState<string | null>(null);
  const [newCropTag, setNewCropTag] = useState<string>('');

  // --- Backup States ---
  const [backups, setBackups] = useState<any[]>([]);
  const [loadingBackups, setLoadingBackups] = useState<boolean>(false);
  const [backupsError, setBackupsError] = useState<string | null>(null);
  const [backupsSuccessMessage, setBackupsSuccessMessage] = useState<string | null>(null);
  const [triggeringBackup, setTriggeringBackup] = useState<boolean>(false);
  const [exportingDb, setExportingDb] = useState<boolean>(false);
  const [importingDb, setImportingDb] = useState<boolean>(false);
  const [dbStatus, setDbStatus] = useState<any>(null);
  const [loadingDbStatus, setLoadingDbStatus] = useState<boolean>(false);

  // --- Role / Users States ---
  const [usersList, setUsersList] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [showAddUserForm, setShowAddUserForm] = useState<boolean>(false);
  const [newUserSuccess, setNewUserSuccess] = useState<string | null>(null);

  // New User Form Fields
  const [newUsername, setNewUsername] = useState<string>('');
  const [newFullName, setNewFullName] = useState<string>('');
  const [newUserEmail, setNewUserEmail] = useState<string>('');
  const [newUserPhone, setNewUserPhone] = useState<string>('');
  const [newUserRole, setNewUserRole] = useState<UserRole>(UserRole.INVESTOR);
  const [newUserPassword, setNewUserPassword] = useState<string>('');
  const [showUserPassword, setShowUserPassword] = useState<boolean>(false);
  const [creatingUser, setCreatingUser] = useState<boolean>(false);

  // Editing User Form Fields
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editUsername, setEditUsername] = useState<string>('');
  const [editFullName, setEditFullName] = useState<string>('');
  const [editUserEmail, setEditUserEmail] = useState<string>('');
  const [editUserPhone, setEditUserPhone] = useState<string>('');
  const [editUserRole, setEditUserRole] = useState<UserRole>(UserRole.INVESTOR);
  const [editUserPassword, setEditUserPassword] = useState<string>('');
  const [showEditPassword, setShowEditPassword] = useState<boolean>(false);
  const [updatingUser, setUpdatingUser] = useState<boolean>(false);

  // --- Email Configurations States ---
  const [emailServiceType, setEmailServiceType] = useState<'simulation' | 'smtp' | 'brevo'>('simulation');
  const [smtpHost, setSmtpHost] = useState<string>('');
  const [smtpPort, setSmtpPort] = useState<number>(587);
  const [smtpSecure, setSmtpSecure] = useState<boolean>(false);
  const [smtpUser, setSmtpUser] = useState<string>('');
  const [smtpPass, setSmtpPass] = useState<string>('');
  const [smtpFrom, setSmtpFrom] = useState<string>('');
  const [brevoApiKey, setBrevoApiKey] = useState<string>('');
  const [brevoSenderEmail, setBrevoSenderEmail] = useState<string>('');
  const [brevoSenderName, setBrevoSenderName] = useState<string>('');

  const [testRecipientEmail, setTestRecipientEmail] = useState<string>('');
  const [testingEmail, setTestingEmail] = useState<boolean>(false);
  const [testEmailSuccess, setTestEmailSuccess] = useState<string | null>(null);
  const [testEmailError, setTestEmailError] = useState<string | null>(null);
  const [savingEmailConfig, setSavingEmailConfig] = useState<boolean>(false);

  useEffect(() => {
    if (sysSettings) {
      setEmailServiceType(sysSettings.emailServiceType || 'simulation');
      setSmtpHost(sysSettings.smtpHost || '');
      setSmtpPort(sysSettings.smtpPort !== undefined ? sysSettings.smtpPort : 587);
      setSmtpSecure(sysSettings.smtpSecure !== undefined ? sysSettings.smtpSecure : false);
      setSmtpUser(sysSettings.smtpUser || '');
      setSmtpPass(sysSettings.smtpPass || '');
      setSmtpFrom(sysSettings.smtpFrom || '');
      setBrevoApiKey(sysSettings.brevoApiKey || '');
      setBrevoSenderEmail(sysSettings.brevoSenderEmail || '');
      setBrevoSenderName(sysSettings.brevoSenderName || sysSettings.companyName || '');
    }
  }, [sysSettings]);

  // --- Fetch Operations ---
  const fetchSysSettings = async () => {
    try {
      setLoadingSysSettings(true);
      setSaveSysError(null);
      const res = await fetch('/api/admin/settings', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Could not fetch system settings configuration');
      const data = await res.json();
      setSysSettings(data);
    } catch (err: any) {
      setSaveSysError(err.message || 'Error occurred fetching configurations.');
    } finally {
      setLoadingSysSettings(false);
    }
  };

  const fetchDbStatus = async () => {
    try {
      setLoadingDbStatus(true);
      const res = await fetch('/api/admin/db-status', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDbStatus(data);
      }
    } catch (err) {
      console.warn('Failed to load DB status:', err);
    } finally {
      setLoadingDbStatus(false);
    }
  };

  const fetchBackups = async () => {
    try {
      setLoadingBackups(true);
      setBackupsError(null);
      const res = await fetch('/api/admin/backups', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Could not load system backups directory');
      const data = await res.json();
      setBackups(data);
    } catch (err: any) {
      setBackupsError(err.message || 'Error fetching system backups');
    } finally {
      setLoadingBackups(false);
    }
  };

  const fetchUsersList = async () => {
    try {
      setLoadingUsers(true);
      setUsersError(null);
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Could not load registered systems credentials');
      const data = await res.json();
      setUsersList(data);
    } catch (err: any) {
      setUsersError(err.message || 'Error loading system accounts list');
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    fetchSysSettings();
    fetchDbStatus();
    fetchBackups();
    fetchUsersList();
  }, [token, refreshSignal]);

  // Save Settings handler
  const handleSaveSettings = async (updatedSettings: SystemSettings) => {
    try {
      setSaveSysSuccess(null);
      setSaveSysError(null);
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(updatedSettings)
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to update system settings');
      }
      const data = await res.json();
      setSysSettings(data);
      setSaveSysSuccess('Settings saved.');
      if (triggerRefreshSignal) {
        triggerRefreshSignal();
      }
      // Re-trigger DB status lookups in case DB mode was adjusted on the fly
      setTimeout(fetchDbStatus, 1000);
    } catch (err: any) {
      setSaveSysError(err.message || 'Error occurred while saving settings.');
    }
  };

  const handleSaveEmailConfig = async () => {
    if (!sysSettings) return;
    try {
      setSavingEmailConfig(true);
      setSaveSysSuccess(null);
      setSaveSysError(null);

      const updatedSettings: SystemSettings = {
        ...sysSettings,
        emailServiceType,
        smtpHost,
        smtpPort,
        smtpSecure,
        smtpUser,
        smtpPass,
        smtpFrom,
        brevoApiKey,
        brevoSenderEmail,
        brevoSenderName
      };

      await handleSaveSettings(updatedSettings);
    } catch (err: any) {
      setSaveSysError(err.message || 'Failed to save email configuration.');
    } finally {
      setSavingEmailConfig(false);
    }
  };

  const handleTestEmail = async () => {
    if (!testRecipientEmail) {
      setTestEmailError('Please enter a recipient email address to send the test.');
      return;
    }
    try {
      setTestingEmail(true);
      setTestEmailSuccess(null);
      setTestEmailError(null);

      const res = await fetch('/api/admin/email/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          emailServiceType,
          smtpHost,
          smtpPort,
          smtpSecure,
          smtpUser,
          smtpPass,
          smtpFrom,
          brevoApiKey,
          brevoSenderEmail,
          brevoSenderName,
          testRecipient: testRecipientEmail
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to dispatch test email');
      }

      setTestEmailSuccess(data.message || 'Test email dispatched successfully! Look up the outbox logs or your inbox.');
    } catch (err: any) {
      setTestEmailError(err.message || 'Error occurred while executing test delivery.');
    } finally {
      setTestingEmail(false);
    }
  };

  // Triggers manual system backup snapshot
  const handleTriggerBackup = async () => {
    if (triggeringBackup) return;
    try {
      setTriggeringBackup(true);
      setBackupsError(null);
      setBackupsSuccessMessage(null);
      const res = await fetch('/api/admin/backups/create', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Backup creation failed in processing engine');
      const data = await res.json();
      setBackups(data.logs || []);
      setBackupsSuccessMessage('System database snapshot archived successfully. Reference timestamp recorded.');
      fetchDbStatus();
    } catch (err: any) {
      setBackupsError(err.message || 'Error executing DB snapshot compilation.');
    } finally {
      setTriggeringBackup(false);
    }
  };

  const handleDownloadWizardCsvTemplate = () => {
    const csvContent = 
      INVESTOR_IMPORT_CSV_TEMPLATE;
      
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'unified_setup_wizard_template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadWizardJsonTemplate = () => {
    const jsonContent = JSON.stringify([
      {
        "username": "benson_oil",
        "name": "Olumide Benson",
        "email": "benson@oilpalm.com",
        "phone": "+2348031111111",
        "password": "BensonSecret2026",
        "farmEstate": "Example Oil Palm Estate",
        "farmLocation": "Akure",
        "farmState": "Ondo",
        "farmDescription": "Premium oil palm cultivation estate",
        "farmDateEstablished": "2025-01-15",
        "plotNumber": "P-101",
        "sizeHectares": 2.5,
        "sizeUnit": "acre",
        "cropType": "Oil Palm",
        "investmentAmount": 5000000
      },
      {
        "username": "chioma_farm",
        "name": "Chioma Adeleke",
        "email": "chioma@realestate.com",
        "phone": "+2348052222222",
        "password": "ChiomaPass99",
        "farmEstate": "Ondo Cocoa Hills",
        "farmLocation": "Ondo Rural",
        "farmState": "Ondo",
        "farmDescription": "Organic high-yield cocoa farm estate",
        "farmDateEstablished": "2024-11-01",
        "plotNumber": "",
        "sizeHectares": 1.2,
        "sizeUnit": "plot",
        "cropType": "Cocoa",
        "investmentAmount": 1800000
      }
    ], null, 2);

    const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'unified_setup_wizard_template.json');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export Complete Database (.json)
  const handleExportDatabase = async () => {
    if (exportingDb) return;
    try {
      setExportingDb(true);
      setBackupsError(null);
      setBackupsSuccessMessage(null);
      
      const res = await fetch('/api/admin/database/export', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!res.ok) throw new Error('Database export failed on server');
      
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileSlug(branding)}-system-backup-${new Date().toISOString().split('T')[0]}-${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      
      setBackupsSuccessMessage('System database structure and real user data exported successfully as a JSON file download.');
    } catch (err: any) {
      setBackupsError(err.message || 'Error occurred while exporting database.');
    } finally {
      setExportingDb(false);
    }
  };

  // Restore / Import Database (.json)
  const handleImportDatabase = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (importingDb) return;
    
    const inputElement = e.target;
    
    if (!(await confirmDialog({ title: 'Replace the whole database with this backup?', description: 'All current farms, users, settings, financial records and email logs are overwritten. Privacy and audit records are merged and kept. This cannot be undone.', confirmText: 'Restore backup', destructive: true, requireText: 'RESTORE' }))) {
      inputElement.value = '';
      return;
    }
    
    try {
      setImportingDb(true);
      setBackupsError(null);
      setBackupsSuccessMessage(null);
      
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          
          const res = await fetch('/api/admin/database/import', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ db: parsed.db || parsed })
          });
          
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Database restoration endpoint failed');
          }
          
          setBackupsSuccessMessage(data.message || 'System database fully restored and synchronized successfully!');
          
          if (triggerRefreshSignal) {
            triggerRefreshSignal();
          }
          
          fetchDbStatus();
          
          const logsRes = await fetch('/api/admin/backups', {
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (logsRes.ok) {
            const logsData = await logsRes.json();
            setBackups(logsData);
          }
        } catch (innerErr: any) {
          setBackupsError(`Failed to parse or upload file: ${innerErr.message}`);
        } finally {
          setImportingDb(false);
          inputElement.value = '';
        }
      };
      
      reader.onerror = () => {
        setBackupsError('Error reading backup file.');
        setImportingDb(false);
        inputElement.value = '';
      };
      
      reader.readAsText(file);
    } catch (err: any) {
      setBackupsError(err.message || 'Error occurred during database import.');
      setImportingDb(false);
      inputElement.value = '';
    }
  };

  // Register New User Handler
  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newFullName.trim() || !newUserEmail.trim()) {
      setUsersError('Please supply all required profile configuration fields.');
      return;
    }

    try {
      setCreatingUser(true);
      setUsersError(null);
      setNewUserSuccess(null);

      const res = await fetch('/api/users/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          username: newUsername.trim(),
          name: newFullName.trim(),
          email: newUserEmail.trim(),
          phone: newUserPhone.trim(),
          role: newUserRole,
          password: newUserPassword
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to generate user credential profile');
      }

      const created = await res.json();
      setNewUserSuccess(`User "${newFullName}" provisioned. Temporary password: ${created.temporaryPassword} (also sent in the welcome email; the user must change it at first sign-in).`);
      
      // Reset Fields
      setNewUsername('');
      setNewFullName('');
      setNewUserEmail('');
      setNewUserPhone('');
      setNewUserRole(UserRole.INVESTOR);
      setNewUserPassword('');
      setShowUserPassword(false);
      setShowAddUserForm(false);
      
      // Refresh User List
      fetchUsersList();
      if (triggerRefreshSignal) triggerRefreshSignal();
    } catch (err: any) {
      setUsersError(err.message || 'Failed to complete role credential registration.');
    } finally {
      setCreatingUser(false);
    }
  };

  const startEditingUser = (targetUser: User) => {
    setEditingUser(targetUser);
    setEditUsername(targetUser.username);
    setEditFullName(targetUser.name);
    setEditUserEmail(targetUser.email);
    setEditUserPhone(targetUser.phone || '');
    setEditUserRole(targetUser.role);
    setEditUserPassword('');
    setShowEditPassword(false);
    // Hide register form to prevent overlap clutter
    setShowAddUserForm(false);
    // Clear alerts
    setUsersError(null);
    setNewUserSuccess(null);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editUsername.trim() || !editFullName.trim() || !editUserEmail.trim()) {
      setUsersError('Please supply all required profile configuration fields.');
      return;
    }

    try {
      setUpdatingUser(true);
      setUsersError(null);
      setNewUserSuccess(null);

      const res = await fetch(`/api/admin/users/${editingUser.id}/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          username: editUsername.trim(),
          name: editFullName.trim(),
          email: editUserEmail.trim(),
          phone: editUserPhone.trim(),
          role: editUserRole,
          password: editUserPassword && editUserPassword.trim() !== '' ? editUserPassword : undefined
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to update user profile');
      }

      await res.json();
      setNewUserSuccess(`User profile for "${editFullName}" updated successfully.`);
      
      // Reset editing states
      setEditingUser(null);
      
      // Refresh User List
      fetchUsersList();
      if (triggerRefreshSignal) triggerRefreshSignal();
    } catch (err: any) {
      setUsersError(err.message || 'Failed to complete user configuration update.');
    } finally {
      setUpdatingUser(false);
    }
  };

  // Toggle User Active Status
  const handleToggleUserActive = async (targetUser: User) => {
    if (targetUser.id === user.id) {
      setUsersError('You cannot deactivate your own super admin account.');
      return;
    }

    try {
      setUsersError(null);
      setNewUserSuccess(null);

      const res = await fetch(`/api/admin/users/${targetUser.id}/toggle-active`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to toggle account activation status');
      }

      await res.json();
      setNewUserSuccess(`Account activation status for "${targetUser.name}" updated successfully.`);
      
      // Refresh list
      fetchUsersList();
      if (triggerRefreshSignal) triggerRefreshSignal();
    } catch (err: any) {
      setUsersError(err.message || 'Error updating account status.');
    }
  };

  // Delete User
  const handleDeleteUser = async (targetUser: User) => {
    if (targetUser.id === user.id) {
      setUsersError('You cannot delete your own super admin account.');
      return;
    }

    if (!(await confirmDialog({ title: `Delete ${targetUser.name}?`, description: 'This permanently removes the account and revokes access immediately. It cannot be undone.', confirmText: 'Delete user', destructive: true }))) {
      return;
    }

    try {
      setUsersError(null);
      setNewUserSuccess(null);

      const res = await fetch(`/api/admin/users/${targetUser.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to delete account');
      }

      setNewUserSuccess(`Account "${targetUser.name}" has been permanently deleted.`);
      
      // Refresh list
      fetchUsersList();
      if (triggerRefreshSignal) triggerRefreshSignal();
    } catch (err: any) {
      setUsersError(err.message || 'Error deleting user.');
    }
  };

  // Clear Alert Messages
  useEffect(() => {
    if (saveSysSuccess) {
      const timer = setTimeout(() => setSaveSysSuccess(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [saveSysSuccess]);

  useEffect(() => {
    if (backupsSuccessMessage) {
      const timer = setTimeout(() => setBackupsSuccessMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [backupsSuccessMessage]);

  useEffect(() => {
    if (newUserSuccess) {
      const timer = setTimeout(() => setNewUserSuccess(null), 7000);
      return () => clearTimeout(timer);
    }
  }, [newUserSuccess]);

  return (
    <div id="settings-view" className="flex flex-col gap-6">
      <PageTitle title="Settings" subtitle="Payout rules, backups, staff accounts, branding and email." />

      <div className="relative overflow-x-auto border-b border-secondary" role="tablist" aria-label="Settings sections">
        <div className="flex gap-6">
          {SETTINGS_TABS.map(t => (
            <button
              key={t.id}
              id={`btn-subtab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={activeSubTab === t.id}
              onClick={() => setActiveSubTab(t.id)}
              className={cx(
                '-mb-px shrink-0 border-b-2 px-1 pb-3 text-sm font-semibold whitespace-nowrap cursor-pointer',
                activeSubTab === t.id ? 'border-brand-solid text-brand-secondary' : 'border-transparent text-tertiary hover:text-secondary'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-6">
        {activeSubTab === 'config' && (
          loadingSysSettings || !sysSettings ? (
            <Card><EmptyNote>Loading settings…</EmptyNote></Card>
          ) : (
            <>
              {saveSysSuccess && <Notice tone="success">{saveSysSuccess}</Notice>}
              {saveSysError && <Notice tone="error">{saveSysError}</Notice>}

              <Card title="Payouts">
                <SettingRow
                  label="Minimum return for a payout"
                  description="A payout with a lower return than this is refused, to catch typing mistakes. Set to 0 to allow any return."
                >
                  <div className="flex items-center gap-2">
                    <input
                      id="setting-min-roi"
                      type="number"
                      step="0.1"
                      min="0"
                      value={sysSettings.minimumPayoutRoi ?? ''}
                      onChange={(e) => setSysSettings({ ...sysSettings, minimumPayoutRoi: parseFloat(e.target.value) || 0 })}
                      onBlur={() => handleSaveSettings({ ...sysSettings, minimumPayoutRoi: sysSettings.minimumPayoutRoi })}
                      className={cx(inputCls, 'w-28')}
                      aria-label="Minimum return for a payout, in percent"
                    />
                    <span className="text-sm text-tertiary">%</span>
                  </div>
                </SettingRow>
              </Card>

              <Card title="Notifications" bodyClassName="p-0 md:p-0">
                <div className="divide-y divide-secondary">
                  <ToggleRow
                    id="btn-toggle-notifications"
                    label="Notifications in the portal"
                    description="Show new updates, payouts and messages in the bell menu."
                    checked={!!sysSettings.enableNotifications}
                    onChange={v => handleSaveSettings({ ...sysSettings, enableNotifications: v })}
                  />
                  <ToggleRow
                    id="btn-toggle-emails"
                    label="Send emails"
                    description="When off, emails are only recorded under Messages and not delivered. Turn on once Brevo is set up under Email."
                    checked={!!sysSettings.enableEmailSimulation}
                    onChange={v => handleSaveSettings({ ...sysSettings, enableEmailSimulation: v })}
                  />
                </div>
              </Card>

              <Card title="Crops" subtitle="The crops offered when you add a farm or record a payout.">
                <div className="flex flex-col gap-4">
                  {sysSettings.allowedCrops && sysSettings.allowedCrops.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {sysSettings.allowedCrops.map((crop) => (
                        <span key={crop} className="inline-flex items-center gap-1 rounded-lg bg-primary py-1 pr-1 pl-2.5 text-sm font-medium text-secondary ring-1 ring-primary ring-inset">
                          {crop}
                          <button
                            type="button"
                            onClick={() => handleSaveSettings({ ...sysSettings, allowedCrops: sysSettings.allowedCrops.filter(c => c !== crop) })}
                            className="rounded p-1 text-fg-quaternary hover:bg-primary_hover hover:text-error-primary cursor-pointer"
                            aria-label={`Remove ${crop}`}
                          >
                            <X className="size-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-tertiary">No crops yet. Until you add some, crops are typed in by hand.</p>
                  )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const name = newCropTag.trim();
                      if (!name) return;
                      const original = sysSettings.allowedCrops || [];
                      if (original.some(c => c.toLowerCase() === name.toLowerCase())) {
                        setSaveSysError(`"${name}" is already in the list.`);
                        return;
                      }
                      setNewCropTag('');
                      handleSaveSettings({ ...sysSettings, allowedCrops: [...original, name] });
                    }}
                    className="flex max-w-md gap-2"
                  >
                    <input
                      type="text"
                      value={newCropTag}
                      onChange={(e) => setNewCropTag(e.target.value)}
                      className={cx(inputCls, 'flex-1')}
                      placeholder="e.g. Cocoa"
                      aria-label="New crop"
                    />
                    <button type="submit" className={secondaryBtn}><Plus className="size-4" /> Add crop</button>
                  </form>
                </div>
              </Card>
            </>
          )
        )}

        {activeSubTab === 'backups' && (
          <>
            {backupsSuccessMessage && <Notice tone="success">{backupsSuccessMessage}</Notice>}
            {backupsError && <Notice tone="error">{backupsError}</Notice>}

            <Card
              title="Download a backup"
              subtitle="A single file with everything in the portal. Download one regularly and keep it somewhere safe, such as your own Google Drive."
            >
              <div className="flex flex-wrap items-center gap-3">
                <button id="btn-export-db-file" type="button" onClick={handleExportDatabase} disabled={exportingDb} className={primaryBtn}>
                  {exportingDb ? <RefreshCw className="size-4 animate-spin" /> : <Download01 className="size-4" />} Download backup
                </button>
                <input type="file" id="db-file-upload-input" accept=".json" onChange={handleImportDatabase} disabled={importingDb} className="sr-only" />
                <label htmlFor="db-file-upload-input" className={cx(secondaryBtn, importingDb && 'pointer-events-none opacity-50')}>
                  {importingDb ? <RefreshCw className="size-4 animate-spin" /> : <Upload01 className="size-4" />} Restore from a backup
                </label>
              </div>
              <p className="mt-3 text-sm text-tertiary">Restoring replaces everything currently in the portal with the contents of the file.</p>
            </Card>

            <Card title="Storage" bodyClassName="p-0 md:p-0">
              <div className="divide-y divide-secondary">
                <SettingRow
                  inset
                  label="Where data is stored"
                  description={dbStatus ? (dbStatus.usePostgres || dbStatus.connectionType === 'PostgreSQL' ? 'Currently using the cloud database.' : 'Currently using a file on the server.') : undefined}
                >
                  {sysSettings ? (
                    <select
                      value={sysSettings.databaseMode}
                      onChange={(e) => handleSaveSettings({ ...sysSettings, databaseMode: e.target.value as any })}
                      className={cx(inputCls, 'w-full sm:w-72 cursor-pointer')}
                      aria-label="Where data is stored"
                    >
                      <option value="auto">Cloud database, file as fallback</option>
                      <option value="local_json">File on the server only</option>
                      <option value="postgres_forced">Cloud database only</option>
                    </select>
                  ) : <span className="text-sm text-tertiary">—</span>}
                </SettingRow>
                {dbStatus?.firebase?.initialized && (
                  <SettingRow inset label="Firebase" description={dbStatus.firebase.projectId ? `Project ${dbStatus.firebase.projectId}` : undefined}>
                    {dbStatus.firebase.diagnosticResult?.canConnect
                      ? <BadgeWithDot type="modern" color="success" size="sm">Connected</BadgeWithDot>
                      : <BadgeWithDot type="modern" color="error" size="sm">Can't connect</BadgeWithDot>}
                  </SettingRow>
                )}
              </div>
            </Card>

            <Card
              title="Copies on the server"
              subtitle="Kept on the hosting server only. Free hosting can wipe these when it restarts, so download a backup as well."
              action={
                <button id="btn-create-backup-snap" type="button" onClick={handleTriggerBackup} disabled={triggeringBackup} className={secondaryBtn}>
                  {triggeringBackup && <RefreshCw className="size-4 animate-spin" />} Save a copy now
                </button>
              }
              bodyClassName="p-0 md:p-0"
            >
              {loadingBackups ? (
                <EmptyNote>Loading…</EmptyNote>
              ) : backups && backups.length > 0 ? (
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left">
                    <thead className="border-b border-secondary bg-secondary">
                      <tr>
                        <th className={thCls}>File</th>
                        <th className={thCls}>Made</th>
                        <th className={thCls}>Created</th>
                        <th className={cx(thCls, 'text-right')}>Size</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-secondary">
                      {backups.map((bk, i) => (
                        <tr key={bk.id || i}>
                          <td className={cx(tdCls, 'max-w-[240px] truncate font-medium text-primary')}>{bk.fileName || '—'}</td>
                          <td className={tdCls}>{bk.backupType === 'manual' || !bk.backupType ? 'By hand' : 'Automatically'}</td>
                          <td className={cx(tdCls, 'whitespace-nowrap')}>{(bk.timestamp || bk.createdAt) ? new Date(bk.timestamp || bk.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                          <td className={cx(tdCls, 'text-right')}>{bk.fileSize || bk.fileSizeFormatted || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyNote>No copies yet.</EmptyNote>
              )}
            </Card>

            <Card title="Import templates" subtitle="Spreadsheets for adding many investors, estates and farms at once. Use them with Import spreadsheet on the Overview page.">
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={handleDownloadWizardCsvTemplate} className={secondaryBtn}><Download01 className="size-4" /> CSV template</button>
                <button type="button" onClick={handleDownloadWizardJsonTemplate} className={secondaryBtn}><Download01 className="size-4" /> JSON template</button>
              </div>
            </Card>
          </>
        )}

        {activeSubTab === 'backups' && (
          <>
            <DataHealthCard token={token} />
            <SpareAccountsCard token={token} />
            <DangerZone token={token} onDone={triggerRefreshSignal} />
          </>
        )}

        {activeSubTab === 'roles' && (
          <>
            {usersError && <Notice tone="error">{usersError}</Notice>}
            {newUserSuccess && <Notice tone="success">{newUserSuccess}</Notice>}

            {showAddUserForm && (
              <Card title="New account" subtitle="They can sign in straight away with this username and password.">
                <form onSubmit={handleRegisterUser} className="flex flex-col gap-5">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field label="Full name">
                      <input type="text" required value={newFullName} onChange={(e) => setNewFullName(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Username" hint="Lower case, no spaces.">
                      <input type="text" required value={newUsername} onChange={(e) => setNewUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))} className={inputCls} />
                    </Field>
                    <Field label="Email">
                      <input type="email" required value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Phone (optional)">
                      <input type="tel" value={newUserPhone} onChange={(e) => setNewUserPhone(e.target.value)} className={inputCls} placeholder="+234 812 345 6789" />
                    </Field>
                    <Field label="Role">
                      <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value as UserRole)} className={cx(inputCls, 'cursor-pointer')}>
                        {ROLE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </Field>
                    <Field label="Password">
                      <PasswordInput value={newUserPassword} onChange={setNewUserPassword} shown={showUserPassword} onToggle={() => setShowUserPassword(!showUserPassword)} required />
                    </Field>
                  </div>
                  <div className="flex justify-end gap-3">
                    <button id="btn-cancel-add-user" type="button" onClick={() => setShowAddUserForm(false)} className={secondaryBtn}>Cancel</button>
                    <button id="btn-submit-add-user" type="submit" disabled={creatingUser} className={primaryBtn}>
                      {creatingUser && <RefreshCw className="size-4 animate-spin" />} Create account
                    </button>
                  </div>
                </form>
              </Card>
            )}

            {editingUser && (
              <Card title={`Edit ${editingUser.name}`} subtitle="Leave the password blank to keep the current one.">
                <form onSubmit={handleUpdateUser} className="flex flex-col gap-5">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field label="Full name">
                      <input type="text" required value={editFullName} onChange={(e) => setEditFullName(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Username">
                      <input type="text" required value={editUsername} onChange={(e) => setEditUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))} className={inputCls} />
                    </Field>
                    <Field label="Email">
                      <input type="email" required value={editUserEmail} onChange={(e) => setEditUserEmail(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Phone (optional)">
                      <input type="tel" value={editUserPhone} onChange={(e) => setEditUserPhone(e.target.value)} className={inputCls} />
                    </Field>
                    <Field label="Role">
                      <select value={editUserRole} onChange={(e) => setEditUserRole(e.target.value as UserRole)} className={cx(inputCls, 'cursor-pointer')}>
                        {ROLE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </Field>
                    <Field label="New password (optional)">
                      <PasswordInput value={editUserPassword} onChange={setEditUserPassword} shown={showEditPassword} onToggle={() => setShowEditPassword(!showEditPassword)} />
                    </Field>
                  </div>
                  <div className="flex justify-end gap-3">
                    <button type="button" onClick={() => setEditingUser(null)} className={secondaryBtn}>Cancel</button>
                    <button type="submit" disabled={updatingUser} className={primaryBtn}>
                      {updatingUser && <RefreshCw className="size-4 animate-spin" />} Save changes
                    </button>
                  </div>
                </form>
              </Card>
            )}

            <Card
              title="Accounts"
              subtitle="Everyone who can sign in. Investors are also listed on the Investors page."
              action={!showAddUserForm && (
                <button
                  id="btn-toggle-add-user-form"
                  type="button"
                  onClick={() => { setShowAddUserForm(true); setEditingUser(null); setUsersError(null); setNewUserSuccess(null); }}
                  className={primaryBtn}
                >
                  <Plus className="size-4" /> New account
                </button>
              )}
              bodyClassName="p-0 md:p-0"
            >
              {loadingUsers ? (
                <EmptyNote>Loading…</EmptyNote>
              ) : usersList && usersList.length > 0 ? (
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left">
                    <thead className="border-b border-secondary bg-secondary">
                      <tr>
                        <th className={thCls}>Name</th>
                        <th className={thCls}>Role</th>
                        <th className={thCls}>Contact</th>
                        <th className={thCls}>Sign-in</th>
                        <th className={thCls}><span className="sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-secondary">
                      {usersList.map((usr) => {
                        const self = usr.id === user.id;
                        return (
                          <tr key={usr.id}>
                            <td className={tdCls}>
                              <div className="flex items-center gap-3">
                                <Avatar size="sm" initials={usr.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()} alt="" />
                                <div>
                                  <span className="block font-medium text-primary">{usr.name}{self && <span className="font-normal text-tertiary"> (you)</span>}</span>
                                  <span className="block">@{usr.username}</span>
                                </div>
                              </div>
                            </td>
                            <td className={tdCls}>
                              <Badge type="color" color={usr.role === UserRole.ADMIN ? 'brand' : usr.role === UserRole.FARM_MANAGER ? 'blue' : 'gray'} size="sm">{roleName(usr.role)}</Badge>
                            </td>
                            <td className={tdCls}>
                              <span className="block">{usr.email}</span>
                              {usr.phone && <span className="block text-xs">{usr.phone}</span>}
                            </td>
                            <td className={tdCls}>
                              {usr.isActive !== false
                                ? <BadgeWithDot type="modern" color="success" size="sm">Allowed</BadgeWithDot>
                                : <BadgeWithDot type="modern" color="gray" size="sm">Disabled</BadgeWithDot>}
                            </td>
                            <td className={cx(tdCls, 'w-12 text-right')}>
                              <Dropdown.Root>
                                <Dropdown.DotsButton aria-label={`Actions for ${usr.name}`} />
                                <Dropdown.Popover className="w-52">
                                  <Dropdown.Menu
                                    disabledKeys={self ? ['toggle', 'delete'] : []}
                                    onAction={key => {
                                      if (key === 'edit') { startEditingUser(usr); setShowAddUserForm(false); }
                                      else if (key === 'toggle') handleToggleUserActive(usr);
                                      else if (key === 'delete') handleDeleteUser(usr);
                                    }}
                                  >
                                    <Dropdown.Item id="edit" icon={Edit01} label="Edit" />
                                    <Dropdown.Item id="toggle" icon={usr.isActive !== false ? SlashCircle01 : CheckCircle} label={usr.isActive !== false ? 'Disable sign-in' : 'Allow sign-in'} />
                                    <Dropdown.Separator />
                                    <Dropdown.Item id="delete" icon={Trash01} label="Delete account" className="[&_*]:text-error-primary" />
                                  </Dropdown.Menu>
                                </Dropdown.Popover>
                              </Dropdown.Root>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyNote>No accounts found.</EmptyNote>
              )}
            </Card>
          </>
        )}

        {activeSubTab === 'branding' && (
          loadingSysSettings || !sysSettings ? (
            <Card><EmptyNote>Loading settings…</EmptyNote></Card>
          ) : (
            <>
              {saveSysSuccess && <Notice tone="success">{saveSysSuccess}</Notice>}
              {saveSysError && <Notice tone="error">{saveSysError}</Notice>}

              <BrandingSettingsCard token={token} settings={sysSettings} onSaved={fetchSysSettings} />

              <Card title="Portal name" subtitle="Changes are saved when you leave the field.">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label="Portal name" hint="Used in emails and the browser tab.">
                    <input
                      type="text"
                      value={sysSettings.portalName || ''}
                      onChange={(e) => setSysSettings({ ...sysSettings, portalName: e.target.value })}
                      onBlur={() => handleSaveSettings({ ...sysSettings, portalName: sysSettings.portalName })}
                      className={inputCls}
                      placeholder="e.g. Green Valley Farms portal"
                    />
                  </Field>
                  <Field label="Name in the menu" hint="Shown at the top of the side menu. Keep it short.">
                    <input
                      type="text"
                      value={sysSettings.logoText || ''}
                      onChange={(e) => setSysSettings({ ...sysSettings, logoText: e.target.value })}
                      onBlur={() => handleSaveSettings({ ...sysSettings, logoText: sysSettings.logoText })}
                      className={inputCls}
                      placeholder="e.g. Green Valley"
                    />
                  </Field>
                </div>
              </Card>

              <Card title="Announcement" subtitle="A one-line message shown at the top of every page, for example planned maintenance.">
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="md:col-span-2">
                      <Field label="Message">
                        <input
                          type="text"
                          value={sysSettings.announcementBanner || ''}
                          onChange={(e) => setSysSettings({ ...sysSettings, announcementBanner: e.target.value })}
                          onBlur={() => handleSaveSettings({ ...sysSettings, announcementBanner: sysSettings.announcementBanner })}
                          className={inputCls}
                          placeholder="e.g. The portal will be offline on Saturday from 8 to 10 am."
                        />
                      </Field>
                    </div>
                    <Field label="Show it as">
                      <select
                        value={sysSettings.bannerType}
                        onChange={(e) => handleSaveSettings({ ...sysSettings, bannerType: e.target.value as any })}
                        className={cx(inputCls, 'cursor-pointer')}
                      >
                        <option value="none">Hidden</option>
                        <option value="info">Information</option>
                        <option value="warning">Warning</option>
                        <option value="success">Good news</option>
                      </select>
                    </Field>
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm font-medium text-secondary">Preview</p>
                    {sysSettings.announcementBanner && sysSettings.bannerType !== 'none' ? (
                      <div className={cx(
                        'rounded-lg px-4 py-2.5 text-sm ring-1 ring-inset',
                        sysSettings.bannerType === 'info' && 'bg-utility-blue-50 text-utility-blue-700 ring-utility-blue-200',
                        sysSettings.bannerType === 'warning' && 'bg-utility-yellow-50 text-utility-yellow-700 ring-utility-yellow-200',
                        sysSettings.bannerType === 'success' && 'bg-utility-green-50 text-utility-green-700 ring-utility-green-200'
                      )}>
                        {sysSettings.announcementBanner}
                      </div>
                    ) : (
                      <p className="text-sm text-tertiary">Nothing is shown.</p>
                    )}
                  </div>
                </div>
              </Card>
            </>
          )
        )}

        {activeSubTab === 'emails' && (
          loadingSysSettings || !sysSettings ? (
            <Card><EmptyNote>Loading settings…</EmptyNote></Card>
          ) : (
            <>
              {saveSysSuccess && <Notice tone="success">{saveSysSuccess}</Notice>}
              {saveSysError && <Notice tone="error">{saveSysError}</Notice>}

              <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
                <Card className="min-w-0 flex-1" title="Email service" subtitle="Login details, payout notices and messages are sent through this service.">
                  <div className="flex flex-col gap-5">
                    <Field label="Send emails with">
                      <select value={emailServiceType} onChange={(e) => setEmailServiceType(e.target.value as any)} className={cx(inputCls, 'cursor-pointer sm:max-w-sm')}>
                        <option value="brevo">Brevo (recommended)</option>
                        <option value="smtp">Your own mail server (SMTP)</option>
                        <option value="simulation">Don't send, only record them</option>
                      </select>
                    </Field>

                    {emailServiceType === 'simulation' && (
                      <p className="text-sm text-tertiary">Emails are recorded under Messages but nobody receives them. Use this while testing.</p>
                    )}

                    {emailServiceType === 'smtp' && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field label="Server">
                          <input type="text" required value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} className={inputCls} placeholder="smtp.example.com" />
                        </Field>
                        <Field label="Port">
                          <input type="number" required value={smtpPort} onChange={(e) => setSmtpPort(parseInt(e.target.value) || 587)} className={inputCls} />
                        </Field>
                        <Field label="Username">
                          <input type="text" required value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} className={inputCls} />
                        </Field>
                        <Field label="Password">
                          <input type="password" required value={smtpPass} onChange={(e) => setSmtpPass(e.target.value)} className={inputCls} />
                        </Field>
                        <Field label="Send from" hint='For example: Green Valley Farms <noreply@greenvalley.com>'>
                          <input type="text" required value={smtpFrom} onChange={(e) => setSmtpFrom(e.target.value)} className={inputCls} />
                        </Field>
                        <label htmlFor="smtpSecureCheckbox" className="flex items-center gap-2.5 self-end pb-2.5 text-sm text-secondary cursor-pointer">
                          <input type="checkbox" id="smtpSecureCheckbox" checked={smtpSecure} onChange={(e) => setSmtpSecure(e.target.checked)} className="size-4 cursor-pointer accent-[var(--color-brand-600)]" />
                          Use a secure connection (SSL/TLS)
                        </label>
                      </div>
                    )}

                    {emailServiceType === 'brevo' && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <Field label="Brevo API key" hint="In Brevo: SMTP & API, then API keys.">
                            <input type="password" required value={brevoApiKey} onChange={(e) => setBrevoApiKey(e.target.value)} className={inputCls} placeholder="xkeysib-…" />
                          </Field>
                        </div>
                        <Field label="Send from (email)" hint="Must be a sender verified in Brevo.">
                          <input type="email" required value={brevoSenderEmail} onChange={(e) => setBrevoSenderEmail(e.target.value)} className={inputCls} placeholder="noreply@yourdomain.com" />
                        </Field>
                        <Field label="Send from (name)">
                          <input type="text" required value={brevoSenderName} onChange={(e) => setBrevoSenderName(e.target.value)} className={inputCls} placeholder="e.g. Green Valley Farms" />
                        </Field>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button type="button" onClick={handleSaveEmailConfig} disabled={savingEmailConfig} className={primaryBtn}>
                        {savingEmailConfig && <RefreshCw className="size-4 animate-spin" />} Save
                      </button>
                    </div>
                  </div>
                </Card>

                <Card className="w-full xl:w-[380px] xl:shrink-0" title="Send a test email" subtitle="Check the settings work before investors rely on them. Save first.">
                  <div className="flex flex-col gap-3">
                    <Field label="Send to">
                      <input type="email" value={testRecipientEmail} onChange={(e) => setTestRecipientEmail(e.target.value)} placeholder="you@example.com" className={inputCls} />
                    </Field>
                    <button type="button" onClick={handleTestEmail} disabled={testingEmail || !testRecipientEmail} className={cx(secondaryBtn, 'justify-center')}>
                      {testingEmail ? <RefreshCw className="size-4 animate-spin" /> : <Send01 className="size-4" />} Send test email
                    </button>
                    {testEmailSuccess && <Notice tone="success">{testEmailSuccess}</Notice>}
                    {testEmailError && <Notice tone="error">Sending failed: {testEmailError}</Notice>}
                  </div>
                </Card>
              </div>
              <RepliesSettingsCard token={token} />
            </>
          )
        )}
      </div>
    </div>
  );
}

const SETTINGS_TABS: { id: SettingsTab; label: string }[] = [
  { id: 'config', label: 'Payouts and notifications' },
  { id: 'backups', label: 'Data and backups' },
  { id: 'roles', label: 'Accounts' },
  { id: 'branding', label: 'Branding' },
  { id: 'emails', label: 'Email' }
];

const ROLE_OPTIONS = [
  { value: UserRole.ADMIN, label: 'Admin: can see and change everything' },
  { value: UserRole.FARM_MANAGER, label: 'Farm manager: posts updates, no money' },
  { value: UserRole.INVESTOR, label: 'Investor: sees their own farms and payouts' }
];

const roleName = (role: UserRole) => (role === UserRole.ADMIN ? 'Admin' : role === UserRole.FARM_MANAGER ? 'Farm manager' : 'Investor');

const inputCls =
  'h-10 w-full rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand';
const secondaryBtn =
  'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover disabled:opacity-50 cursor-pointer';
const primaryBtn =
  'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover disabled:opacity-50 cursor-pointer';
const thCls = 'px-4 py-3 text-xs font-medium text-tertiary md:px-6';
const tdCls = 'px-4 py-3.5 text-sm text-tertiary md:px-6';

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-secondary">{label}</span>
      {children}
      {hint && <span className="text-sm text-tertiary">{hint}</span>}
    </label>
  );
}

function SettingRow({ label, description, inset, children }: { label: string; description?: string; inset?: boolean; children: React.ReactNode }) {
  return (
    <div className={cx('flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between', inset && 'px-4 py-4 md:px-6')}>
      <div className="max-w-xl">
        <p className="text-sm font-medium text-primary">{label}</p>
        {description && <p className="mt-0.5 text-sm text-tertiary">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function ToggleRow({ id, label, description, checked, onChange }: { id: string; label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-6 px-4 py-4 md:px-6">
      <div>
        <p className="text-sm font-medium text-primary">{label}</p>
        <p className="mt-0.5 text-sm text-tertiary">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cx('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer', checked ? 'bg-brand-solid' : 'bg-quaternary')}
      >
        <span className={cx('inline-block size-5 rounded-full bg-white shadow-sm transition-transform', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />
      </button>
    </div>
  );
}

function PasswordInput({ value, onChange, shown, onToggle, required }: { value: string; onChange: (v: string) => void; shown: boolean; onToggle: () => void; required?: boolean }) {
  return (
    <div className="relative">
      <input type={shown ? 'text' : 'password'} required={required} value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, 'pr-10')} />
      <button type="button" onClick={onToggle} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-fg-quaternary hover:text-fg-quaternary_hover cursor-pointer" aria-label={shown ? 'Hide password' : 'Show password'}>
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

function Notice({ tone, children }: { tone: 'success' | 'error'; children: React.ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'flex items-start gap-2.5 rounded-lg px-4 py-3 text-sm ring-1 ring-inset',
        tone === 'success' ? 'bg-utility-green-50 text-utility-green-700 ring-utility-green-200' : 'bg-utility-red-50 text-utility-red-700 ring-utility-red-200'
      )}
    >
      {tone === 'success' ? <CheckCircle className="mt-0.5 size-4 shrink-0" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
      <span>{children}</span>
    </div>
  );
}
