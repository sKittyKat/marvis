// The glass behind Marvis's windows. A small program draws it, in a window of
// its own right below each of them. Without the program, or with transparency
// off in Windows, the pages fill the same shapes with a plain color.
const { BrowserWindow, ipcMain } = require("electron");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { existsSync } = require("node:fs");
const path = require("node:path");

const number = (value, max = 20000) =>
  Number.isFinite(value) && Math.abs(value) <= max ? +value.toFixed(2) : 0;

class Glass {
  constructor({
    file = path.join(process.resourcesPath || "", "hands", "marvis-glass.exe"),
    start = spawn,
  } = {}) {
    Object.assign(this, { file, start, clear: false, faults: 0 });
    // What every window looks like now, for when the program starts again.
    this.panes = new Map();
    this.veiled = new Set();
    this.lost = new Set();
  }
  open() {
    ipcMain.on("pane", (event, pane) => this.told(event, pane));
    this.run();
  }
  run() {
    if (this.closed || process.platform !== "win32" || !existsSync(this.file)) return;
    const child = this.start(this.file, [String(process.pid)], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    this.child = child;
    const since = Date.now();
    let over = false;
    const gone = () => {
      if (over || this.child !== child) return;
      over = true;
      this.child = null;
      this.set(false);
      // After a sleep or a new driver it works again. Something that keeps
      // failing stays off until the next start of Marvis.
      if (Date.now() - since > 600000) this.faults = 0;
      if (!this.closed && ++this.faults < 4) this.again = setTimeout(() => this.run(), 3000 * this.faults);
      this.again?.unref?.();
    };
    child.once("error", gone);
    child.once("exit", gone);
    child.stdin.on("error", gone);
    createInterface({ input: child.stdout }).on("line", (line) => this.heard(line));
    if (this.resting) this.say("rest 1");
    for (const id of this.veiled) this.say(`veil ${id} 1`);
    for (const line of this.panes.values()) this.say(line);
  }
  heard(line) {
    const [what, id] = line.trim().split(" ");
    if (what === "ready" || what === "on") this.set(true);
    if (what === "off") this.set(false);
    if (what === "seen" && this.lost.delete(id)) this.show(id);
    if (what === "lost") {
      this.lost.add(id);
      this.show(id);
    }
  }
  say(line) {
    try {
      this.child?.stdin.write(line + "\n");
    } catch {
      // It ended a moment ago, which is heard above.
    }
  }
  has(id) {
    return this.clear && !this.resting && !this.lost.has(id);
  }
  set(clear) {
    if (this.clear === clear) return;
    this.clear = clear;
    if (clear) this.lost.clear();
    this.tell();
  }
  tell() {
    for (const id of this.panes.keys()) this.show(id);
  }
  show(id) {
    const win = BrowserWindow.getAllWindows().find((one) => !one.isDestroyed() && this.id(one) === id);
    win?.webContents.send("pane:glass", this.has(id));
  }
  id(win) {
    return String(win.getNativeWindowHandle().readBigUInt64LE());
  }
  told(event, pane) {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed() || event.senderFrame !== event.sender.mainFrame) return;
    if (!pane || !Array.isArray(pane.sheets)) return;
    const id = this.id(win);
    if (!this.panes.has(id)) {
      win.once("closed", () => {
        for (const all of [this.panes, this.veiled, this.lost]) all.delete(id);
      });
      // A page that has just loaded doesn't know yet whether there is any.
      event.sender.send("pane:glass", this.has(id));
    }
    const sheets = pane.sheets.slice(0, 12).filter((sheet) => Array.isArray(sheet) && sheet.length === 6);
    const line = [
      ...["pane", id, pane.on ? 1 : 0, pane.dark ? 1 : 0],
      ...[Math.round(number(pane.scale, 500)) || 100, sheets.length],
      ...sheets.flat().map((value) => number(value)),
    ].join(" ");
    this.panes.set(id, line);
    this.say(line);
  }
  // Left out of pictures of the screen, for a window that is as well.
  veil(win, on = true) {
    const id = this.id(win);
    if (this.veiled.has(id) === on) return;
    this.veiled[on ? "add" : "delete"](id);
    this.say(`veil ${id} ${on ? 1 : 0}`);
  }
  // It bends a picture of what is behind it. In front of a game with
  // anti-cheat it takes none, and the windows are plain.
  rest(on) {
    if (!!this.resting === on) return;
    this.resting = on;
    this.say(`rest ${on ? 1 : 0}`);
    this.tell();
  }
  close() {
    this.closed = true;
    clearTimeout(this.again);
    const { child } = this;
    this.child = null;
    child?.stdin.end();
    if (child) setTimeout(() => child.kill(), 1000).unref();
  }
}
module.exports = { Glass, glass: new Glass() };
