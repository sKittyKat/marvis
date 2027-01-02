// The study window. Marvis decides what is taught and asked, and this shows it:
// a new character to trace, a question to answer by hand, by typing or with a
// click, and how it went.
const sheet = document.getElementById("study");
const list = document.getElementById("list");
const foot = document.getElementById("foot");
const way = document.getElementById("way");
const title = document.getElementById("title");
const head = document.getElementById("head");
const close = document.getElementById("close");
close.append(draw("close"));
close.onclick = () => popBridge.close();
icons.silent = '<path d="M4.500 9.800v4.400h3l4.500 3.800V6L7.500 9.800zM16 9.500l5 5M21 9.500l-5 5"/>';
icons.sound = '<path d="M4.500 9.800v4.400h3l4.500 3.800V6L7.500 9.800zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>';
const fit = pop(sheet, list);
const act = (what, value) => popBridge.act(what, value);
let now = {},
  ink,
  timer;

// ---- The teacher
// What he can point at.
const where = (name) =>
  ({
    word: () => head.querySelector(".big .own, .glyph, .asks, .hear"),
    ink: () => list.querySelector(".ink"),
    example: () => list.querySelector(".example p"),
    sentence: () => list.querySelector(".hole, .example p") || head.querySelector(".asks"),
    answer: () => list.querySelector(".choice.right") || list.querySelector(".after .glyph, .example p") || head.querySelector(".big .own"),
  })[name]?.();
// He isn't in the window but floats beside it, on a layer that clicks go through.
const layer = window.open("about:blank", "float");
for (const name of ["../tokens.css", "marvis/marvis.css"]) layer.document.head.append(Object.assign(layer.document.createElement("link"), { rel: "stylesheet", href: new URL(name, location.href).href }));
const marvis = new Marvis(layer, sheet, { where, waits: (how) => act("waits", { how }), poked: () => bubble.talking || act("poked"), reach: (him) => popBridge.reach(him), carry: (state) => popBridge.drag(state) });
popBridge.float((at) => marvis.moved(at));
popBridge.near((point) => marvis.noticed(point));
// He stays level with what it's about.
marvis.focus = () => {
  const target = where(marvis.aims || (marvis.home === "watch" ? "ink" : "word"));
  if (!target) return;
  const { top, height } = target.getBoundingClientRect();
  return marvis.at.top + top + Math.min(height / 2, 120);
};
const bubble = new Bubble(marvis, {
  ruby: (text) => ruby(text),
  over: () => goOn(),
  // What he points at answers with a small bounce.
  points: (name) => {
    const target = where(name);
    if (!target || popped.still.matches || name === "ink") return;
    target.animate([{ transform: "none" }, { transform: "scale(1.07)", offset: 0.35 }, { transform: "none" }], { duration: 520, delay: 160, easing: "ease-in-out" });
  },
});
const talks = document.getElementById("talks");
talks.onclick = () => {
  act("talks", { on: !(now.talks ?? true) });
  speaks(!(now.talks ?? true));
};
function speaks(on) {
  now.talks = on;
  talks.replaceChildren(draw(on ? "sound" : "silent"));
  talks.title = on ? "He speaks. Click for only his bubble" : "He’s quiet. Click to hear him";
  talks.setAttribute("aria-label", "Marvis speaks");
  talks.setAttribute("aria-pressed", String(on));
}
// The next question waits until he has finished, but not longer than that.
let after;
function goOn() {
  if (!after || bubble.talking) return;
  clearTimeout(timer);
  timer = setTimeout(() => after && act("next"), Math.max(320, after - performance.now()));
}

// ---- Small parts
// Words in the language they learn. The right letters depend on the language:
// 直 isn't written the same in Chinese and in Japanese.
const own = (name, text, props) => h(name + ".own", { lang: now.lang, dir: now.leftward ? "rtl" : "auto", ...props }, ...ruby(text));
// 漢字[かんじ] with its reading above it.
function ruby(text = "") {
  const out = [];
  let from = 0;
  for (const found of text.matchAll(/([\p{Script=Han}々]+)\[([^\]]*)\]/gu)) {
    out.push(text.slice(from, found.index), h("ruby", null, found[1], h("rt", null, found[2])));
    from = found.index + found[0].length;
  }
  return [...out, text.slice(from)].filter(Boolean);
}
const close_ = (text) => (["ja", "zh"].includes(now.lang) ? text.replace(/ /g, "") : text);
const speaker = (text) => now.sound && round("", "Say it", "sound", () => act("say", { text }));
const label = (text) => h("p.what", null, text);
const size = (text) => (text.length > 26 ? "long" : text.length > 9 ? "mid" : text.length > 3 ? "some" : "few");
const show = (...nodes) => list.replaceChildren(h("div.view", null, ...nodes));
const beside = (...nodes) => head.replaceChildren(...nodes.flat().filter(Boolean));
const buttons = (...nodes) => {
  foot.replaceChildren(...nodes.filter(Boolean));
  foot.hidden = !foot.children.length;
};
const on = (text) => btn("pri", text, () => act("next"));
// Something new or changed moves in softly.
function enter(node) {
  if (!popped.still.matches) node.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
}

