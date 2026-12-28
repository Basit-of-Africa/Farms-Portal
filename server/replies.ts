/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Email replies from farm owners, brought back into the portal.
 *
 * Every email the portal sends carries a Message-ID the portal records (and,
 * when a replies mailbox is set, a Reply-To pointing at it). The portal reads
 * that mailbox over IMAP every few minutes and imports replies:
 *  - only from people with a portal account, or answers to a portal email,
 *  - matched to the email they answer by the In-Reply-To / References headers,
 *    or else by sender and subject,
 *  - as plain text only (no HTML is ever rendered), quoted history trimmed,
 *  - without changing anything in the mailbox (nothing is marked read or moved).
 * Automatic replies (out of office) and bounces are skipped.
 */

import express from 'express';
import { ImapFlow } from 'imapflow';
import { simpleParser, ParsedMail } from 'mailparser';
import { InboundMessage, ReplySettings, SimulatedEmail, SystemSettings, User, UserRole } from '../src/types';
import { recordAudit } from './privacy';

export const DEFAULT_REPLY_SETTINGS: ReplySettings = { enabled: false, imapHost: '', imapPort: 993, imapUser: '', imapPass: '', replyTo: '' };
const SECRET = '__SECURE_PLACEHOLDER__';
const MAX_MESSAGE_BYTES = 10 * 1024 * 1024;
const MAX_PER_CHECK = 200;

/** Settings with environment variables (IMAP_*) and the SMTP login as fallbacks. */
export function replySettings(settings: SystemSettings): ReplySettings {
  const r = { ...DEFAULT_REPLY_SETTINGS, ...(settings.replies || {}) };
  const smtpHost = settings.smtpHost || '';
  return {
    ...r,
    imapHost: r.imapHost || process.env.IMAP_HOST || guessImapHost(smtpHost),
    imapPort: Number(r.imapPort || process.env.IMAP_PORT || 993),
    imapUser: r.imapUser || process.env.IMAP_USER || settings.smtpUser || '',
    imapPass: r.imapPass || process.env.IMAP_PASSWORD || settings.smtpPass || '',
    replyTo: r.replyTo || process.env.REPLY_TO_EMAIL || ''
  };
}

/** smtp.gmail.com -> imap.gmail.com, smtp.zoho.com -> imap.zoho.com, etc. */
export function guessImapHost(smtpHost: string): string {
  const h = smtpHost.trim().toLowerCase();
  if (!h) return '';
  if (h.includes('brevo') || h.includes('sendinblue') || h.includes('sendgrid') || h.includes('mailgun')) return '';
  if (h === 'smtp.office365.com' || h.endsWith('outlook.com')) return 'outlook.office365.com';
  // mail.example.com (cPanel-style hosting) serves both; smtp.x -> imap.x
  return h.startsWith('mail.') ? h : h.replace(/^(smtp|smtpout)\./, 'imap.');
}

/** The Message-ID the portal gives an outgoing email. */
export function portalMessageId(emailId: string, fromAddress: string): string {
  const domain = (String(fromAddress).match(/@([A-Za-z0-9.-]+)/) || [])[1] || 'portal.local';
  return `<portal.${emailId}@${domain}>`;
}

const emailIdFromMessageId = (id: string) => (String(id).match(/portal\.(email-[A-Za-z0-9-]+)@/) || [])[1] || null;

export const normaliseSubject = (s: string) =>
  String(s || '').replace(/^\s*((re|fw|fwd|aw|sv|antw)\s*(\[\d+\])?\s*:\s*)+/i, '').trim().toLowerCase();

/** Keeps the new text of a reply and drops the quoted original below it. */
export function stripQuoted(text: string): string {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = `${line} ${lines[i + 1] || ''}`;
    if (
      /^\s*On\b.{0,200}\bwrote:\s*$/i.test(line) ||
      /^\s*On\b.{0,200}\bwrote:\s*$/i.test(next) ||
      /^\s*-{2,}\s*Original Message\s*-{2,}/i.test(line) ||
      /^\s*_{10,}\s*$/.test(line) ||
      /^\s*From:\s.+/i.test(line) && /^\s*(Sent|Date|To):\s/i.test(lines[i + 1] || '') ||
      /^\s*Sent from my (iPhone|iPad|Android|Samsung|mobile)/i.test(line)
    ) break;
    if (/^\s*>/.test(line)) continue;
    out.push(line);
  }
  const trimmed = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return trimmed || String(text || '').trim();
}

