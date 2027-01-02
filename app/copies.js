// Safety copies. Before Marvis changes, moves or deletes files, it keeps how they
// were, so “bring back the earlier one” works. They stay on this computer, for
// two weeks at most, and the oldest go first when there are too many.
const fs = require("node:fs");
const path = require("node:path");
const { mac, shell } = require("./on-mac");

const MB = 1e6;
const day = 86400000;
const most = { file: 1500 * MB, folder: 400 * MB, files: 400, code: 4000, all: 6000 * MB, days: 14, free: 5000 * MB };
const line = (text, length) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length);
const plain = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const inside = (file, folder) => (path.resolve(file) + path.sep).toLowerCase().startsWith(path.resolve(folder).toLowerCase().replace(/[\\/]+$/, "") + path.sep);
// Made again by itself, or not theirs.
const skips = /^(?:node_modules|\.git|\.next|\.cache|dist|build|out|\.turbo|\.venv|venv|__pycache__|target|\.gradle|coverage)$/i;
const system = mac ? /^\/(?:System|Library|usr|bin|sbin|etc|var|private\/(?:etc|var)|dev|Applications)(?:\/|$)/ : /^[a-z]:[\\/](?:windows|program files|program files \(x86\)|programdata|\$recycle\.bin)(?:[\\/]|$)/i;

