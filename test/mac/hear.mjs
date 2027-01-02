// Hearing and speaking on a Mac: the small speech model that comes with him, his
// own voice, and the strong model with the program that runs it.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { start, wait } from "./app.mjs";
const [app] = process.argv.slice(2);
const temp = process.env.RUNNER_TEMP || "/tmp";
let good = 0,
  bad = 0;
const ok = (name, yes, more = "") => {
  yes ? good++ : bad++;
  console.log(yes ? "ok  " : "BAD ", name, more);
};
const wav = path.join(temp, "said.wav");
execFileSync("say", ["-v", "Samantha", "-o", wav, "--data-format=LEI16@16000", "Open the project folder from yesterday and show me the last render."]);
const one = await start(app, { voice: true, chatFolder: path.join(temp, "models") }, { port: 9500, args: ["--login", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
try {
  await one.page("bar.html");
  await wait(1500);
  const run = (code) => one.main.run(`(async () => { const e = require("electron"), at = e.app.getAppPath() + "/app/", req = (f) => process.mainModule.require(at + f), fs = require("fs"), path = require("path"); ${code} })()`);
  const hear = `const { transcribe } = req("local-services.js"); const from = performance.now(); const said = await transcribe("data:audio/wav;base64," + fs.readFileSync(${JSON.stringify(wav)}).toString("base64"), fetch, new AbortController().signal, "en", (x) => x); return [said, Math.round(performance.now() - from)];`;
  let [said, ms] = await run(hear);
  ok("hears with the small model", /project folder/i.test(said), `${ms} ms: ${said}`);
  const sound = await run(`const { Speaker } = req("voice.js"); const s = new Speaker(process.resourcesPath + "/voice", { name: "george" }); const from = performance.now(); let first, size = 0; for await (const part of s.say("Hello, I am Marvis, and this is how I sound on a Mac.", new AbortController().signal)) { first ??= Math.round(performance.now() - from); size += part.length ?? part.byteLength; } s.close(); return [s.available(), first, size];`);
  ok("speaks with his own voice", sound[0] && sound[2] > 30000, JSON.stringify(sound));
  const ears = await run(`const { Ears } = req("ears.js"); const m = process.mainModule; const made = new Ears({ start: async () => "small", pause() {}, close() {}, available: () => true }, { folder: () => ${JSON.stringify(path.join(temp, "models/ears"))}, fork: (f, a) => e.utilityProcess.fork(f, a, { serviceName: "ears" }) }); fs.mkdirSync(${JSON.stringify(path.join(temp, "models/ears"))}, { recursive: true }); await made.get(); const from = performance.now(); const url = await made.start(); const began = Math.round(performance.now() - from); if (url === "small") return ["", made.problem || "didn't start"]; const form = new FormData(); form.append("file", new Blob([fs.readFileSync(${JSON.stringify(wav)})]), "a.wav"); const at2 = performance.now(); const got = await (await fetch(url + "/inference", { method: "POST", body: form })).json(); made.close(); return [got.text, began, Math.round(performance.now() - at2), got.sure];`);
  ok("hears with the strong model", /project folder/i.test(ears[0]), JSON.stringify(ears));
  const other = await run(`const { World } = req("world.js"), { getRuntime, runs } = req("ears.js"); const dir = ${JSON.stringify(path.join(temp, "models"))}; const w = new World({ folder: () => dir + "/voice-more", runtime: () => [dir + "/ears", dir + "/voice-more"].find(runs), getRuntime, fork: (f, a) => e.utilityProcess.fork(f, a, { serviceName: "voice" }) }); await w.get(); if (!w.active) return [w.problem]; const from = performance.now(); let first, size = 0; for await (const part of w.say("はい、できました。ファイルはフォルダーにあります。", "ja", 5, new AbortController().signal)) { first ??= Math.round(performance.now() - from); size += part.length; } w.close(); return [first, size];`);
  ok("speaks Japanese", other[1] > 60000, JSON.stringify(other));
  ok("sees the key that is held for push to talk", (await run(`const { isDown } = req("talk.js"); return isDown(0x77);`)) === false);
} catch (error) {
  bad++;
  console.log("STOPPED", error.message);
} finally {
  await one.stop();
  console.log(`${good} right, ${bad} wrong\n--- he said\n` + one.said().slice(-2000));
  process.exit(bad ? 1 : 0);
}
