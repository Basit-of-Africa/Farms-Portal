/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Farm owners' Messages: conversations with the Adubiaro team. Each message
 * from the team opens a conversation the owner can reply to, and owners can
 * start a new one. Text only.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Send, Loader2, Plus, ArrowLeft, Paperclip, Inbox } from 'lucide-react';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { toast } from './ui/sonner';

interface Item { id: string; from: 'team' | 'owner'; name: string; text: string; at: string; attachmentUrl?: string; attachmentName?: string }
interface Thread { id: string; subject: string; items: Item[]; unread: number; lastAt: string; lastText: string; lastFrom: 'team' | 'owner' }

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const day = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(undefined, { timeStyle: 'short' }) : d.toLocaleDateString();
};

export default function OwnerMessages({ token }: { token: string }) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const auth = { Authorization: `Bearer ${token}` };

  const load = async () => {
    try {
      const res = await fetch('/api/my/messages', { headers: auth });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load your messages.');
      setThreads(data.threads);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [token]);

  const open = threads.find(t => t.id === openId) || null;

  // Opening a conversation marks the team's messages in it as read
  useEffect(() => {
    if (!open || !open.unread) return;
    fetch(`/api/my/messages/${open.id}/read`, { method: 'POST', headers: auth })
      .then(() => setThreads(ts => ts.map(t => (t.id === open.id ? { ...t, unread: 0 } : t))))
      .catch(() => undefined);
  }, [openId, open?.unread]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [openId, open?.items.length]);

  const unreadTotal = useMemo(() => threads.reduce((s, t) => s + t.unread, 0), [threads]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (composing && !newSubject.trim()) return toast.error('Add a subject.');
    setSending(true);
    try {
      const res = await fetch(composing ? '/api/my/messages' : `/api/my/messages/${open!.id}/reply`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(composing ? { subject: newSubject, body: draft } : { body: draft })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Your message could not be sent.');
      setDraft('');
      if (composing) {
        setComposing(false);
        setNewSubject('');
        setOpenId(data.threadId);
      }
      toast.success('Message sent to the Adubiaro team.');
      await load();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const showPane = composing || !!open;

  return (
    <div id="owner-messages" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-bold text-2xl text-foreground">Messages</h1>
          <p className="text-sm text-muted-foreground">Messages from the Adubiaro team. Reply to any of them, or start a new message.{unreadTotal ? ` ${unreadTotal} unread.` : ''}</p>
        </div>
        <Button onClick={() => { setComposing(true); setOpenId(null); setDraft(''); }}><Plus /> New message</Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Conversation list (hidden on small screens while one is open) */}
        <Card className={`lg:col-span-5 overflow-hidden ${showPane ? 'hidden lg:block' : ''}`}>
          {loading ? (
            <p className="p-6 text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
          ) : threads.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <Inbox className="h-8 w-8 mx-auto mb-2" />
              <p className="text-sm">No messages yet. Messages from the team will appear here, and you can write to the team with “New message”.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border max-h-[640px] overflow-y-auto">
              {threads.map(t => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => { setOpenId(t.id); setComposing(false); setDraft(''); }}
                    className={`w-full text-left p-4 flex flex-col gap-1 cursor-pointer hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${openId === t.id ? 'bg-accent' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${t.unread ? 'font-bold' : 'font-semibold'}`}>
                        {t.unread > 0 && <span className="inline-block h-2 w-2 rounded-full bg-primary mr-1.5 align-middle" aria-label="Unread" />}
                        {t.subject}
                      </span>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">{day(t.lastAt)}</span>
                    </div>
                    <span className="text-xs text-muted-foreground line-clamp-2">{t.lastFrom === 'owner' ? 'You: ' : ''}{t.lastText}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Conversation / new message */}
        <Card className={`lg:col-span-7 flex flex-col min-h-[480px] ${showPane ? '' : 'hidden lg:flex'}`}>
          {!showPane ? (
            <div className="m-auto text-center text-muted-foreground p-8">
              <MessageSquare className="h-8 w-8 mx-auto mb-2" />
              <p className="text-sm">Choose a conversation to read it and reply.</p>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-border flex items-center gap-2">
                <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => { setOpenId(null); setComposing(false); }} aria-label="Back to conversations"><ArrowLeft /></Button>
                <h2 className="font-bold text-base break-words">{composing ? 'New message to the Adubiaro team' : open!.subject}</h2>
              </div>

              {!composing && (
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 max-h-[520px]" aria-live="polite">
                  {open!.items.map(i => (
                    <div key={i.id} className={`max-w-[85%] rounded-2xl p-3 text-sm ${i.from === 'owner' ? 'self-end bg-primary text-primary-foreground' : 'self-start bg-muted'}`}>
                      <p className={`text-xs mb-1 ${i.from === 'owner' ? 'text-primary-foreground/80' : 'text-muted-foreground'}`}>
                        {i.from === 'owner' ? 'You' : `${i.name} · Adubiaro Farms`} · {when(i.at)}
                      </p>
                      <p className="whitespace-pre-wrap break-words">{i.text}</p>
                      {i.attachmentUrl && (
                        <a href={i.attachmentUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold underline">
                          <Paperclip className="h-3 w-3" /> {i.attachmentName || 'Attachment'}
                        </a>
                      )}
                    </div>
                  ))}
                  <div ref={endRef} />
                </div>
              )}

              <form onSubmit={send} className="p-4 border-t border-border flex flex-col gap-2 mt-auto">
                {composing && (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="msg-subject">Subject</Label>
                    <Input id="msg-subject" value={newSubject} onChange={e => setNewSubject(e.target.value)} maxLength={200} placeholder="e.g. Question about my farm in Phase 5" />
                  </div>
                )}
                <Label htmlFor="msg-body" className="sr-only">Your message</Label>
                <textarea
                  id="msg-body"
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  rows={composing ? 6 : 3}
                  maxLength={5000}
                  placeholder={composing ? 'Write your message…' : 'Write a reply…'}
                  className="w-full rounded-xl border border-border bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(e as any); }}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">The team sees this in the portal.</span>
                  <Button type="submit" disabled={sending || !draft.trim()}>{sending ? <Loader2 className="animate-spin" /> : <Send />} Send</Button>
                </div>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
