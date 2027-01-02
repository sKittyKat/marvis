// The part that works in other apps, on a real Mac with Apple's own apps and a
// browser. It only touches what it opened itself.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { wait } from "./app.mjs";

const [app, pics] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const { Hands } = require("../../app/hands.js");
const hands = new Hands({ file: path.join(app, "Contents/Resources/hands/marvis-hands") });
fs.mkdirSync(pics, { recursive: true });
let good = 0,
  bad = 0;
const ok = (name, yes, more) => {
  yes ? good++ : bad++;
  console.log(yes ? "ok  " : "BAD ", name, yes ? "" : typeof more === "string" ? more : JSON.stringify(more)?.slice(0, 1500));
};
const ask = async (op, more) => {
  const from = performance.now();
  try {
    return await hands.ask(op, more);
  } catch (error) {
    return { error: error.message };
  } finally {
    const ms = Math.round(performance.now() - from);
    if (ms > 1500) console.log(`     ${op} took ${ms} ms`);
  }
};
const shell = (...args) => {
  try {
    return execFileSync(...args, { encoding: "utf8", timeout: 15000 });
  } catch (error) {
    return error.message;
  }
};
const until = async (fn, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(250)) {
    const got = await fn();
    if (got) return got;
  }
};
const find = (exe, title) => until(async () => (await ask("windows")).windows?.find((w) => w.exe === exe && (!title || w.title.includes(title))));
const number = (text, line) => Number(text?.split("\n").find((one) => one.includes(line))?.match(/(\d+) /)?.[1]);

setTimeout(() => {
  console.log("TIMEOUT", good, bad);
  process.exit(1);
}, 120000).unref();
const ready = await ask("ready");
console.log("allowed:", JSON.stringify(ready));
ok("it may work in other apps", ready.trusted, ready);

// ---- TextEdit: a Mac app
const file = path.join(process.env.RUNNER_TEMP || "/tmp", "letter.txt");
fs.writeFileSync(file, "Hello from the first line.\n");
shell("open", ["-a", "TextEdit", file]);
const edit = await find("TextEdit", "letter");
ok("sees the window of TextEdit", edit && edit.w > 100 && !edit.minimized && !edit.aside, await ask("windows"));
let seen = await ask("read", { window: edit?.window });
console.log(seen.text || seen.error);
ok("reads its text and its menus", /field.*Hello from the first line/.test(seen.text) && /menu item “File”/.test(seen.text), seen);
const field = number(seen.text, "Hello from");
let out = await ask("type", { ref: field, text: "And a second one.", add: true });
ok("adds to a text", out.ok && /first line\.\s*And a second one/.test(out.value), out);
out = await ask("type", { ref: field, text: "All new: ä, 你好, 🙂\nsecond line" });
ok("writes a new one, with any letters", out.ok && !out.borrowed && /All new: ä, 你好, 🙂/.test(out.value), out);
out = await ask("keys", { window: edit?.window, ref: field, keys: "cmd+a" });
ok("presses keys", out.ok, out);
out = await ask("locate", { window: edit?.window, name: "Format > Font > Bigger" });
ok("finds something deep in the menus", out.ref, out);
out = await ask("press", { ref: number((await ask("read", { window: edit?.window })).text, "“Edit”") });
await wait(500);
let after = await ask("after", { window: edit?.window });
ok("opens a menu and sees what is in it", out.ok && /Select All/.test(after.text), { out, after });
await ask("keys", { window: edit?.window, keys: "escape" });
out = await ask("locate", { window: edit?.window, name: "File > Save" });
ok("saves through the menu", (await ask("press", { ref: out.ref })).ok && (await until(() => /All new/.test(fs.readFileSync(file, "utf8")), 5000)), { out, now: fs.readFileSync(file, "utf8") });
for (const how of ["left", "maximize", "restore", "minimize"]) {
  out = await ask("window", { window: edit?.window, how });
  await wait(700);
  const now = (await ask("windows")).windows?.find((w) => w.window === edit?.window);
  console.log("    ", how, JSON.stringify(now && [now.x, now.y, now.w, now.h, now.minimized]));
  ok("window: " + how, out.ok && now && (how !== "minimize" || now.minimized), { out, now });
}
await ask("window", { window: edit?.window, how: "front" });
await wait(600);
ok("brings it to the front", (await ask("windows")).front === edit?.window, await ask("windows"));
const shot = await ask("picture", { window: edit?.window, max: 900 });
if (shot.image) fs.writeFileSync(path.join(pics, "textedit.jpg"), Buffer.from(shot.image, "base64"));
ok("takes a picture of a window", shot.image?.length > 3000, shot);
ok("it isn't blank", (await ask("blank", { window: edit?.window })).blank === false);

