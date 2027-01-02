// Starts Marvis.app on a Mac for a test, with a profile of its own, and talks to
// its main process and its pages.
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const seen = new Map();
async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(Error("No connection to " + url));
  });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    waiting.get(message.id)?.(message);
  };
  const ask = (method, params) =>
    new Promise((resolve) => {
      waiting.set(++id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  return {
    close: () => ws.close(),
    ask,
    run: async (expression) => {
      const { result, error } = await ask("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, includeCommandLineAPI: true });
      if (error || result.exceptionDetails) throw Error(error?.message || result.exceptionDetails.exception?.description || "failed");
      return result.result.value;
    },
  };
}
export async function start(app, settings = {}, { port = 9400, args = [] } = {}) {
  const data = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || "/tmp", "marvis-"));
  fs.writeFileSync(path.join(data, "preferences.json"), JSON.stringify({ localVoice: true, onboarded: true, reviewMode: "never", language: "en", setupStep: "", provider: "claude", voice: false, autoListen: false, automaticUpdates: false, wakePhrase: false, fastTalk: false, callName: false, ...settings }));
  const said = [];
  const child = spawn(path.join(app, "Contents/MacOS/Marvis"), [`--remote-debugging-port=${port}`, `--inspect=${port + 1}`, `--user-data-dir=${data}`, "--mute-audio", "--login", ...args], { stdio: ["ignore", "pipe", "pipe"] });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (part) => said.push(String(part)));
  let over;
  child.once("exit", (code, signal) => (over = `${code ?? signal}`));
  const list = async (at) => {
    for (let i = 0; i < 100; i++) {
      if (over) throw Error(`It ended with ${over}.\n${said.join("").slice(-3000)}`);
      const got = await fetch(`http://127.0.0.1:${at}/json`).then((res) => res.json(), () => null);
      if (got?.length) return got;
      await wait(300);
    }
    throw Error(`Nothing at ${at}.\n${said.join("").slice(-3000)}`);
  };
  const main = await connect((await list(port + 1))[0].webSocketDebuggerUrl);
  return {
    data,
    said: () => said.join(""),
    over: () => over,
    main,
    page: async (name) => {
      for (let i = 0; i < 60; i++) {
        const one = (await list(port)).find(({ url }) => url.includes(name));
        if (one) {
          if (!seen.has(one.id)) seen.set(one.id, await connect(one.webSocketDebuggerUrl));
          return seen.get(one.id);
        }
        await wait(250);
      }
      throw Error("There is no " + name);
    },
    stop: async () => {
      main.close();
      child.kill();
      await wait(800);
      if (!over) child.kill("SIGKILL");
    },
  };
}
export const picture = (file) => execFileSync("screencapture", ["-x", file]);
