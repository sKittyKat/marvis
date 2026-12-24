const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { secret } = require("./brain");

// What Marvis learns from playing, in one small packed file for each game on
// this computer: what helps, moves with a name, and routes. A route is what it
// pressed from one picture to the next until the game was won, so it can play
// that again at once, without an AI. Pictures are never kept, only prints of
// them: 24 by 14 cells of colour.
const wide = 24, tall = 14, cells = wide * tall;
const most = { lessons: 40, lesson: 200, moves: 40, routes: 16, steps: 60, plays: 30, games: 200 };

const line = (text, length) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length).trim();
const plain = (text) => line(text, 200).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, "").replace(/\s+/g, " ").trim();

const packed = {
  read(file) {
    try {
      return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));
    } catch {}
  },
  write(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".new", zlib.gzipSync(JSON.stringify(data), { level: 9 }));
    fs.renameSync(file + ".new", file);
  },
};

// ---- Prints

const opened = new Map();
function open(print) {
  let all = opened.get(print);
  if (!all) {
    const bytes = Buffer.from(print || "", "base64");
    if (bytes.length !== (cells * 3) / 2) return;
    all = new Uint8Array(cells * 3);
    for (let i = 0; i < bytes.length; i++) (all[2 * i] = bytes[i] >> 4), (all[2 * i + 1] = bytes[i] & 15);
    if (opened.size > 400) opened.clear();
    opened.set(print, all);
  }
  return all;
}
const off = (a, b, i) => Math.max(Math.abs(a[3 * i] - b[3 * i]), Math.abs(a[3 * i + 1] - b[3 * i + 1]), Math.abs(a[3 * i + 2] - b[3 * i + 2])) >= 2;
// The cells in which two pictures differ.
function apart(a, b) {
  const [x, y] = [open(a), open(b)];
  if (!x || !y) return;
  const list = [];
  for (let i = 0; i < cells; i++) if (off(x, y, i)) list.push(i);
  return list;
}
// Whether `now` looks like `then`, judged by what `other` had different. Things
// that move by themselves are somewhere else each time, so not all has to fit,
// and the cells in `loose` are known to change anyway.
function like(now, then, other, room, loose = []) {
  const free = new Set(loose);
  const rest = apart(now, then)?.filter((i) => !free.has(i));
  if (!rest || rest.length > cells * room) return false;
  const told = other && apart(then, other)?.filter((i) => !free.has(i));
  if (!told || told.length < 2) return rest.length <= cells * 0.06;
  const wrong = new Set(rest);
  return told.filter((i) => !wrong.has(i)).length >= told.length * 0.7;
}

// ---- Routes

const idle = (acts) => (acts || []).every((act) => act.do === "wait");
const length = (acts) => (acts || []).reduce((ms, act) => ms + (act.do === "wait" || act.do === "tap" || act.do === "look" ? act.ms || (act.do === "tap" ? 55 : 0) : 0), 0);

class Practice {
  constructor(folder, { on = () => true, now = Date.now } = {}) {
    Object.assign(this, { folder, on, now });
    this.games = new Map();
  }
  file(exe) {
    return path.join(this.folder, plain(exe).replace(/ /g, "-").slice(0, 60) + ".gz");
  }
  of(exe) {
    const key = plain(exe);
    if (!key || !this.on()) return;
    let game = this.games.get(key);
    if (!game) {
      const kept = packed.read(this.file(exe));
      game = { lessons: [], moves: {}, routes: [], plays: [], ...(kept && typeof kept === "object" ? kept : {}) };
      this.games.set(key, game);
    }
    return game;
  }
  save(exe) {
    if (!this.on()) return;
    const file = this.file(exe);
    const isNew = !fs.existsSync(file);
    packed.write(file, this.of(exe));
    if (isNew) this.tidy();
  }
  // Only so many games are kept. The ones not played for longest go first.
  tidy() {
    const files = fs.readdirSync(this.folder).filter((name) => name.endsWith(".gz")).map((name) => path.join(this.folder, name));
    if (files.length <= most.games) return;
    const by = files.map((file) => ({ file, at: fs.statSync(file).mtimeMs })).sort((a, b) => a.at - b.at);
    for (const { file } of by.slice(0, files.length - most.games)) fs.rmSync(file, { force: true });
  }
  clear() {
    this.games.clear();
    this.run = undefined;
    fs.rmSync(this.folder, { recursive: true, force: true });
  }

