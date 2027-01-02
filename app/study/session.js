// One sitting: what to ask next, how to ask it, and whether the answer was right.
// It follows the learner. What they keep forgetting comes back soon and in an
// easier way, what they know well comes back late and harder, and the more they
// get right the more new things come.
const strokes = require("./strokes");
const hangul = require("./hangul");
const { seen, bare } = require("./course");
const { marked } = require("./aloud");
const { kana, romaji, toHiragana, confused } = require("./scripts");
const { again, hard, good, easy } = require("./memory");

const { picture } = require("./pictures");
const length = 15;
const han = /\p{Script=Han}/u;
// Where many orders are right, putting a sentence in order teaches nothing.
const loose = new Set(["ru", "uk", "be", "pl", "cs", "sk", "sl", "sh", "bg", "mk", "el", "la", "hu", "fi", "et", "lv", "lt", "ar", "he", "tr", "az", "hi", "ka", "hy", "eu"]);
const words = (text) => new Set(text.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^\p{L}\p{N}'-]+/u).filter((x) => x && !/^(?:to|a|an|the|of|be|in|on|at|it|is|for|or|and|with|one|one's|something|someone|etc)$/.test(x)));
const overlap = (a, b) => {
  const [x, y] = [words(a), words(b)];
  for (const one of x) if (y.has(one)) return true;
  return !x.size || !y.size ? a.toLowerCase() === b.toLowerCase() : false;
};
function shuffled(all, random) {
  const out = [...all];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
// How many letters must change to make one word the other.
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) now[j] = Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = now;
  }
  return row[b.length];
}
const tidy = (text) => text.toLowerCase().replace(/[’‘`]/g, "'").replace(/[.,!?¿¡。、！？…:;"“”()]/g, "").replace(/\s+/g, " ").trim();
const gone = (text) => text.replace(/^(?:der|die|das|le|la|les|l'|el|los|las|il|lo|i|gli|un|una|uma|o|a|os|as|de|het|en|ett|ein|eine|to|the|an) ?/i, "");

class Session {
  // state: what is kept for a language besides the cards. voice: whether words
  // can be said aloud. focus: "signs", "words", "grammar", "draw" or a group such as “kanji”.
  constructor({ course, memory, state, random = Math.random, voice = true, focus, most = length, stage }) {
    Object.assign(this, { course, memory, state, random, voice, focus, most });
    this.only = stage;
    state.recent ??= [];
    state.known ??= [];
    state.floor ??= { letters: false, stage: 0 };
    state.probes ??= [];
    this.later = [];
    this.count = 0;
    this.right = 0;
    this.fresh = 0;
    this.seen = new Set();
    this.missed = new Map();
    this.assumed = new Set(state.known);
    // What is due is asked first, but not all of a long holiday in one go.
    this.reviews = memory.due().filter((id) => this.fits(course.item(id)));
    this.start = this.reviews.length;
  }
  fits(item) {
    if (!item) return false;
    if (this.only !== undefined && item.stage !== this.only && item.stage >= 0) return false;
    const { focus } = this;
    if (!focus) return true;
    if (focus === "draw") return item.strand === "signs" || (item.strand === "words" && this.draws(item));
    return item.strand === focus || item.group === focus;
  }
  // ---- What they know
  get accuracy() {
    const { recent } = this.state;
    return recent.length < 6 ? 0.85 : recent.reduce((sum, x) => sum + x, 0) / recent.length;
  }
  learned(item) {
    return this.memory.has(item.id) || this.assumed.has(item.id) || this.below(item);
  }
  // Below the level they said or showed.
  below(item) {
    const { floor } = this.state;
    return item.stage < 0 ? floor.letters : item.stage < floor.stage;
  }
  knows(id) {
    const card = this.memory.get(id);
    return card ? card.s > 1 : this.assumed.has(id) || !!(this.course.item(id) && this.below(this.course.item(id)));
  }
  // How many new things this sitting may have.
  get allowance() {
    if (this.start > 60) return 0;
    const pace = this.state.pace || 1;
    const more = this.accuracy > 0.92 ? 7 : this.accuracy > 0.82 ? 5 : this.accuracy > 0.7 ? 3 : 1;
    return Math.max(1, Math.round((this.start > 30 ? Math.min(2, more) : more) * pace));
  }
  // The next new thing of a strand.
  new(name) {
    const { course } = this;
    const all = course.strand(name).filter((one) => this.fits(one) && !this.learned(one) && !this.seen.has(one.id));
    if (!all.length) return;
    const first = all[0].stage;
    const here = all.filter((one) => one.stage === first);
    if (name === "signs" && first >= 0) {
      // Characters they meet in words they already have.
      const met = new Set();
      for (const id of this.memory.cards.keys()) if (id[0] === "w") for (const c of id.slice(2).split(":")[0]) met.add(c);
      const one = here.find(({ sign }) => met.has(sign));
      // Otherwise the words come first, as long as there are any.
      return one || (this.focus || !this.new("words") ? here[0] : undefined);
    }
    // Words come once their letters can be read.
    if (name === "words" && !this.reads) return here.slice(0, 1200).find(({ word }) => !(this.course.script === "kana" && han.test(word)) && course.needs(word).every((id) => this.knows(id)) && course.needs(word).length > 1);
    return here[0];
  }
  // Whether they can read the alphabet by now.
  get reads() {
    if (this.reading) return true;
    const { course, state } = this;
    if (state.floor.letters || course.script === "latin" || !course.alphabet.length) return (this.reading = true);
    const needed = course.script === "kana" ? course.alphabet.filter(({ group }) => group === "hiragana") : course.alphabet;
    const n = needed.filter(({ id }) => this.memory.has(id) || this.assumed.has(id)).length;
    return (this.reading = n >= needed.length * 0.95);
  }
  // The strand that is furthest behind, so that words, characters and grammar
  // of a level are all done at about the same time.
  choose() {
    if (this.focus && this.focus !== "draw") {
      const strand = ["signs", "words", "grammar"].includes(this.focus) ? this.focus : "signs";
      return this.new(strand);
    }
    const open = ["signs", "words", ...(this.focus === "draw" ? [] : ["grammar"])].filter((name) => name !== "grammar" || this.reads);
    const mix = { signs: 1, words: 1, grammar: 1, ...this.state.plan?.mix };
    const all = open
      .map((name) => {
        const one = this.new(name);
        if (!one) return;
        const same = this.part(name, one.stage);
        return { one, behind: one.stage * 10 + same / Math.max(0.2, mix[name] || 1) };
      })
      .filter(Boolean);
    if (!all.length) return;
    if (!this.reads) {
      // While they learn the letters, every third new thing is a word made of them.
      const letter = all.find(({ one }) => one.strand === "signs" && one.stage < 0);
      const word = all.find(({ one }) => one.strand === "words");
      return (letter && word ? (this.fresh % 3 === 2 ? word : letter) : letter || word || all[0]).one;
    }
    // The rest of an alphabet goes on beside the words.
    const letter = all.find(({ one }) => one.stage < 0);
    if (letter && this.fresh % 2 === 0) return letter.one;
    return all.sort((a, b) => a.behind - b.behind)[0].one;
  }
  part(name, stage) {
    const all = this.course.strand(name).filter((one) => one.stage === stage);
    return all.length ? all.filter((one) => this.learned(one) || this.seen.has(one.id)).length / all.length : 1;
  }
  // ---- What to ask
  next() {
    if (this.now && !this.now.over) return this.now.question;
    const { later } = this;
    const ready = later.findIndex(({ at }) => at <= this.count);
    const full = this.count >= this.most;
    if (ready >= 0 && (!full || later.length)) return this.ask(...Object.values(later.splice(ready, 1)[0]).slice(0, 2));
    if (!full) {
      // Every now and then something from below their level, to be sure it's there.
      if (this.count % 9 === 8 && this.only === undefined && !this.focus) {
        const one = this.probe();
        if (one) return this.ask(one.id, undefined, true);
      }
      const newOnes = this.fresh < this.allowance && later.length < 4;
      if (this.reviews.length && (!newOnes || this.count % 3 !== 2)) return this.ask(this.reviews.shift());
      if (newOnes) {
        const one = this.choose();
        if (one) {
          this.fresh++;
          this.seen.add(one.id);
          // They may know it already. Then nobody needs to explain it.
          if (this.guesses(one)) return this.ask(one.id, undefined, true);
          return this.teach(one);
        }
      }
      if (this.reviews.length) return this.ask(this.reviews.shift());
    }
    if (later.length) return this.ask(...Object.values(later.shift()).slice(0, 2));
    if (!full && this.count < 8) {
      // Nothing is due and nothing is new: the weakest ones once more.
      const one = this.memory.weakest(40).find((id) => !this.seen.has(id) && this.fits(this.course.item(id)));
      if (one) {
        this.seen.add(one);
        return this.ask(one);
      }
    }
    this.now = undefined;
    return null;
  }
  // Whether new things are worth asking before they are explained.
  guesses(item) {
    const { probes, floor } = this.state;
    if (item.stage < 0) return false;
    if (probes.length < 4) return floor.stage > 0 || floor.letters;
    return probes.slice(-8).reduce((a, b) => a + b, 0) / Math.min(8, probes.length) > 0.3;
  }
  probe() {
    const { floor } = this.state;
    if (!floor.stage && !floor.letters) return;
    const from = floor.stage ? this.course.strand(["words", "words", "signs", "grammar"][Math.floor(this.random() * 4)]).filter((one) => one.stage === floor.stage - 1) : this.course.alphabet;
    const open = from.filter((one) => !this.memory.has(one.id) && !this.assumed.has(one.id) && !this.seen.has(one.id));
    return open[Math.floor(this.random() * open.length)];
  }
  // ---- Explaining something new
  teach(item) {
    const { course } = this;
    const facts = this.facts(item);
    const question = { kind: "learn", id: item.id, strand: item.strand, group: item.group, lang: course.code, leftward: course.leftward, ...facts };
    if (item.strand === "signs") question.signs = [this.sign(item.sign)];
    else if (this.sole(item)) question.signs = [this.sign(item.word)];
    this.now = { item, question, task: "learn" };
    return question;
  }
  // A word of one character, which is learned by writing it.
  sole({ word }) {
    return this.course.code === "zh" && word?.length === 1 && !!this.course.strokes(word);
  }
  sign(sign) {
    return { sign, strokes: this.course.strokes(sign) };
  }
  // What is said about it once it's taught or answered.
  facts(item) {
    const { course } = this;
    const stage = Math.max(0, item.stage);
    if (item.strand === "signs") {
      const beginner = item.stage < 0;
      const used = beginner ? [] : course.with(item.sign, 3, stage + 1).map(({ word, reading, meaning }) => ({ word, reading, meaning }));
      return { big: item.sign, sound: item.sound || "", name: item.name || "", on: item.on, kun: item.kun?.replace(/\./g, "·"), meaning: item.meaning || "", parts: item.parts || "", like: item.stage < 0 ? picture(item.sign) : "", used, say: this.saying(item), lower: course.script === "cyrillic" || course.script === "greek" ? item.sign.toUpperCase() : "" };
    }
    if (item.strand === "words") {
      const example = course.example(item.word, Math.max(stage, this.state.floor.stage));
      return { big: item.word, reading: this.reading_(item), meaning: item.meaning, note: item.note, say: this.saying(item), example: example && { ...example, sentence: this.help(example.sentence) } };
    }
    return { big: item.pattern, built: item.built, meaning: item.meaning, example: { sentence: this.help(item.sentence), translation: item.translation }, say: this.saying(item) };
  }
  // The reading, in kana for those who read it and in Latin letters for others.
  reading_(item) {
    const { course } = this;
    if (course.script === "kana") return this.reads ? (item.reading && item.reading !== item.word ? item.reading : "") : romaji(item.reading || item.word);
    if (course.script === "hangul") return this.reads ? "" : hangul.latin(item.word);
    return item.reading || "";
  }
  // Readings stand only over the kanji they don't know well yet.
  help(sentence) {
    return sentence.replace(/([\p{Script=Han}々]+)\[([^\]]*)\]/gu, (all, signs) => ([...signs].every((c) => c === "々" || (this.memory.get("s:" + c)?.s || 0) > 7 || (this.course.item("s:" + c) && this.below(this.course.item("s:" + c)))) ? signs : all));
  }
  // What is read aloud.
  saying(item) {
    const { course } = this;
    if (item.strand === "words") return course.script === "kana" ? marked(item.reading || item.word, item.pitch) : item.word;
    if (item.strand === "grammar") return course.code === "ja" ? item.sentence.replace(/[{} ]/g, "") : seen(item.sentence).replace(course.code === "zh" ? / /g : /$^/, "");
    if (item.group === "kanji") return marked(toHiragana((item.kun || item.on || "").split("、")[0].replace(/\..*/, "").replace(/^-|-$/g, "")), item.pitch);
    // One short sound alone is hard to catch. Teachers say it twice.
    if (course.script === "hangul") {
      const one = hangul.middle.includes(item.sign) ? hangul.join("ㅇ", item.sign) : hangul.join(item.sign, "ㅡ");
      return `${one}, ${one}`;
    }
    if (course.script === "kana") return `${item.sign}、${item.sign}`;
    if (item.group === "characters") return item.sign;
    return ["latin", "arabic", "hebrew", "thai", "lao"].includes(course.script) ? "" : item.sign;
  }
  // ---- Asking
  draws({ word }) {
    const signs = [...word];
    return signs.length <= 4 && signs.every((c) => this.course.strokes(c));
  }
  // The stronger the memory, the harder the way it's asked.
  task(item, probing) {
    const card = this.memory.get(item.id);
    const s = card?.s || 0;
    const turn = (card?.n || 0) + (this.missed.get(item.id) || 0);
    const pick = (...all) => all.filter(Boolean)[turn % all.filter(Boolean).length];
    const sounds = this.voice && !!this.saying(item);
    if (item.strand === "signs") {
      if (probing) return "read";
      if (this.focus === "draw") return "draw";
      if (item.group === "kanji") return pick("draw", "read", s > 2 && "sound", "draw");
      if (item.group === "characters") return pick("draw", "read", s > 2 && "sound");
      if (this.course.script === "latin") return "read";
      return pick("draw", "read");
    }
    if (item.strand === "words") {
      const written = this.draws(item);
      // Written the way it sounds, so it can be written after listening.
      const dictates = sounds && written && !han.test(item.word) && item.word.length > 1;
      if (probing) return "mean";
      if (this.focus === "draw") return "draw";
      const reads = this.course.script === "kana" && !!item.reading;
      if (this.sole(item)) return pick("draw", "mean", sounds && "hear");
      if (s < 2) return pick("mean", "pick", reads && "reading");
      const types = this.course.script === "latin" || this.course.script === "kana";
      if (s < 12) return pick(reads ? "reading" : "pick", sounds && "hear", dictates && "dictate", written ? "draw" : types ? "type" : "spell", "mean");
      return pick(written ? "draw" : types ? "type" : "spell", sounds && (dictates ? "dictate" : "hear"), types ? "type" : "pick");
    }
    return pick("gap", s > 1 && !loose.has(this.course.code) && this.pieces(item) && "order");
  }
  pieces({ sentence, sentence: text }) {
    const plain = text.replace(/[{}]/g, "");
    const all = plain.trim().split(" ").filter(Boolean);
    return all.length >= 3 && all.length <= 8 ? all : undefined;
  }
  // In Japanese and Korean, what has a particle can stand elsewhere, as long as the
  // verb is last and everything else stays with the word it belongs to.
  free(all, given) {
    const particle = { ja: /(?:は|が|を|に|で|と|へ|から|まで|も|、)$/, ko: /(?:은|는|이|가|을|를|에|에서|에게|로|으로|하고|와|과|도|부터|까지|,)$/ }[this.course.code];
    if (!particle) return false;
    const mine = given.map(seen);
    const want = all.map(seen);
    if (mine.length !== want.length || mine.at(-1) !== want.at(-1) || new Set(want).size !== want.length) return false;
    return want.every((piece, i) => i === want.length - 1 || particle.test(piece) || mine[mine.indexOf(piece) + 1] === want[i + 1]) && want.every((piece) => mine.includes(piece));
  }
  ask(id, task, probing) {
    const item = this.course.item(id);
    if (!item) return this.next();
    task ??= this.task(item, probing);
    const question = { kind: "ask", id, strand: item.strand, task, lang: this.course.code, leftward: this.course.leftward, ...this.put(item, task) };
    this.now = { item, task, question, probing, tries: 0, at: Date.now() };
    return question;
  }
  put(item, task) {
    const { course } = this;
    this.owners = undefined;
    const rivals = this.course.alphabet.length && !this.course.strokes(this.course.alphabet[0].sign) ? this.course.alphabet.map(({ sign }) => sign) : undefined;
    if (item.strand === "signs") {
      const meaning = item.stage < 0 ? item.sound : item.meaning;
      if (task === "draw") return { label: "Write it", big: meaning, small: item.stage < 0 ? { hiragana: "in hiragana", katakana: "in katakana" }[item.group] || "" : item.group === "kanji" ? [item.kun, item.on].filter(Boolean).map((x) => x.split("、")[0].replace(/\./g, "·")).join("  ") : item.sound, draw: [this.sign(item.sign)], rivals };
      if (task === "sound") {
        const sound = item.group === "kanji" ? (item.on || item.kun).split("、")[0].replace(/\./g, "·") : item.sound;
        return { label: "How is it read?", big: item.sign, ours: true, ...this.choices(item, sound, (x) => (x.group === "kanji" ? (item.on ? x.on : x.kun)?.split("、")[0].replace(/\./g, "·") : x.sound)) };
      }
      return { label: item.stage < 0 ? "How does it sound?" : "What does it mean?", big: item.sign, ours: true, ...this.choices(item, meaning, (x) => (x.stage < 0 ? x.sound : x.meaning)) };
    }
    if (item.strand === "words") {
      const shown = { big: item.word, ours: true, small: this.reads ? "" : this.reading_(item) };
      if (task === "mean") return { label: "What does it mean?", ...shown, ...this.choices(item, item.meaning, (x) => x.meaning) };
      if (task === "pick") return { label: "Which word is it?", big: item.meaning, small: "", oursBelow: true, ...this.choices(item, item.word, (x) => x.word) };
      if (task === "hear") return { label: "What do you hear?", listen: this.saying(item), ...this.choices(item, item.meaning, (x) => x.meaning) };
      if (task === "dictate") return { label: "Write what you hear", listen: this.saying(item), small: item.meaning, oursBelow: false, ours: true, draw: [...item.word].map((c) => this.sign(c)) };
      if (task === "reading") return { label: "How is it read?", big: item.word, ours: true, small: item.meaning, type: "kana" };
      if (task === "draw") return { label: "Write it", big: item.meaning, small: this.reading_(item), draw: [...item.word].map((c) => this.sign(c)) };
      if (task === "type") return { label: `Type it in ${course.name}`, big: item.meaning, small: item.note && course.script === "latin" ? item.note : "", type: course.script === "kana" ? "kana" : "text" };
      const letters = this.letters(item.word);
      const more = this.letters(course.words[Math.floor(this.random() * Math.min(course.words.length, 900))].word).filter((x) => !letters.includes(x)).slice(0, 3);
      return { label: "Put it together", big: item.meaning, small: "", tiles: shuffled([...letters, ...more], this.random), joined: true, oursBelow: true };
    }
    if (task === "order") return { label: "Put it in order", big: item.translation, small: "", sentence: undefined, tiles: this.mixed(this.pieces(item).map((x) => this.help(x))), joined: ["ja", "zh"].includes(course.code), oursBelow: true };
    const [before, after] = item.sentence.split(/\{[^{}]+\}/);
    const all = shuffled([item.answer, ...item.wrong.slice(0, 3)], this.random);
    return { label: "What fits?", sentence: { before: this.help(this.close(before)), after: this.help(this.close(after)) }, big: "", small: item.translation, choices: all.map((text) => this.help(this.close(text))), oursBelow: true, right_: all.indexOf(item.answer) };
  }
  close(text) {
    return ["ja", "zh"].includes(this.course.code) ? text.replace(/ /g, "") : text;
  }
  letters(word) {
    return [...new Intl.Segmenter(this.course.code, { granularity: "grapheme" }).segment(word)].map(({ segment }) => segment);
  }
  mixed(all) {
    for (let i = 0; i < 9; i++) {
      const out = shuffled(all, this.random);
      if (out.some((x, j) => x !== all[j])) return out;
    }
    return all;
  }
  // Three wrong answers that are worth thinking about: of the same level and
  // kind, alike in looks where looks are the question, and never also right.
  choices(item, right, of) {
    const { course } = this;
    const all = course.strand(item.strand).filter((x) => x.stage === item.stage && x.group === item.group && x.id !== item.id);
    const i = Math.floor(this.random() * Math.max(1, all.length - 160));
    const near = all.length > 160 ? all.slice(i, i + 160) : all;
    const looks = new Set(item.strand === "signs" ? (course.script === "hangul" ? hangul.alike(item.sign) : confused(item.sign)) : []);
    const own = item.word || item.sign;
    const count = item.strand === "signs" && item.stage >= 0 ? course.strokes(item.sign)?.length : 0;
    const score = (x) => {
      const text = x.word || x.sign;
      let n = this.random() * 1.5;
      if (looks.has(x.sign)) n += 5;
      if (item.strand === "words") {
        if ([...text].some((c) => own.includes(c) && han.test(c))) n += 2;
        if (Math.abs(text.length - own.length) < 2) n += 1;
        // “to go” beside “to eat”, not beside “tree”.
        if (x.meaning.startsWith("to ") === item.meaning.startsWith("to ")) n += 1.5;
      } else if (count && Math.abs((course.strokes(x.sign)?.length || 0) - count) < 2) n += 1;
      return n;
    };
    const taken = [right];
    const wrong = [];
    for (const [x] of near.map((x) => [x, score(x)]).sort((a, b) => b[1] - a[1])) {
      const text = of(x);
      if (!text || taken.includes(text)) continue;
      // Not two that mean the same, and not one that is read the same.
      if (x.meaning && item.meaning && overlap(x.meaning, item.meaning)) continue;
      if (x.meaning && wrong.some((y) => y.meaning && overlap(x.meaning, y.meaning))) continue;
      if (x.reading && x.reading === item.reading) continue;
      if (item.stage < 0 && taken.some((t) => t.split(",")[0] === text.split(",")[0])) continue;
      taken.push(text);
      wrong.push(x);
      if (wrong.length === 3) break;
    }
    const mixed = shuffled(taken, this.random);
    // Whose each of the others is, to explain a mistake.
    const of_ = new Map(wrong.map((x) => [of(x), { text: x.word || x.sign, say: this.saying(x), means: x.stage < 0 ? x.sound : x.meaning }]));
    this.owners = mixed.map((text) => of_.get(text));
    return { choices: mixed, right_: mixed.indexOf(right) };
  }
  // ---- Answering
  // given: { choice }, { text }, { tiles }, { draw: [strokes of each sign] },
  // { shapes: [right or not] } for letters whose strokes nobody knows, { gaveUp }, { learned } or { knew }
  answer(given = {}) {
    const { now } = this;
    if (!now || now.over) return;
    const { item, task, question } = now;
    if (task === "learn") {
      now.over = true;
      if (given.knew) {
        this.memory.rate(item.id, easy);
        this.state.probes.push(1);
      } else {
        // Asked again while the sitting goes on: soon, and once more later.
        this.later.push({ id: item.id, task: this.first(item), at: this.count + 2 });
        this.later.push({ id: item.id, task: undefined, at: this.count + 6 });
      }
      return { kind: "next" };
    }
    const verdict = given.gaveUp ? { right: false, gaveUp: true } : this.judge(item, task, question, given);
    now.tries++;
    // A second try with a hint, where there is something to do better.
    if (!verdict.right && !given.gaveUp && verdict.hint && now.tries < 2) return { kind: "again", ...verdict };
    now.over = true;
    const times = (this.missed.get(item.id) || 0) + (verdict.right ? 0 : 1);
    const about = { tries: now.tries, times, missed: verdict.right && times > 0, quick: Date.now() - now.at < 3000, mixed: verdict.right ? undefined : this.owners?.[given.choice] };
    this.mark(now, verdict, given);
    return { kind: "verdict", about, ...verdict, id: item.id, facts: this.facts(item), signs: question.draw, answer: this.solution(item, task), last: this.count >= this.most && !this.later.length };
  }
  first(item) {
    if (item.strand === "signs") return this.course.script === "latin" ? "read" : "draw";
    return item.strand === "words" ? (this.sole(item) ? "draw" : "mean") : "gap";
  }
  solution(item, task) {
    if (item.strand === "grammar") return task === "order" ? this.help(this.close(item.sentence.replace(/[{}]/g, ""))) : this.help(item.answer);
    return task === "reading" ? item.reading : item.word || item.sign;
  }
  mark({ item, task, probing, tries, at }, { right, sloppy, gaveUp }, { hinted }) {
    const { state, memory } = this;
    this.count++;
    if (right) this.right++;
    state.recent.push(right ? 1 : 0);
    if (state.recent.length > 20) state.recent.shift();
    if (probing) {
      state.probes.push(right ? 1 : 0);
      if (state.probes.length > 20) state.probes.shift();
      if (right) {
        // It was there before the first lesson, so it's known well, and wasn't new.
        this.fresh = Math.max(0, this.fresh - 1);
        if (this.below(item)) return;
        return void memory.rate(item.id, easy);
      }
      // Not there yet, so it's taught like anything new.
      memory.rate(item.id, again);
      this.later.unshift({ id: item.id, task: undefined, at: this.count + 3 });
      return;
    }
    const quick = Date.now() - at < (task === "draw" ? 9000 : 3500);
    const grade = !right ? again : tries > 1 || hinted || sloppy ? hard : quick && (memory.get(item.id)?.s || 0) > 6 ? easy : good;
    memory.rate(item.id, grade);
    if (right) return void this.missed.delete(item.id);
    const n = (this.missed.get(item.id) || 0) + 1;
    this.missed.set(item.id, n);
    if (n <= 3) this.later.push({ id: item.id, task: gaveUp || n > 1 ? this.first(item) : task, at: this.count + 2 + n });
  }
  judge(item, task, question, given) {
    if (question.choices) return { right: given.choice === question.right_, choice: given.choice, rightChoice: question.right_ };
    if (question.tiles) {
      const plain = (all) => all.map(seen).join(question.joined ? "" : " ");
      const want = item.strand === "grammar" ? plain(this.pieces(item)) : item.word;
      const right = plain(given.tiles || []) === want;
      if (!right && item.strand === "grammar" && this.free(this.pieces(item), given.tiles || [])) return { right: true, sloppy: true, note: "That works too. This is the usual order:" };
      return right ? { right } : { right, hint: "Not in this order yet. Look at it once more." };
    }
    if (question.draw) return this.drawn(question, given);
    return this.typed(item, task, String(given.text || ""));
  }
  drawn(question, { draw, shapes }) {
    let sloppy = false;
    let hint = "";
    const signs = question.draw.map(({ sign, strokes: wanted }, i) => {
      if (!wanted) return { sign, right: !!shapes?.[i] };
      const forms = [wanted, ...this.course.others(sign)];
      const mine = draw?.[i] || [];
      const best = forms.map((form) => ({ form, ...strokes.judge(mine, form) })).sort((a, b) => b.ok - a.ok || b.score - a.score)[0];
      let right = best.ok;
      let words = strokes.words(best, best.form);
      if (right) {
        // 土 and 士, 人 and 入: right only if nothing else fits it better.
        const other = this.taken(sign, mine, best.score);
        if (other) {
          right = false;
          words = `That looks more like ${other}.`;
        }
      } else if (mine.length) {
        const other = this.lookalike(sign, mine, best.score);
        if (other) words = `That looks like ${other}.`;
      }
      if (right && !best.clean) sloppy = true;
      if (words && !hint) hint = words;
      return { sign, right, score: best.score, notes: best.notes, of: best.of };
    });
    const right = signs.every((one) => one.right);
    return { right, sloppy, drawn: signs, hint: right ? "" : hint || "Not quite. Have another go.", note: right ? hint : "" };
  }
  // Signs with as many strokes, which it could be instead.
  rivals(sign, mine) {
    const n = mine.length;
    const { course } = this;
    if (course.script === "hangul") return hangul.alike(sign);
    const own = [...confused(sign)];
    if (!han.test(sign)) return own;
    this.byCount ??= new Map();
    if (!this.byCount.size) for (const one of course.characters) {
      const k = course.ink.data[course.ink.at.get(one.sign)];
      (this.byCount.get(k) ?? this.byCount.set(k, []).get(k)).push(one.sign);
    }
    const near = (this.byCount.get(n) || [])
      .filter((x) => x !== sign)
      .map((x) => [x, strokes.rough(mine, course.ink.strokes(x))])
      .filter(([, far]) => far < 60)
      .sort((a, b) => a[1] - b[1]);
    return [...own, ...near.slice(0, 6).map(([x]) => x)];
  }
  taken(sign, mine, score) {
    return this.rivals(sign, mine).find((other) => {
      const wanted = this.course.strokes(other);
      if (!wanted || wanted.length !== mine.length) return false;
      const one = strokes.judge(mine, wanted);
      return one.ok && one.score > score + 6;
    });
  }
  lookalike(sign, mine, score) {
    const found = this.rivals(sign, mine)
      .map((other) => [other, this.course.strokes(other)])
      .filter(([, wanted]) => wanted?.length === mine.length)
      .map(([other, wanted]) => [other, strokes.judge(mine, wanted)])
      .filter(([, one]) => one.ok && one.score > score + 10)
      .sort((a, b) => b[1].score - a[1].score)[0];
    return found?.[0];
  }
  typed(item, task, text) {
    const said = tidy(text);
    if (!said) return { right: false, hint: "Type it first." };
    if (this.course.script === "kana") {
      const own = (x) => toHiragana(kana(x.replace(/\s+/g, ""))).replace(/[・]/g, "");
      const wanted = own(item.reading || item.word);
      const given = own(said);
      // ō can be typed as oo or ou, and a long vowel in a loan word as it sounds.
      const even = (x) => x.replace(/ー/g, "").replace(/(?<=[おこそとのほもよろごぞどぼぽょ])[うお]/g, "").replace(/(?<=[うくすつぬふむゆるぐずづぶぷゅ])う/g, "").replace(/を/g, "お").replace(/ぢ/g, "じ").replace(/づ/g, "ず");
      if (given === wanted || said === item.word) return { right: true };
      if (/^[a-z'-]+$/.test(said) && even(given) === even(wanted) && /[ーおう]/.test(wanted)) return { right: true, sloppy: given.length < wanted.length, note: given.length < wanted.length ? `Mind the long sound: ${item.reading || item.word}` : "" };
      return { right: false, hint: apart(given, wanted) === 1 && wanted.length > 2 ? "Almost. One sound is off." : "" };
    }
    const wanted = tidy(item.word);
    if (said === wanted || gone(said) === gone(wanted)) return { right: true };
    const [a, b] = [bare(gone(said)), bare(gone(wanted))];
    if (a === b) return { right: true, sloppy: true, note: `Mind the marks: ${item.word}` };
    if (b.length > 4 && apart(a, b) === 1) return { right: true, sloppy: true, note: `It’s spelled ${item.word}` };
    return { right: false, hint: apart(a, b) <= 2 && b.length > 3 ? "Almost. Look at the spelling." : "" };
  }
  // What they said aloud instead of clicking: one of the answers, or its number.
  spoken(text) {
    const { now } = this;
    const all = !now?.over && now?.question.choices;
    if (!all) return;
    const said = tidy(text);
    const number = /^(?:(?:number|answer|option|nomor|it'?s|the)\s+)*(one|two|three|four|first|second|third|fourth|1|2|3|4|satu|dua|tiga|empat)(?:\s+one)?$/.exec(said)?.[1];
    if (number) {
      const i = Math.max(...[["one", "two", "three", "four"], ["first", "second", "third", "fourth"], ["1", "2", "3", "4"], ["satu", "dua", "tiga", "empat"]].map((x) => x.indexOf(number)));
      if (i < all.length) return i;
    }
    const clean = (x) => tidy(seen(x)).replace(/^(?:to|a|an|the|it means|it'?s) /, "");
    const exact = all.findIndex((x) => clean(x) === clean(said));
    if (exact >= 0) return exact;
    const parts = all.map((x) => x.split(", ").map(clean));
    const found = parts.map((list, i) => (list.includes(clean(said)) ? i : -1)).filter((i) => i >= 0);
    return found.length === 1 ? found[0] : undefined;
  }
  // ---- How it went
  get summary() {
    return { asked: this.count, right: this.right, fresh: this.fresh, due: this.reviews.length };
  }
}
module.exports = { Session, overlap, apart, shuffled };
