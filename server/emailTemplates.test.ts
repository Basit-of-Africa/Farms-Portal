/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loginDetailsEmail } from './emailTemplates';
import { redactCredentials } from './privacy';

const base = {
  portalName: 'Adubiaro Farm Portal',
  name: 'Ada Obi',
  username: 'adaobi',
  tempPassword: 'Tq8-mWz4-Kp2r',
  signInUrl: 'https://portal.example.com',
  contactEmail: 'office@example.com',
  hasSignedInBefore: false
};

test('login details email: new account', () => {
  const e = loginDetailsEmail(base);
  assert.equal(e.subject, 'Your login details for the Adubiaro Farm Portal');
  assert.ok(e.html.includes('Hello Ada,'));
  assert.ok(e.html.includes('Tq8-mWz4-Kp2r'));
  assert.ok(e.html.includes('href="https://portal.example.com"'));
  assert.ok(e.html.includes('office@example.com'));
  assert.ok(e.text.includes('Temporary password: Tq8-mWz4-Kp2r'));
  assert.ok(e.text.includes('Sign in: https://portal.example.com'));
});

test('login details email: reset wording and no contact', () => {
  const e = loginDetailsEmail({ ...base, hasSignedInBefore: true, contactEmail: '' });
  assert.equal(e.subject, 'Your new login details for the Adubiaro Farm Portal');
  assert.ok(e.text.includes('The password you used before no longer works.'));
  assert.ok(e.text.includes("If you weren't expecting this email, you can ignore it."));
});

test('login details email escapes names', () => {
  const e = loginDetailsEmail({ ...base, name: '<b>Eve</b> Smith' });
  assert.ok(!e.html.includes('<b>Eve</b>'));
  assert.ok(e.html.includes('&lt;b&gt;Eve&lt;/b&gt;'));
});

test('stored copies of the email hide the password', () => {
  const e = loginDetailsEmail(base);
  assert.ok(!redactCredentials(e.html).includes('Tq8-mWz4-Kp2r'));
  assert.ok(!redactCredentials(e.text).includes('Tq8-mWz4-Kp2r'));
  assert.ok(redactCredentials(e.html).includes('[redacted]'));
});

test('payout notice lists every payout and escapes names', async () => {
  const { payoutNoticeEmail } = await import('./emailTemplates');
  const e = payoutNoticeEmail({
    portalName: 'Test Portal',
    name: 'Ada <b>Obi</b>',
    items: [
      { label: 'Q1 2027 · North, A-01', amount: 130000, status: 'pending', date: '2027-03-28' },
      { label: 'Q4 2026 · North, A-01', amount: 120000, status: 'paid', date: '2026-12-28' }
    ],
    portalUrl: 'https://portal.example'
  });
  assert.equal(e.subject, '2 payouts recorded for you');
  assert.match(e.text, /₦130,000, due 28 March 2027/);
  assert.match(e.text, /₦120,000, paid 28 December 2026/);
  assert.ok(!e.html.includes('<b>Obi</b>'));
});
