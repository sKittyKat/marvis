// Everything there is to learn in one language, as items in three strands: signs
// (letters and characters), words and grammar. Read when it's first needed.
const fs = require("node:fs");
const path = require("node:path");
const { Ink, rows } = require("./shelf");
const { languages } = require("./languages");
const { letters, leftward, romaji, toHiragana } = require("./scripts");
const hangul = require("./hangul");

const europe = ["A1", "A2", "B1", "B2", "C1", "C2"];
const stages = {
  ja: ["N5", "N4", "N3", "N2", "N1"],
  ko: ["TOPIK 1", "TOPIK 2", "TOPIK 3", "TOPIK 4", "TOPIK 5", "TOPIK 6"],
  zh: ["HSK 1", "HSK 2", "HSK 3", "HSK 4", "HSK 5", "HSK 6", "HSK 7–9"],
};
const lessons = path.join(__dirname, "grammar");
const kanji = /\p{Script=Han}/u;
const bare = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");
// 漢字[かんじ]: what is seen, and what is read.
const seen = (text) => text.replace(/\[[^\]]*\]/g, "").replace(/[{}]/g, "");
const heard = (text) => text.replace(/[\p{Script=Han}々]+\[([^\]]*)\]/gu, "$1").replace(/[{}]/g, "");
function parseLesson(line, level) {
  const [pattern, built, meaning, sentence, translation, others] = line.split("|").map((x) => x.trim());
  const answer = /\{([^{}]+)\}/.exec(sentence || "")?.[1];
  const wrong = (others || "").split(";").map((x) => x.trim()).filter(Boolean);
  if (!pattern || !answer || !translation || wrong.length < 2) return;
  return { level, pattern, built, meaning, sentence, translation, answer, wrong };
}
class Course {
  // `more` is what Claude wrote for it, or what they want to learn of their own.
  constructor(code, more = {}) {
    const own = languages.get(code) || more.about;
    if (!own) throw Error("No such language: " + code);
    Object.assign(this, { code, more, name: own.name, own: own.own, script: own.script || "latin" });
    this.stages = stages[code] || europe;
    this.leftward = leftward.has(this.script);
    this.made = {};
  }
  // Which place in `stages` a level of the data is.
  place(level) {
    return this.code === "ja" ? 5 - level : Math.min(this.stages.length, level) - 1;
  }
  stageNamed(text) {
    const said = String(text || "").toLowerCase().replace(/[\s-]+/g, "");
    const i = this.stages.findIndex((name) => said.includes(name.toLowerCase().replace(/\s+/g, "")));
    return i < 0 ? undefined : i;
  }
  get ink() {
    if (this.made.ink === undefined) this.made.ink = { ja: "ja", zh: "zh" }[this.code] ? new Ink(this.code) : null;
    return this.made.ink;
  }
  // How a sign is written, or nothing when only its shape is known.
  strokes(sign) {
    return this.script === "hangul" ? hangul.strokes(sign) : this.ink?.strokes(sign);
  }
  others(sign) {
    return this.script === "hangul" ? hangul.others(sign) : [];
  }
  get alphabet() {
    return (this.made.alphabet ??= letters(this).map(([sign, sound, name], i) => ({ id: "s:" + sign, strand: "signs", stage: -1, sign, sound, name, group: this.script === "kana" ? (i < 73 ? "hiragana" : "katakana") : "letters" })));
  }
  get characters() {
    if (this.made.characters) return this.made.characters;
    let all = [];
    if (this.code === "ja") all = rows("kanji").map(([n, sign, on, kun, meaning, parts = "", pitch]) => ({ id: "s:" + sign, strand: "signs", stage: this.place(Number(n)), sign, on, kun, meaning, parts, group: "kanji", ...(pitch && { pitch: Number(pitch) }) }));
    if (this.code === "zh") all = rows("hanzi").map(([n, sign, sound, meaning]) => ({ id: "s:" + sign, strand: "signs", stage: this.place(Number(n)), sign, sound, meaning, group: "characters" }));
    return (this.made.characters = all);
  }
  get signs() {
    if (this.made.signs) return this.made.signs;
    // A Chinese word of one character is that character. It's learned once, as the word.
    const words = this.code === "zh" ? new Set(this.words.map(({ word }) => word)) : undefined;
    return (this.made.signs = [...this.alphabet, ...this.characters.filter(({ sign }) => !words?.has(sign))]);
  }
  get words() {
    if (this.made.words) return this.made.words;
    const all = [];
    const own = (word, reading, meaning, stage, note = "", pitch) => all.push({ id: `w:${word}${reading ? ":" + reading : ""}`, strand: "words", stage, word, reading, meaning, note, ...(pitch && { pitch: Number(pitch) }) });
    for (const one of this.more.own || []) own(one.word, one.reading || "", one.meaning, 0);
    const mine = new Set(all.map(({ word }) => word));
    if (["ja", "ko", "zh"].includes(this.code)) {
      // In Japanese the last one says after which beat the voice falls.
      for (const [n, word, reading, meaning, pitch] of rows("words/" + this.code))
        if (!mine.has(word)) own(word, this.code === "ko" ? "" : reading, meaning, this.place(Number(n)), this.code === "ko" && reading ? reading : "", this.code === "ja" ? pitch : undefined);
    } else {
      const concepts = rows("concepts");
      for (const [id, word, reading = "", gender = ""] of rows("words/" + this.code)) {
        const [n, meaning, sense] = concepts[id];
        if (!mine.has(word)) own(word, reading, this.code === "en" ? sense || meaning : meaning, this.place(Number(n)), { m: "masculine", f: "feminine", n: "neuter", c: "common gender", p: "plural" }[gender] || "");
      }
      // English is explained in its own words, so those without that are left out.
      if (this.code === "en") this.made.words = all.filter(({ word, meaning }) => meaning && meaning.toLowerCase() !== word.toLowerCase());
    }
    for (const { level = 1, word, reading, meaning } of this.more.words || []) if (!mine.has(word)) own(word, reading || "", meaning, this.place(level));
    return (this.made.words ??= all);
  }
  get grammar() {
    if (this.made.grammar) return this.made.grammar;
    const all = [];
    const known = new Set();
    const read = (text) => {
      let level = 1;
      for (const line of text.split(/\r?\n/)) {
        if (line.startsWith("#")) level = Number(line.slice(1)) || level;
        else {
          const one = line.trim() && parseLesson(line, level);
          if (!one || known.has(one.pattern)) continue;
          known.add(one.pattern);
          all.push({ id: "g:" + one.pattern, strand: "grammar", stage: this.place(one.level), ...one });
        }
      }
    };
    for (const file of fs.existsSync(lessons) ? fs.readdirSync(lessons) : []) if (file === this.code + ".txt" || (file.startsWith(this.code + "-") && file.endsWith(".txt"))) read(fs.readFileSync(path.join(lessons, file), "utf8"));
    if (this.more.grammar) read(this.more.grammar);
    // Easiest first, however the files are called.
    all.sort((a, b) => a.stage - b.stage);
    return (this.made.grammar = all);
  }
  strand(name) {
    return this[name];
  }
  item(id) {
    if (!this.made.byId) this.made.byId = { s: undefined, w: undefined, g: undefined };
    const which = id[0];
    const strand = { s: "signs", w: "words", g: "grammar" }[which];
    if (!strand) return;
    this.made.byId[which] ??= new Map(this.strand(strand).map((one) => [one.id, one]));
    return this.made.byId[which].get(id);
  }
  // A word of their own, or new lessons: what was read before is out of date.
  add(more) {
    Object.assign(this.more, more);
    for (const key of ["words", "grammar", "byId"]) delete this.made[key];
  }
  // How a word is said, in Latin letters, for somebody who can't read it yet.
  latin(text, reading) {
    if (this.script === "kana") return romaji(reading || text);
    if (this.script === "hangul") return hangul.latin(text);
    return reading || "";
  }
  // The letters of the alphabet a word needs.
  needs(text) {
    if (!this.made.letters) this.made.letters = new Map(this.alphabet.filter(({ sign }) => [...sign].length === 1).map(({ sign, id }) => [sign, id]));
    const all = this.script === "hangul" ? [...text].flatMap((c) => hangul.split(c)?.filter(Boolean) || [c]).flatMap((c) => ({ ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ" })[c]?.split("") || [c]) : [...(this.script === "cyrillic" || this.script === "greek" ? bare(text.toLowerCase()) : text)];
    return [...new Set(all.map((c) => this.made.letters.get(c)).filter(Boolean))];
  }
  // Words that show how a character is used, the easiest first.
  with(sign, most = 3, stage = Infinity) {
    const found = [];
    for (const one of this.words) {
      if (one.stage > stage || !one.word.includes(sign) || one.word.length > 5) continue;
      found.push(one);
      if (found.length >= most) break;
    }
    return found;
  }
  // A sentence of a lesson that has the word in it.
  example(word, stage) {
    if (word.length < 2 && !kanji.test(word)) return;
    const bound = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Hangul}]/u.test(word) ? undefined : new RegExp(`(?<![\\p{L}\\p{M}])${word.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}(?![\\p{L}\\p{M}])`, "iu");
    const one = this.grammar.find((x) => x.stage <= stage && (bound ? bound.test(seen(x.sentence)) : seen(x.sentence).includes(word)));
    return one && { sentence: one.sentence.replace(/[{}]/g, ""), translation: one.translation };
  }
}
module.exports = { Course, parseLesson, seen, heard, bare, toHiragana };
