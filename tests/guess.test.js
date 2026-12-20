// Run with node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const StepGame = require('../assets/guess.js');

test('only completed logged dates are eligible, including zeroes', () => {
  const history = {'2024-02-29': 0, '2026-12-31': 556, '2027-01-01': 800, '2027-01-02': 123};
  const game = StepGame.start(history, '2027-01-01', () => 0);
  assert.deepEqual(game.rounds, [{date:'2024-02-29',steps:0}, {date:'2026-12-31',steps:556}]);
  assert.equal(StepGame.start(history, '2024-02-29'), null);
  assert.equal(StepGame.start({}, '2027-01-01'), null);
  assert.ok(StepGame.guess(game, '0'));
  assert.equal(game.score, 1000);
});

test('2025 and 2026 share 80% of draws regardless of how many older dates are logged', () => {
  const history = {
    '2021-01-01': 1, '2022-01-01': 2, '2023-01-01': 3, '2024-12-31': 4,
    '2025-01-01': 5, '2026-12-31': 6
  };
  const counts = {};
  // Sweep evenly spaced group draws and sample both ends of the chosen group.
  for (let i = 0; i < 100; i++) {
    const draws = [(i + 0.5) / 100, i % 2 ? 0.99 : 0];
    const game = StepGame.start(history, '2027-01-01', () => draws.shift() ?? 0);
    const year = game.rounds[0].date.slice(0, 4);
    counts[year] = (counts[year] || 0) + 1;
  }
  assert.equal(counts['2025'], 40);
  assert.equal(counts['2026'], 40);
});

test('a depleted group gives the remaining rounds to the other group without repeats', () => {
  const history = {'2024-12-31': 0, '2025-01-01': 1, '2026-01-01': 2, '2027-01-01': 3, '2027-01-02': 4};
  for (const draw of [0, 0.99]) {
    const game = StepGame.start(history, '2027-01-03', () => draw);
    assert.deepEqual(game.rounds.map(r => r.date).sort(), Object.keys(history));
  }
});

test('five distinct dates are sampled from the full history without changing it', () => {
  const history = Object.freeze(Object.fromEntries(
    Array.from({length:9}, (_, i) => ['2026-12-0'+(i+1), 13000+i])
  ));
  const game = StepGame.start(history, '2027-01-01', () => 0.99);
  assert.equal(game.rounds.length, 5);
  assert.equal(new Set(game.rounds.map(r => r.date)).size, 5);
  assert.equal(game.rounds[0].date, '2026-12-09');
  for (const round of game.rounds) {
    assert.ok(StepGame.guess(game, String(history[round.date])));
    assert.equal(StepGame.guess(game, '0'), false);
    game.index++;
  }
  assert.equal(game.score, 5000);
  assert.equal(StepGame.guess(game, '12'), false);
});

test('whole-number input, direction and points use the original Cloudflare total', () => {
  for (const [text, difference, points] of [
    [' 14,000 ', 0, 1000], ['13999', -1, 999], ['14010', 10, 999],
    ['14011', 11, 998], ['4,001', -9999, 0], ['0', -14000, 0]
  ]) {
    const history = {'2025-01-01': 14000};
    const game = StepGame.start(history, '2026-01-01');
    history['2025-01-01'] = 13000;
    for (const invalid of ['', ' ', '1e3', '-1', '12.5', '1,2', '2147483648']) {
      assert.equal(StepGame.guess(game, invalid), false);
      assert.equal(game.rounds[0].result, undefined);
    }
    assert.ok(StepGame.guess(game, text));
    assert.deepEqual(game.rounds[0].result, {value:14000+difference, difference, points});
    assert.equal(game.score, points);
  }
});
