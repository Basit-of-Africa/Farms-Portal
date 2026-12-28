/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { AlertCircle, ArrowLeft, CheckCircle, Edit05, Inbox01, Paperclip, SearchLg, Send01, Trash01, UploadCloud02 } from '@untitledui/icons';
import { SimulatedEmail, User as UserType, UserRole } from '../types';
import { readJsonResponse, shrinkImage, emailOutcome } from '../lib/utils';
import { PageTitle } from './ui/summary';
import { Avatar } from '@/components/base/avatar/avatar';
import { BadgeWithDot } from '@/components/base/badges/badges';
import { Card, CardPagination, MetricCard, Segmented, percent } from './dashboard/kit';
import ReplyInbox from './ReplyInbox';

interface EstateRecipients { id: string; name: string; location: string; investorIds: string[] }

const EMAILS_PER_PAGE = 20;
const secondaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer';
const primaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer';
const controlCls = 'h-10 w-full rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand';
const initialsOf = (name: string) => name.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase();
const sentence = (s: string) => { const t = s.replace(/[_-]+/g, ' ').trim().toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
/** "14:05" today, "12 Dec" this year, otherwise "12 Dec 2025" */
function when(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('en-GB', d.getFullYear() === now.getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

interface EmailOutboxProps {
  token: string;
  refreshSignal: number;
  role: UserRole;
}

export default function EmailOutbox({ token, refreshSignal, role }: EmailOutboxProps) {
  const [emails, setEmails] = useState<SimulatedEmail[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<SimulatedEmail | null>(null);
  const [loading, setLoading] = useState(true);
  const [emailFilter, setEmailFilter] = useState<'all' | 'failed' | 'unread'>('all');
  const [emailQuery, setEmailQuery] = useState('');
  const [emailPage, setEmailPage] = useState(1);

  // Broadcast related state variables
  const [activeTab, setActiveTab] = useState<'logs' | 'broadcast' | 'replies'>('logs');
  const [unreadReplies, setUnreadReplies] = useState(0);
  const [estates, setEstates] = useState<EstateRecipients[]>([]);
  const [estateFilter, setEstateFilter] = useState<string>('');
  const [estatesError, setEstatesError] = useState<string | null>(null);
  const [investors, setInvestors] = useState<UserType[]>([]);
  const [selectedInvestorIds, setSelectedInvestorIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [isMarketingBroadcast, setIsMarketingBroadcast] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({
    subject: '',
    body: ''
  });
  const [broadcastAttachment, setBroadcastAttachment] = useState<File | null>(null);
  const [broadcastAttachmentPreview, setBroadcastAttachmentPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastError, setBroadcastError] = useState<string | null>(null);
  const [broadcastSuccess, setBroadcastSuccess] = useState<string | null>(null);

  const fetchEmails = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/emails/outbox', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const val = await res.json();
        setEmails(val);
      }
    } catch {
      // Leave the list empty; the page shows "No emails yet"
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmails();
  }, [token, refreshSignal]);

  // Fetch investors list
  const fetchInvestors = async () => {
    try {
      const res = await fetch('/api/admin/users', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data: UserType[] = await res.json();
        const investorUsers = data.filter(u => u.role === UserRole.INVESTOR);
        setInvestors(investorUsers);
      }
    } catch {
      // The recipient list stays empty; the page says so
    }
  };

  // Estates and the farm owners in each, for "everyone in an estate"
  const fetchEstates = async () => {
    try {
      setEstatesError(null);
      const res = await fetch('/api/messages/estate-recipients', { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(String(res.status));
      setEstates(await res.json());
    } catch {
      setEstatesError('The list of estates could not be loaded, so you cannot pick farm owners by estate right now. Try again, or reload the page.');
    }
  };

  useEffect(() => {
    if (activeTab === 'broadcast') {
      fetchInvestors();
      fetchEstates();
    }
  }, [activeTab, token]);

  // Unread count for the Inbox button
  useEffect(() => {
    if (role === UserRole.INVESTOR) return;
    fetch('/api/replies', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => d && setUnreadReplies(d.unread || 0))
      .catch(() => undefined);
  }, [token, refreshSignal, role]);

  const estatesOf = (investorId: string) => estates.filter(e => e.investorIds.includes(investorId)).map(e => e.name);
  const chosenEstate = estates.find(e => e.id === estateFilter);

  const filteredInvestors = investors.filter(inv => {
    const q = searchQuery.toLowerCase();
    if (chosenEstate && !chosenEstate.investorIds.includes(inv.id)) return false;
    return inv.name.toLowerCase().includes(q) || inv.email.toLowerCase().includes(q);
  });

  const handleSelectEstate = (estate: EstateRecipients) => {
    const ids = estate.investorIds.filter(id => investors.some(inv => inv.id === id));
    setSelectedInvestorIds(Array.from(new Set([...selectedInvestorIds, ...ids])));
  };
  const handleClearEstate = (estate: EstateRecipients) => {
    setSelectedInvestorIds(selectedInvestorIds.filter(id => !estate.investorIds.includes(id)));
  };

  const handleToggleInvestor = (id: string) => {
    if (selectedInvestorIds.includes(id)) {
      setSelectedInvestorIds(selectedInvestorIds.filter(x => x !== id));
    } else {
      setSelectedInvestorIds([...selectedInvestorIds, id]);
    }
  };

  const handleSelectAllFiltered = () => {
    const visibleIds = filteredInvestors.map(inv => inv.id);
    setSelectedInvestorIds(Array.from(new Set([...selectedInvestorIds, ...visibleIds])));
  };

  const handleDeselectAllFiltered = () => {
    const visibleIds = filteredInvestors.map(inv => inv.id);
    setSelectedInvestorIds(selectedInvestorIds.filter(id => !visibleIds.includes(id)));
  };

  const handleFileChange = (file: File) => {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) { // 50MB limit
      setBroadcastError("File size exceeds 50MB limit. Please choose a file smaller than 50MB.");
      return;
    }
    setBroadcastAttachment(file);
    const previewUrl = URL.createObjectURL(file);
    setBroadcastAttachmentPreview(previewUrl);
    setBroadcastError(null);
  };

  const handleRemoveAttachment = () => {
    setBroadcastAttachment(null);
    if (broadcastAttachmentPreview) {
      if (broadcastAttachmentPreview.startsWith('blob:')) {
        URL.revokeObjectURL(broadcastAttachmentPreview);
      }
      setBroadcastAttachmentPreview(null);
    }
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

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedInvestorIds.length === 0) {
      setBroadcastError('Please select at least one recipient investor.');
      return;
    }
    if (!broadcastForm.subject || !broadcastForm.body) {
      setBroadcastError('Please provide both a subject and a body for the broadcast.');
      return;
    }

    setSendingBroadcast(true);
    setBroadcastError(null);
    setBroadcastSuccess(null);

    try {
      const formData = new FormData();
      formData.append('recipientIds', selectedInvestorIds.join(','));
      formData.append('subject', broadcastForm.subject);
      formData.append('body', broadcastForm.body);
      formData.append('isMarketing', String(isMarketingBroadcast));
      if (broadcastAttachment) {
        formData.append('attachment', await shrinkImage(broadcastAttachment));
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
        setBroadcastSuccess(`Message sent. ${emailOutcome(data.count, data.failed)}${data.skippedNoConsent ? ` ${data.skippedNoConsent} skipped (no marketing consent).` : ''}`);
        
        // Reset form
        setBroadcastForm({ subject: '', body: '' });
        setSelectedInvestorIds([]);
        setSearchQuery('');
        handleRemoveAttachment();
        
        // Refresh emails list so the logs show up
        fetchEmails();
        
        // Back to the sent emails, where the confirmation stays visible
        setSelectedEmail(null);
        setActiveTab('logs');
      }
    } catch (err: any) {
      setBroadcastError(err.message || 'The message could not be sent. Please try again.');
    } finally {
      setSendingBroadcast(false);
    }
  };

  // ---- Derived figures for the sent-emails view ----
  const statusOf = (e: SimulatedEmail): 'delivered' | 'failed' | 'logged' =>
    e.deliveryStatus === 'delivered' ? 'delivered' : e.deliveryStatus === 'failed' ? 'failed' : 'logged';
  const sorted = [...emails].sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt)));
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const last30 = sorted.filter(e => String(e.sentAt) >= since30);
  const failedCount = emails.filter(e => statusOf(e) === 'failed').length;
  const deliveredCount = emails.filter(e => statusOf(e) === 'delivered').length;
  const readCount = emails.filter(e => e.isRead).length;
  const unreadCount = emails.length - readCount;

  const q = emailQuery.trim().toLowerCase();
  const visibleEmails = sorted.filter(e => {
    if (emailFilter === 'failed' && statusOf(e) !== 'failed') return false;
    if (emailFilter === 'unread' && e.isRead) return false;
    if (!q) return true;
    return String(e.to).toLowerCase().includes(q) || String(e.subject).toLowerCase().includes(q) || String(e.category || '').toLowerCase().includes(q);
  });
  const pages = Math.max(1, Math.ceil(visibleEmails.length / EMAILS_PER_PAGE));
  const page = Math.min(emailPage, pages);
  const pagedEmails = visibleEmails.slice((page - 1) * EMAILS_PER_PAGE, page * EMAILS_PER_PAGE);
  const current = selectedEmail && emails.some(e => e.id === selectedEmail.id) ? selectedEmail : sorted[0] || null;

  const canSend = role === UserRole.ADMIN || role === UserRole.FARM_MANAGER;
  // Delivery details only matter to the people who run the portal
  const staff = canSend;
  const composing = canSend && activeTab === 'broadcast';

  const resetCompose = () => {
    setBroadcastForm({ subject: '', body: '' });
    setSelectedInvestorIds([]);
    setSearchQuery('');
    setEstateFilter('');
    setIsMarketingBroadcast(false);
    setBroadcastError(null);
    handleRemoveAttachment();
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center gap-2 text-sm text-tertiary">
        <RefreshCw className="size-4 animate-spin" aria-hidden="true" /> Loading messages…
      </div>
    );
  }

  return (
    <div id="email-outbox-stage" className="flex flex-col gap-6">
      <PageTitle
        title="Messages"
        subtitle={
          canSend && activeTab === 'replies'
            ? "Farm owners' replies and the messages they start in the portal."
            : composing
            ? 'Email the investors you choose. Each one also gets a notification in the portal.'
            : role === UserRole.INVESTOR
              ? 'Emails the portal has sent you.'
              : 'Every email the portal sends, and whether it arrived.'
        }
        actions={
          canSend && (
            <div className="flex flex-wrap gap-2">
              {activeTab !== 'logs' && (
                <button onClick={() => { resetCompose(); setActiveTab('logs'); }} className={secondaryBtn}>
                  <ArrowLeft className="size-5 text-fg-quaternary" aria-hidden="true" /> Sent emails
                </button>
              )}
              {activeTab !== 'replies' && (
                <button id="btn-inbox" onClick={() => setActiveTab('replies')} className={secondaryBtn}>
                  <Inbox01 className="size-5 text-fg-quaternary" aria-hidden="true" /> Inbox
                  {unreadReplies > 0 && (
                    <span className="ml-0.5 min-w-5 rounded-full bg-brand-solid px-1.5 py-0.5 text-xs leading-none text-white" aria-label={`${unreadReplies} unread`}>
                      {unreadReplies}
                    </span>
                  )}
                </button>
              )}
              {activeTab !== 'broadcast' && (
                <button onClick={() => { setBroadcastSuccess(null); setActiveTab('broadcast'); }} className={primaryBtn}>
                  <Edit05 className="size-5" aria-hidden="true" /> New message
                </button>
              )}
            </div>
          )
        }
      />

      {canSend && activeTab === 'replies' ? (
        <ReplyInbox token={token} isAdmin={role === UserRole.ADMIN} onUnreadChange={setUnreadReplies} />
      ) : composing ? (
        <form onSubmit={handleSendBroadcast} className="grid grid-cols-1 items-start gap-6 xl:grid-cols-5">
          {/* Recipients */}
          <Card
            title="Recipients"
            subtitle={`${selectedInvestorIds.length} of ${investors.length} selected`}
            className="xl:col-span-2"
            bodyClassName="p-0 md:p-0"
          >
            <div className="flex flex-col gap-3 border-b border-secondary px-4 py-3 md:px-6">
              {estatesError && (
                <div role="alert" className="flex items-start justify-between gap-3 rounded-lg bg-secondary p-3 text-sm text-secondary">
                  <span>{estatesError}</span>
                  <button type="button" onClick={fetchEstates} className="shrink-0 cursor-pointer font-semibold text-brand-secondary hover:underline">Try again</button>
                </div>
              )}
              {!estatesError && estates.length === 0 && investors.length > 0 && (
                <p className="text-sm text-tertiary">No estates yet, so farm owners cannot be picked by estate.</p>
              )}
              {estates.length > 0 && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="estate-filter" className="text-sm font-medium text-secondary">Farm owners in an estate</label>
                  <select id="estate-filter" value={estateFilter} onChange={e => setEstateFilter(e.target.value)} className={controlCls}>
                    <option value="">All estates</option>
                    {estates.map(e => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.investorIds.length} farm owner{e.investorIds.length === 1 ? '' : 's'})
                      </option>
                    ))}
                  </select>
                  {chosenEstate && (() => {
                    const inEstate = chosenEstate.investorIds.filter(id => investors.some(inv => inv.id === id));
                    const allIn = inEstate.length > 0 && inEstate.every(id => selectedInvestorIds.includes(id));
                    return (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => handleSelectEstate(chosenEstate)} disabled={inEstate.length === 0 || allIn} className={`${primaryBtn} disabled:opacity-50`}>
                          {allIn ? `All ${inEstate.length} selected` : `Select all ${inEstate.length} in ${chosenEstate.name}`}
                        </button>
                        <button type="button" onClick={() => handleClearEstate(chosenEstate)} className={secondaryBtn}>
                          Clear this estate
                        </button>
                      </div>
                    );
                  })()}
                  <p className="text-sm text-tertiary">To message several estates, choose another estate and select it too.</p>
                </div>
              )}
              <div className="relative">
                <SearchLg className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-fg-quaternary" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search investors"
                  placeholder="Search name or email"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className={`${controlCls} pl-10`}
                />
              </div>
              <div className="flex items-center gap-4 text-sm">
                <button type="button" onClick={handleSelectAllFiltered} className="cursor-pointer font-semibold text-brand-secondary hover:underline">
                  Select {searchQuery ? 'shown' : 'all'} ({filteredInvestors.length})
                </button>
                {selectedInvestorIds.length > 0 && (
                  <button type="button" onClick={handleDeselectAllFiltered} className="cursor-pointer font-semibold text-tertiary hover:text-secondary">
                    Clear
                  </button>
                )}
              </div>
            </div>
            {filteredInvestors.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-tertiary">
                {investors.length === 0 ? 'No investors to message yet.' : 'No investors match that search.'}
              </p>
            ) : (
              <ul className="max-h-[480px] divide-y divide-secondary overflow-y-auto">
                {filteredInvestors.map(inv => {
                  const checked = selectedInvestorIds.includes(inv.id);
                  return (
                    <li key={inv.id}>
                      <label className={`flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-primary_hover md:px-6 ${checked ? 'bg-secondary' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleInvestor(inv.id)}
                          className="size-4 shrink-0 cursor-pointer rounded accent-[var(--color-brand-600)]"
                        />
                        <Avatar size="sm" initials={initialsOf(inv.name)} src={inv.profilePhoto || null} alt="" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-primary">{inv.name}</span>
                          <span className="block truncate text-sm text-tertiary">{inv.email}</span>
                          {estatesOf(inv.id).length > 0 && (
                            <span className="block truncate text-xs text-tertiary">{estatesOf(inv.id).join(' · ')}</span>
                          )}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Message */}
          <Card title="Message" className="xl:col-span-3" bodyClassName="flex flex-col gap-5">
            {broadcastSuccess && (
              <div role="status" className="flex items-start gap-3 rounded-lg bg-secondary p-3 text-sm text-secondary">
                <CheckCircle className="mt-0.5 size-5 shrink-0 text-fg-success-primary" aria-hidden="true" />
                <span>{broadcastSuccess}</span>
              </div>
            )}
            {broadcastError && (
              <div role="alert" className="flex items-start gap-3 rounded-lg bg-secondary p-3 text-sm text-secondary">
                <AlertCircle className="mt-0.5 size-5 shrink-0 text-fg-error-primary" aria-hidden="true" />
                <span>{broadcastError}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="broadcast-subject" className="text-sm font-medium text-secondary">Subject</label>
              <input
                id="broadcast-subject"
                type="text"
                value={broadcastForm.subject}
                onChange={e => setBroadcastForm({ ...broadcastForm, subject: e.target.value })}
                placeholder="e.g. Harvest at Ilora begins next week"
                className={controlCls}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="broadcast-body" className="text-sm font-medium text-secondary">Message</label>
              <textarea
                id="broadcast-body"
                rows={8}
                value={broadcastForm.body}
                onChange={e => setBroadcastForm({ ...broadcastForm, body: e.target.value })}
                placeholder="Write as you would in a normal email. Each person is greeted by name."
                className={`${controlCls} h-auto py-2.5 leading-relaxed`}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-secondary">Photo or video <span className="font-normal text-tertiary">(optional)</span></span>
              {broadcastAttachment ? (
                <div className="flex items-center gap-3 rounded-lg p-3 ring-1 ring-secondary">
                  {broadcastAttachment.type.startsWith('video/') || !broadcastAttachmentPreview ? (
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-secondary">
                      <Paperclip className="size-5 text-fg-quaternary" aria-hidden="true" />
                    </span>
                  ) : (
                    <img src={broadcastAttachmentPreview} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-primary">{broadcastAttachment.name}</span>
                    <span className="block text-sm text-tertiary">{(broadcastAttachment.size / (1024 * 1024)).toFixed(1)} MB</span>
                  </span>
                  <button type="button" onClick={handleRemoveAttachment} className="cursor-pointer rounded-md p-1.5 text-fg-quaternary hover:text-fg-quaternary_hover" aria-label="Remove attachment">
                    <Trash01 className="size-5" />
                  </button>
                </div>
              ) : (
                <label
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg px-4 py-5 text-center ring-1 ring-inset transition ${isDragging ? 'bg-secondary ring-brand' : 'ring-secondary hover:bg-primary_hover'}`}
                >
                  <input
                    type="file"
                    accept="image/*,video/*"
                    className="sr-only"
                    onChange={e => { if (e.target.files && e.target.files[0]) handleFileChange(e.target.files[0]); }}
                  />
                  <UploadCloud02 className="size-5 text-fg-quaternary" aria-hidden="true" />
                  <span className="text-sm"><span className="font-semibold text-brand-secondary">Choose a file</span> <span className="text-tertiary">or drag it here</span></span>
                  <span className="text-xs text-tertiary">Image or video, up to 50 MB</span>
                </label>
              )}
            </div>

            <label className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="checkbox"
                checked={isMarketingBroadcast}
                onChange={e => setIsMarketingBroadcast(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-[var(--color-brand-600)]"
              />
              <span>
                <span className="block font-medium text-secondary">This is a promotion</span>
                <span className="block text-tertiary">Only people who agreed to marketing will get it.</span>
              </span>
            </label>

            <div className="flex flex-wrap justify-end gap-2 border-t border-secondary pt-5">
              <button type="button" onClick={() => { resetCompose(); setActiveTab('logs'); }} className={secondaryBtn}>Cancel</button>
              <button type="submit" disabled={sendingBroadcast} className={`${primaryBtn} disabled:cursor-not-allowed disabled:opacity-60`}>
                {sendingBroadcast ? <RefreshCw className="size-5 animate-spin" aria-hidden="true" /> : <Send01 className="size-5" aria-hidden="true" />}
                {sendingBroadcast
                  ? 'Sending…'
                  : selectedInvestorIds.length
                    ? `Send to ${selectedInvestorIds.length} ${selectedInvestorIds.length === 1 ? 'investor' : 'investors'}`
                    : 'Send'}
              </button>
            </div>
          </Card>
        </form>
      ) : (
        <>
          {broadcastSuccess && (
            <div role="status" className="flex items-start gap-3 rounded-xl bg-primary p-4 text-sm text-secondary shadow-xs ring-1 ring-secondary">
              <CheckCircle className="mt-0.5 size-5 shrink-0 text-fg-success-primary" aria-hidden="true" />
              <span>{broadcastSuccess}</span>
            </div>
          )}

          {role !== UserRole.INVESTOR && emails.length > 0 && (
            <section aria-label="Email summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              <MetricCard label="Sent in the last 30 days" value={String(last30.length)} footnote={`${emails.length} in total`} />
              <MetricCard
                label="Delivered"
                value={deliveredCount + failedCount ? percent(deliveredCount / (deliveredCount + failedCount), 0) : '—'}
                footnote={deliveredCount + failedCount ? `${deliveredCount} of ${deliveredCount + failedCount} sent by the email service` : 'No email service set up yet'}
              />
              <MetricCard
                label="Failed"
                value={String(failedCount)}
                tone={failedCount ? 'error' : undefined}
                footnote={failedCount ? 'Open one to see why' : 'Nothing has failed'}
              />
              <MetricCard label="Opened in the portal" value={emails.length ? percent(readCount / emails.length, 0) : '—'} footnote={`${unreadCount} not opened yet`} />
            </section>
          )}

          {emails.length === 0 ? (
            <div className="rounded-xl bg-primary px-6 py-14 text-center shadow-xs ring-1 ring-secondary">
              <p className="text-sm font-medium text-primary">No emails yet</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-tertiary">
                {role === UserRole.INVESTOR
                  ? 'Emails about your farms, updates and payouts will appear here.'
                  : 'The portal emails investors when accounts are created, updates and documents are posted and payouts are recorded. Each email will be listed here.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-5">
              {/* List */}
              <Card title={staff ? 'Sent emails' : 'Your emails'} subtitle={`${visibleEmails.length} of ${emails.length} shown`} className="xl:col-span-2" bodyClassName="p-0 md:p-0">
                <div className="flex flex-col gap-3 border-b border-secondary px-4 py-3 md:px-6">
                  <div>
                  <Segmented<'all' | 'failed' | 'unread'>
                    label="Filter emails"
                    value={emailFilter}
                    onChange={v => { setEmailFilter(v); setEmailPage(1); }}
                    options={[
                      { value: 'all' as const, label: <>All<span className="text-xs font-medium tabular-nums text-tertiary">{emails.length}</span></> },
                      { value: 'failed' as const, label: <>Failed<span className="text-xs font-medium tabular-nums text-tertiary">{failedCount}</span></> },
                      { value: 'unread' as const, label: <>Not opened<span className="text-xs font-medium tabular-nums text-tertiary">{unreadCount}</span></> }
                    ].filter(o => staff || o.value !== 'failed')}
                  />
                  </div>
                  <div className="relative">
                    <SearchLg className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-fg-quaternary" aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Search emails"
                      placeholder={staff ? 'Search recipient or subject' : 'Search subject'}
                      value={emailQuery}
                      onChange={e => { setEmailQuery(e.target.value); setEmailPage(1); }}
                      className={`${controlCls} pl-10`}
                    />
                  </div>
                </div>
                {pagedEmails.length === 0 ? (
                  <p className="px-6 py-10 text-center text-sm text-tertiary">No emails match.</p>
                ) : (
                  <ul className="divide-y divide-secondary">
                    {pagedEmails.map(email => {
                      const active = current?.id === email.id;
                      const st = statusOf(email);
                      return (
                        <li key={email.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEmail(email);
                              // On small screens the reading pane sits below the list
                              if (window.innerWidth < 1280) setTimeout(() => document.getElementById('email-reader')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
                            }}
                            aria-current={active ? 'true' : undefined}
                            className={`flex w-full cursor-pointer flex-col gap-1 px-4 py-3 text-left md:px-6 ${active ? 'bg-secondary' : 'hover:bg-primary_hover'}`}
                          >
                            <span className="flex items-center justify-between gap-3">
                              <span className={`min-w-0 truncate text-sm text-primary ${staff || !email.isRead ? 'font-medium' : ''}`}>{staff ? email.to : email.subject}</span>
                              <span className="shrink-0 text-xs text-tertiary">{when(email.sentAt)}</span>
                            </span>
                            <span className="truncate text-sm text-secondary">{staff ? email.subject : sentence(email.category || 'Notification')}</span>
                            {staff && <span className="flex items-center gap-2 text-xs text-tertiary">
                              {st === 'failed' ? (
                                <span className="inline-flex items-center gap-1 font-medium text-error-primary"><span className="size-1.5 rounded-full bg-error-solid" aria-hidden="true" />Failed</span>
                              ) : st === 'delivered' ? (
                                <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-success-solid" aria-hidden="true" />Delivered</span>
                              ) : (
                                <span className="inline-flex items-center gap-1"><span className="size-1.5 rounded-full bg-quaternary" aria-hidden="true" />Logged only</span>
                              )}
                              {email.isRead && <span>· Opened</span>}
                              {email.attachmentUrl && <Paperclip className="size-3.5" aria-label="Has an attachment" />}
                            </span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {pages > 1 && (
                  <div className="border-t border-secondary px-4 py-3 md:px-6">
                    <CardPagination page={page} total={pages} onPageChange={setEmailPage} label="Email pages" />
                  </div>
                )}
              </Card>

              {/* Reading pane */}
              <div id="email-reader" className="scroll-mt-6 xl:col-span-3">
                {current && (
                  <Card
                    title={current.subject}
                    subtitle={<>{staff ? `To ${current.to} · ` : ''}{new Date(current.sentAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</>}
                    action={staff && (
                      statusOf(current) === 'failed'
                        ? <BadgeWithDot type="modern" color="error" size="sm">Failed</BadgeWithDot>
                        : statusOf(current) === 'delivered'
                          ? <BadgeWithDot type="modern" color="success" size="sm">Delivered</BadgeWithDot>
                          : <BadgeWithDot type="modern" color="gray" size="sm">Logged only</BadgeWithDot>
                    )}
                    bodyClassName="flex flex-col gap-4"
                  >
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      {current.category && (
                        <div><dt className="text-tertiary">Type</dt><dd className="text-secondary">{sentence(current.category)}</dd></div>
                      )}
                      <div>
                        <dt className="text-tertiary">Opened in the portal</dt>
                        <dd className="text-secondary">{current.isRead && current.readAt ? new Date(current.readAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not yet'}</dd>
                      </div>
                      {current.attachmentUrl && (
                        <div className="sm:col-span-2">
                          <dt className="text-tertiary">Attachment</dt>
                          <dd>
                            <a href={current.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand-secondary hover:underline break-all">
                              <Paperclip className="size-4 shrink-0" aria-hidden="true" />{current.attachmentName || 'Open attachment'}
                            </a>
                          </dd>
                        </div>
                      )}
                    </dl>

                    {staff && statusOf(current) === 'failed' && (
                      <div className="rounded-lg bg-secondary p-4 text-sm">
                        <p className="font-semibold text-error-primary">Why it failed</p>
                        <p className="mt-1 break-words text-secondary">{current.deliveryError || 'The email service did not say why.'}</p>
                        {role === UserRole.ADMIN && (
                          <p className="mt-3 text-tertiary">
                            Check the email settings under Settings: the Brevo API key must be valid and the sender address must be verified in Brevo.
                          </p>
                        )}
                      </div>
                    )}
                    {statusOf(current) === 'logged' && role === UserRole.ADMIN && (
                      <p className="rounded-lg bg-secondary p-3 text-sm text-tertiary">
                        No email service was set up when this was sent, so it was recorded here but not emailed.
                      </p>
                    )}

                    {/* Sandboxed frame: email HTML can never run scripts or touch the portal page,
                        and always renders on white like a real email client */}
                    <iframe
                      title={`Email: ${current.subject}`}
                      sandbox=""
                      className="block h-[560px] w-full rounded-lg bg-white ring-1 ring-secondary"
                      srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1f2d26;background:#fff;margin:16px}img{max-width:100%}</style></head><body>${
                        current.htmlBody ||
                        String(current.body || '').replace(/[&<>]/g, (c: string) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string)).replace(/\n/g, '<br>')
                      }</body></html>`}
                    />
                  </Card>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
