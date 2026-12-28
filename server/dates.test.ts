import test from 'node:test';
import assert from 'node:assert/strict';
import { readDate } from './dates';
import { parseDate as payoutDate } from './payoutImport';

test('reads the date formats people type in spreadsheets, day first', () => {
  const cases: Record<string, string> = {
    '15/03/2024': '2024-03-15', '15-03-24': '2024-03-15', '2024-03-15': '2024-03-15', '15 Mar 2024': '2024-03-15',
    '15th March, 2024': '2024-03-15', '15th of March 2024': '2024-03-15', '15-Mar-2024': '2024-03-15', '15-Mar-24': '2024-03-15',
    'March 15, 2024': '2024-03-15', 'Fri, 15 Mar 2024': '2024-03-15', '15/03/2024 10:30': '2024-03-15', '45366': '2024-03-15',
    'March 2024': '2024-03-01', 'Mar-24': '2024-03-01', '03/2024': '2024-03-01', '3/15/2024': '2024-03-15'
  };
  for (const [text, iso] of Object.entries(cases)) assert.equal(readDate(text).date, iso, text);
});

test('never invents a date for text that is not one', () => {
  for (const text of ['', '31/02/2024', 'hello', '2024', '15/13/2024']) assert.equal(readDate(text).date, null, text);
});

test('the payout wizard accepts the same formats', () => {
  assert.equal(payoutDate('15-Dec-24'), '2024-12-15');
  assert.equal(payoutDate('March 2025'), '2025-03-01');
});
