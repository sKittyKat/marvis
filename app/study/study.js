// Study mode: “I want to study Japanese now” opens a small window that teaches
// and asks, lets them write by hand, and follows how well they do. What they
// know is kept in Marvis's brain, one file for each language.
const fs = require("node:fs");
const path = require("node:path");
const { Course } = require("./course");
const { Session } = require("./session");
const { Placement } = require("./placement");
const { Memory, day } = require("./memory");
const { Teacher, basics } = require("./teacher");
const { Guide } = require("./guide");
const { languages, languageIn, plain } = require("./languages");

const line = (text, length) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length);
const groups = { hiragana: /\bhiraganas?\b/, katakana: /\bkatakanas?\b/, kanji: /\b(?:kanjis?|n[1-5] kanji)\b/, characters: /\b(?:hanzi|characters?)\b/, letters: /\b(?:hangul|hangeul|alphabet|letters|huruf|abjad)\b/, words: /\b(?:vocab(?:ulary)?|words|kosakata|kata-kata)\b/, grammar: /\b(?:grammar|tata bahasa|particles?)\b/, draw: /\b(?:writing|handwriting|strokes?|stroke order|menulis)\b/ };
// The alphabets name their language.
const named = { hiragana: "ja", katakana: "ja", kanji: "ja", hanzi: "zh", hangul: "ko", hangeul: "ko" };
const filler = "(?:now|today|tonight|again|please|with me|with you|a bit|a little|some more|more|for a (?:bit|while)|for \\w+ minutes|from (?:zero|scratch|the beginning|the start)|as a beginner|sekarang|dulu|yuk|dong|lagi|sama kamu|bareng)";
const starts = [
  /^(?:(?:i(?:'d| would)? (?:want|like|need|love)(?: to| you to)?|i'?m (?:going|ready) to|i wanna|let'?s|let us|can (?:we|you|i)|could (?:we|you)|help me(?: to)?|time to|start(?:ing)?(?: to)?|begin(?: to)?|please|hey|okay|ok|now|continue|go on(?: with)?|keep) )*(?:help me (?:to )?)?(?:study(?:ing)?|learn(?:ing)?|practi[cs](?:e|ing)|review(?:ing)?|revis(?:e|ing)|train(?:ing)?|teach me|quiz me(?: on| in| about| with)?|test me(?: on| in)?|drill me(?: on| in)?|ask me|continue|open|show me|start)\b ?(.*)$/,
  /^(?:(?:aku|saya|gue|gw|ayo|yuk|mari|bantu|tolong|ajari|ajarin|kita|mau|ingin|pengen|pengin|lanjut|mulai|uji|tes|kuis) )+(?:belajar|latihan|kuis|ulang|aku|saya|gue)?\b ?(.*)$/,
  /^(?:belajar|latihan|kuis) (.*)$/,
  /^(.*?) (?:quiz|lessons?|study|practi[cs]e|flashcards?)(?: time)?$/,
];

class Study {
  // folder: where progress is kept. make: opens a window. say: speaks parts, each
  // in its language, and tells when. speaks: whether it can. claude: starts a
  // conversation with Claude Code.
  constructor({ folder, make, say = () => false, ready = () => {}, rested = () => {}, hush = () => {}, speaks = () => false, warm = () => {}, claude, mayAsk = () => false, maySearch = () => true, sounds = () => true, open = () => {}, now = Date.now, random = Math.random, model }) {
    Object.assign(this, { folder, make, say, ready, rested, hush, speaks, warm, sounds, open, now, random });
    this.teacher = new Teacher({ make: claude, on: () => !!claude && mayAsk(), searches: maySearch, ...(model && { model }) });
    this.windows = new Set();
    this.guide = new Guide({ random });
    this.told = 0;
  }
  get active() {
    return !!this.win;
  }
  // ---- What is kept
  file(code) {
    return path.join(this.folder, code.replace(/[^\p{L}\p{N}-]/gu, "") + ".json");
  }
  read(file) {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {}
  }
  write(file, data) {
    fs.mkdirSync(this.folder, { recursive: true });
    fs.writeFileSync(file + ".new", JSON.stringify(data));
    fs.renameSync(file + ".new", file);
  }
  get last() {
    return this.read(path.join(this.folder, "last.json"))?.code;
  }
  // Whether the teacher speaks aloud. His bubble is always there.
  get talks() {
    return (this.talks_ ??= this.read(path.join(this.folder, "last.json"))?.talks !== false);
  }
  load(code) {
    if (this.one?.code === code) return this.one;
    this.save(true);
    const kept = this.read(this.file(code)) || {};
    const course = new Course(code, kept.more || {});
    this.one = { code, course, memory: new Memory(kept.cards, this.now), state: kept.state || {}, days: kept.days || {}, plan: kept.plan, more: course.more, asked: kept.asked || 0 };
    this.one.state.plan = this.one.plan;
    return this.one;
  }
  save(now) {
    const { one } = this;
    clearTimeout(this.saving);
    if (!one || (!one.state.floor && !one.more.own && !one.plan)) return;
    const work = () => {
      const { plan, ...state } = one.state;
      this.write(this.file(one.code), { v: 1, state, plan: one.plan, days: one.days, asked: one.asked, more: one.more, cards: one.memory.save() });
      this.write(path.join(this.folder, "last.json"), { code: one.code, ...(!this.talks && { talks: false }) });
    };
    if (now) return work();
    this.saving = setTimeout(work, 1500);
    this.saving.unref?.();
  }
  // ---- Words, without the AI
  // What they want to study, or undefined when this is about something else.
  wants(text) {
    const said = plain(text).replace(/[.!?,，。]+/g, " ").replace(/\s+/g, " ").trim().replace(new RegExp(`^(?:marvis|hey marvis) `), "");
    if (!said || said.length > 110) return;
    if (/^(?:open |start |turn on |go to |buka )?(?:the )?(?:study|learning|lesson|belajar) ?mode(?: on)?$|^(?:let'?s study|(?:i want|time) to study|study time|ayo belajar|continue (?:studying|my lessons?)|quiz me)(?: now| again| please| sekarang)?$/.test(said)) return { code: undefined };
    for (const pattern of starts) {
      const found = pattern.exec(said);
      if (!found) continue;
      let rest = (found[1] || "").trim();
      const lang = languageIn(rest);
      const focus = Object.keys(groups).find((name) => groups[name].test(rest) && !(name === "letters" && /alphabet/.test(rest) && !lang && !/hangul|hangeul/.test(rest)));
      const code = lang?.code || named[Object.keys(named).find((name) => new RegExp(`\\b${name}\\b`).test(rest))] || (focus && this.last);
      const level = /\b(n ?[1-5]|topik ?[1-6]|hsk ?[1-9]|[abc][12])\b/.exec(rest)?.[1];
      const from = /\bfrom (?:zero|scratch|the (?:beginning|start))\b|\bas a beginner\b|\bdari nol\b/.test(rest);
      if (!code && !(level && this.last)) continue;
      // “Open words” and “show me German” are about something else.
      const study = /\b(?:study\w*|learn\w*|practi[cs]\w*|review\w*|revis\w*|train\w*|teach|quiz|lessons?|flashcards?|test|drill|ask|continue|belajar|latihan|kuis|ajar\w*|ulang|uji|tes|lanjut)\b/;
      if (!study.test(said)) continue;
      // Nothing else may be left over: “teach me Japanese history” isn't this.
      for (const name of [lang?.name, lang?.own, ...(lang?.also || [])].filter(Boolean)) rest = rest.replace(plain(name), " ");
      rest = ` ${rest} `
        .replace(/ (?:bahasa |language |basa )?(?:jepang|korea|mandarin|cina|tionghoa|inggris|jerman|perancis|prancis|spanyol|italia|belanda|rusia|arab|thailand|vietnam|portugis|turki|melayu|yunani|swedia|indonesia) /g, " ")
        .replace(new RegExp(` ${filler}(?= )`, "g"), " ")
        .replace(new RegExp(` ${filler}(?= )`, "g"), " ")
        .replace(/ (?:hiraganas?|katakanas?|kanjis?|hanzi|characters?|hangul|hangeul|alphabet|letters|huruf|abjad|vocab|vocabulary|words|kosakata|kata-kata|grammar|tata bahasa|particles?|writing|handwriting|strokes?|stroke order|menulis|reading|speaking|language|bahasa|lessons?|quiz|level|n ?[1-5]|topik ?[1-6]|hsk ?[1-9]|[abc][12]|how to (?:write|read|speak)|to (?:write|read|speak)|write|read|speak|speaking|in|on|of|the|my|a|an|some|for|and|about|with|basic|basics|dasar|soal|tentang|jlpt) (?=)/g, (all) => " ".repeat(all.length))
        .replace(/ (?:hiraganas?|katakanas?|kanjis?|hanzi|characters?|hangul|hangeul|alphabet|letters|huruf|abjad|vocab|vocabulary|words|kosakata|grammar|particles?|writing|handwriting|strokes?|reading|speaking|language|bahasa|lessons?|quiz|level|n ?[1-5]|topik ?[1-6]|hsk ?[1-9]|[abc][12]|how|to|write|read|speak|in|on|of|the|my|a|an|some|for|and|about|with|basics?|dasar|soal|tentang|jlpt|order)(?= )/g, " ")
        .trim();
      if (rest) continue;
      return { code: code || this.last, focus, level, from };
    }
  }
  // A short sentence when the words were for it. While the window is open it also
  // takes “next”, “I don’t know”, an answer, and “stop studying”.
  instant(text) {
    const inside = this.win && this.hears(text);
    if (inside !== undefined && inside !== false) return inside;
    const wanted = this.wants(text);
    if (!wanted) return;
    return this.begin(wanted);
  }
  hears(text) {
    const said = plain(text).replace(/[.!?,]+/g, " ").replace(/\s+/g, " ").trim();
    const is = (pattern) => new RegExp(`^(?:(?:ok|okay|marvis|please|and|now|um|uh|oh) )*(?:${pattern})(?: (?:please|now|marvis))*$`).test(said);
    if (is("stop(?: the)? (?:studying|study(?: mode)?|quiz|lesson|learning)|(?:close|end|quit|exit|finish)(?: the)? (?:study(?:ing)?(?: mode)?|quiz|lesson)|(?:that'?s )?enough(?: for (?:today|now))?|i'?m done(?: (?:studying|for today))?|done for today|(?:sudah )?cukup|selesai(?: belajar)?|berhenti belajar")) return this.bye();
    const { view } = this;
    if (is("next|go on|continue|next (?:one|question|card)|got it|i (?:got|know) it|lanjut|berikutnya|understood")) {
      if (view === "ask" && !this.session?.now?.over) this.answer({ gaveUp: true });
      else this.onward();
      return " ";
    }
    if (is("(?:i )?(?:do not|don'?t|dont) know(?: it| this| that)?|no idea|no clue|skip(?: it| this)?|(?:show|tell) me(?: the answer)?|i forgot(?: it)?|i give up|what is it|nggak tahu|tidak tahu|gak tau|lewati")) {
      if (view === "ask") this.answer({ gaveUp: true });
      return " ";
    }
    if (is("(?:say|read|repeat|play) (?:it|that)(?: again| once more)?|again|repeat|once more|(?:one|say it) more time|ulangi|lagi")) {
      // To say it would give the answer away.
      if (this.saying) this.aloud(this.saying);
      return " ";
    }
    if (is("(?:say|read|play)? ?(?:it |that )?(?:more )?(?:slower|slowly)|pelan(?:-| )pelan")) {
      if (this.saying) this.aloud(this.saying, true);
      return " ";
    }
    if (is("(?:this is |it'?s |that'?s )?(?:too|much too|way too) (?:easy|simple)|harder|(?:give me )?something harder|terlalu gampang|terlalu mudah")) return this.shift(1);
    if (is("(?:this is |it'?s |that'?s )?(?:too|much too|way too) (?:hard|difficult)|easier|(?:give me )?something easier|terlalu susah|terlalu sulit")) return this.shift(-1);
    if (view === "ask" && this.session) {
      const choice = this.session.spoken(text);
      if (choice !== undefined) {
        this.answer({ choice });
        return " ";
      }
    }
    if (view === "ask" && this.test && !this.session) {
      const choice = Session.prototype.spoken.call({ now: this.test.now && { question: this.test.now.question } }, text);
      if (choice !== undefined) return this.answer({ choice }), " ";
    }
    return false;
  }
  // ---- Starting
  begin({ code, focus, level, from } = {}) {
    code ??= this.last;
    // The teacher greets them himself, so Marvis says nothing beside him.
    const fresh = !this.win;
    this.show();
    if (!code) {
      this.pickLanguage();
      return " ";
    }
    const one = this.load(code);
    const { course, state } = one;
    if (this.speaks(code)) this.warm();
    this.test = this.session = undefined;
    this.focus = focus && (["words", "grammar", "draw"].includes(focus) || course.signs.some(({ group }) => group === focus)) ? focus : undefined;
    const stage = level && course.stageNamed(level);
    this.only = undefined;
    this.research(one);
    if (from) this.place({ letters: false, stage: 0 });
    else if (stage !== undefined) {
      // “N3 kanji” is about that level, and “I'm at N3” as well when it's the first time.
      if (!state.floor) this.place({ letters: true, stage });
      this.only = this.focus ? stage : undefined;
      if (!this.focus && stage > state.floor.stage) this.place({ letters: true, stage });
    } else if (!state.floor && !["hiragana", "katakana", "letters"].includes(this.focus)) {
      this.welcome(!fresh);
      return " ";
    } else if (!state.floor) this.place({ letters: false, stage: 0 });
    this.sit({ fresh });
    return " ";
  }
  show() {
    if (this.win) {
      this.win.front();
      return this.win;
    }
    const win = this.make({ closed: () => (this.win === win ? this.close() : win.close()), act: (what, value) => this.win === win && this.act(what, value) });
    return (this.win = win);
  }
  put(data) {
    const { one } = this;
    this.view = data.view;
    if (data.say !== undefined) this.saying = data.say;
    this.win?.show({ talks: this.talks, title: one ? one.course.name : "Study", lang: one?.code, script: one?.course.script, leftward: one?.course.leftward, sound: !!one && this.can(one.code), ...data });
  }
  pickLanguage() {
    const mine = fs.existsSync(this.folder) ? fs.readdirSync(this.folder).map((name) => name.slice(0, -5)).filter((code) => languages.has(code)) : [];
    const first = ["ja", "ko", "zh", "es", "fr", "de", "it", "id", "en", "ar", "ru", "pt"];
    const order = [...new Set([...mine, ...first, ...languages.keys()])];
    this.one = undefined;
    this.put({ view: "languages", title: "What do you want to learn?", all: order.map((code) => ({ code, name: languages.get(code).name, own: languages.get(code).own, mine: mine.includes(code) })) });
    this.tell(this.guide.languages());
  }
  welcome(back, quiet) {
    const { course } = this.one;
    this.put({ view: "welcome", own: course.own, stages: course.stages, plan: this.plan });
    if (!quiet) this.tell(this.guide.welcome(course, back));
  }
  // ---- The teacher
  // His line goes to the window, and his voice says it. The window hears when
  // each part begins, so that words, hands and voice go together.
  // Ways in which what he says next may begin.
  next(item, question) {
    if (question.kind === "learn") return ["traced", "new", "word"];
    if (item.strand === "grammar") return ["aw", "gave", "grammar"];
    return ["wrong", "gave", ...(this.session.missed.has(item.id) ? ["back"] : []), ...(question.choices ? [] : ["almost", "second"]), item.strand === "signs" ? "new" : "word"];
  }
  tell(line, { slow } = {}) {
    if (!this.win || !line) return;
    const { parts = [], home, act, aim, silent } = line;
    if (!parts.length) return void ((act || home) && this.win.show({ view: "does", act, aim, home }));
    const id = ++this.told;
    const code = this.one?.code;
    const aloud = parts.map((part) => this.part(part, code, slow));
    const mine = this.win;
    const hooks = { started: (at) => mine.show({ view: "said", id, ...at }), over: () => mine.show({ view: "over", id }) };
    // First the bubble, as the voice may begin at once.
    const speaks = !silent && this.talks && this.sounds();
    if (silent) this.hush();
    mine.show({ view: "tell", id, home, spoken: speaks, lang: code, leftward: this.one?.course.leftward, parts: parts.map(({ text, own, act, aim, pause }) => ({ text, own, act, aim, pause })) });
    if (speaks && !this.say(aloud, hooks)) mine.show({ view: "tell", id, home, spoken: false, lang: code, leftward: this.one?.course.leftward, parts: parts.map(({ text, own }, i) => ({ text, own, act: i ? parts[i].act : undefined, aim: parts[i].aim, pause: parts[i].pause })) });
  }
  part({ text, own, say, pause }, code = this.one?.code, slow) {
    return { pause, text: String((own ? (this.speaks(code) ? say : "") : text) ?? "").replace(/[“”…]/g, ""), code: own ? code : "en", slow };
  }
  // Where they start: from the letters, or with whole levels behind them.
  place(floor) {
    const { state } = this.one;
    state.floor = floor;
    state.probes = [];
    this.save();
  }
  shift(by) {
    const { state, course } = this.one || {};
    if (!state?.floor) return false;
    if (by > 0) this.place(state.floor.letters || !course.alphabet.length ? { letters: true, stage: Math.min(course.stages.length - 1, state.floor.stage + 1) } : { letters: true, stage: 0 });
    else if (!state.floor.stage) {
      state.pace = Math.max(0.4, (state.pace || 1) * 0.6);
      this.sit({ line: this.guide.shift(by) });
      return " ";
    } else this.place({ letters: true, stage: state.floor.stage - 1 });
    this.sit({ line: this.guide.shift(by, course.stages[state.floor.stage]) });
    return " ";
  }
  get plan() {
    return this.one?.plan || (this.one && basics(this.one.course));
  }
  // Looks up once how this language is best learned, while they study already.
  async research(one, again) {
    if (one.plan && !again) return;
    const plan = await this.teacher.plan(one.course);
    if (!plan) return;
    one.plan = one.state.plan = plan;
    if (this.one !== one) {
      const kept = this.read(this.file(one.code));
      if (kept) this.write(this.file(one.code), { ...kept, plan });
      return;
    }
    this.save();
    if (this.view === "welcome") this.welcome(true, true);
    if (this.view === "plan") this.showPlan();

  }
  // Lessons for a level nobody wrote yet, prepared for the next time.
  async prepare(one) {
    const { course, state } = one;
    const stage = Math.max(0, state.floor?.stage || 0);
    const open = course.grammar.filter((x) => x.stage >= stage && !one.memory.has(x.id));
    if (open.length >= 5) return;
    const level = Math.min(course.stages.length, course.grammar.length ? Math.max(stage, course.grammar.at(-1).stage) + 1 : stage + 1);
    if (["ja", "ko", "zh"].includes(course.code)) return;
    const text = await this.teacher.grammar(course, level, course.grammar.map(({ pattern }) => pattern));
    if (!text) return;
    course.add({ grammar: (one.more.grammar || "") + text });
    if (this.one === one) this.save();
  }
  // ---- A sitting
  // line: what the teacher says first. fresh: he only just came in.
  sit({ line, fresh, again } = {}) {
    const { course, memory, state, days } = this.one;
    this.test = undefined;
    this.done = undefined;
    this.session = new Session({ course, memory, state, random: this.random, voice: this.can(course.code) && this.sounds(), focus: this.focus, stage: this.only });
    const before = line || (fresh || again ? this.guide.greet(course, { days: this.streak(days), due: this.session.start, again }) : undefined);
    this.step(before);
  }
  step(before) {
    const { session, test } = this;
    if (!session && !test) return;
    const question = (test || session).next();
    if (!question) return test ? this.placed() : this.finish();
    const part = test ? test.part : Math.min(1, session.count / session.most);
    const say = question.say || question.listen || "";
    this.put({ view: question.kind, part, ...question, right_: undefined, say });
    if (test) return this.tell(before || (test.count ? this.guide.tested(test.count) : this.guide.test()));
    const { item } = session.now;
    const line = question.kind === "learn" ? this.guide.learn(item, question) : this.guide.ask(item, question, { count: session.count, most: session.most, again: session.missed.has(item.id) });
    // After a greeting he goes straight on with the first thing.
    this.tell(before?.parts ? { ...line, silent: false, parts: [...before.parts.map((one, i, all) => (i === all.length - 1 ? { ...one, text: one.text + " " } : one)), ...(question.kind === "learn" || question.listen ? line.parts : [])] } : line);
    // What he'll say if they are right is made meanwhile.
    this.prepared = question.kind === "ask" && !session.missed.has(item.id) ? this.guide.right(item, { spoken: session.saying(item), tries: 1 }) : undefined;
    // What he will say next is ready before it happens.
    if (this.talks && this.sounds()) this.ready([...(this.prepared?.parts || []), ...this.guide.soon(this.next(item, question))].map((one) => this.part(one)));
  }
  onward() {
    if (this.view === "learn") return this.answer({ learned: true });
    if (this.view === "done") return this.sit({ again: true });
    if (this.view === "verdict" || this.view === "ask") this.step();
  }
  answer(given) {
    const { session, test } = this;
    if (test) {
      const verdict = test.answer(given);
      if (!verdict) return;
      this.view = "tested";
      this.win?.show({ view: "tested", ...verdict });
      this.hush();
      clearTimeout(this.soon);
      return void (this.soon = setTimeout(() => this.test === test && this.step(), 420));
    }
    const verdict = session?.answer(given);
    if (!verdict) return;
    if (verdict.kind === "next") return this.step();
    if (verdict.kind === "again") return void (this.win?.show({ view: "again", ...verdict }), this.guide.scored(false), this.tell(this.guide.almost(verdict.hint)));
    this.view = "verdict";
    const { days } = this.one;
    const today = new Date(this.now()).toLocaleDateString("sv");
    const count = (days[today] ??= [0, 0]);
    count[0]++;
    if (verdict.right) count[1]++;
    for (const key of Object.keys(days).sort().slice(0, -400)) delete days[key];
    this.one.asked++;
    this.save();
    const say = verdict.facts?.say || "";
    this.saying = say;
    const { about, ...shown } = verdict;
    const { item } = session.now;
    this.win?.show({ view: "verdict", ...shown, say, part: Math.min(1, session.count / session.most) });
    const plain = verdict.right && !verdict.note && !about.missed && about.tries === 1;
    this.tell(verdict.right ? (plain && this.prepared) || this.guide.right(item, { spoken: say, note: verdict.note, ...about }) : this.guide.wrong(item, { spoken: say, gaveUp: verdict.gaveUp, answer: verdict.answer, ...about }));
    this.guide.scored(verdict.right);
  }
  placed() {
    const { result } = this.test;
    this.test = undefined;
    this.place(result);
    const { course } = this.one;
    this.put({ view: "placed", stage: result.letters ? course.stages[result.stage] : course.script === "kana" ? "Hiragana" : "The alphabet", first: !result.letters });
    this.tell(this.guide.placed(course.stages[result.stage], result.letters));
  }
  finish() {
    const { one, session } = this;
    this.session = undefined;
    if (session) this.done = session.summary;
    const tip = this.tip(one);
    this.put({ view: "done", ...this.done, ...this.progress(one), tip, focus: this.focus });
    if (session) this.tell(this.guide.done(this.done, tip));
    this.save();
    this.prepare(one).catch(() => {});
  }
  tip({ plan, asked }) {
    return plan?.tips?.length ? plan.tips[Math.floor(asked / 15) % plan.tips.length] : "";
  }
  // How far they are: every level, the days in a row, and when to come back.
  progress({ course, memory, state, days }) {
    const learned = (one) => memory.has(one.id) || (one.stage < 0 ? state.floor?.letters : one.stage < (state.floor?.stage || 0));
    const all = [...course.signs, ...course.words, ...course.grammar];
    const levels = [...(course.alphabet.length ? [{ name: course.script === "kana" ? "Kana" : "Letters", of: all.filter((x) => x.stage < 0) }] : []), ...course.stages.map((name, i) => ({ name, of: all.filter((x) => x.stage === i) }))].map(({ name, of }) => ({ name, part: of.length ? of.filter(learned).length / of.length : 0, all: of.length }));
    const streak = this.streak(days);
    const soon = memory.ahead(1);
    return { levels, streak, known: memory.cards.size, soon };
  }
  streak(days) {
    let streak = 0;
    for (let at = this.now(); ; at -= day) {
      const key = new Date(at).toLocaleDateString("sv");
      if (days[key]) streak++;
      else if (streak || at < this.now() - day) return streak;
    }
  }
  showPlan() {
    if (this.view !== "plan") setTimeout(() => this.view === "plan" && this.tell(this.guide.plan(!!this.one?.plan)), 0);
    this.put({ view: "plan", plan: this.plan, busy: this.teacher.busy.has("plan " + this.one.code), ...this.progress(this.one) });
  }
  // ---- Sound
  can(code) {
    return this.speaks(code) || this.windows.has(code);
  }
  aloud(text, slow) {
    const { one } = this;
    if (!one || !text || !this.can(one.code)) return;
    if (this.speaks(one.code)) return void this.say([{ text, code: one.code, slow }]);
    // One of Windows' own voices, in the window itself.
    this.win?.show({ view: "aloud", text, lang: one.code, slow: !!slow });
  }
  // ---- What the window tells
  act(what, value = {}) {
    if (what === "answer") return this.answer(value);
    if (what === "next") return this.onward();
    if (what === "say") return this.aloud(line(value.text, 200) || this.saying, value.slow === true);
    if (what === "voices" && Array.isArray(value.all)) return void (this.windows = new Set(value.all.filter((code) => typeof code === "string").slice(0, 200)));
    if (what === "language" && languages.has(value.code)) return void this.begin({ code: value.code });
    if (what === "languages") return this.pickLanguage();
    if (what === "talks") {
      this.talks_ = value.on !== false;
      if (!this.talks_) this.hush();
      this.write(path.join(this.folder, "last.json"), { code: this.one?.code || this.last, ...(!this.talks_ && { talks: false }) });
      return;
    }
    if (what === "waits" && ["long", "drowsy", "woke"].includes(value.how)) return void (["ask", "learn", "done", "welcome"].includes(this.view) && this.tell(this.guide.waits(value.how)));
    if (what === "poked") return void this.tell(this.guide.poked());
    if (!this.one) return;
    if (what === "traced" && ["done", "backwards", "order", "shape"].includes(value.how)) return void (this.view === "learn" && this.tell(this.guide.traced(value.how, Number(value.missed))));
    if (what === "zero") return this.place({ letters: false, stage: 0 }), this.sit();
    if (what === "test") {
      this.session = undefined;
      this.test = new Placement({ course: this.one.course, random: this.random });
      return this.step();
    }
    if (what === "stage") {
      const stage = Number(value.stage);
      if (!(stage >= 0 && stage < this.one.course.stages.length)) return;
      return this.place({ letters: true, stage }), this.sit();
    }
    if (what === "more") {
      this.focus = Object.hasOwn(groups, value.focus || "") ? value.focus : undefined;
      this.only = undefined;
      return this.sit();
    }
    if (what === "welcome") return (this.test = this.session = undefined), this.welcome(true);
    if (what === "plan") return this.showPlan();
    if (what === "research") {
      this.research(this.one, true);
      return this.showPlan();
    }
    if (what === "back") return this.session ? this.step() : this.one.state.floor ? this.finish() : this.welcome(true);
    if (what === "source") {
      const { url } = this.plan.sources[Number(value.i)] || {};
      if (url) this.open(url);
    }
  }
  bye() {
    this.close(true);
    return " ";
  }
  // He says goodbye and goes, and the window closes behind him.
  close(aloud) {
    const { win } = this;
    clearTimeout(this.soon);
    const line = this.guide.bye(this.session?.summary);
    this.tell(aloud ? line : { ...line, silent: true });
    if (this.one) this.save(true);
    // What was read for it is let go.
    this.win = this.session = this.test = this.one = this.saying = this.view = this.prepared = undefined;
    this.rested();
    if (win) setTimeout(() => win.close(), 1450);
  }
  // ---- For Claude
  about() {
    const { one, session } = this;
    if (!one) return;
    const now = session?.now;
    return `The study window is open: ${one.course.name}${one.state.floor ? `, level ${one.course.stages[one.state.floor.stage]}` : ""}.${now ? ` On it now: ${now.task === "learn" ? "a new one to learn" : "a question about"} “${now.item.sign || now.item.word || now.item.pattern}”${now.over || now.task === "learn" ? "" : ". Don’t give the answer away unless they ask for it"}.` : ""} Explain what they ask about it in two or three short sentences.`;
  }
  async use({ action, language, focus, level, words: list } = {}) {
    if (action === "stop") return this.win ? this.bye() : "It isn’t open.";
    const code = language ? languageIn(language)?.code : this.one?.code || this.last;
    if (action === "report") {
      if (!code) return "They haven’t studied anything yet.";
      const open = this.one;
      const one = open?.code === code ? open : { ...this.load(code) };
      const { levels, streak, known, soon } = this.progress(one);
      if (!open) this.one = undefined;
      return `${one.course.name}: ${known} things learned, ${soon} to review within a day, ${streak} days in a row. ${levels.map(({ name, part }) => `${name} ${Math.round(part * 100)}%`).join(", ")}.`;
    }
    if (!code && language) return this.newLanguage(language);
    if (action === "add") {
      if (!code) return "Say which language these words are in.";
      const was = this.one;
      const one = this.load(code);
      const own = new Map((one.more.own || []).map((x) => [x.word, x]));
      let n = 0;
      for (const x of Array.isArray(list) ? list.slice(0, 200) : []) {
        const word = line(x?.word, 60),
          meaning = line(x?.meaning, 60);
        if (!word || !meaning) continue;
        own.set(word, { word, reading: line(x.reading, 60), meaning });
        n++;
      }
      one.course.add({ own: [...own.values()] });
      one.more = one.course.more;
      this.save(true);
      if (!was) this.one = undefined;
      return n ? `Added ${n} words. They come first the next time.` : "There were no words to add.";
    }
    this.begin({ code, focus: Object.hasOwn(groups, focus || "") ? focus : undefined, level });
    return "The study window is open, and his own teacher in it greets them aloud. Answer with “Have fun.” and nothing else.";
  }
  // One that isn't built in. Claude makes the first words.
  async newLanguage(language) {
    const name = line(language, 40);
    const code = "x-" + plain(name).replace(/[^\p{L}\p{N}]+/gu, "-");
    if (!this.read(this.file(code))) {
      const all = await this.teacher.words(name, 1);
      if (!all) return `There are no lessons for ${name}, and they couldn’t be made.`;
      this.write(this.file(code), { v: 1, more: { about: { name, own: name, script: "latin" }, words: all } });
    }
    this.begin({ code });
    return "The study window is open, and the teacher in it greets them aloud. Answer with “Have fun.” and nothing else.";
  }
}
const studyTool = {
  name: "study",
  description:
    "Study mode: a small window that teaches a language and quizzes them, with writing by hand, for over 80 languages built in and others on request. It plans by itself what to teach, ask and repeat. Use start when they want to learn, practise or be quizzed on a language. Use add to put words into their lessons, such as words from a page, a picture or a list they show you, with the reading and a short meaning in English. report says how far they are. Leave the quiz to the window: never quiz them in the conversation instead.",
  parameters: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["start", "stop", "add", "report"] },
      language: { type: "string", description: "Its name in English, such as Japanese. Leave out for the one they study now." },
      focus: { type: "string", enum: ["hiragana", "katakana", "kanji", "characters", "letters", "words", "grammar", "draw"], description: "Only if they want just that. draw is writing by hand." },
      level: { type: "string", description: "Only if they name one, such as N3, TOPIK 2, HSK 4 or B1" },
      words: { type: "array", maxItems: 200, items: { type: "object", properties: { word: { type: "string" }, reading: { type: "string", description: "Kana, pinyin or Latin letters. Empty if it’s read as written." }, meaning: { type: "string" } }, required: ["word", "meaning"] } },
    },
    required: ["action"],
    additionalProperties: false,
  },
};
module.exports = { Study, studyTool };
