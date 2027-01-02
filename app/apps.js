// The apps in this person's Start menu, so “open Discord” works for all of them
// and not only for the few that Marvis knows. The list stays on this computer.
const { execFile, spawn } = require("node:child_process");
const { once } = require("node:events");
const { win32: path, posix } = require("node:path");
const fs = require("node:fs");
const { homedir } = require("node:os");

const list = [
  "[Console]::OutputEncoding = [Text.Encoding]::UTF8",
  "@{ apps = @(Get-StartApps | Select-Object Name, AppID); open = @(Get-Process | Where-Object MainWindowTitle | ForEach-Object Description | Where-Object { $_ } | Sort-Object -Unique) } | ConvertTo-Json -Depth 3 -Compress",
].join("; ");
// Every app opens. These entries are leaflets, or take an app away again.
const never =
  /uninstall|read ?me|help|manual|documentation|release notes|web ?site|homepage|licen[sc]e|\bfaqs?\b/i;
const allowed = ({ Name, AppID }) =>
  typeof Name === "string" &&
  typeof AppID === "string" &&
  !never.test(Name) &&
  (/^steam:\/\/rungameid\/\d+$/.test(AppID) || !/:\/\//.test(AppID)) &&
  !/\.(?:txt|chm|html?|pdf|url|rtf|bat|cmd|ps1)$/i.test(AppID);

const plain = (text) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .trim();
// “Photoshop” is “Adobe Photoshop 2027”.
const short = (name) =>
  plain(name)
    .replace(/^(?:adobe|microsoft|google|autodesk|nvidia) (?=\p{L})/u, "")
    .replace(/(?: (?:v?\d+|x64|x86|64 bit|32 bit))+$/, "");
const versions = (name) => (name.match(/\d+/g) || []).map(Number);
function newer(a, b) {
  const [x, y] = [versions(a.name), versions(b.name)];
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
  return 0;
}
// How many letters differ, up to a limit. Speech gets “Discard” for “Discord”.
function near(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length] <= limit;
}

class InstalledApps {
  apps = [];
  open = [];
  at = -Infinity;
  constructor({ run = execFile, start = spawn, env = process.env } = {}) {
    Object.assign(this, { run, start, env });
  }
  set({ apps = [], open = [] }) {
    this.apps = [apps]
      .flat()
      .filter(allowed)
      .map(({ Name, AppID }) => ({
        name: Name.trim(),
        id: AppID,
        full: plain(Name),
        short: short(Name),
      }))
      .filter((app) => app.full);
    this.open = [open].flat().filter((name) => typeof name === "string");
  }
  // Takes about a second on another core. Not again within five minutes.
  refresh(now = Date.now()) {
    if (process.platform === "darwin") return void (now - this.at > 300000 && ((this.at = now), this.look()));
    if (process.platform !== "win32" || now - this.at < 300000) return;
    this.at = now;
    this.run(
      path.join(
        this.env.SystemRoot || "C:\\Windows",
        "System32\\WindowsPowerShell\\v1.0\\powershell.exe",
      ),
      ["-NoProfile", "-NonInteractive", "-Command", list],
      { windowsHide: true, timeout: 20000, maxBuffer: 8e6 },
      (error, out) => {
        try {
          if (!error) this.set(JSON.parse(out));
        } catch {
          // The apps Marvis knows still open.
        }
      },
    );
  }
  // On a Mac they lie in a few folders.
  async look() {
    const all = [];
    const into = async (folder, depth) => {
      for (const one of await fs.promises.readdir(folder, { withFileTypes: true }).catch(() => [])) {
        if (one.name.startsWith(".")) continue;
        const file = posix.join(folder, one.name);
        if (one.name.endsWith(".app")) all.push({ Name: one.name.slice(0, -4), AppID: file });
        else if (depth && one.isDirectory()) await into(file, depth - 1);
      }
    };
    await Promise.all([into("/Applications", 2), into("/System/Applications", 1), into("/System/Cryptexes/App/System/Applications", 0), into(posix.join(homedir(), "Applications"), 1)]);
    all.push({ Name: "Finder", AppID: "/System/Library/CoreServices/Finder.app" });
    this.set({ apps: all, open: this.open });
  }
  // The app somebody means, or nothing if that isn't clear. `strict` leaves out
  // names that were only begun: “open meeting” is more likely on the screen.
  find(text, strict = false) {
    const wanted = plain(text).replace(/ (?:app|application|program)$/, "");
    if (wanted.length < 2) return;
    const one = (test) => {
      const found = this.apps.filter(test).sort(newer);
      return new Set(found.map((app) => app.short)).size === 1 && found[0];
    };
    const slip = wanted.length >= 9 ? 2 : wanted.length >= 5 ? 1 : 0;
    return (
      this.apps.find((app) => app.full === wanted) ||
      one((app) => app.short === short(wanted)) ||
      (!strict &&
        wanted.length >= 4 &&
        one((app) => app.short.startsWith(wanted + " "))) ||
      (slip && one((app) => near(app.short, wanted, slip))) ||
      undefined
    );
  }
  // The apps a sentence names, the newest of each. “Premiere” is enough for
  // “Premiere Pro” when no other app begins that way.
  named(text) {
    const said = ` ${plain(text)} `;
    const found = new Map();
    for (const app of [...this.apps].sort(newer)) {
      if (app.short.length < 3 || found.has(app.short)) continue;
      const [word] = app.short.split(" ");
      const begun = word.length >= 6 && said.includes(` ${word} `) && this.apps.every((x) => x.short === app.short || x.short.split(" ")[0] !== word);
      if (begun || said.includes(` ${app.short} `)) found.set(app.short, app.name);
    }
    return [...found.values()].slice(0, 4);
  }
  // Names that are likely to be said now, for the speech recognizer.
  names() {
    const said = this.open
      .map((name) =>
        name
          .replace(/^(?:Adobe|Microsoft|Google) (?=\p{L})/u, "")
          .replace(/\s+\d[\d.]*$/, "")
          .trim(),
      )
      .filter((name) => /^[\p{L}][\p{L}\p{N} .+-]{2,24}$/u.test(name))
      .filter((name) => !never.test(name) && !/marvis|windows|webview|frame host|manager|helper|service|update/i.test(name));
    return [...new Set(said)].slice(0, 8);
  }
  // `desktop` has Windows' desktop open it, and tells whether it did.
  async launch(name, desktop) {
    const app = this.find(name);
    if (!app) throw Error("Unsupported app");
    if (process.platform === "darwin") {
      const child = this.start("/usr/bin/open", ["-a", app.id], { stdio: "ignore" });
      const [code] = await once(child, "exit");
      if (code) throw Error("Could not open " + app.name + ".");
      return;
    }
    const target = app.id.startsWith("steam:") ? app.id : "shell:AppsFolder\\" + app.id;
    if (await desktop?.(target)) return;
    try {
      const child = this.start(
        path.join(this.env.SystemRoot || "C:\\Windows", "explorer.exe"),
        [target],
        { detached: true, stdio: "ignore", shell: false },
      );
      await once(child, "spawn");
      child.unref();
    } catch {
      throw Error("Could not open " + app.name + ".");
    }
  }
}
const installedApps = new InstalledApps();
module.exports = { InstalledApps, installedApps, plain, short, near };
