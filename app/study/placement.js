// Finds their level with a dozen questions. Each answer moves the estimate, and
// the next question is taken from where it says the most.
const { Session, shuffled } = require("./session");

const step = 0.25;
const sure = 0.62;
class Placement {
  constructor({ course, random = Math.random, most = 14 }) {
    Object.assign(this, { course, random, most });
    // 0 is the alphabet, then the levels one after another.
    this.top = course.stages.length + 1;
    this.scale = Array.from({ length: this.top / step + 1 }, (_, i) => i * step);
    this.chance = this.scale.map(() => 1);
    this.alphabet = course.alphabet.length > 20;
    // Only used to put questions. What is answered here isn't learned yet.
    this.asks = new Session({ course, memory: { cards: new Map(), due: () => [], has: () => false, get: () => undefined, weakest: () => [] }, state: { floor: { letters: true, stage: 99 } }, random, voice: false });
    this.asks.reading = true;
    this.used = new Set();
    this.count = 0;
  }
  get middle() {
    const all = this.chance.reduce((a, b) => a + b, 0);
    return this.scale.reduce((sum, x, i) => sum + x * this.chance[i], 0) / all;
  }
  get spread() {
    const all = this.chance.reduce((a, b) => a + b, 0);
    const mean = this.middle;
    return Math.sqrt(this.scale.reduce((sum, x, i) => sum + (x - mean) ** 2 * this.chance[i], 0) / all);
  }
  next() {
    if (this.now) return this.now.question;
    if (this.count >= this.most || (this.count >= 8 && this.spread < sure)) return null;
    // Where somebody of the estimated level is right about half of the time. The
    // first ones start low, as most people who want to study begin there.
    let level = this.count === 0 ? (this.alphabet ? 0 : 1) : this.count === 1 && this.alphabet ? 1 : Math.round(this.middle);
    level = Math.max(this.alphabet ? 0 : 1, Math.min(this.top - 1, level));
    const { course } = this;
    const strands = level === 0 ? ["alphabet"] : shuffled(["words", "words", ...(course.grammar.some((x) => x.stage === level - 1) ? ["grammar"] : []), ...(course.characters.length ? ["characters"] : [])], this.random);
    for (const strand of strands) {
      const open = course[strand].filter((one) => one.stage === level - 1 && !this.used.has(one.id));
      if (!open.length) continue;
      const item = open[Math.floor(this.random() * open.length)];
      this.used.add(item.id);
      const task = item.strand === "signs" ? "read" : item.strand === "words" ? "mean" : "gap";
      const question = { kind: "ask", test: true, id: item.id, strand: item.strand, task, lang: course.code, leftward: course.leftward, ...this.asks.put(item, task), small: item.strand === "words" ? "" : this.asks.put(item, task).small };
      this.now = { item, level, question };
      return question;
    }
    return null;
  }
  answer({ choice } = {}) {
    const { now } = this;
    if (!now) return;
    const right = choice === now.question.right_;
    const guess = choice === undefined ? 0.02 : 1 / now.question.choices.length;
    this.chance = this.chance.map((old, i) => {
      // Somebody at 2.5 knows nearly everything of level 1 and half of level 2.
      const knows = guess + (0.97 - guess) / (1 + Math.exp(-2.4 * (this.scale[i] - now.level - 0.5)));
      return old * (right ? knows : 1 - knows);
    });
    this.count++;
    this.now = undefined;
    return { right, rightChoice: now.question.right_, choice };
  }
  get part() {
    return Math.min(0.97, Math.max(this.count / this.most, this.count >= 4 ? (this.count / 8) * Math.min(1, sure / this.spread) : 0));
  }
  // Which levels they have behind them: { letters, stage }
  get result() {
    const at = this.middle;
    return { letters: !this.alphabet || at >= 0.9, stage: Math.max(0, Math.min(this.top - 2, Math.round(at - 1.15))) };
  }
}
module.exports = { Placement };