// ---- A question that comes up over a window
await ask("type", { ref: field, text: "Not saved yet" });
out = await ask("locate", { window: edit?.window, name: "File > Save As…" });
if (!out.ref) out = await ask("locate", { window: edit?.window, name: "File > Duplicate" });
await ask("keys", { window: edit?.window, keys: "cmd+p" });
const sheet = await until(async () => (await ask("windows")).windows?.find((w) => w.owner === edit?.window), 8000);
const under = (await ask("windows")).windows?.find((w) => w.window === edit?.window);
ok("a sheet is a window of its own, and the one below is blocked", sheet && under?.blocked, { sheet, under });
if (sheet) {
  seen = await ask("read", { window: sheet.window });
  console.log(seen.text?.slice(0, 1200) || seen.error);
  ok("reads the sheet", /button “Cancel”/.test(seen.text), seen);
  out = await ask("press", { ref: number(seen.text, "“Cancel”") });
  await wait(900);
  ok("and closes it", out.ok && !(await ask("windows")).windows?.some((w) => w.window === sheet.window), out);
}

// ---- A browser with a page of our own
const page = path.join(process.env.RUNNER_TEMP || "/tmp", "shop.html");
fs.writeFileSync(page, `<!doctype html><title>Shop page</title><body style="font:20px sans-serif"><h1>Order</h1><label>Name <input id=n></label><label>Size <select id=s><option>Small<option>Medium<option>Large</select></label><label><input type=checkbox id=c> Gift</label><label>Secret <input type=password></label><button onclick="o.textContent='Ordered '+n.value+' '+s.value+' '+c.checked">Order now</button><p id=o></p><div style="height:3000px"></div><p>The end</p>`);
const profile = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || "/tmp", "chrome-"));
// Otherwise macOS first asks whether an app from the internet may open.
shell("sudo", ["xattr", "-dr", "com.apple.quarantine", "/Applications/Google Chrome.app"]);
shell("open", ["-na", "Google Chrome", "--args", "--user-data-dir=" + profile, "--no-first-run", "--no-default-browser-check", "--use-mock-keychain", "--password-store=basic", "--window-size=1000,640", "file://" + page]);
const web = await find("chrome", "Shop page");
ok("sees Chrome", web, { windows: await ask("windows"), runs: shell("bash", ["-c", "ps ax | grep -i chrome | head -5"]) });
if (!web) shell("screencapture", ["-x", path.join(pics, "no-chrome.png")]);
if (web) {
  await wait(1500);
  seen = await ask("read", { window: web.window });
  console.log(seen.text?.slice(0, 2600) || seen.error);
  ok("reads the page", /button “Order now”/.test(seen.text) && /password/.test(seen.text), seen.error);
  const named = async (name, role) => (await ask("locate", { window: web.window, name, role })).ref;
  out = await ask("type", { ref: await named("Name", "field"), text: "Maya" });
  ok("types in a page", out.ok && out.sure, out);
  out = await ask("choose", { ref: await named("Size", "choice"), text: "Large" });
  ok("chooses in a page", out.ok, out);
  out = await ask("press", { ref: await named("Gift", "checkbox") });
  ok("ticks a box", out.ok, out);
  out = await ask("press", { ref: await named("Order now", "button") });
  after = await ask("after", { window: web.window });
  ok("presses a button, and sees what came of it", /Ordered Maya Large true/.test(after.text), { out, after });
  out = await ask("type", { ref: await named("Secret", "field"), text: "x" });
  ok("never types a password", /password/.test(out.error), out);
  out = await ask("scroll", { window: web.window, how: "down" });
  ok("scrolls a page", out.ok, out);
  out = await ask("tabs", { window: web.window });
  ok("knows its tabs", out.names?.length === 1 && /Shop page/.test(out.chosen || out.names[0]), out);
  const look = await ask("picture", { window: web.window, max: 1100 });
  if (look.image) fs.writeFileSync(path.join(pics, "chrome.jpg"), Buffer.from(look.image, "base64"));
}

// ---- The rest
out = await ask("files", { find: "letter" });
ok("looks for files", Array.isArray(out.files), out);
out = await ask("volume", { level: 30 });
console.log("     volume", JSON.stringify(out));
out = await ask("programs", {});
ok("knows what is busy", Array.isArray(out.programs), out);
out = await ask("programs", { names: ["Google Chrome"], files: true });
ok("and how a program was started", out.programs?.some((one) => /user-data-dir/.test(one.command)), out);
out = await ask("put", { text: "copied by a test" });
ok("the clipboard, there and back", (await ask("copied", { since: 0 })).text === "copied by a test", out);
out = await ask("script", { app: "applescript", code: 'return "six times seven is " & (6 * 7)' });
ok("AppleScript", out.text === "six times seven is 42", out);
out = await ask("script", { app: "applescript", code: 'tell application "Finder" to return name of startup disk' });
ok("scripting another app", out.text, out);
console.log("     mic", JSON.stringify(await ask("mic")), "screen", JSON.stringify(await ask("screen")), "weight", JSON.stringify(await ask("weight")));
out = await ask("window", { window: web?.window, how: "close" });
await wait(900);
ok("closes a window", out.ok && !(await ask("windows")).windows?.some((w) => w.window === web?.window), out);
shell("pkill", ["-f", profile]);
shell("osascript", ["-e", 'tell application "TextEdit" to quit saving no']);
hands.close();
console.log(`${good} right, ${bad} wrong`);
setTimeout(() => process.exit(bad ? 1 : 0), 1700);
