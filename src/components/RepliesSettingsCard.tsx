/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Admin settings for bringing farm owners' email replies into the portal:
 * the mailbox (IMAP) the portal reads, and where replies are sent.
 */

import React, { useEffect, useState } from 'react';
import { Inbox, Loader2, PlugZap, Save } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Checkbox } from './ui/checkbox';
import { toast } from './ui/sonner';

interface Effective { imapHost: string; imapPort: number; imapUser: string; hasPassword: boolean; replyTo: string }

export default function RepliesSettingsCard({ token }: { token: string }) {
  const [form, setForm] = useState({ enabled: false, imapHost: '', imapPort: '993', imapUser: '', imapPass: '', replyTo: '' });
  const [effective, setEffective] = useState<Effective | null>(null);
  const [status, setStatus] = useState<{ lastCheckedAt?: string; lastError?: string }>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const auth = { Authorization: `Bearer ${token}` };

  const load = async () => {
    const res = await fetch('/api/admin/replies/settings', { headers: auth });
    if (!res.ok) return;
    const d = await res.json();
    setForm({ enabled: !!d.enabled, imapHost: d.imapHost || '', imapPort: String(d.imapPort || 993), imapUser: d.imapUser || '', imapPass: d.imapPass || '', replyTo: d.replyTo || '' });
    setEffective(d.effective);
    setStatus({ lastCheckedAt: d.lastCheckedAt, lastError: d.lastError });
  };
  useEffect(() => { load(); }, [token]);

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/admin/replies/settings', { method: 'PUT', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not save.');
      toast.success(form.enabled ? 'Saved. The mailbox is checked every few minutes.' : 'Saved. Email replies are off.');
      await load();
      return true;
    } catch (err: any) {
      toast.error(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    if (!(await save())) return;
    setTesting(true);
    try {
      const res = await fetch('/api/admin/replies/test', { method: 'POST', headers: auth });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'The connection failed.');
      toast.success(`Connected. The inbox has ${d.messages} email(s).`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setTesting(false);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  return (
    <Card id="email-replies">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Inbox className="h-5 w-5" /> Email replies</CardTitle>
        <CardDescription>
          When a farm owner replies to a portal email, the reply goes to a mailbox. Turn this on and the portal reads that mailbox every few minutes and shows each reply under Messages → Replies, matched to the farm owner and to the message they answered. Only replies from portal accounts are brought in; nothing in the mailbox is changed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="md:col-span-2 flex items-center gap-2 text-sm font-semibold cursor-pointer">
            <Checkbox checked={form.enabled} onCheckedChange={v => setForm(f => ({ ...f, enabled: v === true }))} />
            Bring email replies into the portal
          </label>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="imap-host">IMAP server</Label>
            <Input id="imap-host" value={form.imapHost} onChange={set('imapHost')} placeholder={effective?.imapHost || 'imap.gmail.com'} autoComplete="off" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="imap-port">Port</Label>
            <Input id="imap-port" inputMode="numeric" value={form.imapPort} onChange={set('imapPort')} placeholder="993" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="imap-user">Mailbox username</Label>
            <Input id="imap-user" value={form.imapUser} onChange={set('imapUser')} placeholder={effective?.imapUser || 'replies@yourdomain.com'} autoComplete="off" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="imap-pass">Mailbox password or app password</Label>
            <Input id="imap-pass" type="password" value={form.imapPass} onChange={set('imapPass')} placeholder={effective?.hasPassword ? 'Using the email (SMTP) password' : ''} autoComplete="new-password" />
          </div>
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="reply-to">Send replies to (optional)</Label>
            <Input id="reply-to" type="email" value={form.replyTo} onChange={set('replyTo')} placeholder="Leave empty to use the address emails are sent from" autoComplete="off" />
            <p className="text-xs text-muted-foreground">Use this if emails are sent from a no-reply address. It must be the mailbox above.</p>
          </div>
          <p className="md:col-span-2 text-xs text-muted-foreground">
            Empty fields use the email (SMTP) settings above. Gmail and Zoho need IMAP turned on in the mailbox settings and an app password (Google: Account → Security → App passwords). Brevo cannot receive email, so with Brevo set a real mailbox here and put it in “Send replies to”.
          </p>
          {status.lastError ? (
            <p className="md:col-span-2 text-sm text-destructive">Last check failed: {status.lastError}</p>
          ) : status.lastCheckedAt ? (
            <p className="md:col-span-2 text-sm text-muted-foreground">Last checked {new Date(status.lastCheckedAt).toLocaleString()}.</p>
          ) : null}
          <div className="md:col-span-2 flex flex-wrap gap-2">
            <Button type="submit" disabled={saving || testing}>{saving ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
            <Button type="button" variant="secondary" onClick={test} disabled={saving || testing}>{testing ? <Loader2 className="animate-spin" /> : <PlugZap />} Save and test connection</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