// ---- Starting
function welcome({ own: name, stages, plan }) {
  title.textContent = now.title;
  beside(h("p.hello.own", { lang: now.lang }, name));
  show(
    h(
      "div.picks",
      null,
      h("button.pick", { onclick: () => act("zero") }, h("b", null, "From zero"), h("small", null, plan.steps[0]?.title || "")),
      h("button.pick", { onclick: () => act("test") }, h("b", null, "Find my level"), h("small", null, "A dozen questions")),
    ),
    h("p.what", null, "Or start at"),
    h("div.opts", null, ...stages.map((stage, i) => h("button.opt", { onclick: () => act("stage", { stage: i }) }, stage))),
  );
  buttons();
}
function languages({ all }) {
  const find = h("input.type", { type: "text", placeholder: "Search", "aria-label": "Search a language", spellcheck: "false" });
  const rows = all.map((one) => h("button.tongue" + (one.mine ? ".mine" : ""), { onclick: () => act("language", { code: one.code }), "data-find": (one.name + " " + one.own).toLowerCase() }, h("b", null, one.name), h("small", { lang: one.code }, one.own)));
  const box = h("div.tongues", null, ...rows);
  find.oninput = () => {
    for (const row of rows) row.hidden = !row.dataset.find.includes(find.value.trim().toLowerCase());
    fit();
  };
  beside();
  show(find, box);
  buttons();
}