  // The games it knows, for the settings.
  known() {
    if (!fs.existsSync(this.folder)) return [];
    return fs.readdirSync(this.folder).filter((name) => name.endsWith(".gz")).map((name) => ({ name: name.slice(0, -3), ...this.count(name.slice(0, -3).replace(/-/g, " ")) }));
  }

  // What Claude found out while it played. Only about this game.
  learn(exe, { aim, learn, forget } = {}) {
    const game = this.of(exe);
    if (!game || !this.on()) return 0;
    let count = 0;
    if (aim && line(aim, 200) !== game.aim) (game.aim = line(aim, 200)), count++;
    for (const one of [].concat(forget || []).slice(0, 10)) {
      const words = plain(one);
      const before = game.lessons.length;
      game.lessons = game.lessons.filter(({ text }) => plain(text) !== words);
      count += before - game.lessons.length;
    }
    for (const one of [].concat(learn || []).slice(0, 10)) {
      const text = line(one, most.lesson);
      if (text.length < 6 || secret(text)) continue;
      const known = game.lessons.find((lesson) => plain(lesson.text) === plain(text));
      if (known) known.at = this.now();
      else game.lessons.push({ text, at: this.now() });
      count++;
    }
    if (game.lessons.length > most.lessons) game.lessons = game.lessons.sort((a, b) => b.at - a.at).slice(0, most.lessons).reverse();
    if (count) this.save(exe);
    return count;
  }
  keepMove(exe, { name, when } = {}, { acts, rules, seconds } = {}) {
    const game = this.of(exe);
    const said = plain(name).slice(0, 40);
    if (!game || !said || !this.on() || !acts?.length) return false;
    game.moves[said] = { acts, ...(rules?.length && { rules, seconds }), ...(when && { when: line(when, 120) }), at: this.now() };
    const all = Object.entries(game.moves);
    if (all.length > most.moves) for (const [old] of all.sort((a, b) => a[1].at - b[1].at).slice(0, all.length - most.moves)) delete game.moves[old];
    this.save(exe);
    return true;
  }
  move(exe, said) {
    const move = this.of(exe)?.moves[plain(said)];
    if (move) move.at = this.now();
    return move;
  }

  // ---- While it plays

