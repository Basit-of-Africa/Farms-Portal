import test from 'node:test';
import assert from 'node:assert/strict';
import { scrubText, scrubDeep } from '../src/lib/sentryScrub';

test('emails and phone numbers are masked before anything goes to Sentry', () => {
  assert.equal(scrubText('login failed for a.b@yahoo.co.uk'), 'login failed for [email]');
  assert.equal(scrubText('call +2348086068464 now'), 'call [phone] now');
  assert.equal(scrubText('+44 7510 654043'), '[phone]');
  assert.equal(scrubText('local 08033540847'), 'local [phone]');
  assert.equal(scrubText('0803 354 0847'), '[phone]');
});

test('timestamps, amounts and IDs stay readable', () => {
  assert.equal(scrubText('Sentry test error 1798465326'), 'Sentry test error 1798465326');
  assert.equal(scrubText('id 1798465326123'), 'id 1798465326123');
  assert.equal(scrubText('amount 349590441'), 'amount 349590441');
});

test('nested event data is scrubbed', () => {
  const out = scrubDeep({ message: 'x@y.com', extra: { list: ['+2348033540847', 5] } });
  assert.deepEqual(out, { message: '[email]', extra: { list: ['[phone]', 5] } });
});