// ---- Writing
function square(question, options = {}) {
  ink = new Ink(options);
  ink.canvas.lang = question.lang || now.lang;
  ink.canvas.classList.add("own");
  requestAnimationFrame(() => ink?.draw());
  return h("div.square", null, ink.canvas);
}
// The letter itself, in light grey, where nobody knows its strokes.
function ghost(text) {
  const pen = ink.pen;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  const font = getComputedStyle(ink.canvas).fontFamily;
  ink.glyph = { text, ...fitted(pen, text, font, 255, 0.74) };
}
const fontOf = () => getComputedStyle(ink.canvas).fontFamily;
const shapeOf = (sign) => [...new Set([sign, ["cyrillic", "greek"].includes(now.script) ? sign.toUpperCase() : sign])].map((text) => skeleton(text, fontOf()));
// Traces it stroke by stroke. Each one that fits becomes the right one.
function trace({ sign, strokes }, done) {
  let at = 0,
    missed = 0;
  const box = square(now, {
    stroke: (points) => {
      if (!strokes) return true;
      if (at >= strokes.length) return false;
      const { ok, what } = Strokes.next(points, strokes, at);
      if (ok) {
        ink.strokes.push(strokes[at++]);
        missed = 0;
        marvis.sees();
        if (at === strokes.length) done(), act("traced", { how: "done" });
        else hint();
      } else {
        missed++;
        ink.canvas.classList.remove("no");
        void ink.canvas.offsetWidth;
        ink.canvas.classList.add("no");
        act("traced", { how: what, missed });
        hint(true);
      }
      return false;
    },
    drawn: (all) => !strokes && all.length && done(),
  });
  // The next stroke, drawn once more.
  const hint = (soon) => {
    clearTimeout(timer);
    timer = setTimeout(() => ink?.now || ink?.play(strokes.slice(0, at + 1), { from: at, keep: false, pace: missed ? 0.8 : 1 }), soon ? 120 : 260);
  };
  const first = async () => {
    if (!ink) return;
    if (!strokes) return ghost(sign), ink.draw();
    ink.guide = strokes;
    ink.strokes = [];
    at = 0;
    const mine = ink;
    if (await mine.play(strokes, { keep: false, pace: 1.15 })) hint();
  };
  requestAnimationFrame(first);
  return { box, again: first };
}
function learnSign(question) {
  const [one] = question.signs;
  const go = btn("pri", "Continue", () => act("answer", { learned: true }));
  const { box, again } = trace(one, () => go.focus());
  const facts = h("div.facts");
  const beginner = !!question.sound && !question.meaning;
  beside(h("div.lead", null, own("span.glyph", question.lower ? `${question.lower} ${question.big}` : question.big), h("div", null, h("b", null, beginner ? question.sound : question.meaning), h("small", null, question.name || (beginner ? "" : question.sound || ""))), speaker(question.say) || ""));
  facts.append(
    ...[question.on && h("p.read", null, h("i", null, "On"), own("span", question.on)), question.kun && h("p.read", null, h("i", null, "Kun"), own("span", question.kun))].filter(Boolean),
  );
  if (question.like) facts.append(h("p.like", null, question.like));
  if (question.parts) facts.append(own("p.like", question.parts.replace(/、/g, "  ·  ")));
  show(facts.children.length ? facts : "", box, question.used?.length ? h("div.used", null, ...question.used.map(({ word, reading, meaning }) => h("p", null, own("b", word), own("span", reading || ""), h("small", null, meaning)))) : "");
  buttons(btn("sec", "I know it", () => act("answer", { knew: true })), one.strokes ? btn("sec", "Show again", again) : "", go);
}
function learn(question) {
  ink = undefined;
  if (question.signs) return learnSign(question);
  beside(h("div.big." + size(question.big), null, own("span", question.big), speaker(question.say) || ""), question.strand === "words" && question.reading ? own("p.sound", question.reading) : "");
  if (question.strand === "words")
    show(
      h("p.means", null, question.meaning, question.note ? h("small", null, /^\p{Script=Han}/u.test(question.note) ? own("span", question.note) : question.note) : ""),
      question.example ? h("div.example", null, own("p", close_(question.example.sentence)), h("small", null, question.example.translation)) : "",
    );
  else
    show(
      h("p.means", null, question.meaning),
      h("p.built", null, question.built),
      h("div.example", null, filled(question.example.sentence), h("small", null, question.example.translation)),
    );
  buttons(btn("sec", "I know it", () => act("answer", { knew: true })), btn("pri", "Continue", () => act("answer", { learned: true })));
}
// A sentence with the part that matters in colour.
function filled(sentence, answer) {
  const [before, mid, after] = sentence.split(/[{}]/);
  const node = own("p", "");
  node.append(...ruby(close_(before || "")), h("mark", null, ...ruby(close_(answer ?? mid ?? ""))), ...ruby(close_(after || "")));
  return node;
}