  begin(exe, asked = "") {
    this.run = { exe, asked: plain(asked), at: this.now(), steps: [], looks: 0 };
  }
  // One call: the picture before, what was pressed, and the picture after.
  saw(exe, { before, after, acts, rules, seconds }) {
    if (!this.run || plain(this.run.exe) !== plain(exe)) this.begin(exe);
    const { run } = this;
    run.looks++;
    if (!before || !after) return void (run.broken = true);
    run.end = after;
    if (!acts?.length && !rules?.length) return;
    // Looked and waited, and nothing came of it.
    if (idle(acts) && !rules?.length && apart(before, after)?.length < 3) return;
    run.steps.push({ print: before, acts: acts || [], ...(rules?.length && { rules, seconds }) });
  }
  // It's over, and Claude's last words say how it went.
  finish(words = "", end) {
    const { run } = this;
    this.run = undefined;
    if (!run || !this.on()) return;
    const game = this.of(run.exe);
    const text = String(words).toLowerCase();
    // “It isn’t won or lost yet” says neither.
    const open = /\b(?:won (?:or|nor) lost|lost (?:or|nor) won|(?:isn[’']t|is not|not) (?:yet )?(?:over|finished|decided|done)|still (?:going|running|playing|in progress))\b/.test(text);
    const how =
      end ||
      (open
        ? undefined
        : /\b(?:lost|game over|died|failed|couldn’t|couldn't|didn’t|didn't|not won|gave up|stuck|unable)\b/.test(text)
        ? "lost"
        : /\b(?:won|win|wins|victory|solved|cleared|complete[d]?|finished|beat|beaten|done|passed|all of (?:it|them)|(?:got|collected|found|took|reached) (?:all|every|the (?:last|end|goal|exit|finish|top))|made it)\b/.test(text)
          ? "won"
          : undefined);
    if (!run.steps.length) return how;
    const seconds = Math.round((this.now() - run.at) / 100) / 10;
    game.plays.push({ at: run.at, seconds, how: how || "open", looks: run.looks });
    game.plays = game.plays.slice(-most.plays);
    if (["won", "done"].includes(how) && !run.broken && run.steps.length <= most.steps && run.end) {
      const route = { asked: run.asked, steps: run.steps, end: run.end, seconds, at: this.now(), runs: 0, failed: 0 };
      // The same beginning, played better: that is the one to keep.
      const same = game.routes.findIndex((old) => old.asked === route.asked && like(old.steps[0].print, route.steps[0].print, undefined, 0.2));
      if (same < 0) game.routes.push(route);
      else if (game.routes[same].failed || route.seconds <= game.routes[same].seconds || run.steps.length < game.routes[same].steps.length) game.routes[same] = route;
      if (game.routes.length > most.routes) game.routes = game.routes.sort((a, b) => b.at - a.at).slice(0, most.routes);
    }
    this.save(run.exe);
    return how;
  }

  // ---- Playing by heart

  knows(exe, asked = "") {
    return !!this.of(exe)?.routes.some((route) => route.asked === plain(asked));
  }
  // The route that fits this picture, and from which of its steps.
  route(exe, print, asked = "", not = []) {
    let best;
    for (const route of this.of(exe)?.routes || []) {
      if (route.asked !== plain(asked) || not.includes(route)) continue;
      route.steps.forEach((step, at) => {
        if (!like(print, step.print, this.after(route, at), 0.15, step.loose)) return;
        const far = apart(print, step.print).length;
        if (!best || far < best.far) best = { route, at, far };
      });
    }
    return best;
  }
  after(route, at) {
    return route.steps[at + 1]?.print ?? route.end;
  }
  // Whether the step came out as it did before.
  landed(route, at, print) {
    return like(print, this.after(route, at), route.steps[at].print, 0.35, route.steps[at + 1]?.loose);
  }
  // What looked different though the step went well moves by itself.
  loosen(step, print) {
    const moved = apart(print, step.print) || [];
    const loose = new Set([...(step.loose || []), ...moved]);
    if (moved.length && loose.size <= cells / 5) step.loose = [...loose].sort((a, b) => a - b);
  }
  // Each time it tries one pause a little shorter. If that goes wrong, the pause
  // stays as it was from then on.
  shorter(route) {
    const tries = [];
    route.steps.forEach((step, i) => step.acts.forEach((act, j) => act.do === "wait" && act.ms >= 150 && !act.firm && tries.push([i, j])));
    if (!tries.length) return;
    const [i, j] = tries.sort((a, b) => route.steps[b[0]].acts[b[1]].ms - route.steps[a[0]].acts[a[1]].ms)[0];
    return { i, j, ms: Math.round(route.steps[i].acts[j].ms * 0.65) };
  }
  played(exe, route, { seconds, tried, at }) {
    const game = this.of(exe);
    if (!game) return;
    const pause = tried && route.steps[tried.i].acts[tried.j];
    if (seconds !== undefined) {
      route.runs++;
      route.failed = 0;
      route.at = this.now();
      if (pause) pause.ms = tried.ms;
      const before = route.seconds;
      route.seconds = Math.min(before, seconds);
      game.plays.push({ at: this.now(), seconds, how: "won", looks: 0 });
      game.plays = game.plays.slice(-most.plays);
      this.save(exe);
      return before;
    }
    if (pause && at >= tried.i) pause.firm = true;
    else if (++route.failed >= 3) game.routes = game.routes.filter((one) => one !== route);
    this.save(exe);
  }

  // What Claude gets to read before it plays.
  about(exe) {
    const game = this.of(exe);
    if (!game) return "";
    const moves = Object.entries(game.moves).map(([name, { when }]) => name + (when ? ` (${when})` : ""));
    const lately = game.plays.slice(-4).map(({ how, seconds }) => `${how} after ${Math.round(seconds)} s`);
    return [
      game.aim && `Aim: ${game.aim}`,
      game.lessons.length && "Learnt while playing it:\n" + game.lessons.slice(-24).map(({ text }) => "- " + text).join("\n"),
      moves.length && `Moves you can run by name with move: ${moves.join(", ")}.`,
      lately.length && `The last times: ${lately.join(", ")}.`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  count(exe) {
    const game = this.of(exe);
    return { lessons: game?.lessons.length || 0, moves: Object.keys(game?.moves || {}).length, routes: game?.routes.length || 0, plays: game?.plays.length || 0 };
  }
}

module.exports = { Practice, packed, plain, like, apart, idle, length, cells, wide, tall };