export interface IncomingEmail {
  messageId: string;
  inReplyTo: string[];
  fromEmail: string;
  fromName: string;
  subject: string;
  text: string;
  date: string;
  attachmentNames: string[];
  autoReply: boolean;
}

export function toIncoming(mail: ParsedMail): IncomingEmail {
  const from = mail.from?.value?.[0];
  const refs = ([] as string[]).concat(mail.inReplyTo || [], mail.references || []).flatMap(r => String(r).split(/\s+/)).filter(Boolean);
  const h = mail.headers;
  const auto = String(h.get('auto-submitted') || 'no').toLowerCase();
  const autoReply =
    (auto !== 'no' && auto !== '') ||
    h.has('x-autoreply') || h.has('x-autorespond') ||
    /^(auto|bulk|junk|list)$/i.test(String(h.get('precedence') || '')) ||
    /mailer-daemon|postmaster/i.test(from?.address || '') ||
    /^(automatic reply|auto(matic)?[- ]?reply|out of (the )?office|undeliverable|delivery status notification)/i.test(String(mail.subject || ''));
  return {
    messageId: mail.messageId || `<no-id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}>`,
    inReplyTo: refs,
    fromEmail: String(from?.address || '').trim().toLowerCase(),
    fromName: String(from?.name || '').trim(),
    subject: String(mail.subject || '(no subject)'),
    text: String(mail.text || '').slice(0, 50000),
    date: (mail.date || new Date()).toISOString(),
    attachmentNames: (mail.attachments || []).filter(a => a.contentDisposition !== 'inline').map(a => a.filename || 'attachment').slice(0, 20),
    autoReply
  };
}

type LinkResult = { message: InboundMessage } | { skip: 'duplicate' | 'auto-reply' | 'unknown-sender' };

/**
 * Decides whether an incoming email is a farm owner's reply, and what it answers.
 * Pure: reads db, changes nothing.
 */