// ---- Asking
function ask(question) {
  ink = undefined;
  const top = [];
  const below = [];
  if (question.listen) top.push(h("button.hear", { "aria-label": "Play it again", onclick: () => act("say", { text: question.listen }) }, draw("sound")));
  if (question.sentence) {
    const node = own("p.hole", "");
    node.append(...ruby(question.sentence.before), h("i.blank"), ...ruby(question.sentence.after));
    below.push(node);
  }
  if (question.big) top.push(question.ours ? h("div.big." + size(question.big), null, own("span", question.big)) : h("p.asks." + size(question.big), null, question.big));
  if (question.small) (question.sentence ? below : top).push(question.ours || question.sentence ? h("p.under", null, question.small) : own("p.under", question.small));
  const body = question.choices ? choosing(question) : question.draw ? writing(question) : question.tiles ? laying(question) : typing(question);
  beside(label(question.label), ...top);
  show(...below, ...[body].flat());
}
const gaveUp = () => btn("sec", now.test ? "I don’t know" : "Show me", () => act("answer", { gaveUp: true }));
function choosing({ choices, oursBelow }) {
  const short = choices.every((text) => text.replace(/\[[^\]]*\]/g, "").length < (oursBelow ? 7 : 13));
  buttons(gaveUp());
  return h(
    "div.choices" + (short ? ".two-wide" : ""),
    null,
    ...choices.map((text, i) => h("button.choice", { onclick: () => act("answer", { choice: i }), "data-i": i }, h("i", null, String(i + 1)), oursBelow ? own("span", text) : h("span", null, text))),
  );
}
function typing({ type }) {
  const field = h("input.type.own", { type: "text", lang: now.lang, dir: now.leftward ? "rtl" : "auto", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "Your answer", placeholder: type === "kana" ? "Type it, such as “taberu”" : "" });
  if (type === "kana")
    field.oninput = (event) => {
      if (event.isComposing || !/[a-z]/i.test(field.value)) return;
      field.value = Kana.kana(field.value, false);
    };
  const send = () => act("answer", { text: field.value });
  field.onkeydown = (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    send();
  };
  buttons(gaveUp(), btn("pri", "Check", send));
  setTimeout(() => field.focus(), 30);
  return field;
}
function laying({ tiles, joined }) {
  const line = h("div.line", { dir: now.leftward ? "rtl" : "ltr", "aria-label": "Your answer" });
  const pool = h("div.tiles", { dir: now.leftward ? "rtl" : "ltr" });
  const go = btn("pri", "Check", () => act("answer", { tiles: [...line.children].map((node) => node.dataset.text) }));
  const move = (node) => {
    if (node.parentNode === pool) line.append(node);
    else {
      const next = [...pool.children].find((other) => Number(other.dataset.i) > Number(node.dataset.i));
      pool.insertBefore(node, next || null);
    }
    go.disabled = !line.children.length;
    fit();
  };
  tiles.forEach((text, i) => {
    const node = own("button.tile" + (joined ? "" : ".apart"), text, { type: "button", "data-text": text, "data-i": i });
    node.onclick = () => move(node);
    pool.append(node);
  });
  go.disabled = true;
  buttons(gaveUp(), go);
  return [line, pool];
}
// One square, and a word of several characters fills it one after the other.
function writing({ draw: signs, rivals }) {
  let at = 0;
  const all = signs.map(() => []);
  const shapes = signs.map(() => false);
  const slots = signs.length > 1 && h("div.slots", null, ...signs.map(() => h("span")));
  const check = btn("pri", "Check", () => done());
  const undo = btn("sec", "Undo", () => ink?.undo());
  const box = square(now, {
    drawn: (strokes) => {
      check.disabled = undo.disabled = !strokes.length;
      clearTimeout(timer);
      // All strokes are there, so nobody has to press anything.
      if (signs[at].strokes && strokes.length === signs[at].strokes.length) timer = setTimeout(done, 650);
    },
  });
  check.disabled = undo.disabled = true;
  const mark = () => {
    if (slots) [...slots.children].forEach((node, i) => node.classList.toggle("now", i === at));
    check.textContent = at < signs.length - 1 ? "Next" : "Check";
  };
  const done = () => {
    clearTimeout(timer);
    if (!ink || ink.now || !ink.strokes.length) return;
    const { sign, strokes } = signs[at];
    all[at] = ink.strokes;
    if (!strokes) {
      const { right } = Glyphs.judge(ink.strokes, shapeOf(sign), (rivals || []).filter((x) => x !== sign).map((x) => ({ sign: x, forms: shapeOf(x) })));
      shapes[at] = right;
    }
    if (at < signs.length - 1) {
      const small = ink.canvas.cloneNode();
      small.removeAttribute("style");
      small.width = small.height = 88;
      small.getContext("2d").drawImage(ink.canvas, 0, 0, 88, 88);
      slots.children[at].replaceChildren(small);
      at++;
      ink.clear();
      check.disabled = undo.disabled = true;
      return mark();
    }
    act("answer", { draw: all.map((one) => one.map((points) => points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]))), shapes });
  };
  // A second try begins with the first character again.
  writing.again = () => {
    at = 0;
    shapes.fill(false);
    slots && [...slots.children].forEach((node) => node.replaceChildren());
    ink.fresh = true;
    check.disabled = true;
    mark();
  };
  writing.at = () => at;
  buttons(gaveUp(), undo, check);
  mark();
  return slots ? [slots, box] : box;
}

