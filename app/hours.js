// How long they worked on what. They start and stop it, and a long break doesn't
// count. One small file on this computer.
const fs = require("node:fs");
const path = require("node:path");

const second = 1000,
  minute = 60 * second,
  hour = 60 * minute,
  day = 24 * hour;
const most = { entries: 6000, pause: 10 * minute, open: 16 * hour };
const line = (text, length = 60) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length).trim();
const plain = (text) => String(text ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const long = (ms) => {
  const all = Math.round(ms / minute);
  const [h, m] = [Math.floor(all / 60), all % 60];
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
};
// Work after midnight still belongs to the evening before.
const start = (at) => new Date(at - 4 * hour).setHours(4, 0, 0, 0);
const week = (at) => {
  const from = new Date(start(at));
  from.setDate(from.getDate() - ((from.getDay() + 6) % 7));
  return from.getTime();
};
const begins = /^(?:start|begin|run)(?: (?:the|a|my|tracking(?: (?:my|the))?))?(?: work)? (?:timer|time|clock|hours|stopwatch)(?: (?:on|for|with) (?:the |my )?(.+?))?(?: (?:now|please))?$|^track (?:my )?(?:time|hours)(?: (?:on|for) (?:the |my )?(.+?))?$|^clock (?:me )?in(?: (?:on|for|to) (?:the |my )?(.+?))?$/;
const ends = /^(?:stop|end|finish|pause)(?: (?:the|my|tracking(?: (?:my|the))?))?(?: work)? (?:timer|time|clock|hours|stopwatch|tracking)$|^clock (?:me )?out$|^stop tracking(?: (?:my )?(?:time|hours))?$/;
const asks = /^(?:how (?:long|much(?: time)?|many hours) (?:did|have|do|am|was|were) i\b.*\b(?:work|working|worked|spend|spent|on|track|tracked)\b.*|(?:show|tell|give|what are|whats)(?: me)? (?:my|the) (?:hours|work hours|timesheet|time sheet|tracked time|work time)\b.*)$/;
const lasts = /\b(?:\d+|one|two|three|five|ten|fifteen|twenty|thirty|forty|sixty|half an?|an?) ?(?:hours?|minutes?|mins?|seconds?|secs?|h|m|s)\b/;

class Hours {
  // `idle` is how long nobody touched the computer, in seconds. `names` are the projects.
  constructor(file, { now = Date.now, idle = () => 0, names = () => [], on = () => true } = {}) {
    Object.assign(this, { file, now, idle, names, on });
  }
  get data() {
    if (!this.kept) {
      try {
        const { entries, running } = JSON.parse(fs.readFileSync(this.file, "utf8"));
        this.kept = { entries: (entries || []).filter((one) => one?.project && one.to > one.from), running: running?.project && running.from ? running : undefined };
      } catch {
        this.kept = { entries: [] };
      }
    }
    return this.kept;
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + ".new", JSON.stringify(this.data));
    fs.renameSync(this.file + ".new", this.file);
  }
  get running() {
    return this.data.running;
  }
  named(name) {
    const wanted = plain(name).replace(/ (?:project|job)$/, "");
    const all = [...this.names(), ...new Set(this.data.entries.map(({ project }) => project))];
    return all.find((one) => plain(one) === wanted) || all.find((one) => wanted.length > 3 && (` ${plain(one)} `.includes(` ${wanted} `) || ` ${wanted} `.includes(` ${plain(one)} `))) || upper(line(name));
  }
  add(project, from, to) {
    if (to - from < 20 * second) return;
    // Over the end of a day it is two.
    for (let at = from; at < to; ) {
      const end = Math.min(to, start(start(at) + day + 2 * hour));
      this.data.entries.push({ project, from: at, to: end });
      at = end;
    }
    this.data.entries = this.data.entries.slice(-most.entries);
  }
  // Asked every second. A break of more than ten minutes isn't work, and with
  // the next key or move of the mouse it goes on.
  tick() {
    const { running } = this.data;
    if (!running) return;
    const now = this.now();
    const still = this.idle() * second;
    const last = now - still;
    // The computer slept, or Marvis was closed, without a word.
    const gap = running.seen ? now - running.seen : 0;
    if (!running.paused && (still > most.pause || gap > most.pause)) {
      this.add(running.project, running.from, Math.max(running.from, gap > most.pause ? running.seen : last));
      running.paused = true;
      running.seen = now;
      return this.save();
    }
    if (running.paused && still < 5) {
      if (now - running.at > most.open) {
        this.data.running = undefined;
        return this.save();
      }
      Object.assign(running, { paused: undefined, from: now, seen: now });
      return this.save();
    }
    // Written down now and then, so a crash loses little.
    const write = !running.seen || now - (running.wrote || 0) > minute;
    running.seen = now;
    if (write) {
      running.wrote = now;
      this.save();
    }
  }
  start(name) {
    const project = this.named(name);
    const { running } = this.data;
    if (running && running.project === project) return `It’s running for ${project} already, ${long(this.sum({ from: start(this.now()), project }))} today.`;
    const before = running && this.stop(true);
    const now = this.now();
    this.data.running = { project, from: now, at: now, seen: now };
    this.save();
    return `The timer is running for ${project}.${before ? ` ${before}` : ""}`;
  }
  stop(quiet) {
    const { running } = this.data;
    if (!running) return quiet ? "" : "No work timer is running.";
    const now = this.now();
    if (!running.paused) this.add(running.project, running.from, now);
    this.data.running = undefined;
    this.save();
    return `${quiet ? "I stopped the one for" : "Stopped."} ${running.project}${quiet ? "," : ":"} ${long(this.sum({ from: start(now), project: running.project }))} today.`;
  }
  entries({ from = 0, to = Infinity, project } = {}) {
    const { entries, running } = this.data;
    const now = this.now();
    const all = running && !running.paused ? [...entries, { project: running.project, from: running.from, to: now }] : entries;
    return all.map((one) => ({ ...one, from: Math.max(one.from, from), to: Math.min(one.to, to) })).filter((one) => one.to > one.from && (!project || one.project === project));
  }
  sum(how) {
    return this.entries(how).reduce((all, one) => all + one.to - one.from, 0);
  }
  by(how) {
    const all = new Map();
    for (const one of this.entries(how)) all.set(one.project, (all.get(one.project) || 0) + one.to - one.from);
    return [...all].sort((a, b) => b[1] - a[1]);
  }
  span(said) {
    const now = this.now();
    if (/\byesterday\b/.test(said)) return { from: start(now) - day, to: start(now), name: "Yesterday" };
    if (/\blast week\b/.test(said)) return { from: week(week(now) - hour), to: week(now), name: "Last week" };
    if (/\blast month\b/.test(said)) return { from: new Date(new Date(now).getFullYear(), new Date(now).getMonth() - 1, 1).getTime(), to: new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime(), name: "Last month" };
    if (/\bmonth\b/.test(said)) return { from: new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime(), to: now, name: "This month" };
    if (/\btoday\b/.test(said)) return { from: start(now), to: now, name: "Today" };
    return { from: week(now), to: now, name: "This week" };
  }
  say({ name, ...span }, project) {
    const by = this.by({ ...span, project });
    if (!by.length) return `${name}: nothing tracked${project ? ` for ${project}` : ""}.`;
    const sum = by.reduce((all, [, ms]) => all + ms, 0);
    return by.length === 1 ? `${name}: ${long(sum)} on ${by[0][0]}.` : `${name}: ${long(sum)}. ${by.map(([one, ms]) => `${one} ${long(ms)}`).join(", ")}.`;
  }
  spoken(text) {
    return plain(text).replace(/^(?:(?:hey|please|ok|okay|marvis|can you|could you) )+/, "").replace(/ please$/, "");
  }
  // Whether their words are for this one.
  about(text, { timers = false } = {}) {
    const said = this.spoken(text);
    if (!this.on() || said.length > 100) return false;
    return (begins.test(said) && !lasts.test(said)) || (ends.test(said) && (/work|track|clock|hours/.test(said) || (!!this.running && !timers)));
  }
  // Without an AI. A timer with minutes is another thing.
  instant(text, { timers = false, project } = {}) {
    const said = this.spoken(text);
    if (!this.on() || said.length > 100) return;
    const go = begins.exec(said);
    if (go && !lasts.test(said)) {
      const name = go[1] || go[2] || go[3] || project;
      if (name) return this.start(name);
      return /\b(?:work|track|tracking|clock|hours)\b/.test(said) ? "For which project? Say “start the timer for”, and its name." : undefined;
    }
    if (ends.test(said)) {
      // “Stop the timer” is about the one that counts down, if there is one.
      const work = /work|track|clock|hours/.test(said);
      return work || (this.running && !timers) ? this.stop() : undefined;
    }
    if (asks.test(said)) {
      const known = [...new Set([...this.names(), ...this.data.entries.map((one) => one.project)])].find((one) => ` ${said} `.includes(` ${plain(one)} `));
      if (!this.data.entries.length && !this.running) return /hours|timesheet|time sheet|track/.test(said) ? "No hours are tracked yet. Say “start the timer for”, and the project." : undefined;
      return this.say(this.span(said), known);
    }
  }
  use({ do: act, project, from, to, when } = {}) {
    if (act === "start") return project ? this.start(project) : "Give project.";
    if (act === "stop") return this.stop();
    if (act === "add") {
      const [a, b] = [Date.parse(from), Date.parse(to)];
      if (!project || !(b > a) || b - a > day || b > this.now() + minute) return "Give project, and from and to as local times, such as 2027-01-31T14:00.";
      this.add(this.named(project), a, b);
      this.save();
      return `Added ${long(b - a)} for ${this.named(project)}.`;
    }
    if (act === "remove") {
      const [a, b] = [Date.parse(from), Date.parse(to)];
      if (!(b > a)) return "Give from and to of what is wrong.";
      const wanted = project && this.named(project);
      const before = this.data.entries.length;
      this.data.entries = this.data.entries.filter((one) => !(one.from >= a && one.to <= b && (!wanted || one.project === wanted)));
      this.save();
      return before === this.data.entries.length ? "Nothing was tracked then." : "Taken out.";
    }
    if (act === "list") {
      const span = this.span(plain(when || "this week"));
      const days = new Map();
      for (const one of this.entries(span)) {
        const key = start(one.from);
        const at = days.get(key) || new Map();
        at.set(one.project, (at.get(one.project) || 0) + one.to - one.from);
        days.set(key, at);
      }
      const two = (at) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      return `${this.say(span)}\n${[...days].sort((a, b) => a[0] - b[0]).map(([at, all]) => `${new Date(at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}: ${[...all].map(([one, ms]) => `${one} ${long(ms)} (${(ms / hour).toFixed(2)} h)`).join(", ")}; times ${this.entries({ from: at, to: at + day }).map((one) => `${two(one.from)}–${two(one.to)} ${one.project}`).join(", ")}`).join("\n")}${this.running ? `\nRunning now: ${this.running.project}${this.running.paused ? ", paused while they’re away" : ""}.` : ""}`;
    }
    return "do is start, stop, list, add or remove.";
  }
  clear() {
    this.kept = undefined;
    fs.rmSync(this.file, { force: true });
  }
}
const hoursTool = {
  name: "hours",
  description:
    "How long they work on each project. `start` and `stop` the work timer, `list` the hours by day with `when` (today, yesterday, this week, last week, this month, last month), `add` time they forgot, `remove` what is wrong. Use list when they fill in a timesheet, and put in exactly those numbers. Start and stop only when they ask. A countdown, such as “a timer for ten minutes”, goes to later instead.",
  parameters: {
    type: "object",
    properties: { do: { type: "string", enum: ["start", "stop", "list", "add", "remove"] }, project: { type: "string" }, when: { type: "string" }, from: { type: "string", description: "Local time, YYYY-MM-DDTHH:MM" }, to: { type: "string" } },
    required: ["do"],
    additionalProperties: false,
  },
};
module.exports = { Hours, hoursTool, long };
