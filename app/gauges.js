// What a board can show, read again and again on this computer, without AI: how
// far a render is, a download, the graphics card, a log, a folder that fills, or
// whatever a small script answers. Each gauge gives readings, one for each line
// on the board: { key, name, done, of, value, note, state, left, picture, place }.
const fs = require("node:fs");
const { execFile } = require("node:child_process");
const { mac, shell } = require("./on-mac");
const path = require("node:path");
const os = require("node:os");
const zlib = require("node:zlib");
const { spawn: start } = require("node:child_process");
const { createInterface } = require("node:readline");

const second = 1000,
  minute = 60 * second;
const line = (text, length = 160) => {
  const one = String(text ?? "").replace(/\s+/g, " ").trim();
  return one.length > length ? one.slice(0, length - 1).trimEnd() + "…" : one;
};
const number = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string" || !value.trim()) return undefined;
  const one = Number(value.trim().replace(/\s*%$/, "").replace(/,(?=\d{3}\b)/g, ""));
  return Number.isFinite(one) ? one : undefined;
};
const size = (bytes) => {
  const units = ["bytes", "KB", "MB", "GB", "TB"];
  let i = 0;
  for (; bytes >= 1000 && i < 4; i++) bytes /= 1000;
  return `${i > 2 ? bytes.toFixed(bytes < 10 ? 2 : 1) : Math.round(bytes)} ${units[i]}`;
};
const long = (seconds) => {
  const all = Math.max(0, Math.round(seconds));
  if (all < 60) return `${all} s`;
  if (all < 3600) return `${Math.round(all / 60)} min`;
  const hours = Math.floor(all / 3600),
    minutes = Math.round((all % 3600) / 60);
  return minutes === 60 ? `${hours + 1} h` : minutes ? `${hours} h ${minutes} min` : `${hours} h`;
};
const middle = (all) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)];
const pictures = /\.(?:png|jpe?g|webp|bmp|gif|tiff?|exr|hdr|tga|dpx|cin|jp2)$/i;
const shown = /\.(?:png|jpe?g|webp|bmp|gif|tiff?)$/i;
// The number a file ends with: “l_01048.png” is 1048.
const numbered = (name) => {
  const at = path.basename(name).replace(/\.[^.]+$/, "").match(/(\d{1,8})(?!.*\d)/);
  return at ? Number(at[1]) : undefined;
};

// The end of a text file that is still written to.
async function tail(file, most = 65536) {
  const open = await fs.promises.open(file, "r");
  try {
    const { size } = await open.stat();
    const from = Math.max(0, size - most);
    const { buffer, bytesRead } = await open.read(Buffer.alloc(size - from), 0, size - from, from);
    const wide = bytesRead > 3 && buffer[1] === 0 && buffer[3] === 0;
    return buffer.subarray(0, bytesRead).toString(wide ? "utf16le" : "utf8");
  } finally {
    await open.close();
  }
}

// The first and last frame, from the start of a .blend file. Blender writes
// them there for programs that only want to know that.
const ranges = new Map();
async function framesOf(blend) {
  if (ranges.has(blend)) return ranges.get(blend);
  let found;
  try {
    const open = await fs.promises.open(blend, "r");
    let head;
    try {
      const { buffer, bytesRead } = await open.read(Buffer.alloc(1 << 20), 0, 1 << 20, 0);
      head = buffer.subarray(0, bytesRead);
    } finally {
      await open.close();
    }
    if (head.readUInt32LE(0) === 0xfd2fb528) head = await some(zlib.createZstdDecompress(), head);
    else if (head[0] === 0x1f && head[1] === 0x8b) head = await some(zlib.createGunzip(), head);
    if (head.toString("latin1", 0, 7) === "BLENDER") {
      // Since 5.0 the header tells its own length, and the blocks are laid out anew.
      const later = /^\d\d$/.test(head.toString("latin1", 7, 9));
      let at = later ? Number(head.toString("latin1", 7, 9)) : 12;
      for (let i = 0; i < 40 && at + 40 < head.length; i++) {
        const code = head.toString("latin1", at, at + 4);
        const [length, body] = later ? [Number(head.readBigInt64LE(at + 16)), at + 32] : [head.readInt32LE(at + 4), at + 24];
        if (code === "REND") {
          const [from, to] = [head.readInt32LE(body), head.readInt32LE(body + 4)];
          if (from >= 0 && to >= from && to < 1e7) found = { from, to };
          break;
        }
        if (length < 0) break;
        at = body + length;
      }
    }
  } catch {
    // Without them it tells how many frames there are so far.
  }
  if (ranges.size > 50) ranges.clear();
  ranges.set(blend, found);
  return found;
}
// Only the first part of it. The rest is missing, which is an error in the end.
const some = (unpack, data, most = 200000) =>
  new Promise((resolve) => {
    const parts = [];
    let got = 0;
    const end = () => resolve(Buffer.concat(parts));
    unpack.on("data", (part) => {
      parts.push(part);
      if ((got += part.length) > most) {
        unpack.destroy();
        end();
      }
    });
    unpack.once("error", end);
    unpack.once("end", end);
    unpack.end(data);
  });

