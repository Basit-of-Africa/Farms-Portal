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