// ---- After an answer
const say = (text, kind) => {
  let node = list.querySelector(".told");
  if (!node) list.firstChild.append((node = h("p.told", { role: "status" })));
  node.className = "told " + kind;
  node.textContent = text;
  return node;
};
function again({ hint, drawn }) {
  say(hint, "almost");
  if (ink) {
    const first = drawn?.findIndex((one) => !one.right) ?? 0;
    // What was wrong, in red, until they write again.
    const notes = drawn?.[first]?.notes || [];
    if (drawn?.length === 1) ink.marks = notes.filter((note) => note.drawn !== undefined && note.what !== "order").map((note) => note.drawn);
    writing.again?.();
    ink.canvas.classList.remove("no");
    void ink.canvas.offsetWidth;
    ink.canvas.classList.add("no");
    ink.draw();
  }
  const field = list.querySelector("input.type");
  field?.select();
  fit();
}
function verdict(answer) {
  clearTimeout(timer);
  after = undefined;
  const { right, facts, note, signs } = answer;
  for (const node of list.querySelectorAll(".choice")) {
    const i = Number(node.dataset.i);
    node.disabled = true;
    node.classList.toggle("right", i === answer.rightChoice);
    node.classList.toggle("wrong", i === answer.choice && !right);
  }
  for (const node of list.querySelectorAll(".tile, input.type")) node.disabled = true;
  const blank = list.querySelector(".blank");
  if (blank) blank.replaceWith(h("mark", null, ...ruby(close_(answer.answer))));
  const told = say(right ? note || "Right." : note || (answer.gaveUp ? "Like this." : "Not quite."), right ? "right" : "wrong");
  // The square keeps what they wrote, and the right strokes go over it.
  if (ink && signs) {
    ink.locked = true;
    const shown = signs.length > 1 ? signs.at(-1) : signs[0];
    if (shown.strokes) {
      if (right) {
        ink.faint = true;
        ink.play(shown.strokes, { pace: 2.4, color: "--color-ok" });
      } else teachAgain(signs);
    } else {
      ink.faint = !right;
      ghost(shown.sign);
      ink.draw();
    }
  }
  const more = h("div.after");
  const big = head.querySelector(".big .own");
  if (facts) {
    const word = now.strand === "words" || now.strand === "signs";
    if (word && (!big || facts.reading || facts.sound || facts.kun)) more.append(h("div.lead", null, own("span.glyph" + (facts.big.length > 4 ? ".wide" : ""), facts.big), h("div", null, h("b", null, facts.meaning || facts.sound), own("small", facts.meaning ? facts.reading || facts.sound || [facts.kun, facts.on].filter(Boolean).join("  ") : facts.name || "")), speaker(facts.say) || ""));
    if (now.strand === "grammar") {
      if (now.tiles) more.append(h("div.example", null, filled(facts.example.sentence)));
      more.append(h("div.lead.top", null, h("p.built", null, h("b.own", { lang: now.lang }, facts.big), "  ", facts.built), speaker(facts.say) || ""));
    } else if (!right && facts.example) more.append(h("div.example", null, own("p", close_(facts.example.sentence)), h("small", null, facts.example.translation)));
    if (!right && (facts.like || facts.parts)) more.append(own("p.like", (facts.like || facts.parts).replace(/、/g, "  ·  ")));
  }
  if (more.children.length) {
    told.after(more);
    enter(more);
  }
  const go = on(answer.last ? "Finish" : "Continue");
  buttons(go);
  go.focus({ preventScroll: true });
  // What was right and needs no reading goes on by itself.
  if (right && !note && now.strand !== "grammar") after = performance.now() + (now.draw ? 1700 : 1000);
  list.scrollTop = list.scrollHeight;
}
// Missed it: the right way is shown, one character after the other.
async function teachAgain(signs) {
  const mine = ink;
  for (const { strokes } of signs) {
    if (mine !== ink || !strokes) return;
    mine.clear();
    mine.guide = strokes;
    if (!(await mine.play(strokes, { pace: 1.2 }))) return;
    if (signs.length > 1) await new Promise((resolve) => setTimeout(resolve, 380));
  }
}
function tested({ right, rightChoice, choice }) {
  for (const node of list.querySelectorAll(".choice")) {
    const i = Number(node.dataset.i);
    node.disabled = true;
    node.classList.toggle("right", right && i === rightChoice);
    node.classList.toggle("picked", !right && i === choice);
  }
  for (const node of foot.children) node.disabled = true;
}

