/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { initAuthSecret, issueResetToken, verifyResetToken, hashPassword, issueToken, RESET_TTL_SECONDS } from './auth';
import { passwordResetEmail } from './emailTemplates';

process.env.AUTH_SECRET = '';
initAuthSecret(mkdtempSync(path.join(tmpdir(), 'reset-test-')));

const makeUser = () => ({ id: 'u1', password: hashPassword('Old-pass-123'), tokenVersion: 3 });

test('a reset link works for its own account until it expires', () => {
  const user = makeUser();
  const token = issueResetToken(user);
  assert.equal(verifyResetToken(token, id => (id === 'u1' ? user : undefined)), user);
  const later = Date.now() + (RESET_TTL_SECONDS + 5) * 1000;
  assert.equal(verifyResetToken(token, () => user, later), null);
});

test('a reset link stops working once the password changes or sessions are revoked', () => {
  const user = makeUser();
  const token = issueResetToken(user);
  user.password = hashPassword('New-pass-456');
  assert.equal(verifyResetToken(token, () => user), null);
  const other = makeUser();
  const token2 = issueResetToken(other);
  other.tokenVersion++;
  assert.equal(verifyResetToken(token2, () => other), null);
});

test('tampered links, session tokens and junk are refused', () => {
  const user = makeUser();
  const token = issueResetToken(user);
  const [prefix, body, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), sub: 'admin' })).toString('base64url');
  assert.equal(verifyResetToken(`${prefix}.${forged}.${sig}`, () => user), null);
  assert.equal(verifyResetToken(issueToken('u1', 3), () => user), null);
  for (const junk of ['', 'r1..', 'r1.x.y', null, 42]) assert.equal(verifyResetToken(junk, () => user), null);
});

test('the reset email has the link, the username and when it expires', () => {
  const email = passwordResetEmail({
    portalName: 'Adubiaro Farm Portal',
    name: 'Ada Obi',
    username: 'ada',
    resetUrl: 'https://portal.example.com/reset-password?token=r1.abc.def',
    expiresInMinutes: 60
  });
  assert.match(email.subject, /Reset your password/);
  assert.match(email.html, /href="https:\/\/portal\.example\.com\/reset-password\?token=r1\.abc\.def"/);
  assert.match(email.text, /stops working after 1 hour/);
  assert.match(email.text, /Username: ada/);
});