// “a "b c" d” as its words.
const words = (command) => (String(command ?? "").match(/"[^"]*"|\S+/g) || []).map((one) => one.replace(/^"|"$/g, ""));
// What a command line says about the render.
function asked(command) {
  const all = words(command).slice(1);
  const after = (...names) => {
    const at = all.findIndex((one) => names.includes(one));
    return at < 0 ? undefined : all[at + 1];
  };
  const own = all.indexOf("--");
  const mine = own < 0 ? all : all.slice(0, own);
  const [from, to] = [number(after("-s", "--frame-start")), number(after("-e", "--frame-end"))];
  const single = String(after("-f", "--render-frame") ?? "").match(/^(\d+)(?:\.\.(\d+))?$/);
  return {
    behind: mine.some((one) => one === "-b" || one === "--background"),
    blend: mine.find((one) => /\.blend\d*$/i.test(one)),
    from: from ?? (single ? Number(single[1]) : undefined),
    to: to ?? (single ? Number(single[2] ?? single[1]) : undefined),
    out: after("-o", "--render-output"),
    all: mine.some((one) => one === "-a" || one === "--render-anim"),
    // Numbers for a script of theirs. Two of them are often where it begins and ends.
    numbers: own < 0 ? [] : all.slice(own + 1).map((one) => (/^\d{1,7}$/.test(one) ? Number(one) : undefined)),
  };
}
// A shell that ran a file, which may start the next render after this one.
const runner = (parent, command) => (/^(?:bash|sh|cmd|powershell|pwsh|python\w*|node)$/i.test(parent || "") ? words(command).slice(1).map((one) => path.basename(one)).find((one) => /\.(?:sh|bat|cmd|ps1|py|m?js|cjs)$/i.test(one)) : undefined);

// Every render of Blender that runs, by what it was started with, the log it
// writes, and the frames that come.
class Renders {
  constructor({ hands, now = Date.now, stuck = () => {} }) {
    Object.assign(this, { hands, now, stuck, all: new Map() });
  }
  async read() {
    const { programs } = await this.hands.ask("programs", { names: ["blender"], files: true }, { limit: 6000 });
    const here = new Set();
    for (const one of programs) {
      const what = asked(one.command);
      // Blender itself, with its window. It renders only while frames come.
      const id = `${one.pid} ${one.began}`;
      // The next part of the same render goes on in the same line.
      const key = what.behind ? one.command.replace(/\d+/g, "#") : id;
      let job = this.all.get(key);
      if (!job || (job.id !== id && !here.has(key))) {
        job = { id, key, what, began: one.began, folder: job?.folder, name: await this.name(one, what) };
        this.all.set(key, job);
      } else if (job.id !== id) continue;
      here.add(key);
      job.gone = undefined;
      job.cores = one.cores;
      job.runner = runner(one.parent, one.started);
      await this.look(job, one);
    }
    for (const [key, job] of this.all) if (!here.has(key)) job.gone ??= this.now();
    return [...this.all.values()].filter((job) => job.what.behind || job.fresh).map((job) => this.say(job));
  }
  async name(one, what) {
    const full = what.blend && path.resolve(one.folder || ".", what.blend);
    what.file = full;
    return full ? path.basename(full).replace(/\.blend\d*$/i, "") : "Blender";
  }
  async look(job, one) {
    const { what } = job;
    let frame, still;
    for (const { path: file } of (one.writes || []).filter(({ path: file }) => /\.(?:log|txt|out)$|[\\/][^.\\/]+$/i.test(file))) {
      let text = await tail(file).catch(() => "");
      let saved = [...text.matchAll(/Saved: '([^'\r\n]+)'/g)].map((found) => path.resolve(one.folder || ".", found[1])).filter((one) => pictures.test(one));
      // A log can go on from the render before this one.
      if (saved.length && (await fs.promises.stat(saved.at(-1)).then(({ mtimeMs }) => mtimeMs < job.began, () => false))) {
        saved = [];
        text = text.slice(text.lastIndexOf("Saved: '"));
      }
      if (saved.length) {
        job.folder = path.dirname(saved.at(-1));
        job.last = saved;
        frame = numbered(saved.at(-1));
      }
      const at = [...text.matchAll(/\bFra(?:me)?:? ?(\d+)\b/g)].at(-1);
      if (frame === undefined && at) frame = Number(at[1]);
      const part = [...text.matchAll(/\b(?:Sample|Rendered|Rendering) (\d+) ?\/ ?(\d+)/g)].at(-1);
      if (part) still = { done: Number(part[1]), of: Number(part[2]) };
      if (saved.length || at || part) break;
    }
    if (!job.last?.length || job.quiet) {
      const found = await this.near(job, one);
      if (found) {
        job.quiet = true;
        job.last = found;
        frame = numbered(found.at(-1));
      }
    }
    job.still = still;
    if (frame !== undefined) job.frame = frame;
    if (job.last?.length) await this.pace(job);
    if (job.frame !== undefined && !job.range?.sure) job.range = await this.range(job);
    job.whole ??= what.file ? (await framesOf(what.file)) || null : null;
  }
  // Without a log: the pictures that came since it began, in the folders around it.
  async near(job, one) {
    const { what } = job;
    if (job.folder) return this.newest(job.folder, job.began);
    const base = one.folder || ".";
    if (!job.queue) {
      if (this.now() - (job.searched || 0) < 15 * second) return;
      job.searched = this.now();
      const from = [what.out && path.dirname(path.resolve(what.file ? path.dirname(what.file) : base, what.out.replace(/^\/\//, "./"))), what.file && path.dirname(what.file), what.file && path.dirname(path.dirname(what.file)), what.behind && one.folder, "C:\\tmp"];
      job.queue = [...new Set(from.filter((one) => one && path.dirname(one) !== one))].map((one) => [one, 0]);
      job.met = new Set();
    }
    // A slow disk must not hold up the board, so it goes on with the next reading.
    const until = this.now() + 400;
    while (job.queue.length && this.now() < until && job.met.size < 1500) {
      const [folder, deep] = job.queue.shift();
      if (job.met.has(folder)) continue;
      job.met.add(folder);
      const all = await fs.promises.readdir(folder, { withFileTypes: true }).catch(() => []);
      if (all.some((one) => one.isFile() && pictures.test(one.name) && numbered(one.name) !== undefined)) {
        const found = await this.newest(folder, job.began);
        if (found) {
          job.folder = folder;
          job.queue = undefined;
          return found;
        }
      }
      if (deep < 3) for (const one of all) if (one.isDirectory() && !/^(?:\.|node_modules|\$|cache|__)/i.test(one.name)) job.queue.push([path.join(folder, one.name), deep + 1]);
    }
    if (!job.queue.length || job.met.size >= 1500) job.queue = undefined;
  }
  async newest(folder, since) {
    const all = (await fs.promises.readdir(folder).catch(() => [])).filter((name) => pictures.test(name) && numbered(name) !== undefined);
    const known = (this.seen ??= new Map());
    if (known.size > 60000) known.clear();
    const top = all.slice(-6000);
    const fresh = [];
    const each = async (name) => {
      const file = path.join(folder, name);
      const before = known.get(file);
      // Frames of an earlier render are written over, so what is old is looked at again now and then.
      if (before && (before.at >= since || this.now() - before.seen < 20 * second)) return before.at >= since && fresh.push([file, before.at]);
      const { mtimeMs } = await fs.promises.stat(file).catch(() => ({ mtimeMs: 0 }));
      known.set(file, { at: mtimeMs, seen: this.now() - Math.random() * 5000 });
      if (mtimeMs >= since) fresh.push([file, mtimeMs]);
    };
    for (let i = 0; i < top.length; i += 64) await Promise.all(top.slice(i, i + 64).map(each));
    return fresh.length ? fresh.sort((a, b) => a[1] - b[1]).slice(-400).map(([file]) => file) : undefined;
  }
  // How long a frame takes, from when the last ones were saved.
  async pace(job) {
    const byFrame = new Map();
    for (const file of job.last) byFrame.set(numbered(file), file);
    const some = [...byFrame].slice(-9);
    const key = some.map(([frame]) => frame).join();
    job.picture = job.last.findLast((file) => shown.test(file));
    if (job.paced === key) return;
    const times = await Promise.all(some.map(([, file]) => fs.promises.stat(file).then(({ mtimeMs }) => mtimeMs, () => 0)));
    const own = times.filter((at) => at >= job.began - second);
    const apart = own.slice(1).map((at, i) => (at - own[i]) / second).filter((one) => one > 0.02);
    if (apart.length) job.each = middle(apart);
    job.saved = Math.max(0, ...times);
    job.paced = key;
    job.fresh = job.what.behind || job.saved >= job.began;
  }
  async range({ what, frame }) {
    const within = (from, to) => frame >= from && frame <= to && to > from;
    if (what.from !== undefined && what.to !== undefined) return { from: what.from, to: what.to, sure: true };
    // “… 1022 1168” for a script: it ends before the second number.
    const { numbers } = what;
    for (let i = numbers.length - 1; i > 0; i--) {
      const [from, to] = [numbers[i - 1], numbers[i]];
      if (from !== undefined && to !== undefined && within(from, to)) return { from, to: frame === to ? to : to - 1 };
    }
    const own = what.file && (await framesOf(what.file));
    const [from, to] = [what.from ?? own?.from, what.to ?? own?.to];
    if (from !== undefined && to !== undefined && within(from, to) && (what.all || !numbers.length)) return { from, to };
  }
  say(job) {
    const { range, frame, still, each } = job;
    const one = { key: job.key, name: job.name, state: "runs", place: job.last?.at(-1), picture: job.picture };
    if (range && frame !== undefined && range.to > range.from) {
      one.done = frame - range.from + 1;
      one.of = range.to - range.from + 1;
      if (each) one.left = Math.max(0, (range.to - frame) * each - (this.now() - (job.saved || this.now())) / second);
    } else if (still) Object.assign(one, still);
    else if (job.last?.length && !range) one.value = `${new Set(job.last.map(numbered)).size} frames`;
    const about = [
      frame !== undefined && (!still || range) && (range && range.to > range.from ? `Frame ${frame} of ${range.from} to ${range.to}` : `Frame ${frame}`),
      still && !(range && range.to > range.from) && `Sample ${still.done} of ${still.of}`,
      each && `${each < 10 ? each.toFixed(1) : Math.round(each)} s a frame`,
    ].filter(Boolean);
    one.note = about.join(", ") || `Started ${long((this.now() - job.began) / second)} ago, no frame yet`;
    // One part of a longer animation, as when a script renders it piece by piece.
    const { whole } = job;
    if (one.of && whole && whole.to - whole.from > range.to - range.from && whole.from <= range.from && whole.to >= range.to)
      one.more = `All ${whole.to - whole.from + 1} frames: ${Math.floor((100 * (frame - whole.from + 1)) / (whole.to - whole.from + 1))}%${each ? `, ${long((whole.to - frame) * each)} left` : ""}`;
    else if (job.runner) one.more = `Started by ${job.runner}`;
    // Far longer without a frame than any before it took.
    const quiet = job.saved && each ? (this.now() - job.saved) / second : 0;
    if (!job.gone && quiet > Math.max(300, 10 * each)) {
      one.left = undefined;
      one.more = `No new frame for ${long(quiet)}. It may be stuck.`;
      if (!job.stalled) this.stuck({ key: job.key, name: job.name, text: `The render “${job.name}” hasn’t saved a frame for ${long(quiet)}, so it may be stuck at frame ${frame}.` });
      job.stalled = true;
    } else if (quiet) job.stalled = false;
    if (job.gone) {
      const whole = one.of && one.done >= one.of;
      one.state = whole ? "done" : one.of ? "failed" : "done";
      one.left = undefined;
      if (one.state === "failed") one.note = `Ended at frame ${frame}, before frame ${range.to}`;
      // The next part may start in a moment.
      if (job.runner && this.now() - job.gone < 40 * second) one.state = "runs";
    }
    return one;
  }
}

// What downloads right now: browsers give such a file a name of its own until it is whole.
class Downloads {
  constructor({ folder, now = Date.now }) {
    Object.assign(this, { folder, now, all: new Map() });
  }
  async read() {
    const now = this.now();
    const names = (await fs.promises.readdir(this.folder)).filter((name) => /\.(?:crdownload|part|partial|opdownload|download)$/i.test(name)).slice(0, 30);
    for (const name of names) {
      const got = await fs.promises.stat(path.join(this.folder, name)).catch(() => null);
      if (!got?.isFile()) continue;
      const own = name.replace(/\.[^.]+$/, "");
      const one = this.all.get(name) || { name: /^unconfirmed \d+$/i.test(own) ? "A download" : own, own, from: now, steps: [] };
      one.steps.push([now, got.size]);
      one.steps = one.steps.filter(([at]) => now - at < 12 * second);
      one.size = got.size;
      this.all.set(name, one);
    }
    for (const [name, one] of this.all) {
      if (names.includes(name) || one.ended) continue;
      one.ended = now;
      const file = path.join(this.folder, one.own);
      one.whole = await fs.promises.stat(file).then(({ size }) => ((one.size = size), file), () => undefined);
    }
    return [...this.all].map(([key, one]) => {
      const [[at, first], [then, last]] = [one.steps[0], one.steps.at(-1)];
      const speed = then - at > 700 ? ((last - first) / (then - at)) * second : undefined;
      return one.ended
        ? { key, name: one.name, value: size(one.size), state: "done", note: one.whole ? "In your Downloads" : "Finished or stopped", place: one.whole }
        : { key, name: one.name, value: size(one.size), state: "runs", note: speed === undefined ? "Downloading" : speed ? `${size(speed)} a second` : "Waiting" };
    });
  }
}

// How busy this computer is.
class Computer {
  constructor({ what, spawn = start }) {
    const all = ["cpu", "memory", "graphics", "graphics memory", "temperature", "disk"];
    const wanted = (Array.isArray(what) ? what : what ? [what] : []).map((one) => String(one).toLowerCase().trim()).filter((one) => all.includes(one));
    this.what = wanted.length ? wanted : all.slice(0, 5);
    this.spawn = spawn;
    if (this.what.some((one) => /graphics|temperature/.test(one))) this.watch();
  }
  // A Mac has one graphics card, which tells how busy it is. What counts as free
  // there is only what nothing uses, so what can be given back is added.
  async ask() {
    const said = (file, args) => new Promise((resolve) => execFile(file, args, { timeout: 3000, maxBuffer: 4e6 }, (_, out) => resolve(String(out || ""))));
    const [card, memory] = await Promise.all([this.what.some((one) => /graphics/.test(one)) ? said("/usr/sbin/ioreg", ["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"]) : "", this.what.includes("memory") ? said("/usr/bin/vm_stat", []) : ""]);
    const load = Number(/"Device Utilization %"=(\d+)/.exec(card)?.[1]);
    if (Number.isFinite(load)) this.card = { name: /"model" = "([^"]+)"/.exec(card)?.[1] || "Graphics", load, used: Number(/"In use system memory"=(\d+)/.exec(card)?.[1] || 0) / 2 ** 20, all: os.totalmem() / 2 ** 20 };
    const page = Number(/page size of (\d+)/.exec(memory)?.[1]);
    const count = (name) => Number(new RegExp(name + ":\\s+(\\d+)").exec(memory)?.[1] || 0);
    if (page) this.spare = page * ["Pages free", "Pages inactive", "Pages speculative", "Pages purgeable"].reduce((sum, name) => sum + count(name), 0);
  }
  watch() {
    if (mac) return;
    const file = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "nvidia-smi.exe");
    if (!fs.existsSync(file)) return;
    const child = (this.child = this.spawn(file, ["--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu", "--format=csv,noheader,nounits", "-l", "2"], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }));
    child.once("error", () => (this.card = undefined));
    this.first = new Promise((resolve) => {
      createInterface({ input: child.stdout }).on("line", (text) => {
        const [name, load, used, all, heat] = text.split(",").map((one) => one.trim());
        if (Number.isFinite(Number(load))) this.card = { name, load: Number(load), used: Number(used), all: Number(all), heat: Number(heat) };
        resolve();
      });
      setTimeout(resolve, 2500).unref?.();
    });
  }
  cores() {
    const all = os.cpus().map(({ times }) => [Object.values(times).reduce((a, b) => a + b), times.idle]);
    const sum = all.reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
    const last = this.last;
    this.last = sum;
    return last && sum[0] > last[0] ? Math.round(100 * (1 - (sum[1] - last[1]) / (sum[0] - last[0]))) : undefined;
  }
  async read() {
    if (!this.last && this.what.includes("cpu")) {
      this.cores();
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    await this.first;
    if (mac) await this.ask();
    const { card } = this;
    const free = this.spare ?? os.freemem();
    const say = {
      cpu: () => ({ name: "Processor", done: this.cores() ?? 0, of: 100, trend: true }),
      memory: () => ({ name: "Memory", done: os.totalmem() - free, of: os.totalmem(), note: `${((os.totalmem() - free) / 2 ** 30).toFixed(1)} of ${Math.round(os.totalmem() / 2 ** 30)} GB` }),
      graphics: () => card && { name: "Graphics card", done: card.load, of: 100, note: line(card.name, 60), trend: true },
      "graphics memory": () => card && { name: "Graphics memory", done: card.used, of: card.all, note: `${(card.used / 1024).toFixed(1)} of ${(card.all / 1024).toFixed(0)} GB` },
      temperature: () => card?.heat !== undefined && { name: "Graphics temperature", value: `${card.heat} °C`, trend: card.heat },
      disk: async () => {
        const root = path.parse(os.homedir()).root;
        const { bsize, blocks, bavail } = await fs.promises.statfs(root);
        return { name: mac ? "Disk" : `Drive ${root.slice(0, 2)}`, done: (blocks - bavail) * bsize, of: blocks * bsize, note: `${size(bavail * bsize)} free` };
      },
    };
    const all = await Promise.all(this.what.map(async (one) => ({ key: one, level: true, ...(await say[one]()) })));
    const known = all.filter(({ name }) => name);
    if (!known.length) throw Error(mac ? "This Mac doesn’t tell that." : "No NVIDIA graphics card answers here.");
    return known;
  }
  close() {
    this.child?.kill();
  }
}

const glob = (text) => new RegExp("^" + String(text).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
// A folder that fills: how many files there are, how fast they come, and the last one.
class Folder {
  constructor(row, { now = Date.now }) {
    Object.assign(this, { row, now, fits: glob(row.find || "*"), known: new Map() });
    if (!path.isAbsolute(row.path || "")) throw Error("Give path, the full path of a folder.");
  }
  async read() {
    const { row, now } = this;
    const from = number(row.from),
      to = number(row.to);
    const names = (await fs.promises.readdir(row.path)).filter((name) => {
      const at = from === undefined ? 0 : numbered(name);
      return this.fits.test(name) && (from === undefined || (at !== undefined && at >= from && (to === undefined || at <= to)));
    });
    const unknown = names.filter((name) => !this.known.has(name)).slice(-3000);
    for (let i = 0; i < unknown.length; i += 64)
      await Promise.all(unknown.slice(i, i + 64).map(async (name) => this.known.set(name, (await fs.promises.stat(path.join(row.path, name)).catch(() => null))?.mtimeMs || 0)));
    const latest = names.map((name) => [name, this.known.get(name) || 0]).sort((a, b) => a[1] - b[1]).slice(-12);
    const apart = latest.slice(1).map(([, at], i) => (at - latest[i][1]) / second).filter((one) => one > 0.02 && one < 7200);
    const of = number(row.of) ?? (from !== undefined && to !== undefined ? to - from + 1 : undefined);
    const last = latest.at(-1);
    const each = apart.length > 1 ? middle(apart) : undefined;
    const live = last && now() - last[1] < Math.max(3 * minute, (each || 0) * 4 * second);
    const file = last && path.join(row.path, last[0]);
    return [
      {
        name: line(row.name) || path.basename(row.path),
        done: names.length,
        of,
        value: of ? undefined : `${names.length} ${names.length === 1 ? "file" : "files"}`,
        state: of && names.length >= of ? "done" : live ? "runs" : "waits",
        left: of && each && live ? (of - names.length) * each : undefined,
        note: row.note || [of && `${names.length} of ${of}`, last && line(last[0], 60), live && each && `one every ${each < 10 ? each.toFixed(1) : Math.round(each)} s`].filter(Boolean).join(", "),
        place: file,
        picture: file && shown.test(file) ? file : undefined,
      },
    ];
  }
}
// One file that grows, such as an export or a copy.
class Growing {
  constructor(row, { now = Date.now }) {
    Object.assign(this, { row, now, steps: [], calm: 0 });
    if (!path.isAbsolute(row.path || "")) throw Error("Give path, the full path of a file.");
  }
  async read() {
    const { row } = this;
    const now = this.now();
    const got = await fs.promises.stat(row.path).catch(() => null);
    const name = line(row.name) || path.basename(row.path);
    if (!got) return [{ name, state: "waits", note: "Not there yet" }];
    this.steps.push([now, got.size]);
    this.steps = this.steps.filter(([at]) => now - at < 20 * second);
    const [[at, first]] = this.steps;
    const speed = now - at > 700 ? ((got.size - first) / (now - at)) * second : 0;
    const same = this.size === got.size;
    this.size = got.size;
    this.calm = same ? this.calm + 1 : 0;
    const of = number(row.of);
    // A slow export can keep the size as it is, but the app still holds the file.
    const held = same && (await fs.promises.open(row.path, "r+").then((file) => file.close(), (error) => error.code === "EBUSY"));
    const over = of ? got.size >= of : !held && got.size > 0 && (this.calm >= 4 || now - got.mtimeMs > minute);
    return [{ name, done: of && got.size, of, value: size(got.size), state: over ? "done" : "runs", left: of && speed ? (of - got.size) / speed : undefined, note: over ? "Finished" : speed ? `${size(speed)} a second` : "Writing", place: row.path }];
  }
}
// Two numbers, one, or words, picked out of a text by a pattern of Claude's.
function picked(text, row) {
  let found;
  const fits = new RegExp(row.find, "i");
  const all = String(text).split(/\r?\n|\r/).slice(-600);
  for (let i = all.length - 1; i >= 0 && !found; i--) found = all[i].slice(0, 500).match(fits);
  if (!found) return;
  const [a, b] = found.length > 1 ? found.slice(1) : [found[0]];
  const [done, of] = [number(a), number(b) ?? number(row.of)];
  if (done !== undefined && of) return { done, of };
  if (done !== undefined && (/%/.test(a) || (found[0].includes(a + "%") || found[0].includes(a + " %")))) return { done, of: 100 };
  return { value: line(a, 60) };
}
class Text {
  constructor(row, { hands, windowOf, now = Date.now }) {
    Object.assign(this, { row, hands, now });
    if (!row.find) throw Error("Give find, a pattern with one group for how far it is, and a second for the total.");
    try {
      new RegExp(row.find);
    } catch {
      throw Error("That pattern in find isn’t valid.");
    }
    if (row.source === "log" && !path.isAbsolute(row.path || "")) throw Error("Give path, the full path of the file.");
    if (row.source === "window") {
      this.window = windowOf(row.window);
      if (!this.window) throw Error("No such window. Give one that is open now, such as w2.");
    }
  }
  async read() {
    const { row } = this;
    const name = line(row.name) || (row.path ? path.basename(row.path) : "Progress");
    let text;
    if (row.source === "log") text = await tail(row.path, 32768);
    else {
      const { windows } = await this.hands.ask("windows");
      const there = windows.find(({ window }) => window === this.window);
      // Progress is often in the title, which costs nothing to read.
      const title = there && picked(there.title, row);
      if (!there) return [{ ...this.last, name, state: this.last?.done >= this.last?.of || !this.last ? "done" : "gone", left: undefined, note: "Its window is closed" }];
      if (title) return [(this.last = { name, note: row.note, state: title.of && title.done >= title.of ? "done" : "runs", ...title })];
      ({ text } = await this.hands.ask("text", { window: this.window }, { limit: 8000 }));
    }
    const got = picked(text, row);
    if (!got) return [{ ...this.last, name, state: this.last ? "waits" : "none", note: this.last ? row.note : "Nothing to read there yet" }];
    return [(this.last = { name, note: row.note, state: got.of && got.done >= got.of ? "done" : "runs", place: row.path, ...got })];
  }
}
// Whether an app still works hard, as in an export that shows no numbers.
class App {
  constructor(row, { hands, windowOf, now = Date.now }) {
    Object.assign(this, { row, hands, now, window: windowOf(row.window), high: 0, calm: 0, from: now() });
    if (!this.window) throw Error("No such window. Give one that is open now, such as w2.");
  }
  async read() {
    const now = this.now();
    const name = line(this.row.name) || "The app";
    const got = await this.hands.ask("work", { window: this.window }, { limit: 6000 }).catch(() => null);
    if (!got) return [{ name, state: "gone", note: "It was closed" }];
    const { last } = this;
    this.last = { now, seconds: got.seconds };
    if (!last || now - last.now < 300) return [{ name, state: "runs", note: this.said || "Looking…" }];
    const cores = Math.max(0, (got.seconds - last.seconds) / ((now - last.now) / second));
    if (cores > 0.6) this.busy = true;
    this.high = Math.max(this.high * 0.995, Math.min(cores, 64));
    this.calm = cores < Math.max(0.35, this.high * 0.15) ? this.calm + 1 : 0;
    const over = this.busy && this.calm >= 6;
    this.said = over ? "Finished" : `Working for ${long((now - this.from) / second)}, ${cores.toFixed(1)} cores`;
    if (!this.busy) this.said = "Not working hard right now";
    return [{ name, value: over ? "Done" : this.busy ? "Working" : "Resting", state: over ? "done" : this.busy ? "runs" : "waits", note: this.said }];
  }
}

// What a script on a board may not do. It runs again and again, so it only reads.
const alters =
  /\b(?:Remove|Set|Move|Copy|Rename|Clear|Stop|Restart|Suspend|Resume|Add|Export|Import|Install|Uninstall|Update|Enable|Disable|Register|Unregister|Send|Push|Save|Write|Reset|Mount|Dismount|Format|Initialize|Repair|Checkpoint|Restore|Publish|Submit|Grant|Revoke|Protect|Unprotect|Lock|Unlock|Expand|Compress)-(?!Host\b|Output\b|Variable\b|StrictMode\b|Location\b|Member\b|Type\b)[A-Z]\w+|\bNew-(?!Object\b|TimeSpan\b|Variable\b|Guid\b)[A-Z]\w+|\bStart-(?!Sleep\b)[A-Z]\w+|(?<![-\w.$])(?:Out-File|Tee-Object|Invoke-(?:Expression|Item|Command|WmiMethod|CimMethod)|iex|icm|ii|saps|start|del|erase|rm|rmdir|rd|ri|mv|move|mi|cp|copy|cpi|ren|rni|kill|spps|taskkill|shutdown|reg|schtasks|sc\.exe|net\.exe|mshta|rundll32|certutil|bitsadmin|curl\.exe)\b(?=\s|$)|-(?:OutFile|Method\s+["']?(?!get\b|head\b)\w|Body|InFile|EncodedCommand)\b|::(?:Write\w*|Delete|Move|Copy|Create\w*|Append\w*|Replace|Encrypt|Decrypt|Start|Load\w*|SetAttributes)\s*\(|\.(?:Kill|Delete|Remove|Terminate|MoveTo|CopyTo|Quit|CloseMainWindow|Upload\w*|DownloadFile|SendKeys|Run|Exec)\s*\(/i;
function readsOnly(text) {
  if (mac) return !shell.board.test(String(text).replace(/2>\s*\/dev\/null|2>&1/g, " "));
  const bare = String(text).replace(/<#[\s\S]*?#>/g, " ").replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"$`]|`.)*"/g, '""').replace(/(?:\d|\*)?>\s*\$null|2>&1/g, " ");
  return !alters.test(bare) && !/(?<![-=<])>/.test(bare);
}
// Whatever else can be found out, by a small script that stays open and answers
// again and again. That is much lighter than starting one each time.
class Script {
  constructor(row, { spawn = start, every = 2 }) {
    this.row = row;
    if (!String(row.text ?? "").trim()) throw Error("Give the script in text.");
    if (row.text.length > 6000) throw Error("That script is too long for a board.");
    if (!readsOnly(row.text)) throw Error("A script on a board runs again and again, so it may only read. Nothing in it may start, stop, write, move, delete or send something.");
    if (mac) return;
    const code = Buffer.from(row.text, "utf8").toString("base64");
    const loop = `[Console]::OutputEncoding = [Text.Encoding]::UTF8; $ProgressPreference = 'SilentlyContinue'
$own = [scriptblock]::Create([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${code}')))
while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) {
  try { $got = @(& $own); [Console]::WriteLine('=' + (ConvertTo-Json -InputObject $got -Compress -Depth 4)) } catch { [Console]::WriteLine('!' + $_.Exception.Message) }
  Start-Sleep -Milliseconds ${Math.round(Math.max(1, every) * second)}
}`;
    const child = (this.child = spawn(
      path.join(process.env.SystemRoot || "C:\\Windows", "System32\\WindowsPowerShell\\v1.0\\powershell.exe"),
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(loop, "utf16le").toString("base64")],
      { cwd: os.homedir(), windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
    ));
    this.first = new Promise((resolve) => {
      const done = () => resolve();
      setTimeout(done, 12000).unref?.();
      child.once("error", (error) => {
        this.wrong = error.message;
        done();
      });
      child.once("exit", () => {
        if (!this.closed) this.wrong ??= "The script ended.";
        done();
      });
      createInterface({ input: child.stdout }).on("line", (text) => {
        this.heard(text);
        done();
      });
    });
  }
  heard(text) {
    if (text[0] === "!") return void (this.wrong = line(text.slice(1), 300));
    if (text[0] !== "=") return;
    this.wrong = undefined;
    try {
      this.got = JSON.parse(text.slice(1, 40001));
    } catch {
      this.wrong = "Its answer is too long for a board.";
    }
  }
  // zsh starts in a few milliseconds, so nothing has to stay open there.
  run() {
    return new Promise((resolve) => {
      this.child = execFile("/bin/zsh", ["-c", 'export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"; ' + this.row.text], { cwd: os.homedir(), timeout: 12000, maxBuffer: 2e5 }, (error, out, wrong) => {
        const text = String(out || "").trim();
        if (error && !text) return resolve((this.wrong = line(wrong || error.message, 300)));
        this.wrong = undefined;
        try {
          this.got = JSON.parse(text);
        } catch {
          this.got = text.split("\n").filter(Boolean);
        }
        resolve();
      });
    });
  }
  async read() {
    if (mac) await this.run();
    await this.first;
    if (this.wrong && !this.got) throw Error(this.wrong);
    const all = (Array.isArray(this.got) ? this.got : [this.got]).filter((one) => one != null).slice(0, 24);
    if (!all.length) return this.row.name ? [{ name: line(this.row.name), state: "waits", note: this.row.note || "Nothing yet" }] : [];
    return all.map((one, i) => {
      if (typeof one !== "object") return { ...answer({ value: one, of: number(one) === undefined ? undefined : this.row.of }), name: line(all.length > 1 ? `${this.row.name || ""} ${i + 1}` : this.row.name), note: line(this.row.note), trend: this.row.trend && number(one) };
      const own = answer(one);
      return { ...own, name: own.name || line(this.row.name), note: own.note || line(this.row.note), trend: this.row.trend && (own.done ?? number(one.value)) };
    });
  }
  close() {
    this.closed = true;
    this.child?.kill();
  }
}
// A line as Claude or its script gives it, with nothing else in it.
const states = ["runs", "waits", "done", "failed"];
function answer(one) {
  const [done, of, value, left] = [number(one.done), number(one.of), number(one.value), number(one.left)];
  const all = { name: line(one.name), note: line(one.note, 400), state: states.includes(one.state) ? one.state : undefined, left };
  if (of > 0 && (done ?? value) !== undefined) Object.assign(all, { done: done ?? value, of });
  if (one.value != null && one.value !== "" && typeof one.value !== "object") all.value = line(value === undefined ? one.value : typeof one.value === "string" ? one.value : +value.toFixed(2), 60);
  if (typeof one.path === "string" && path.isAbsolute(one.path)) all.place = one.path;
  if (all.place && shown.test(all.place) && one.picture) all.picture = all.place;
  if (all.of && all.done >= all.of) all.state ??= "done";
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined && value !== ""));
}

const sources = ["renders", "downloads", "computer", "timers", "files", "file", "log", "window", "app", "script", "until", "fixed", "job"];
// Everything here that a row can come from. `has` is what the main process gives.
function gauge(row, has) {
  const { source = "fixed" } = row;
  switch (source) {
    case "renders":
      return new Renders(has);
    case "downloads":
      return new Downloads({ folder: row.path && path.isAbsolute(row.path) ? row.path : has.downloads, now: has.now });
    case "computer":
      return new Computer({ what: row.what, spawn: has.spawn });
    case "timers":
      return { read: async () => has.timers() };
    case "files":
      return new Folder(row, has);
    case "file":
      return new Growing(row, has);
    case "log":
    case "window":
      return new Text(row, has);
    case "app":
      return new App(row, has);
    case "script":
      return new Script(row, has);
    case "until": {
      const now = (has.now || Date.now)();
      const at = row.minutes > 0 ? now + row.minutes * minute : Date.parse(row.at);
      if (!Number.isFinite(at)) throw Error("Give at, such as 2027-01-31T18:00, or minutes.");
      return { read: async () => [{ name: line(row.name) || "Time left", until: at, from: now, note: line(row.note, 400) }] };
    }
    // What Marvis itself is working on.
    case "job":
      if (!has.job) throw Error("That isn’t for you to give.");
      return { read: async () => has.job(row.id) };
    case "fixed":
      return { still: true, read: async () => [{ ...answer(row), name: line(row.name) }] };
  }
  throw Error(`A row comes from one of these: ${sources.join(", ")}.`);
}
module.exports = { gauge, sources, readsOnly, asked, framesOf, picked, long, size, Renders };
