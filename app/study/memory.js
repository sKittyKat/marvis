// When to ask something again. Every card has a stability (the days until nine in
// ten would still know it) and a difficulty, after the open FSRS-5 formulas with
// their published weights (github.com/open-spaced-repetition, MIT).
const w = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const day = 86400000;
const between = (value, low, high) => Math.min(high, Math.max(low, value));
const again = 1,
  hard = 2,
  good = 3,
  easy = 4;
// How likely it is still known after some days.
const known = (days, stability) => (1 + ((19 / 81) * days) / stability) ** -0.5;
const begin = (grade) => between(w[4] - Math.exp(w[5] * (grade - 1)) + 1, 1, 10);
function next(card, grade, now) {
  if (!card) return { s: w[grade - 1], d: begin(grade), at: now, n: 1, lost: 0 };
  const days = Math.max(0, now - card.at) / day;
  const r = known(days, card.s);
  let s;
  if (days < 0.5) s = card.s * Math.exp(w[17] * (grade - 3 + w[18]));
  else if (grade === again) s = Math.min(card.s, w[11] * card.d ** -w[12] * ((card.s + 1) ** w[13] - 1) * Math.exp(w[14] * (1 - r)));
  else s = card.s * (1 + Math.exp(w[8]) * (11 - card.d) * card.s ** -w[9] * (Math.exp(w[10] * (1 - r)) - 1) * (grade === hard ? w[15] : 1) * (grade === easy ? w[16] : 1));
  const change = card.d + (-w[6] * (grade - 3) * (10 - card.d)) / 9;
  const d = between(w[7] * begin(easy) + (1 - w[7]) * change, 1, 10);
  return { s: between(s, 0.1, 3650), d, at: now, n: card.n + 1, lost: card.lost + (grade === again ? 1 : 0) };
}
// Short ones come back the same day: a word that was just missed in ten minutes.
const due = (card) => card.at + (card.s < 0.5 ? 10 / 1440 : Math.max(0.35, card.s)) * day;
class Memory {
  constructor(saved = {}, now = Date.now) {
    this.now = now;
    this.cards = new Map(Object.entries(saved).map(([id, [s, d, at, n, lost]]) => [id, { s, d, at: at * 60000, n, lost }]));
  }
  save() {
    const short = (x) => Number(x.toPrecision(4));
    return Object.fromEntries([...this.cards].map(([id, { s, d, at, n, lost }]) => [id, [short(s), short(d), Math.round(at / 60000), n, lost]]));
  }
  has(id) {
    return this.cards.has(id);
  }
  get(id) {
    return this.cards.get(id);
  }
  rate(id, grade) {
    const card = next(this.cards.get(id), grade, this.now());
    this.cards.set(id, card);
    return card;
  }
  drop(id) {
    this.cards.delete(id);
  }
  // What should be asked now, the most forgotten first.
  due(at = this.now()) {
    return [...this.cards]
      .filter(([, card]) => due(card) <= at)
      .map(([id, card]) => [id, known(Math.max(0, at - card.at) / day, card.s)])
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id);
  }
  // How many are due within so many days, and when the next one is.
  ahead(days) {
    const end = this.now() + days * day;
    let n = 0;
    for (const card of this.cards.values()) if (due(card) <= end) n++;
    return n;
  }
  get next() {
    let first = Infinity;
    for (const card of this.cards.values()) first = Math.min(first, due(card));
    return first;
  }
  // Nothing is due: the ones most likely to be forgotten first.
  weakest(n) {
    return [...this.cards].sort((a, b) => a[1].s - b[1].s).slice(0, n).map(([id]) => id);
  }
}
module.exports = { Memory, next, due, known, again, hard, good, easy, day };
