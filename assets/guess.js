// Each game uses a snapshot of completed days from a successful Cloudflare read.
const StepGame = (() => {
  const otherYearsChance = 0.2;

  function start(history, today, random = Math.random) {
    const preferred = [], other = [];
    for (const date of Object.keys(history)) {
      if (date >= today) continue;
      if (date.startsWith('2025-') || date.startsWith('2026-')) preferred.push(date);
      else other.push(date);
    }
    const rounds = [];
    while ((preferred.length || other.length) && rounds.length < 5) {
      // Choose the group first so adding more historical records won't dilute the bias.
      const useOther = !preferred.length || (other.length && random() < otherYearsChance);
      const dates = useOther ? other : preferred;
      const [date] = dates.splice(Math.floor(random() * dates.length), 1);
      rounds.push({date, steps: history[date]});
    }
    return rounds.length ? {rounds, index: 0, score: 0} : null;
  }

  function guess(game, text) {
    const round = game.rounds[game.index];
    if (!round || round.result) return false;
    const input = text.trim();
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(input)) return false;
    const value = Number(input.replaceAll(',', ''));
    if (!Number.isSafeInteger(value) || value > 2147483647) return false;
    const difference = value - round.steps;
    const points = Math.max(0, 1000 - Math.ceil(Math.abs(difference) / 10));
    round.result = {value, difference, points};
    game.score += points;
    return true;
  }
  return {start, guess};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = StepGame;