// ---- How it went
const levels = (all) => h("div.levels", null, ...all.map(({ name, part }) => h("div", { title: `${name}: ${Math.round(part * 100)} %` }, h("span.bar", null, h("i", { style: `height:${Math.max(part ? 6 : 0, part * 100).toFixed(0)}%` })), h("small", null, name.replace(/^(?:TOPIK|HSK) /, "")))));
const kinds = () => {
  const all = { ja: [["signs", "Kanji and kana"], ["words", "Words"], ["grammar", "Grammar"], ["draw", "Writing"]], zh: [["signs", "Characters"], ["words", "Words"], ["grammar", "Grammar"], ["draw", "Writing"]], ko: [["letters", "Hangul"], ["words", "Words"], ["grammar", "Grammar"], ["draw", "Writing"]] }[now.lang] || [["words", "Words"], ["grammar", "Grammar"], ...(now.script === "latin" ? [] : [["letters", "Letters"]])];
  return h("div.opts", null, h("button.opt" + (now.focus ? "" : ".now"), { onclick: () => act("more", {}) }, "Everything"), ...all.map(([focus, name]) => h("button.opt" + (now.focus === focus ? ".now" : ""), { onclick: () => act("more", { focus }) }, name)));
};
function done({ asked, right, fresh, soon, streak, levels: all, tip }) {
  beside(
    asked ? h("p.score", null, h("b", null, String(right)), ` of ${asked} right`) : h("p.score", null, "Nothing is due"),
    h("p.under", null, [fresh && `${fresh} new`, soon ? `${soon} to review by tomorrow` : "", streak > 1 && `${streak} days in a row`].filter(Boolean).join("  ·  ")),
  );
  show(
    levels(all),
    tip ? h("p.hint", null, tip) : "",
    label("Go on with"),
    kinds(),
  );
  buttons(btn("sec", "How you learn", () => act("plan")), btn("pri", "Go on", () => act("next")));
}
function placed({ stage, first }) {
  beside(label(first ? "You start with" : "Your level"), h("p.score", null, h("b", null, stage)));
  show(h("p.under", null, first ? "The letters first, then words and grammar." : "What is easier counts as known. Now and then it’s asked, to be sure."));
  buttons(btn("sec", "Change", () => act("welcome")), btn("pri", "Start", () => act("more", {})));
}
function planned({ plan, busy }) {
  beside(h("p.asks.mid", null, "How you learn"), h("p.under", null, busy ? "Looking it up…" : plan.sources.length ? "From the web" : ""));
  show(
    h("ol.steps", null, ...plan.steps.map(({ title, why }) => h("li", null, h("b", null, title), h("small", null, why)))),
    plan.sources.length ? h("p.sources", null, ...plan.sources.map(({ title }, i) => h("button", { onclick: () => act("source", { i }) }, title))) : "",
  );
  buttons(btn("sec", "Languages", () => act("languages")), btn("sec", "Look again", () => act("research"), { disabled: busy }), btn("pri", "Back", () => act("back")));
}

// ---- Windows' own voices, for languages Marvis's doesn't speak.
const voices = () => act("voices", { all: [...new Set((window.speechSynthesis?.getVoices() || []).filter(({ localService }) => localService).map(({ lang }) => lang.slice(0, 2)))] });
window.speechSynthesis?.addEventListener("voiceschanged", voices);
voices();
function spokenHere({ text, lang, slow }) {
  const voice = speechSynthesis.getVoices().find((one) => one.localService && one.lang.startsWith(lang));
  if (!voice) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { voice, lang: voice.lang, rate: slow ? 0.6 : 0.9 }));
}

const views = { welcome, languages, learn, ask, done, placed, plan: planned };
popBridge.show((data) => {
  if (data.most) popped.most = data.most;
  if (data.view === "aloud") return spokenHere(data);
  if (data.view === "tell") return bubble.tell(data);
  if (data.view === "said") return bubble.voice(data);
  if (data.view === "over") return bubble.finished(data);
  if (data.view === "does") return marvis.does(data);
  if (data.part !== undefined) {
    way.hidden = false;
    way.firstElementChild.style.width = `${(data.part * 100).toFixed(1)}%`;
  }
  if (data.view === "again") again(data);
  else if (data.view === "verdict") verdict(data);
  else if (data.view === "tested") tested(data);
  else {
    clearTimeout(timer);
    after = undefined;
    now = data;
    speaks(data.talks !== false);
    marvis.busy();
    bubble.clear();
    writing.again = undefined;
    ink?.still();
    ink = undefined;
    title.textContent = data.title;
    if (["done", "welcome", "languages", "plan", "placed"].includes(data.view)) way.hidden = true;
    views[data.view]?.(data);
    list.scrollTop = 0;
    enter(list.firstChild);
    if (head.firstChild) enter(head);
  }
  fit();
});
popBridge.type(() => list.querySelector("input")?.focus());
document.onkeydown = (event) => {
  if (event.key === "Escape") return popBridge.close();
  if (event.target.closest("input")) return;
  const choice = /^[1-4]$/.test(event.key) && list.querySelectorAll(".choice")[event.key - 1];
  if (choice && !choice.disabled) return choice.click();
  if (event.key === "Backspace" && ink?.strokes.length && !ink.locked) return ink.undo();
  if (event.key === " " && now.say && !event.target.closest("button")) return event.preventDefault(), act("say", { text: now.say });
  if (event.key === "Enter" && !event.target.closest("button")) foot.querySelector(".pri:not(:disabled)")?.click();
};
