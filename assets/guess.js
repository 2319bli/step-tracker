// Each game uses a snapshot of completed days from a successful Cloudflare read.
const StepGame = (() => {
  function start(history, today, random = Math.random) {
    const dates = Object.keys(history).filter(date => date < today);
    const rounds = [];
    while (dates.length && rounds.length < 5) {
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
