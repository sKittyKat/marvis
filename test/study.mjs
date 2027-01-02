// Learners who don't exist study for weeks: every question has to be answerable,
// and what they see has to fit what they know.   node test/study.mjs [ja ko …]
import assert from "node:assert";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Course, seen } = require("../app/study/course.js");
const { Session, overlap } = require("../app/study/session.js");
const { Placement } = require("../app/study/placement.js");
const { Memory } = require("../app/study/memory.js");
const { languages } = require("../app/study/languages.js");
const { romaji } = require("../app/study/scripts.js");
const strokes = require("../app/study/strokes.js");

const codes = process.argv.slice(2).length ? process.argv.slice(2) : ["ja", "ko", "zh", "es", "ru", "ar", "th", "en"];
let seed = 11;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const noise = () => (random() + random() + random() - 1.5) * 2;
const hand = (all) => all.map((points) => ((dx, dy) => strokes.even(points, 24).map(([x, y]) => [(x + dx + noise()) * 0.7 + 20, (y + dy + noise()) * 0.7 + 30]))(noise() * 3, noise() * 3));
function solve(session, question, item) {
  if (question.choices) return { choice: question.right_ };
  if (question.draw) return { draw: question.draw.map(({ strokes: all }) => all && hand(all)), shapes: question.draw.map(() => true) };
  if (question.tiles) return { tiles: item.strand === "grammar" ? session.pieces(item).map((x) => session.help(x)) : session.letters(item.word) };
  return { text: question.type === "kana" ? romaji(item.reading || item.word) : item.word };
}
for (const code of codes) {
  const course = new Course(code);
  const state = {};
  let now = Date.UTC(2027, 0, 4, 9);
  const memory = new Memory({}, () => now);
  const tasks = {};
  let asked = 0,
    missed = 0,
    slow = 0;
  const firsts = [];
  for (let day = 0; day < 40; day++) {
    for (let sitting = 0; sitting < 2; sitting++) {
      const session = new Session({ course, memory, state, random });
      for (let i = 0; i < 80; i++) {
        const t = performance.now();
        const question = session.next();
        slow = Math.max(slow, i ? performance.now() - t : 0);
        if (!question) break;
        const item = course.item(question.id);
        assert(item, question.id);
        if (question.kind === "learn") {
          if (firsts.length < 24) firsts.push(question.big);
          session.answer({ learned: true });
          continue;
        }
        tasks[question.strand + " " + question.task] = (tasks[question.strand + " " + question.task] || 0) + 1;
        asked++;
        if (question.choices) {
          assert(question.choices.length >= 2, `${code}: too few choices for ${question.id}`);
          assert.equal(new Set(question.choices).size, question.choices.length);
          assert(question.right_ >= 0);
        }
        if (random() < 0.12) {
          missed++;
          assert.equal(session.answer({ gaveUp: true }).right, false);
          continue;
        }
        const given = solve(session, question, item);
        const verdict = session.answer(given);
        assert(verdict.right, `${code}: ${question.id} ${question.task} ${JSON.stringify(given).slice(0, 200)} ${JSON.stringify(verdict).slice(0, 300)}`);
      }
      now += 3600000 * 5;
    }
    now += 3600000 * 14;
  }
  const again = new Memory(JSON.parse(JSON.stringify(memory.save())), () => now);
  assert.equal(again.cards.size, memory.cards.size);
  const by = (x) => [...memory.cards.keys()].filter((id) => id[0] === x).length;
  // People of every level find their own.
  const found = [];
  for (let level = 0; level <= course.stages.length; level++) {
    const all = [];
    for (let n = 0; n < 12; n++) {
      const test = new Placement({ course, random });
      for (let q; (q = test.next()); ) test.answer({ choice: random() < (test.now.level < level ? 0.95 : test.now.level === level && level ? 0.5 : 0.05) ? q.right_ : random() < 0.5 ? undefined : Math.floor(random() * q.choices.length) });
      const { letters, stage } = test.result;
      all.push(letters ? stage + 1 : 0);
    }
    found.push((all.reduce((a, b) => a + b, 0) / all.length).toFixed(1));
  }
  console.log(`${code}: ${asked} questions in 40 days, ${missed} given up, learned ${by("s")} signs, ${by("w")} words, ${by("g")} grammar, slowest next ${slow.toFixed(0)} ms\n    ${Object.entries(tasks).map(([a, b]) => a + " " + b).join(", ")}\n    first: ${firsts.join(" ")}\n    level test, for levels 0 to ${course.stages.length}: ${found.join(" ")}`);
}
if (codes.length > 1) {
  for (const code of languages.keys()) {
    const course = new Course(code);
    assert(course.words.length > 800, code);
    const session = new Session({ course, memory: new Memory(), state: {}, random });
    for (let i = 0; i < 12; i++) {
      const question = session.next();
      if (!question) break;
      session.answer(question.kind === "learn" ? { learned: true } : solve(session, question, course.item(question.id)));
    }
    assert(session.count > 3, code);
  }
  assert(!overlap("to eat", "to drink"));
  assert(overlap("big, large", "large"));
  console.log(`All ${languages.size} languages start.`);
}
