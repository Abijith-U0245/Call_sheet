const test = require('node:test');
const assert = require('node:assert');
const { formatTime, sortByTime, parseScenes, encodeSheet, decodeSheet, emptySheet, cleanSheet, sheetToText } = require('../logic.js');

test('formats 24-hour times', () => {
  assert.equal(formatTime('00:05'), '12:05 AM');
  assert.equal(formatTime('12:00'), '12:00 PM');
  assert.equal(formatTime('18:30'), '6:30 PM');
  assert.equal(formatTime(''), '');
});

test('sorts by time, then by scene number', () => {
  const sorted = sortByTime([
    { number: '10', time: '09:00' },
    { number: '3', time: '14:00' },
    { number: '2', time: '09:00' },
  ]);
  assert.deepEqual(sorted.map((s) => s.number), ['2', '10', '3']);
});

test('cast without a call time uses the general call', () => {
  const sorted = sortByTime([{ name: 'Late', time: '10:00' }, { name: 'General', time: '' }], '07:00');
  assert.equal(sorted[0].name, 'General');
});

test('reads pasted scene lines in several styles', () => {
  const { scenes, skipped } = parseScenes('1 - Market chase - 7:30 AM\nScene 2A | Tea shop | 14:00\nSc. 3, Rooftop, 5 pm');
  assert.deepEqual(scenes, [
    { number: '1', description: 'Market chase', time: '07:30' },
    { number: '2A', description: 'Tea shop', time: '14:00' },
    { number: '3', description: 'Rooftop', time: '17:00' },
  ]);
  assert.deepEqual(skipped, []);
});

test('keeps lines it cannot read instead of guessing', () => {
  const input = ['Lunch break', '4 - No time here', '5 - Bad time - 25:00', '7:30 AM breakfast'];
  const { scenes, skipped } = parseScenes(input.join('\n'));
  assert.deepEqual(scenes, []);
  assert.deepEqual(skipped, input);
});

test('share link keeps Tamil text', () => {
  const sheet = { ...emptySheet(), date: '2026-12-14', location: 'மதுரை', callTime: '06:00', cast: [{ name: 'அருண்', character: 'Hero', time: '' }] };
  assert.deepEqual(decodeSheet(encodeSheet(sheet)), sheet);
});

test('rejects a broken share link', () => {
  assert.equal(decodeSheet('not-a-sheet'), null);
});

test('older saved sheets get the new fields', () => {
  const sheet = cleanSheet({ date: '2026-12-14', scenes: [], cast: [] });
  assert.equal(sheet.notes, '');
  assert.equal(sheet.date, '2026-12-14');
});

test('text version lists scenes in time order', () => {
  const text = sheetToText({ ...emptySheet(), callTime: '06:00',
    scenes: [{ number: '2', description: 'Late', time: '15:00' }, { number: '1', description: 'Early', time: '08:00' }],
    cast: [{ name: 'Arun', character: 'Kathir', time: '' }] });
  assert.ok(text.indexOf('Early') < text.indexOf('Late'));
  assert.ok(text.includes('6:00 AM - Arun (Kathir)'));
});