// What a PowerShell script can change or take away.
const changes = mac ? shell.changes : /\b(?:Remove-Item|Move-Item|Rename-Item|Copy-Item|Set-Content|Add-Content|Clear-Content|Out-File|New-Item|Set-ItemProperty|Expand-Archive|Compress-Archive|Export-\w+|ConvertTo-\w+\s*>|robocopy|del|erase|rm|rmdir|rd|mv|move|ren|cp|copy|xcopy)\b|\.(?:Delete|Save|SaveAs2?|ExportAsFixedFormat|MoveTo|CopyTo|Write\w*|Replace)\s*\(|\[(?:System\.)?IO\.(?:File|Directory)\]::(?!Exists|Read|Get|Enumerate)|(?<![-=|])>{1,2}\s*["'$\w]/i;
const takes = mac ? shell.takes : /\b(?:Remove-Item|Move-Item|Rename-Item|del|erase|rm|rmdir|rd|mv|move|ren)\b|\.(?:Delete|MoveTo)\s*\(|::(?:Delete|Move)\b/i;

// Full paths in a script, however it writes them.
function pathsIn(text) {
  const found = new Set();
  if (mac) {
    const add = (one) => {
      const file = one.replace(/\\(.)/g, "$1").replace(/^~(?=\/)/, process.env.HOME || "~").replace(/[\s;,)\]}]+$/, "").replace(/\/+$/, "");
      if (/^\/[^/]/.test(file) && !/[*?\r\n]/.test(file)) found.add(path.normalize(file));
    };
    for (const [, , one] of String(text).matchAll(/(["'`])((?:~|\$HOME)?\/[^"'`\r\n]{1,400})\1/g)) add(one.replace(/^\$HOME/, "~"));
    for (const [one] of String(text).matchAll(/(?<![\w"'`:\/.])~?\/(?:\\.|[^\s"'`;|<>)&])+/g)) add(one);
    return [...found];
  }
  const add = (one) => {
    let file = one.replace(/\\\\/g, "\\").replace(/^\/([a-z])\//i, "$1:/").replace(/%20/g, " ").trim();
    file = file.replace(/[\s;,)\]}]+$/, "").replace(/[\\/]+$/, "");
    if (/^[a-z]:[\\/]./i.test(file) && !/[<>"|?*\r\n]/.test(file)) found.add(path.normalize(file));
  };
  for (const [, , one] of String(text).matchAll(/(["'`])((?:[a-z]:[\\/]|\/[a-z]\/)[^"'`\r\n]{1,400})\1/gi)) add(one);
  for (const [one] of String(text).matchAll(/(?<![\w"'`])[a-z]:[\\/][^\s"'`;|<>)]{1,300}/gi)) add(one);
  return [...found];
}

class Copies {
  constructor({ folder, on = () => true, now = Date.now, limits = {} } = {}) {
    Object.assign(this, { folder, on, now, most: { ...most, ...limits } });
    this.lately = new Map();
  }
  get file() {
    return path.join(this.folder(), "copies.json");
  }
  get all() {
    if (!this.list || this.from !== this.file) {
      this.from = this.file;
      try {
        this.list = JSON.parse(fs.readFileSync(this.file, "utf8")).filter((one) => one && typeof one.file === "string" && typeof one.kept === "string");
      } catch {
        this.list = [];
      }
    }
    return this.list;
  }
  save() {
    fs.mkdirSync(this.folder(), { recursive: true });
    fs.writeFileSync(this.file + ".new", JSON.stringify(this.all));
    fs.renameSync(this.file + ".new", this.file);
  }
  at(one) {
    return path.join(this.folder(), one.kept);
  }
  get size() {
    return this.all.reduce((sum, one) => sum + one.size, 0);
  }
  // ---- Before something changes
  // `why` are their words. A file is kept once for each request, as it was then.
  async keep(files, why = "", { request, signal } = {}) {
    if (!this.on()) return [];
    const kept = [];
    for (const file of new Set(files)) {
      if (signal?.aborted) break;
      try {
        const stat = await fs.promises.stat(file);
        if (!stat.isFile() || !stat.size || stat.size > this.most.file || system.test(file) || inside(file, this.folder())) continue;
        const key = path.resolve(file).toLowerCase();
        if (request !== undefined && this.lately.get(key) === request) continue;
        if (this.lately.size > 2000) this.lately.clear();
        this.lately.set(key, request);
        const last = this.all.findLast((one) => same(one.file, file) && !one.whole);
        if (last && last.size === stat.size && last.changed === stat.mtimeMs && fs.existsSync(this.at(last))) {
          kept.push(last);
          continue;
        }
        if (!(await this.room(stat.size))) continue;
        kept.push(await this.copy(file, stat, why));
      } catch {
        // Gone meanwhile, or in use. The work itself goes on.
      }
    }
    if (kept.length) this.save();
    return kept;
  }
  get today() {
    const now = new Date(this.now());
    const two = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  }
  async copy(file, stat, why) {
    const stamp = this.today;
    const id = (this.all.at(-1)?.id || 0) + 1;
    const kept = path.join(stamp, `${id} ${path.basename(file)}`);
    await fs.promises.mkdir(path.join(this.folder(), stamp), { recursive: true });
    await fs.promises.copyFile(file, path.join(this.folder(), kept), fs.constants.COPYFILE_FICLONE);
    const one = { id, file: path.resolve(file), kept, size: stat.size, changed: stat.mtimeMs, at: this.now(), why: line(why, 160) };
    this.all.push(one);
    return one;
  }
  // Files in a folder that is about to lose or change some.
  async within(folder, { deep = false, limit = this.most.folder, files = this.most.files, code = false } = {}) {
    const found = [];
    let size = 0;
    const look = async (dir, depth) => {
      for (const one of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        const file = path.join(dir, one.name);
        if (one.isDirectory()) {
          if ((deep && depth < 12 && !skips.test(one.name)) || (code && depth < 12 && !skips.test(one.name))) await look(file, depth + 1);
        } else if (one.isFile()) {
          size += (await fs.promises.stat(file).catch(() => ({ size: 0 }))).size;
          found.push(file);
        }
        if (found.length > files || size > limit) throw Error("Too much");
      }
    };
    await look(folder, 0);
    return found;
  }
  // A PowerShell script, before it runs.
  async script(text, why, how = {}) {
    if (!this.on() || !changes.test(text)) return [];
    const files = [];
    for (const one of pathsIn(text).slice(0, 60)) {
      const stat = await fs.promises.stat(one).catch(() => null);
      if (!stat || system.test(one)) continue;
      if (stat.isFile()) files.push(one);
      // Not a whole drive or a home folder, only what is named.
      else if (one.split(/[\\/]/).filter(Boolean).length > 2) files.push(...(await this.within(one, { deep: takes.test(text) && /-Recurse|\/s\b|-r\b/i.test(text) }).catch(() => [])));
    }
    return this.keep(files, why, how);
  }
  // A whole project folder, before Claude Code works in it.
  async project(folder, why) {
    if (!this.on()) return;
    try {
      const files = await this.within(folder, { code: true, files: this.most.code });
      const size = (await Promise.all(files.map((file) => fs.promises.stat(file)))).reduce((sum, one) => sum + one.size, 0);
      if (!files.length || !(await this.room(size))) return;
      const id = (this.all.at(-1)?.id || 0) + 1;
      const kept = path.join(this.today, `${id} ${path.basename(folder)}`);
      for (const file of files) {
        const to = path.join(this.folder(), kept, path.relative(folder, file));
        await fs.promises.mkdir(path.dirname(to), { recursive: true });
        await fs.promises.copyFile(file, to, fs.constants.COPYFILE_FICLONE);
      }
      const one = { id, file: path.resolve(folder), kept, size, changed: this.now(), at: this.now(), why: line(why, 160), whole: true };
      this.all.push(one);
      this.save();
      return one;
    } catch {
      // Too large to keep. Claude Code is told to stay careful, and git may help.
    }
  }
  // Makes room for it. Says whether there is any.
  async room(size) {
    const { all } = this;
    const old = this.now() - this.most.days * day;
    const drop = (one) => {
      fs.rmSync(this.at(one), { recursive: true, force: true });
      all.splice(all.indexOf(one), 1);
    };
    for (const one of all.filter(({ at }) => at < old)) drop(one);
    while (all.length && this.size + size > this.most.all) drop(all[0]);
    const disk = await fs.promises.mkdir(this.folder(), { recursive: true }).then(() => fs.promises.statfs(this.folder())).catch(() => null);
    return size <= this.most.all && (!disk || disk.bavail * disk.bsize > size + this.most.free);
  }
  // ---- Afterwards
  find(text, now = this.now()) {
    const words = plain(text).split(" ").filter((word) => word.length > 1 && !/^(?:the|my|old|older|earlier|previous|version|file|copy|before|from|last|one|of|that|this|it|back|bring)$/.test(word));
    const fits = (one) => words.filter((word) => plain(one.file).includes(word) || plain(one.why).includes(word)).length;
    return this.all
      .filter((one) => now - one.at < this.most.days * day && fs.existsSync(this.at(one)) && (!words.length || fits(one)))
      .sort((a, b) => fits(b) - fits(a) || b.at - a.at)
      .slice(0, 20);
  }
  when(one) {
    return new Date(one.at).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  // Puts it beside the one there is now, or in its place, which keeps that first.
  async back(id, { replace = false, to } = {}) {
    const one = this.all.find((x) => x.id === Number(id));
    if (!one || !fs.existsSync(this.at(one))) throw Error("There is no such copy anymore.");
    const there = fs.existsSync(one.file);
    let target = to && path.isAbsolute(to) ? path.join(to, path.basename(one.file)) : one.file;
    if (!replace || one.whole) {
      const { dir, name, ext } = path.parse(target);
      const at = new Date(one.at);
      const stamp = `${at.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${String(at.getHours()).padStart(2, "0")}.${String(at.getMinutes()).padStart(2, "0")}`;
      if (fs.existsSync(target)) target = path.join(dir, `${name} (${stamp})${ext}`);
      for (let i = 2; fs.existsSync(target); i++) target = path.join(dir, `${name} (${stamp}, ${i})${ext}`);
    } else if (there) {
      this.lately.delete(path.resolve(one.file).toLowerCase());
      const kept = await this.keep([one.file], "Before an earlier version came back");
      if (!kept.length) throw Error("The one there is now couldn’t be kept first, so nothing was replaced. Put the earlier one beside it instead.");
    }
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.cp(this.at(one), target, { recursive: true });
    return target;
  }
  clear() {
    for (const one of this.all.splice(0)) fs.rmSync(this.at(one), { recursive: true, force: true });
    this.save();
  }
  async use(args = {}) {
    const { do: act, text, id, replace } = args;
    if (act === "find") {
      const found = this.find(text || "");
      if (!found.length) return this.on() ? "No safety copy fits that. Try the file’s name, or list them all without words." : "Safety copies are turned off in Settings.";
      return "Kept as they were before you changed them. Newest first:\n" + found.map((one) => `[${one.id}] ${one.file}${one.whole ? " (whole folder)" : ""}, ${this.when(one)}, ${one.size >= MB ? Math.round(one.size / MB) + " MB" : Math.ceil(one.size / 1000) + " KB"}${one.why ? `, before “${line(one.why, 90)}”` : ""}${fs.existsSync(one.file) ? "" : ", gone since"}`).join("\n");
    }
    if (act === "back") return `It is back: ${await this.back(id, { replace: replace === true })}. ${replace === true ? "The one that was there is kept too." : "The newer one is untouched."}`;
    return "do is find or back.";
  }
}
const copiesTool = {
  name: "copies",
  description:
    "How files were before you changed, moved or deleted them, kept by Marvis by itself. Use it when they want an earlier version back, or something of theirs is gone. `find` lists them, by words of the file’s name or of what they asked back then. `back` puts one beside the file there is now, or in its place with replace, only if they want that.",
  parameters: {
    type: "object",
    properties: {
      do: { type: "string", enum: ["find", "back"] },
      text: { type: "string", description: "Words to look for, with find" },
      id: { type: "integer", description: "Which one, with back" },
      replace: { type: "boolean" },
    },
    required: ["do"],
    additionalProperties: false,
  },
};
module.exports = { Copies, copiesTool, pathsIn, changes, takes };
