// New windows and pop-ups: which of them belong to what is being done, and
// which one an app that was just started ends up with. This only thinks about
// the list of windows. It reads, presses and asks nothing.
const { plain } = require("./apps");

const browsers = /chrom|safari|msedge|edge|firefox|brave|opera|vivaldi|\barc\b|feather|browser|\bzen\b/i;
// Windows opens these for whichever app needs them.
const helpers = /^(?:UserNotificationCenter|universalAccessAuthWarn|SecurityAgent|CoreServicesUIAgent|PickerHost|OpenWith|WerFault|consent|CredentialUIBroker|msiexec|rundll32|dllhost)$/i;
// One of these runs windows for many apps, so sharing it means nothing.
const shared = /^(?:explorer|ApplicationFrameHost|dllhost|rundll32|svchost)$/i;
const maker = /^(?:adobe|microsoft|google|autodesk|nvidia|the|my|app|application|program|windows)$/;
const words = (text) => {
  const all = plain(String(text ?? "")).split(" ").filter((w) => w && !/^\d+$/.test(w));
  const own = all.filter((w) => !maker.test(w));
  return own.length ? own : all;
};
// Whether that is the app somebody named: “Premiere” is “Adobe Premiere Pro 2027”.
function named(w, names) {
  const app = new Set(words(`${w.exe} ${w.app}`));
  // A page about Premiere isn't Premiere. Only where one program shows windows of
  // many does the title tell which.
  const all = shared.test(w.exe || "") || !w.exe ? new Set([...app, ...words(w.title)]) : app;
  return names.some((name) => {
    const wanted = words(name);
    return wanted.length > 0 && (wanted.every((x) => all.has(x)) || wanted.some((x) => x.length >= 5 && app.has(x)));
  });
}
const browser = (w) => browsers.test(`${w.exe} ${w.app}`);

// Everything a request has to do with: its windows, and the programs behind them.
class Task {
  windows = new Set();
  pids = new Set();
  exes = new Set();
  add(w) {
    if (!w) return;
    this.windows.add(w.window);
    if (shared.test(w.exe || "")) return;
    if (w.pid) this.pids.add(w.pid);
    if (w.exe) this.exes.add(w.exe.toLowerCase());
  }
  // Why a new window belongs to it, or nothing if it doesn't.
  why(w, { start, acted = 0, now = Date.now() } = {}) {
    if (this.windows.has(w.window)) return "known";
    if (w.owner && this.windows.has(w.owner)) return "owned";
    if (!shared.test(w.exe || "")) {
      if (w.pid && this.pids.has(w.pid)) return "app";
      if (w.parent && this.pids.has(w.parent)) return "child";
      if (this.exes.has((w.exe || "").toLowerCase())) return "app";
    }
    if (start && belongs(w, start)) return "started";
    if (helpers.test(w.exe || "") && now - acted < 10000) return "helper";
  }
}
// Whether a window came from starting something. `start` is what was started:
// its names, when, and whether it is a web page or a file.
function belongs(w, start) {
  if (start.known.has(w.window)) return false;
  if (start.link) return browser(w);
  if (named(w, start.names)) return true;
  if (start.file && plain(w.title).includes(plain(start.file))) return true;
  if (start.pids?.has(w.pid) || start.pids?.has(w.parent)) return true;
  // A program that didn't run before. Its name can be quite another one.
  return !!w.began && w.began >= start.at - 300 && !shared.test(w.exe || "") && !helpers.test(w.exe || "");
}
// A picture that shows while an app loads: no title bar, and nothing it blocks.
// Premiere shows two of them, where one belongs to the other.
const splash = (w, all) => {
  if (!(w.bare || w.aside)) return false;
  const on = w.owner && all.find((x) => x.window === w.owner);
  return !on || (on !== w && on.owner !== w.window && splash(on, all));
};
// The pop-up a window waits for. The list goes from front to back.
function blocker(w, all) {
  if (!w?.blocked) return;
  const at = all.indexOf(w);
  const free = all.filter((x) => x !== w && !x.blocked && !x.minimized);
  return (
    free.find((x) => x.owner === w.window) ||
    free.find((x) => x.pid === w.pid && all.indexOf(x) < at) ||
    undefined
  );
}
// The window that a pop-up without a title lies on, such as Premiere's start
// screen. That one covers the whole app, but the app isn't blocked by it.
function over(w, all) {
  if (!w.aside || !w.owner || w.minimized) return;
  const on = all.find((x) => x.window === w.owner);
  if (!on || on.minimized || all.indexOf(on) < all.indexOf(w)) return;
  const wide = Math.min(w.x + w.w, on.x + on.w) - Math.max(w.x, on.x);
  const high = Math.min(w.y + w.h, on.y + on.h) - Math.max(w.y, on.y);
  if (wide <= 0 || high <= 0) return;
  const x = on.x + on.w / 2;
  const y = on.y + on.h / 2;
  const middle = x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h;
  return middle || wide * high >= on.w * on.h * 0.25 ? on : undefined;
}
// What an app has to show for itself by now: its window, only a sign that it
// loads, or nothing yet.
function arrived(all, start) {
  let its = all.filter((w) => belongs(w, start));
  // An app can start helpers that show a window of their own for a moment.
  // Its own window counts, even if that is only a loading picture so far.
  const own = start.app ? its.filter((w) => named(w, start.names)) : [];
  if (own.length) its = own;
  const real = its.filter((w) => !splash(w, all) && !w.minimized);
  if (!real.length) return { loading: its };
  const main = real.find((w) => w.blocked) || real.filter((w) => !w.owner).sort((a, b) => b.w * b.h - a.w * a.h)[0] || real[0];
  return { main, popup: blocker(main, all), key: real.map((w) => w.window + ":" + !!w.blocked).sort().join() };
}
// The window that took over from one that is gone.
function heir(gone, all, before) {
  if (!gone || shared.test(gone.exe || "")) return;
  const same = all.filter((w) => !w.aside && !w.blocked && (w.pid === gone.pid || (w.exe && w.exe === gone.exe)));
  return same.find((w) => !before?.has(w.window)) || (same.length === 1 ? same[0] : undefined);
}
// An answer that hands the search for a window, or a pop-up, back to the person.
const about = /\b(?:windows?|tabs?|pop-?ups?|dialogs?|dialogue|prompts?|splash|screens?|message box)\b/i;
const hands =
  /\b(?:where|which (?:window|tab|one|screen)|is (?:it|that|the \w+(?: \w+)?) (?:open|visible|there|showing)|do you (?:see|want|need)|did (?:it|a|the)\b|can you (?:see|tell|click|close|bring|open|switch|point|check|confirm)|could you|should i|shall i|would you like|want me to|let me know|tell me|please (?:click|close|bring|open|switch|point|check|confirm|dismiss)|bring (?:it|the)|once (?:it|the|you))\b/i;
// Things only the person should decide, so saying so is right.
const theirs = /\b(?:password|passcode|sign(?:ed|ing)?[ -]?in|log(?:ged|ging)?[ -]?in|pay|purchase|buy|subscri|licen[sc]e|agree|accept|terms|delet|unsaved|discard|los(?:e|ing)|overwrit|replac)/i;
const handsBack = (reply) => {
  const text = String(reply || "");
  return about.test(text) && !theirs.test(text) && (/\?/.test(text) ? hands.test(text) : /\b(?:let me know|tell me|please|could you|can you|once (?:it|the|you))\b/i.test(text) && hands.test(text));
};

module.exports = { Task, belongs, named, splash, blocker, over, arrived, heir, handsBack, browser };
