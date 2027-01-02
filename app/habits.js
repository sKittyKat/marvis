const fs = require("node:fs");
const { secret } = require("./brain");
const { packed } = require("./practice");
const { afterWake } = require("./wake");

// What Marvis learns from working in apps, in one small packed file on this
// computer: which steps did what was asked, by the names of the controls, and
// what it found out about an app. Asked for the same again, it does those steps
// itself, at once. Whatever depends on what is on the screen, or could cost,
// send or delete something, always goes to Claude, with these as notes.
const most = { ways: 400, steps: 20, script: 4000, lessons: 30, lesson: 200, size: 600000 };

const line = (text, length) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length).trim();
const plain = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const safe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const before = /^(?:(?:hey|hi|ok|okay|so|now|please|and|then|just|can you|could you|would you|will you|can we|i want you to|i need you to|i want to|i’d like you to|i'd like you to|go ahead and|let’s|let's)[ ,]+)+/i;
const after = /(?:[ ,]+(?:please|for me|now|right now|thanks|thank you|quickly|real quick))+$/i;
// The request itself, without what only makes it polite.
function wish(text) {
  let said = line(afterWake(String(text ?? "")) || text, 400).replace(/[.!?…]+$/, "");
  for (let i = 0; i < 3; i++) said = said.replace(before, "").replace(after, "").trim();
  return said;
}
// It wants to know something, so the answer can be another one each time.
const asksFor = /^(?:what|who|where|when|why|how|which|whose|is|are|was|were|am|do|does|did|has|have|should|shall|may|any|tell|read|summari[sz]e|explain|describe|check|find|look|search|list|compare|count|show me|see|watch|think|help|suggest|recommend|give)\b/i;
// What these mean changes from one time to the next, or needs a thought of its own.
const moves = /\b(?:again|another|more|less|next|previous|others?|last|latest|newest|oldest|recent|today|tonight|tomorrow|yesterday|current|currently|rest|continue|same|undo|redo|random|different|better|best|nicer|nice|good|cool|creative|fix|improve|clean|rewrite|translate|reply|respond|answer|write|draft|compose|edit|choose|pick|decide|yourself|remaining|until|unless|if)\b/i;
// Asked in such words it could reach somebody else, cost something or be gone,
// whatever the buttons on the way are called.
const weighs = /\b(?:send|resend|reply|respond|invite|publish|upload|tweet|submit|accept|agree|approve|delete|erase|uninstall|wipe|discard|buy|purchase|pay|donate|refund|subscribe|unsubscribe|check ?out)\b|(?:^|\b(?:and|then|to|also)|,)\s*(?:forward|e-?mail|text|message|dm|call|share|post|sign|format|order|transfer|book)\b/i;
const steady = (said) => !weighs.test(said) && !asksFor.test(said) && !moves.test(said) && plain(said).split(" ").filter((word) => word.length > 1 && !/^(?:the|this|that|it|in|on|to|do|go|yes|no|ok|a|an|and|of|my|me|with|as|for)$/.test(word)).length >= 2;
// Its own words when something went wrong, not every “didn’t” in a sentence.
const failed = /\b(?:I|we|it|that|this|there)(?:[’']m| am| was| is| were)? ?(?:couldn[’']?t|can[’']?t|cannot|could not|didn[’']?t (?:work|find|save|open|manage|get|go|let)|won[’']?t|wouldn[’']?t|wasn[’']?t able|not able|unable|failed)\b|\b(?:sorry|unfortunately|not possible|not found|no such|nothing (?:happened|changed|there)|isn[’']?t (?:there|possible|open|working)|went wrong|gave an error|didn[’']?t work|stopped)\b|\?\s*$/i;

const quiet = /whatsapp|telegram|signal|slack|discord|teams|messenger|wechat|^line$|kakao|viber|skype|zoom|outlook|thunderbird|1password|bitwarden|keepass|lastpass|dashlane|proton ?pass|bank|paypal/i;
const hidden = /\b(?:inprivate|incognito|private browsing)\b/i;
// Things of theirs, not parts of the app. They can be gone or others next time.
const theirs = new Set(["item", "row", "link", "option"]);
const browser = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc|zen)$/i;
const does = new Set(["press", "type", "choose", "keys", "window", "open", "volume", "script", "wait"]);

// As they say it now, in the capitals it was typed with before.
function cased(value, typed, said) {
  if (typed === said) return value;
  if (typed === typed.toUpperCase() && /\p{L}/u.test(typed)) return value.toUpperCase();
  const each = (text) => text.replace(/(^|\s)(\p{L})/gu, (all, gap, letter) => gap + letter.toUpperCase());
  if (typed === each(said) && /\s/.test(said)) return each(value);
  return typed[0] !== said[0] ? value[0].toUpperCase() + value.slice(1) : value;
}

class Habits {
  constructor(file, { on = () => true, now = Date.now } = {}) {
    Object.assign(this, { file, on, now });
  }
  get kept() {
    if (!this.all) {
      const kept = packed.read(this.file);
      this.all = { ways: [], apps: {}, ...(kept && typeof kept === "object" ? kept : {}) };
    }
    return this.all;
  }
  save() {
    const { kept } = this;
    if (kept.ways.length > most.ways) kept.ways = kept.ways.sort((a, b) => b.at - a.at).slice(0, most.ways);
    while (kept.ways.length > 20 && JSON.stringify(kept).length > most.size) kept.ways = kept.ways.sort((a, b) => b.at - a.at).slice(0, Math.floor(kept.ways.length * 0.8));
    packed.write(this.file, kept);
  }
  clear() {
    this.all = undefined;
    this.last = undefined;
    fs.rmSync(this.file, { force: true });
  }

  // ---- After a request

  // The steps that did it, or nothing if they can't be told apart from chance.
  keep({ asked, said, log, seconds }) {
    this.last = undefined;
    if (!this.on() || !log) return;
    const exe = plain(log.start?.exe);
    this.failures(log);
    const text = wish(asked);
    // The last thing that happened was that something didn’t work.
    if (log.fails?.some((one) => one.at === log.steps.length)) return;
    if (!log.steps.length || log.partial || log.steps.length > most.steps || !text || text.length > 300 || failed.test(said || "") || asksFor.test(text)) return;
    if (secret(text) || secret(said || "") || JSON.stringify(log.steps).length > most.script * 2) return;
    if ([log.start, ...log.steps.map((step) => step.window)].some((w) => w && (quiet.test(w.exe || "") || quiet.test(w.app || "") || hidden.test(w.title || "")))) return;
    const slots = [];
    let never = log.vague || !steady(text);
    let twice = false;
    let looked = false;
    const steps = [];
    for (const one of log.steps) {
      if (["read", "text", "files", "show", "look", "see", "scroll"].includes(one.do)) {
        if (one.do !== "scroll") looked = true;
        continue;
      }
      // It had to look first, so what it did can come from what it saw.
      if (looked) twice = true;
      if (!does.has(one.do) || (["press", "choose", "type"].includes(one.do) && !one.name)) return;
      const step = { ...one };
      if (one.kind || one.asked || one.unsure) never = true;
      delete step.asked;
      delete step.unsure;
      delete step.kind;
      if (one.do === "script") twice = true;
      if (one.do === "type" || one.do === "choose") {
        const slot = this.slot(text, one.text, slots);
        if (slot !== undefined) step.slot = slot;
        else if (one.do === "type") {
          // Words of its own, such as a letter it wrote, are theirs alone.
          never = true;
          step.text = "…";
        } else twice = true;
      }
      if (theirs.has(one.role) || (one.role === "tab" && browser.test(one.window?.exe || ""))) {
        const slot = this.slot(text, one.name, slots);
        if (slot !== undefined) step.named = slot;
        else if (/\.\w{2,5}$|\d{2,}/.test(one.name) || browser.test(one.window?.exe || "")) never = true;
        else twice = true;
      }
      if (one.do === "open" && !plain(text).includes(plain(one.text))) twice = true;
      if (secret(String(step.text || ""))) return;
      steps.push(step);
    }
    if (!steps.length) return;
    const way = {
      asked: slots.length ? this.pattern(text, slots) : text,
      ...(slots.length && { values: slots.map(({ typed, said }) => [typed, said]) }),
      from: exe,
      steps,
      said: line(said, 120),
      seconds: Math.round((seconds || 0) * 10) / 10,
      at: this.now(),
      same: 1,
      runs: 0,
      ...(never && { never }),
      ...(twice && { twice }),
    };
    const old = this.kept.ways.findIndex((one) => one.from === way.from && plain(one.asked) === plain(way.asked));
    if (old >= 0) {
      const one = this.kept.ways[old];
      if (this.print(one) === this.print(way)) way.same = one.same + 1;
      this.kept.ways.splice(old, 1);
    }
    this.kept.ways.push(way);
    this.last = way;
    this.save();
    return way;
  }
  // The same steps, whatever was filled in.
  print(way) {
    return JSON.stringify(way.steps.map(({ do: act, name, role, how, text, keys, times, app, slot, named, window, level, by, mute, media, submit }) => [act, named === undefined && plain(name), role, how, slot === undefined && String(text ?? "").replace(/\s+/g, " "), keys, times, app, slot, named, window?.main, window?.exe, level, by, mute, media, submit]));
  }
  // Where their own words stand in the request, so other words can go there.
  slot(text, typed, slots) {
    const value = line(typed, 200);
    if (!value || value.length > 120) return;
    const known = slots.findIndex((one) => one.typed === value);
    if (known >= 0) return known;
    const at = [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${safe(value)}(?![\\p{L}\\p{N}])`, "giu"))];
    if (at.length !== 1 || slots.some((one) => at[0].index < one.end && at[0].index + value.length > one.at)) return;
    return slots.push({ typed: value, said: at[0][0], at: at[0].index, end: at[0].index + value.length }) - 1;
  }
  pattern(text, slots) {
    let out = "";
    let from = 0;
    for (const [i, one] of [...slots.entries()].sort((a, b) => a[1].at - b[1].at)) {
      out += text.slice(from, one.at) + `{${i}}`;
      from = one.end;
    }
    return out + text.slice(from);
  }
  // A control that wasn't there, or a script that broke: not that way again.
  failures(log) {
    const exe = plain(log.start?.exe);
    if (!exe || !log.fails?.length || quiet.test(exe)) return;
    const app = (this.kept.apps[exe] ??= { lessons: [] });
    for (const { step, error } of log.fails.slice(0, 4)) {
      if (!["press", "choose", "type", "keys", "script"].includes(step?.do) || /cancel|stopped|closed already|waits for a pop-up/i.test(error)) continue;
      const what = step.do === "script" ? `a script (${line(step.text, 60)})` : step.do === "keys" ? step.keys : `“${line(step.name || "", 40)}”`;
      if (what === "“”" || secret(what) || secret(error)) continue;
      this.lesson(app, `${step.do} ${what} didn’t work: ${line(error, 100)}`, true);
    }
  }
  lesson(app, text, went) {
    const known = app.lessons.find((one) => plain(one.text) === plain(text));
    if (known) known.at = this.now();
    else app.lessons.push({ text, at: this.now(), ...(went && { went }) });
    if (app.lessons.length <= most.lessons) return;
    // What went wrong once matters less than what it found out.
    app.lessons.sort((a, b) => !!a.went - !!b.went || b.at - a.at).splice(most.lessons);
  }
  // What Claude found out about an app while it worked there.
  learn(exe, notes) {
    const key = plain(exe);
    if (!key || !this.on() || quiet.test(key)) return 0;
    const app = (this.kept.apps[key] ??= { lessons: [] });
    let count = 0;
    for (const one of [].concat(notes || []).slice(0, 6)) {
      const text = line(one, most.lesson);
      if (text.length < 6 || secret(text)) continue;
      this.lesson(app, text);
      count++;
    }
    if (count) this.save();
    return count;
  }

  // ---- Before a request

  // The way it knows for these words, from this app, that needs no second thought.
  ready(text, exe) {
    if (!this.on()) return;
    const said = wish(text);
    if (!said || !steady(said) || secret(said)) return;
    for (const one of [...this.kept.ways].sort((a, b) => !!a.values - !!b.values || b.at - a.at)) {
      if (one.never || (one.twice && one.same < 2) || one.failed >= 2 || (one.from !== plain(exe) && one.steps[0].do !== "open")) continue;
      const values = this.fits(one, said);
      if (values) return { way: one, steps: this.filled(one, values) };
    }
  }
  fits(way, said) {
    if (!way.values) return plain(way.asked) === plain(said) ? [] : undefined;
    const pattern = way.asked
      .split(/(\{\d+\})/)
      .map((part) => (/^\{\d+\}$/.test(part) ? "(.+?)" : safe(part).replace(/\s+/g, "[\\s,]+")))
      .join("");
    const hit = said.match(new RegExp(`^${pattern}$`, "i"));
    if (!hit) return;
    const order = [...way.asked.matchAll(/\{(\d+)\}/g)].map((one) => +one[1]);
    const values = [];
    order.forEach((slot, i) => (values[slot] = hit[i + 1].replace(/^["“]|["”]$/g, "").trim()));
    // “Set it to 50” is another thing than “set it to the left”.
    if (values.some((value, i) => !value || value.length > 120 || /^[\d.,%]+$/.test(value) !== /^[\d.,%]+$/.test(way.values[i][1]))) return;
    return values;
  }
  filled(way, values) {
    const put = (slot) => cased(values[slot], way.values[slot][0], way.values[slot][1]);
    return way.steps.map((step) => ({ ...step, ...(step.slot !== undefined && { text: put(step.slot) }), ...(step.named !== undefined && { name: put(step.named) }) }));
  }
  // How it went without Claude.
  did(way, seconds) {
    if (seconds === undefined) way.failed = (way.failed || 0) + 1;
    else {
      way.runs++;
      way.failed = 0;
      way.at = this.now();
      way.fast = Math.min(way.fast ?? Infinity, Math.round(seconds * 10) / 10);
      this.last = way;
    }
    this.save();
  }
  // “No, not that one” right after it means that this isn't the way.
  corrected(text, since = 60000) {
    const { last } = this;
    if (!last || this.now() - last.at > since || !/^(?:no\b|nope|wrong|undo|not (?:that|this|like)|that[’']?s (?:not|wrong)|i (?:said|meant|didn[’']?t)|stop doing|don[’']?t)/i.test(wish(text))) return false;
    this.kept.ways = this.kept.ways.filter((one) => one !== last);
    this.last = undefined;
    this.save();
    return true;
  }

  // ---- What Claude gets to read

  about(text, exe) {
    if (!this.on()) return "";
    const key = plain(exe);
    const said = wish(text);
    const words = new Set(plain(said).split(" ").filter((word) => word.length > 2));
    const parts = [];
    const fit = this.kept.ways
      .map((way) => {
        const own = plain(way.asked).split(" ").filter((word) => word.length > 2);
        const both = own.filter((word) => words.has(word)).length;
        return { way, score: both / Math.max(3, own.length, words.size) + (way.from === key ? 0.15 : 0), both };
      })
      .filter(({ way, score, both }) => both >= 2 && score >= 0.45 && (way.from === key || way.steps[0].do === "open"))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
    let room = 5000;
    const lines = [];
    for (const { way } of fit) {
      const steps = JSON.stringify(way.steps.map((step) => this.told(step, way)));
      if (steps.length > room) continue;
      room -= steps.length;
      lines.push(`- “${way.asked.replace(/\{(\d+)\}/g, (all, i) => way.values[i][1])}”: ${steps}`);
    }
    if (lines.length) parts.push("What worked before when they asked for nearly the same. If it still fits, do it that way in one call, with the names and without looking first:\n" + lines.join("\n"));
    const lessons = (this.kept.apps[key]?.lessons || []).slice(-14).map((one) => "- " + one.text);
    if (lessons.length) parts.push("Your own notes from working in this app before:\n" + lessons.join("\n"));
    return parts.join("\n");
  }
  told(step, way) {
    const { slot, named, window, role, was, out, ...rest } = step;
    if (slot !== undefined) rest.text = way.values[slot][0];
    if (named !== undefined) rest.name = way.values[named][0];
    if (window && !window.main && !["open", "script", "volume"].includes(step.do)) rest.in = window.title || window.exe;
    return rest;
  }
  count() {
    const { ways, apps } = this.kept;
    return { ways: ways.length, instant: ways.filter((one) => !one.never && (!one.twice || one.same > 1)).length, lessons: Object.values(apps).reduce((n, { lessons }) => n + lessons.length, 0) };
  }
}

module.exports = { Habits, wish, steady };
