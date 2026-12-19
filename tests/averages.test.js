// Run with node --test tests/averages.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../assets/stats.js');

test('calendar year keeps empty months, leap day and logged zeroes', () => {
  const {rows} = S.analyse({
    '2023-12-31': 9000, '2024-01-03': 0, '2024-02-29': 4000,
    '2024-02-01': 6001, '2025-01-01': 9000
  });
  const {groups, count, average} = S.periodAverages(rows, '2024-01-01', '2024-12-31', 'month');
  assert.equal(groups.length, 12);
  assert.equal(groups[0].average, 0);
  assert.deepEqual(groups[1], {
    start: '2024-02-01', end: '2024-02-29', days: 29, logged: 2, steps: 10001, average: 5000.5
  });
  assert.equal(groups[2].average, null);
  assert.equal(groups.at(-1).end, '2024-12-31');
  assert.equal(count, 3);
  assert.equal(average, 10001 / 3);
});

test('a week crossing New Year stays together in a six-month window', () => {
  const {rows} = S.analyse({
    '2026-12-27': 9000, '2026-12-28': 8000, '2027-01-01': 0,
    '2027-01-03': 10000, '2027-01-04': 5000
  });
  const from = S.shiftMonth('2027-02', -5) + '-01';
  assert.equal(from, '2026-09-01');
  const {groups} = S.periodAverages(rows, from, '2027-02-28', 'week');
  assert.deepEqual(groups.find(g => g.start === '2026-12-28'), {
    start: '2026-12-28', end: '2027-01-03', days: 7, logged: 3, steps: 18000, average: 6000
  });
});

test('weeks at either edge count only dates inside the selected months', () => {
  const {rows} = S.analyse({
    '2026-06-30': 9999, '2026-07-01': 1500, '2026-07-05': 4500,
    '2026-12-31': 6000, '2027-01-01': 9999
  });
  const {groups, count, average} = S.periodAverages(rows, '2026-07-01', '2026-12-31', 'week');
  assert.equal(groups.length, 27);
  assert.deepEqual(groups[0], {
    start: '2026-07-01', end: '2026-07-05', days: 5, logged: 2, steps: 6000, average: 3000
  });
  assert.equal(groups[1].average, null);
  assert.deepEqual(groups.at(-1), {
    start: '2026-12-28', end: '2026-12-31', days: 4, logged: 1, steps: 6000, average: 6000
  });
  assert.equal(count, 3);
  assert.equal(average, 4000);
});

test('empty weeks retain every calendar day across both UK clock changes', () => {
  for (const end of ['2024-06', '2026-12']) {
    const from = S.shiftMonth(end, -5) + '-01';
    const to = S.dayIn(end, S.lastDay(end));
    const {groups, average} = S.periodAverages([], from, to, 'week');
    assert.equal(average, null);
    let next = from;
    for (const g of groups) {
      assert.equal(g.start, next);
      assert.equal(g.average, null);
      assert.equal(g.end, S.add(g.start, g.days - 1));
      if (g.start !== from) assert.equal(S.parse(g.start).getUTCDay(), 1);
      if (g.end !== to) assert.equal(S.parse(g.end).getUTCDay(), 0);
      next = S.add(g.end, 1);
    }
    assert.equal(next, S.add(to, 1));
  }
});
