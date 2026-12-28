/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Replies: farm owners' answers to portal emails, read from the replies
 * mailbox. Shown as plain text only; staff can answer from here.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Inbox, RefreshCw, Loader2, Send, Paperclip, Trash2, MailOpen, Mail, AlertTriangle, Search, CornerDownRight, Settings } from 'lucide-react';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { toast } from './ui/sonner';
import { useConfirm } from './ui/confirm';

interface Reply {
  id: string;
  userId: string | null;
  ownerName: string;
  fromEmail: string;
  fromName: string;
  subject: string;
  text: string;
  fullText: string;
  receivedAt: string;
  matchedBy: 'thread' | 'subject' | 'sender';
  fromDifferentAddress?: boolean;
  attachmentNames: string[];
  isRead: boolean;
  answeredAt?: string;
  original: { id: string; subject: string; sentAt: string; body: string } | null;
  answers: Array<{ id: string; body: string; sentAt: string; deliveryStatus?: string }>;
}
interface Mailbox { enabled: boolean; configured: boolean; lastCheckedAt: string | null; lastError: string | null }

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function ReplyInbox({ token, isAdmin, onUnreadChange }: { token: string; isAdmin: boolean; onUnreadChange?: (n: number) => void }) {
  const [replies, setReplies] = useState<Reply[]>([]);
  const [mailbox, setMailbox] = useState<Mailbox | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState('');
  const [sending, setSending] = useState(false);
  const [showFull, setShowFull] = useState(false);
  const confirmDialog = useConfirm();
  const auth = { Authorization: `Bearer ${token}` };

  const load = async (keepSelection = true) => {
    try {
      const res = await fetch('/api/replies', { headers: auth });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load replies.');
      setReplies(data.replies);
      setMailbox(data.mailbox);
      onUnreadChange?.(data.unread);
      if (!keepSelection || !data.replies.some((r: Reply) => r.id === selectedId)) setSelectedId(data.replies[0]?.id || null);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(false);
    const t = setInterval(() => load(), 60000);
    return () => clearInterval(t);
  }, [token]);

  const selected = replies.find(r => r.id === selectedId) || null;

  // Opening a reply marks it read
  useEffect(() => {
    setShowFull(false);
    setAnswer('');
    if (selected && !selected.isRead) {
      fetch(`/api/replies/${selected.id}/read`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ read: true }) })
        .then(() => {
          setReplies(rs => rs.map(r => (r.id === selected.id ? { ...r, isRead: true } : r)));
          onUnreadChange?.(replies.filter(r => !r.isRead && r.id !== selected.id).length);
        })
        .catch(() => undefined);
    }
  }, [selectedId]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return replies;
    return replies.filter(r => [r.ownerName, r.fromEmail, r.subject, r.text].some(v => (v || '').toLowerCase().includes(q)));
  }, [replies, query]);

  const checkNow = async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/replies/check', { method: 'POST', headers: auth });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The mailbox check failed.');
      toast.success(data.imported ? `${data.imported} new reply(ies) brought in.` : 'No new replies.');
      await load();
    } catch (err: any) {
      toast.error(err.message);
      await load();
    } finally {
      setChecking(false);
    }
  };

  const markUnread = async () => {
    if (!selected) return;
    await fetch(`/api/replies/${selected.id}/read`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ read: false }) });
    setSelectedId(null);
    await load();
  };

  const remove = async () => {
    if (!selected) return;
    const ok = await confirmDialog({ title: 'Delete this reply?', description: 'It is removed from the portal. The email stays in your mailbox.', confirmText: 'Delete', destructive: true });
    if (!ok) return;
    const res = await fetch(`/api/replies/${selected.id}`, { method: 'DELETE', headers: auth });
    if (!res.ok) return toast.error((await res.json()).error || 'Could not delete.');
    toast.success('Reply deleted.');
    await load(false);
  };

  const sendAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !answer.trim()) return;
    setSending(true);
    try {
      const res = await fetch(`/api/replies/${selected.id}/answer`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: answer })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not send.');
      if (data.deliveryStatus === 'failed') toast.error(`Saved, but the email failed: ${data.deliveryError || 'unknown error'}`);
      else toast.success(data.deliveryStatus === 'simulated' ? 'Answer saved (email sending is in simulation mode).' : 'Answer sent by email.');
      setAnswer('');
      await load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Mailbox status */}
      <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-sm">
          {!mailbox?.configured || !mailbox?.enabled ? (
            <p className="flex items-start gap-2 text-muted-foreground">
              <Settings className="h-4 w-4 mt-0.5 shrink-0" />
              <span>
                Email replies are not being collected yet. {isAdmin ? 'Turn them on under System Settings → Email replies, using the mailbox your emails are sent from.' : 'Ask an admin to turn on Email replies in System Settings.'}
              </span>
            </p>
          ) : mailbox.lastError ? (
            <p className="flex items-start gap-2 text-destructive"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /> <span>Last mailbox check failed: {mailbox.lastError}</span></p>
          ) : (
            <p className="text-muted-foreground">
              Replies to portal emails are brought in from the mailbox every few minutes.{mailbox.lastCheckedAt ? ` Last checked ${when(mailbox.lastCheckedAt)}.` : ''}
            </p>
          )}
        </div>
        {mailbox?.configured && mailbox?.enabled && (
          <Button variant="secondary" size="sm" onClick={checkNow} disabled={checking}>
            {checking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Check now
          </Button>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* List */}
        <Card className="lg:col-span-5 flex flex-col overflow-hidden min-h-[420px]">
          <div className="p-3 border-b border-border relative">
            <Search className="absolute left-6 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search replies…"
              aria-label="Search replies"
              className="w-full pl-9 pr-3 py-2 border border-border rounded-xl text-sm bg-muted/40 focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading replies…</p>
          ) : visible.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-muted-foreground">
              <Inbox className="h-8 w-8 mb-2" />
              <p className="text-sm">{replies.length ? 'No replies match your search.' : 'No replies yet. When a farm owner answers a portal email, it appears here.'}</p>
            </div>
          ) : (
            <ul className="flex-1 overflow-y-auto divide-y divide-border max-h-[640px]">
              {visible.map(r => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    className={`w-full text-left p-3 flex flex-col gap-1 cursor-pointer hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedId === r.id ? 'bg-accent' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${r.isRead ? 'font-medium' : 'font-bold'}`}>
                        {!r.isRead && <span className="inline-block h-2 w-2 rounded-full bg-primary mr-1.5 align-middle" aria-label="Unread" />}
                        {r.ownerName}
                      </span>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(r.receivedAt).toLocaleDateString()}</span>
                    </div>
                    <span className="text-xs font-semibold truncate">{r.subject}</span>
                    <span className="text-xs text-muted-foreground line-clamp-2">{r.text}</span>
                    {r.answeredAt && <span className="text-xs text-success flex items-center gap-1"><CornerDownRight className="h-3 w-3" /> Answered</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Detail */}
        <Card className="lg:col-span-7 p-5 flex flex-col gap-4 min-h-[420px]">
          {!selected ? (
            <p className="text-sm text-muted-foreground m-auto">Select a reply to read it.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-bold text-base break-words">{selected.subject}</h2>
                  <p className="text-sm text-muted-foreground break-all">
                    From <b className="text-foreground">{selected.ownerName}</b> &lt;{selected.fromEmail}&gt; · {when(selected.receivedAt)}
                  </p>
                  {selected.fromDifferentAddress && (
                    <Badge variant="warning" className="mt-1"><AlertTriangle className="h-3 w-3" /> Sent from a different address than the one on the account</Badge>
                  )}
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" onClick={markUnread} aria-label="Mark as unread"><Mail /> Unread</Button>
                  {isAdmin && <Button variant="ghost" size="sm" onClick={remove} aria-label="Delete reply"><Trash2 /></Button>}
                </div>
              </div>

              {selected.original ? (
                <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    In reply to <b className="text-foreground">{selected.original.subject}</b>, sent {when(selected.original.sentAt)}
                    {selected.matchedBy === 'subject' && ' (matched by subject)'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground line-clamp-3 whitespace-pre-wrap">{selected.original.body}</p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">A new message from this farm owner (not a reply to a portal email).</p>
              )}

              <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">{showFull ? selected.fullText : selected.text}</div>
              {selected.fullText && selected.fullText.trim() !== selected.text.trim() && (
                <button type="button" onClick={() => setShowFull(v => !v)} className="self-start text-xs font-semibold text-primary hover:underline cursor-pointer">
                  {showFull ? 'Hide the quoted email' : 'Show the full email, including quoted text'}
                </button>
              )}
              {selected.attachmentNames.length > 0 && (
                <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                  <Paperclip className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>{selected.attachmentNames.length} attachment(s): {selected.attachmentNames.join(', ')}. Open them in the mailbox; they are not copied into the portal.</span>
                </p>
              )}

              {selected.answers.length > 0 && (
                <div className="flex flex-col gap-2 border-t border-border pt-3">
                  {selected.answers.map(a => (
                    <div key={a.id} className="rounded-xl bg-accent p-3 text-sm">
                      <p className="text-xs text-muted-foreground flex items-center gap-1"><MailOpen className="h-3 w-3" /> Your answer · {when(a.sentAt)}{a.deliveryStatus === 'failed' ? ' · not delivered' : ''}</p>
                      <p className="mt-1 whitespace-pre-wrap">{a.body}</p>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={sendAnswer} className="flex flex-col gap-2 border-t border-border pt-3 mt-auto">
                <label htmlFor="reply-answer" className="text-sm font-semibold">Answer {selected.ownerName}</label>
                <textarea
                  id="reply-answer"
                  value={answer}
                  onChange={e => setAnswer(e.target.value)}
                  rows={4}
                  maxLength={20000}
                  placeholder="Write your answer. It is emailed to them and kept here."
                  className="w-full rounded-xl border border-border bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <Button type="submit" className="self-end" disabled={sending || !answer.trim()}>
                  {sending ? <Loader2 className="animate-spin" /> : <Send />} Send answer
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
