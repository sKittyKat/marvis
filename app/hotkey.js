const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

// Shortcuts are stored the way Electron writes them, such as “Control+Space”.
const modifiers = ["Command", "Control", "Alt", "Shift", "Super"];
const named = ["Space", "Enter", "Tab", "Up", "Down", "Left", "Right"];
// `alone` also takes a function key without another one, as for push to talk.
function parse(value, platform = process.platform, { alone = false } = {}) {
  if (typeof value !== "string") return null;
  const keys = value.split("+");
  const key = keys.pop();
  const functionKey = /^F(?:[1-9]|1\d|2[0-4])$/.test(key);
  if (
    (!keys.length && !(alone && functionKey)) ||
    keys.some((k, i) => !modifiers.includes(k) || keys.indexOf(k) !== i) ||
    !(named.includes(key) || /^[A-Z0-9]$/.test(key) || functionKey)
  )
    return null;
  // Shift alone would catch ordinary typing. Windows keeps its own key.
  if (keys.every((k) => k === "Shift") && !functionKey) return null;
  if (keys.includes(platform === "darwin" ? "Super" : "Command")) return null;
  if (platform === "win32" && keys.includes("Super")) return null;
  return { keys, key };
}
// The words printed on the person's own keyboard.
function labels(value, platform = process.platform) {
  const parsed = parse(value, platform, { alone: true });
  if (!parsed) return [];
  const mac = platform === "darwin";
  const names = mac
    ? { Command: "⌘", Control: "⌃", Alt: "⌥", Shift: "⇧" }
    : { Control: "Ctrl" };
  return [...parsed.keys, parsed.key].map((k) => names[k] || k);
}

// macOS accepts a shortcut that the system already uses, then never delivers
// it. Read the system's own list, so we don't promise keys that do nothing.
const flags = {
  Shift: 1 << 17,
  Control: 1 << 18,
  Alt: 1 << 19,
  Command: 1 << 20,
};
const codes = {
  Space: 49,
  Tab: 48,
  Enter: 36,
  Left: 123,
  Right: 124,
  Down: 125,
  Up: 126,
};
const owners = { 60: "input", 61: "input", 64: "Spotlight", 65: "Finder" };
const standard = {
  64: { code: 49, flags: flags.Command },
  65: { code: 49, flags: flags.Command | flags.Alt },
};
async function systemShortcuts(run = promisify(execFile)) {
  const list = new Map(Object.entries(standard));
  try {
    const { stdout } = await run(
      "/bin/sh",
      [
        "-c",
        "/usr/bin/defaults export com.apple.symbolichotkeys - | /usr/bin/plutil -convert json -o - -",
      ],
      { timeout: 2000 },
    );
    const saved = JSON.parse(stdout).AppleSymbolicHotKeys || {};
    for (const [id, entry] of Object.entries(saved)) {
      const [, code, mask] = entry?.value?.parameters || [];
      if (!entry?.enabled) list.delete(id);
      else if (Number.isInteger(code) && Number.isInteger(mask))
        list.set(id, { code, flags: mask });
    }
  } catch {
    // Without the list, assume the keys Apple ships.
  }
  return list;
}
async function conflict(value, platform = process.platform, run) {
  if (platform !== "darwin") return null;
  const parsed = parse(value, platform);
  const code = codes[parsed?.key];
  if (code === undefined) return null;
  const mask = parsed.keys.reduce((sum, k) => sum | flags[k], 0);
  const all = flags.Shift | flags.Control | flags.Alt | flags.Command;
  for (const [id, entry] of await systemShortcuts(run))
    if (entry.code === code && (entry.flags & all) === mask)
      return owners[id] || "system";
  return null;
}

// “Control alt M” or “F9”, as somebody says or types it.
function spoken(text) {
  const words = String(text ?? "").toLowerCase().replace(/\bspace ?bar\b/g, "space").replace(/\bf (\d{1,2})\b/g, "f$1").replace(/\b(up|down|left|right) arrow\b|\barrow (up|down|left|right)\b/g, "$1$2").split(/[\s+,-]+|\band\b/).filter((word) => word && !/^(?:the|key|keys|plus|button|press|holding|hold)$/.test(word));
  const names = { ctrl: "Control", control: "Control", strg: "Control", alt: "Alt", option: "Alt", shift: "Shift", command: "Command", cmd: "Command", space: "Space", enter: "Enter", return: "Enter", tab: "Tab", up: "Up", down: "Down", left: "Left", right: "Right" };
  const keys = words.map((word) => names[word] || (/^(?:[a-z0-9]|f\d{1,2})$/.test(word) ? word.toUpperCase() : ""));
  if (!keys.length || keys.length > 4 || keys.includes("")) return;
  const value = keys.toSorted((a, b) => modifiers.includes(b) - modifiers.includes(a)).join("+");
  return parse(value, process.platform, { alone: true }) ? value : undefined;
}

const standards = ["Control+Space", "Alt+Space", "Control+Alt+Space"];
// Holds one shortcut that works from any app. The one that opens Marvis always
// has keys. Others are `free`: they have none until somebody chooses them.
class Hotkey {
  constructor(globalShortcut, toggle, { platform, run, free = false } = {}) {
    Object.assign(this, { globalShortcut, toggle, platform, run, free });
    this.platform ??= process.platform;
    this.current = null;
  }
  parse(value) {
    return parse(value, this.platform, { alone: this.free });
  }
  register(value) {
    try {
      return this.globalShortcut.register(value, () => this.toggle());
    } catch {
      return false;
    }
  }
  async start(saved) {
    const wanted = this.parse(saved) ? [saved] : [];
    for (const value of [...new Set([...wanted, ...(this.free ? [] : standards)])]) {
      if (value !== saved && (await conflict(value, this.platform, this.run)))
        continue;
      if (this.register(value)) {
        this.current = value;
        // Say so when the keys they picked stopped being available.
        this.lost = !!wanted.length && value !== saved;
        return value;
      }
    }
    return null;
  }
  // While someone presses new keys, the old ones must not hide the window.
  pause() {
    if (this.current) this.globalShortcut.unregister(this.current);
  }
  resume() {
    if (!this.current || this.globalShortcut.isRegistered(this.current)) return;
    if (!this.register(this.current)) {
      // Another app may have claimed these keys while we were recording.
      this.current = null;
      this.lost = true;
    }
  }
  async change(value, save) {
    if (!this.parse(value)) {
      this.resume();
      return { error: "unsuitable" };
    }
    return this.put(value, save, await conflict(value, this.platform, this.run));
  }
  put(value, save, owner) {
    if (!this.parse(value)) return { error: "unsuitable" };
    // Restore the old keys first. Keep them until both registration and the
    // synchronous settings write have succeeded.
    const same = value === this.current;
    this.resume();
    if (owner || (same ? !this.current : !this.register(value)))
      return { error: "taken", owner };
    try {
      save?.(value);
    } catch {
      if (!same) this.globalShortcut.unregister(value);
      return { error: "unsaved" };
    }
    if (!same) this.pause();
    this.current = value;
    this.lost = false;
    return { value };
  }
  clear() {
    this.pause();
    this.current = null;
    this.lost = false;
  }
}
module.exports = { Hotkey, parse, labels, conflict, spoken };
