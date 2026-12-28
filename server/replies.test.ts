import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripQuoted, linkIncoming, guessImapHost, portalMessageId, normaliseSubject, IncomingEmail } from './replies';

const db = () => ({
  users: [
    { id: 'u-ada', email: 'ada@example.com', name: 'Ada Okafor', role: 'investor' },
    { id: 'u-gone', email: 'erased-1@invalid.local', name: 'Erased', role: 'investor', privacy: { anonymisedAt: '2026-01-01' } }
  ],
  simulatedEmails: [
    { id: 'email-111-1', to: 'ada@example.com', recipientId: 'u-ada', subject: 'Harvest update for Phase 5', sentAt: '2026-12-01', providerMessageId: '<abc@smtp-relay.mailin.fr>' },
    { id: 'email-222-2', to: 'ada@example.com', recipientId: 'u-ada', subject: 'Your Q3 payout', sentAt: '2026-12-02' }
  ],
  inboundMessages: [] as any[]
});
const mail = (over: Partial<IncomingEmail>): IncomingEmail => ({
  messageId: '<r1@gmail.com>', inReplyTo: [], fromEmail: 'ada@example.com', fromName: 'Ada', subject: 'Re: Harvest update for Phase 5',
  text: 'Thanks, noted.\n\nOn Mon, 1 Dec 2026 at 10:00, Adubiaro Farms <noreply@adubiaro.com> wrote:\n> Harvest starts next week', date: '2026-12-03T10:00:00Z', attachmentNames: [], autoReply: false, ...over
});

test('strips quoted history from common mail apps', () => {
  assert.equal(stripQuoted('Yes please.\n\nOn Mon, 1 Dec 2026 at 10:00, X <x@y.com> wrote:\n> old'), 'Yes please.');
  assert.equal(stripQuoted('Ok\r\n-----Original Message-----\r\nFrom: a'), 'Ok');
  assert.equal(stripQuoted('Fine\n\nSent from my iPhone\n\nOn 2 Dec...'), 'Fine');
  assert.equal(stripQuoted('Line one\n> quoted\nLine two'), 'Line one\nLine two');
  assert.equal(stripQuoted('Hello\nFrom: Farm <a@b.com>\nSent: Monday\nTo: me'), 'Hello');
});

test('links by thread header (portal Message-ID or provider Message-ID)', () => {
  const d = db();
  const a: any = linkIncoming(d, mail({ inReplyTo: [portalMessageId('email-222-2', 'noreply@adubiaro.com')], subject: 'Re: something else' }));
  assert.equal(a.message.inReplyToEmailId, 'email-222-2');
  assert.equal(a.message.matchedBy, 'thread');
  assert.equal(a.message.text, 'Thanks, noted.');
  const b: any = linkIncoming(d, mail({ inReplyTo: ['<abc@smtp-relay.mailin.fr>'] }));
  assert.equal(b.message.inReplyToEmailId, 'email-111-1');
});

test('falls back to sender + subject, then sender only', () => {
  const d = db();
  const a: any = linkIncoming(d, mail({ subject: 'RE: Re: Your Q3 payout' }));
  assert.equal(a.message.inReplyToEmailId, 'email-222-2');
  assert.equal(a.message.matchedBy, 'subject');
  const b: any = linkIncoming(d, mail({ subject: 'A question about my farm' }));
  assert.equal(b.message.inReplyToEmailId, undefined);
  assert.equal(b.message.matchedBy, 'sender');
  assert.equal(b.message.userId, 'u-ada');
});

test('answer from a different address is linked to the original recipient and flagged', () => {
  const r: any = linkIncoming(db(), mail({ fromEmail: 'ada.work@company.com', inReplyTo: [portalMessageId('email-111-1', 'x@adubiaro.com')] }));
  assert.equal(r.message.userId, 'u-ada');
  assert.equal(r.message.fromDifferentAddress, true);
});

test('skips strangers, auto-replies, erased accounts and duplicates', () => {
  const d = db();
  assert.deepEqual(linkIncoming(d, mail({ fromEmail: 'spam@else.com' })), { skip: 'unknown-sender' });
  assert.deepEqual(linkIncoming(d, mail({ autoReply: true })), { skip: 'auto-reply' });
  assert.deepEqual(linkIncoming(d, mail({ fromEmail: 'erased-1@invalid.local' })), { skip: 'unknown-sender' });
  d.inboundMessages.push({ messageId: '<r1@gmail.com>' });
  assert.deepEqual(linkIncoming(d, mail({})), { skip: 'duplicate' });
});

test('guesses the IMAP server from the SMTP server', () => {
  assert.equal(guessImapHost('smtp.gmail.com'), 'imap.gmail.com');
  assert.equal(guessImapHost('smtp.zoho.com'), 'imap.zoho.com');
  assert.equal(guessImapHost('mail.adubiarofarms.com'), 'mail.adubiarofarms.com');
  assert.equal(guessImapHost('smtp.office365.com'), 'outlook.office365.com');
  assert.equal(guessImapHost('smtp-relay.brevo.com'), '');
  assert.equal(normaliseSubject('Fwd: RE: Hello'), 'hello');
});

import { ownerThreads, buildThread } from './replies';

test('a farm owner sees each team message as a conversation with replies and answers in order', () => {
  const d: any = {
    users: [{ id: 'u-ada', email: 'ada@example.com', name: 'Ada', role: 'investor' }, { id: 'admin', name: 'Basit', role: 'admin', email: 'a@x.com' }],
    simulatedEmails: [
      { id: 'email-1', to: 'ada@example.com', recipientId: 'u-ada', senderId: 'admin', subject: 'Harvest', body: 'Harvest Monday', sentAt: '2026-12-01T09:00:00Z', category: 'Broadcast Communication' },
      { id: 'email-2', to: 'ada@example.com', recipientId: 'u-ada', subject: 'Payout', body: 'Paid', sentAt: '2026-12-01T08:00:00Z', category: 'ROI Payout' },
      { id: 'email-3', to: 'ada@example.com', recipientId: 'u-ada', senderId: 'admin', subject: 'Re: Harvest', body: 'Tuesday is fine', sentAt: '2026-12-01T11:00:00Z', category: 'Reply', replyToInboundId: 'in-1' }
    ],
    inboundMessages: [
      { id: 'in-1', userId: 'u-ada', fromName: 'Ada', text: 'Can I come Tuesday?', receivedAt: '2026-12-01T10:00:00Z', inReplyToEmailId: 'email-1', threadId: 'email-1', source: 'portal' },
      // a follow-up that answers the team's answer (no threadId: found through the answer)
      { id: 'in-2', userId: 'u-ada', fromName: 'Ada', text: 'Thanks!', receivedAt: '2026-12-01T12:00:00Z', inReplyToEmailId: 'email-3', source: 'email' },
      { id: 'in-3', userId: 'u-ada', fromName: 'Ada', subject: 'My documents', text: 'Where is my certificate?', receivedAt: '2026-12-02T09:00:00Z', threadId: 'in-3', source: 'portal' }
    ]
  };
  const threads = ownerThreads(d, d.users[0]);
  assert.deepEqual(threads.map(t => t.id), ['in-3', 'email-1']); // newest activity first; payout email is not a conversation
  const harvest = threads.find(t => t.id === 'email-1')!;
  assert.deepEqual(harvest.items.map(i => `${i.from}:${i.text}`), ['team:Harvest Monday', 'owner:Can I come Tuesday?', 'team:Tuesday is fine', 'owner:Thanks!']);
  assert.equal(harvest.unread, 2);
  assert.equal(buildThread(d, 'in-3').subject, 'My documents');
});