export function linkIncoming(db: any, mail: IncomingEmail): LinkResult {
  const inbound: InboundMessage[] = db.inboundMessages || [];
  if (inbound.some(m => m.messageId === mail.messageId)) return { skip: 'duplicate' };
  if (mail.autoReply) return { skip: 'auto-reply' };

  const emails: SimulatedEmail[] = db.simulatedEmails || [];
  const users: User[] = (db.users || []).filter((u: User) => !u.privacy?.anonymisedAt);

  // 1) Thread headers point at an email the portal sent
  let original: SimulatedEmail | undefined;
  for (const ref of mail.inReplyTo) {
    const id = emailIdFromMessageId(ref);
    original = emails.find(e => (id && e.id === id) || (e.providerMessageId && e.providerMessageId === ref));
    if (original) break;
  }
  const sender = users.find(u => (u.email || '').trim().toLowerCase() === mail.fromEmail);
  let matchedBy: InboundMessage['matchedBy'] = 'thread';

  // 2) Same sender, same subject as a recent portal email to them
  if (!original && sender) {
    const subj = normaliseSubject(mail.subject);
    original = emails.find(e => (e.recipientId === sender.id || (e.to || '').toLowerCase() === mail.fromEmail) && normaliseSubject(e.subject) === subj);
    matchedBy = original ? 'subject' : 'sender';
  }

  // Ignore mail from strangers that does not answer a portal email
  if (!original && !sender) return { skip: 'unknown-sender' };

  const owner = sender || users.find(u => u.id === original!.recipientId) || null;
  return {
    message: {
      id: `in-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId: owner?.id || null,
      fromEmail: mail.fromEmail,
      fromName: mail.fromName || owner?.name || mail.fromEmail,
      subject: mail.subject,
      text: stripQuoted(mail.text),
      fullText: mail.text,
      receivedAt: mail.date,
      messageId: mail.messageId,
      inReplyToEmailId: original?.id,
      matchedBy,
      fromDifferentAddress: !sender && !!owner,
      attachmentNames: mail.attachmentNames,
      source: 'email',
      isRead: false
    }
  };
}

// ---------------------------------------------------------------------------
// Mailbox check
// ---------------------------------------------------------------------------

export interface RepliesContext {
  getDb(): any;
  saveDb(): void;
  getSettings(): SystemSettings;
  requireAuth: express.RequestHandler;
  investorIdsForManager(managerId: string): Set<string>;
  /** Sends a portal email; returns the stored email */
  sendEmail(to: string, subject: string, text: string, html: string, extra: Record<string, any>): Promise<SimulatedEmail | undefined>;
}

const imapClient = (r: ReplySettings) =>
  new ImapFlow({
    host: r.imapHost,
    port: r.imapPort,
    secure: r.imapPort === 993,
    auth: { user: r.imapUser, pass: r.imapPass },
    logger: false,
    socketTimeout: 60000,
    greetingTimeout: 15000,
    connectionTimeout: 15000
  });

let checking: Promise<any> | null = null;

/** Reads the replies mailbox and imports new replies. Safe to call often. */
export function checkReplies(ctx: RepliesContext) {
  if (!checking) checking = runCheck(ctx).finally(() => { checking = null; });
  return checking;
}

async function runCheck(ctx: RepliesContext) {
  const settings = ctx.getSettings();
  const r = replySettings(settings);
  const stats = { looked: 0, imported: 0, skipped: { duplicate: 0, 'auto-reply': 0, 'unknown-sender': 0, tooLarge: 0 } };
  if (!r.imapHost || !r.imapUser || !r.imapPass) throw new Error('The replies mailbox is not set up (server, username and password are needed).');

  const db = ctx.getDb();
  if (!db.inboundMessages) db.inboundMessages = [];
  // Look back 2 days before the last check (servers search by date only), or 30 days the first time
  const since = new Date(r.lastCheckedAt ? Date.parse(r.lastCheckedAt) - 2 * 86400000 : Date.now() - 30 * 86400000);
  const known = new Set<string>(db.inboundMessages.map((m: InboundMessage) => m.messageId));
  const userEmails = new Set<string>((db.users || []).map((u: User) => (u.email || '').trim().toLowerCase()).filter(Boolean));

  const client = imapClient(r);
  const save = (patch: Partial<ReplySettings>) => {
    settings.replies = { ...DEFAULT_REPLY_SETTINGS, ...(settings.replies || {}), ...patch };
  };
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const uids = ((await client.search({ since }, { uid: true })) || []) as number[];
      // First pass: headers only, to pick likely replies without downloading everything
      const candidates: number[] = [];
      for await (const msg of client.fetch(uids.slice(-2000), { uid: true, envelope: true, size: true }, { uid: true })) {
        stats.looked++;
        const env: any = msg.envelope || {};
        const from = String(env.from?.[0]?.address || '').toLowerCase();
        if (env.messageId && known.has(env.messageId)) { stats.skipped.duplicate++; continue; }
        const answersPortal = /portal\.email-/.test(String(env.inReplyTo || ''));
        if (!answersPortal && !userEmails.has(from)) { stats.skipped['unknown-sender']++; continue; }
        if ((msg.size || 0) > MAX_MESSAGE_BYTES) { stats.skipped.tooLarge++; continue; }
        candidates.push(msg.uid);
      }
      // Second pass: download and import the candidates
      for (const uid of candidates.slice(0, MAX_PER_CHECK)) {
        const msg = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!msg || !msg.source) continue;
        const incoming = toIncoming(await simpleParser(msg.source));
        const result = linkIncoming(db, incoming);
        if ('skip' in result) { stats.skipped[result.skip]++; continue; }
        db.inboundMessages.unshift(result.message);
        stats.imported++;
      }
    } finally {
      lock.release();
    }
    await client.logout();
    save({ lastCheckedAt: new Date().toISOString(), lastError: '', lastImported: stats.imported });
  } catch (err: any) {
    try { await client.logout(); } catch { /* already closed */ }
    save({ lastError: friendlyImapError(err) });
    ctx.saveDb();
    throw new Error(friendlyImapError(err));
  }
  ctx.saveDb();
  if (stats.imported) console.log(`📨 Imported ${stats.imported} reply(ies) from the replies mailbox.`);
  return stats;
}

function friendlyImapError(err: any): string {
  const m = String(err?.responseText || err?.message || err);
  if (/auth|credentials|login|invalid|password/i.test(m)) return `The mailbox refused the login (${m}). For Gmail or Zoho, use an app password and make sure IMAP is turned on in the mailbox settings.`;
  if (/ENOTFOUND|EAI_AGAIN/i.test(m)) return `The mail server name could not be found (${m}). Check the IMAP server.`;
  if (/timeout|ETIMEDOUT|ECONNREFUSED/i.test(m)) return `Could not reach the mail server (${m}). Check the IMAP server and port (usually 993).`;
  return m;
}

let timer: NodeJS.Timeout | null = null;
/** Checks the mailbox every few minutes while replies are enabled. */
export function startReplyPolling(ctx: RepliesContext, everyMs = 3 * 60 * 1000) {
  if (timer) clearInterval(timer);
  const tick = () => {
    if (!replySettings(ctx.getSettings()).enabled) return;
    checkReplies(ctx).catch(err => console.error('📨 Reply check failed:', err.message));
  };
  setTimeout(tick, 15000);
  timer = setInterval(tick, everyMs);
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

const staffOnly = (req: express.Request, res: express.Response): User | null => {
  const u = (req as any).user as User;
  if (u.role !== UserRole.ADMIN && u.role !== UserRole.FARM_MANAGER) {
    res.status(403).json({ error: 'Admin or manager access required.' });
    return null;
  }
  return u;
};

const escapeHtml = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export function registerReplyRoutes(app: express.Express, ctx: RepliesContext) {
  /** Replies the user may see: admins all, managers those from farm owners on their estates. */
  const visible = (user: User): InboundMessage[] => {
    const all: InboundMessage[] = (ctx.getDb().inboundMessages || []).filter((m: InboundMessage) => !m.deletedAt);
    if (user.role === UserRole.ADMIN) return all;
    const scope = ctx.investorIdsForManager(user.id);
    const emails: SimulatedEmail[] = ctx.getDb().simulatedEmails || [];
    return all.filter(m => (m.userId && scope.has(m.userId)) || emails.some(e => e.id === m.inReplyToEmailId && e.senderId === user.id));
  };

  app.get('/api/replies', ctx.requireAuth, (req, res) => {
    const user = staffOnly(req, res);
    if (!user) return;
    const db = ctx.getDb();
    const emails: SimulatedEmail[] = db.simulatedEmails || [];
    const users: User[] = db.users || [];
    const list = visible(user).map(m => {
      const original = m.inReplyToEmailId ? emails.find(e => e.id === m.inReplyToEmailId) : undefined;
      const owner = m.userId ? users.find(u => u.id === m.userId) : undefined;
      return {
        ...m,
        ownerName: owner?.name || m.fromName,
        original: original ? { id: original.id, subject: original.subject, sentAt: original.sentAt, body: String(original.body || '').slice(0, 1500) } : null,
        answers: emails
          .filter(e => e.replyToInboundId === m.id)
          .map(e => ({ id: e.id, body: e.body, sentAt: e.sentAt, deliveryStatus: e.deliveryStatus }))
      };
    });
    const r = replySettings(ctx.getSettings());
    res.json({
      replies: list,
      unread: list.filter(m => !m.isRead).length,
      mailbox: { enabled: r.enabled, configured: Boolean(r.imapHost && r.imapUser && r.imapPass), lastCheckedAt: r.lastCheckedAt || null, lastError: r.lastError || null }
    });
  });

  app.post('/api/replies/:id/read', ctx.requireAuth, (req, res) => {
    const user = staffOnly(req, res);
    if (!user) return;
    const m = visible(user).find(x => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: 'Reply not found.' });
    m.isRead = req.body?.read !== false;
    m.readAt = m.isRead ? new Date().toISOString() : undefined;
    ctx.saveDb();
    res.json({ ok: true });
  });

  // Answer a reply from the portal: emailed to the farm owner, threaded under their reply
  app.post('/api/replies/:id/answer', ctx.requireAuth, async (req, res) => {
    const user = staffOnly(req, res);
    if (!user) return;
    const m = visible(user).find(x => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: 'Reply not found.' });
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: 'Write a message first.' });
    if (body.length > 20000) return res.status(400).json({ error: 'The message is too long.' });
    const db = ctx.getDb();
    const owner = m.userId ? (db.users as User[]).find(u => u.id === m.userId) : undefined;
    const to = owner?.email || m.fromEmail;
    const subject = /^re:/i.test(m.subject) ? m.subject : `Re: ${m.subject}`;
    const html = `<div style="font-family: Arial, sans-serif; color: #333; max-width: 600px;">
      <p>${escapeHtml(body).replace(/\n/g, '<br/>')}</p>
      <p style="color:#555">— ${escapeHtml(user.name)}, Adubiaro Farms</p>
      <hr style="border:0;border-top:1px solid #eee;margin:16px 0" />
      <p style="font-size:12px;color:#888;white-space:pre-wrap">${escapeHtml(m.text).slice(0, 3000)}</p>
    </div>`;
    const sent = await ctx.sendEmail(to, subject, `${body}\n\n— ${user.name}, Adubiaro Farms`, html, {
      senderId: user.id,
      recipientId: owner?.id,
      replyToInboundId: m.id,
      inReplyTo: m.messageId
    });
    m.answeredAt = new Date().toISOString();
    m.isRead = true;
    recordAudit(db, user, 'message.reply_answered', { targetType: 'user', targetId: owner?.id, req });
    ctx.saveDb();
    res.json({ ok: true, deliveryStatus: sent?.deliveryStatus, deliveryError: sent?.deliveryError });
  });

  app.delete('/api/replies/:id', ctx.requireAuth, (req, res) => {
    const user = staffOnly(req, res);
    if (!user) return;
    if (user.role !== UserRole.ADMIN) return res.status(403).json({ error: 'Only an admin can delete replies.' });
    const db = ctx.getDb();
    const m = (db.inboundMessages || []).find((x: InboundMessage) => x.id === req.params.id && !x.deletedAt);
    if (!m) return res.status(404).json({ error: 'Reply not found.' });
    // The content is removed; the Message-ID stays so the next check does not import it again
    Object.assign(m, { text: '', fullText: '', subject: '', fromName: '', attachmentNames: [], isRead: true, deletedAt: new Date().toISOString() });
    recordAudit(db, user, 'message.reply_deleted', { req });
    ctx.saveDb();
    res.json({ ok: true });
  });

  app.post('/api/replies/check', ctx.requireAuth, async (req, res) => {
    const user = staffOnly(req, res);
    if (!user) return;
    try {
      const stats = await checkReplies(ctx);
      res.json(stats);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // Mailbox settings (admin)
  app.get('/api/admin/replies/settings', ctx.requireAuth, (req, res) => {
    const u = (req as any).user as User;
    if (u.role !== UserRole.ADMIN) return res.status(403).json({ error: 'Admin access required.' });
    const stored = { ...DEFAULT_REPLY_SETTINGS, ...(ctx.getSettings().replies || {}) };
    const effective = replySettings(ctx.getSettings());
    res.json({
      ...stored,
      imapPass: stored.imapPass ? SECRET : '',
      // What will actually be used when a field is left empty
      effective: { imapHost: effective.imapHost, imapPort: effective.imapPort, imapUser: effective.imapUser, hasPassword: Boolean(effective.imapPass), replyTo: effective.replyTo }
    });
  });

  app.put('/api/admin/replies/settings', ctx.requireAuth, (req, res) => {
    const u = (req as any).user as User;
    if (u.role !== UserRole.ADMIN) return res.status(403).json({ error: 'Admin access required.' });
    const b = req.body || {};
    const settings = ctx.getSettings();
    const cur = { ...DEFAULT_REPLY_SETTINGS, ...(settings.replies || {}) };
    const port = Number(b.imapPort || 993);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return res.status(400).json({ error: 'The port must be a number such as 993.' });
    const replyTo = String(b.replyTo || '').trim();
    if (replyTo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(replyTo)) return res.status(400).json({ error: 'The reply address is not a valid email address.' });
    settings.replies = {
      ...cur,
      enabled: Boolean(b.enabled),
      imapHost: String(b.imapHost || '').trim(),
      imapPort: port,
      imapUser: String(b.imapUser || '').trim(),
      imapPass: b.imapPass === SECRET ? cur.imapPass : String(b.imapPass || ''),
      replyTo
    };
    recordAudit(ctx.getDb(), u, 'system.reply_mailbox_updated', { req });
    ctx.saveDb();
    res.json({ ok: true });
  });

  app.post('/api/admin/replies/test', ctx.requireAuth, async (req, res) => {
    const u = (req as any).user as User;
    if (u.role !== UserRole.ADMIN) return res.status(403).json({ error: 'Admin access required.' });
    const r = replySettings(ctx.getSettings());
    if (!r.imapHost || !r.imapUser || !r.imapPass) return res.status(400).json({ error: 'Fill in the IMAP server, username and password, then save.' });
    const client = imapClient(r);
    try {
      await client.connect();
      const status = await client.status('INBOX', { messages: true });
      await client.logout();
      res.json({ ok: true, messages: status.messages });
    } catch (err: any) {
      try { await client.logout(); } catch { /* closed */ }
      res.status(400).json({ error: friendlyImapError(err) });
    }
  });
}
