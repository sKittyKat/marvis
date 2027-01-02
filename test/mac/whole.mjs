// Marvis as a whole on a Mac: what he does without an AI, and with a stand-in for
// Claude that only does what this test tells it. Ends with pictures of how he looks.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { picture, start, wait } from "./app.mjs";

const [app, pics] = process.argv.slice(2);
fs.mkdirSync(pics, { recursive: true });
let good = 0,
  bad = 0;
const ok = (name, yes, more) => {
  yes ? good++ : bad++;
  console.log(yes ? "ok  " : "BAD ", name, yes ? "" : typeof more === "string" ? more.slice(0, 1500) : JSON.stringify(more)?.slice(0, 1500));
};
const until = async (fn, ms = 12000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(150)) {
    const got = await fn();
    if (got) return got;
  }
};
const one = await start(app, { voice: false });
const { main } = one;
try {
  const bar = await one.page("bar.html");
  await main.run(`(() => {
    const e = require("electron"), at = e.app.getAppPath() + "/app/", req = (f) => process.mainModule.require(at + f);
    globalThis.t = { claude: [], ends: [], calls: [], results: [] };
    const W = req("pop-windows.js").PopWindows.prototype, make = W.make;
    W.make = function (how) { t.windows = this; return make.call(this, how); };
    const P = req("claude.js").ClaudePlan.prototype;
    P.link = async function () {
      t.live = this;
      let n = 0;
      this.server.send = (x) => t.results.push(x);
      this.server.request = async (method, p) => {
        if (method !== "turn/start") return {};
        const id = "c" + ++n, text = p.input.at(-1).text;
        t.claude.push({ text, about: this.server.about?.(text, n === 1) });
        const tell = (method, params) => this.server.onEvent({ method, params: { threadId: "claude", ...params } });
        setTimeout(async () => {
          for (const { tool, args } of t.calls.splice(0)) await this.receive({ id: "x" + ++n, method: "item/tool/call", params: { threadId: "claude", turnId: id, tool, arguments: args } });
          tell("item/completed", { turnId: id, item: { type: "agentMessage", text: "Claude says hi." } });
          tell("turn/completed", { turn: { id, status: "completed" } });
        }, 60);
        return { turn: { id } };
      };
      this.threadId = "claude";
    };
  })()`);
  const s = `(() => { const b = e.BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("bar.html")).webContents, own = b.send.bind(b); b.send = (...x) => { if (x[1] === "end") t.ends.push({ kind: x[2]?.kind, text: x[2]?.text || x[2]?.title || "" }); return own(...x); }; })()`;
  await main.run(`(() => { const e = require("electron"); ${s} })()`);
  const ask = async (text, limit = 25000) => {
    const [ends, claude] = await main.run("[t.ends.length, t.claude.length]");
    const from = Date.now();
    await bar.run(`marvis.send("command", ${JSON.stringify(text)})`);
    await until(async () => (await main.run("t.ends.length")) > ends, limit);
    const [end, asked] = await main.run("[t.ends.at(-1), t.claude.length]");
    console.log(`   > ${text}\n     ${asked > claude ? "[Claude] " : ""}${end?.text} (${Date.now() - from} ms)`);
    return { text: end?.text || "", claude: asked > claude };
  };
  const open = () => main.run(`t.live ? t.live.apps.hands.ask("windows") : null`);
  const window = async (exe) => (await open())?.windows.find((w) => w.exe === exe);
  const result = () => main.run("t.results.at(-1)?.result?.contentItems?.[0]?.text");

  // ---- Without an AI
  await wait(2500);
  let r = await ask("open TextEdit");
  ok("opens an app at once", !r.claude && /TextEdit/.test(r.text), r);
  await wait(1500);
  execFileSync("osascript", ["-e", 'tell application "TextEdit" to make new document with properties {text:"A few words"}']);
  await main.run(`t.calls.push({ tool: "apps", args: { steps: [{ do: "read" }] } })`);
  r = await ask("what is in the window in front of me right now");
  ok("Claude gets the window as text", r.claude && /A few words/.test(await result()), await result());
  const told = await main.run("t.claude.at(-1).about + JSON.stringify(t.live.server.tools || '')");
  ok("and hears about a Mac", !/Windows computer|powershell/i.test(told), told.slice(0, 600));
  await main.run(`t.calls.push({ tool: "apps", args: { steps: [{ do: "keys", keys: "cmd+a" }, { do: "press", name: "Format > Font > Bold" }] } })`);
  r = await ask("make all of it bold please");
  ok("keys and menus", /./.test(await result()) && !/didn’t work/.test(await result()), await result());
  await main.run(`t.calls.push({ tool: "apps", args: { steps: [{ do: "script", app: "shell", text: "sw_vers -productName; echo $((6*7))" }] } })`);
  await ask("which system is this, ask the shell");
  ok("the shell", /macOS[\s\S]*42/.test(await result()), await result());
  await main.run(`t.calls.push({ tool: "apps", args: { steps: [{ do: "script", app: "applescript", text: 'tell application "TextEdit" to get text of document 1' }] } })`);
  await ask("read the document with its own scripting");
  ok("AppleScript", /A few words/.test(await result()), await result());
  await main.run(`t.calls.push({ tool: "apps", args: { steps: [{ do: "see" }] } })`);
  await ask("how does the document look");
  const seen = await main.run("JSON.stringify(t.results.at(-1)?.result?.contentItems?.map((x) => x.type + ' ' + (x.text || '').slice(0, 200) + ' ' + (x.imageUrl || '').length))");
  ok("looks at a window", /\d{5,}/.test(seen), seen);
  for (const [words, test] of [
    ["minimize TextEdit", (w) => w?.minimized],
    ["bring back TextEdit", (w) => w && !w.minimized],
    ["put TextEdit on the left", (w) => w && w.x < 20],
    ["make the volume 40 percent", () => true],
    ["scroll down", () => true],
  ]) {
    r = await ask(words);
    await wait(900);
    ok(words, !r.claude && test(await window("TextEdit")), { r, now: await window("TextEdit") });
  }
  r = await ask("open bluetooth settings");
  ok("a page of the settings", !r.claude && (await until(() => window("System Settings"), 9000)), r);

  // ---- Files before he changes them, and back
  const file = path.join(process.env.RUNNER_TEMP || "/tmp", "price list.txt");
  fs.writeFileSync(file, "before");
  await main.run(`t.calls.push({ tool: "apps", args: { steps: [{ do: "script", app: "shell", text: ${JSON.stringify(`echo after > "${file}"`)} }] } })`);
  await ask("change the price list");
  ok("a shell script changes a file", fs.readFileSync(file, "utf8").trim() === "after", await result());
  r = await ask("undo that");
  ok("and it comes back", /Undone/.test(r.text) && fs.readFileSync(file, "utf8") === "before", r);

  // ---- His own windows
  r = await ask("show me my cpu and memory usage in a pop up");
  ok("a live pop-up", !r.claude, r);
  await ask("take a note: the client wants a darker blue");
  await ask("add call Maya tomorrow at 3 to my to-do list");
  await main.run(`t.live.choices.pick({ title: "Which poster?", items: [1, 2, 3].map((n) => ({ name: "Version " + n, picture: require("electron").nativeImage.createFromPath(${JSON.stringify(path.resolve("assets/icon.png"))}).resize({ width: 300 }).toDataURL() })) })`);
  await wait(3500);
  const boards = await main.run(`[...t.windows.all].length`);
  ok("four windows of his own", boards === 4, String(boards));
  await bar.run(`marvis.send("command", "how are you")`);
  await wait(2500);
  picture(pics + "/windows.png");
  await bar.run(`openSettings?.("voice")`);
  await wait(1800);
  picture(pics + "/settings.png");
  await bar.run(`go?.("main")`);
  await wait(1200);
  picture(pics + "/settings-main.png");
  console.log("     memory", await main.run(`require("electron").app.getAppMetrics().map((x) => x.type + " " + Math.round(x.memory.workingSetSize / 1000)).join(", ")`));
} catch (error) {
  bad++;
  console.log("STOPPED", error.message);
  picture(pics + "/stopped.png");
} finally {
  await one.stop();
  console.log(`${good} right, ${bad} wrong\n--- he said\n` + one.said().slice(-2500));
  process.exit(bad ? 1 : 0);
}
