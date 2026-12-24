// Runs the small program that reads and works other apps' windows. It keeps
// running with Marvis, so a request doesn't wait for it to start.
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { existsSync } = require("node:fs");
const { join } = require("node:path");

class Hands {
  waiting = new Map();
  seq = 0;
  constructor({
    file = join(process.resourcesPath || "", "hands", "marvis-hands.exe"),
    start = spawn,
  } = {}) {
    Object.assign(this, { file, start });
  }
  get available() {
    return process.platform === "win32" && existsSync(this.file);
  }
  // The first read of a kind loads parts of Windows. Get that over with.
  warm() {
    if (this.available && !this.child) this.ask("ready").catch(() => {});
  }
  open() {
    if (this.child) return this.child;
    // Its own windows are left out, so it can never answer Marvis's questions.
    const child = this.start(this.file, [String(process.pid)], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const gone = () => this.child === child && this.close();
    child.once("error", gone);
    child.once("exit", gone);
    child.stdin.on("error", gone);
    createInterface({ input: child.stdout }).on("line", (line) => {
      let answer;
      try {
        answer = JSON.parse(line);
      } catch {
        return;
      }
      // Something that happened, rather than an answer.
      if (answer?.event) this.event?.(answer);
      else this.waiting.get(answer?.id)?.(answer);
    });
    return (this.child = child);
  }
  ask(op, more = {}, { signal, limit = 20000 } = {}) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(Error("Cancelled"));
      const id = ++this.seq;
      const end = (settle, value) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        this.waiting.delete(id);
        settle(value);
      };
      const stop = () => end(reject, Error("Cancelled"));
      const timer = setTimeout(() => {
        end(reject, Error("That app didn’t answer. It may be busy."));
        // An app that hangs can hold on to it. A new one starts clean.
        this.close();
      }, limit);
      signal?.addEventListener("abort", stop, { once: true });
      this.waiting.set(id, (answer) =>
        answer.error ? end(reject, Error(answer.error)) : end(resolve, answer),
      );
      try {
        this.open().stdin.write(JSON.stringify({ id, op, ...more }) + "\n");
      } catch (error) {
        end(reject, error);
      }
    });
  }
  close() {
    const { child } = this;
    this.child = null;
    // It puts windows back the way they were and ends by itself.
    child?.stdin.end();
    if (child) setTimeout(() => child.kill(), 1500).unref();
    for (const answer of [...this.waiting.values()])
      answer({ error: "That app didn’t answer. Read the window again." });
  }
}
module.exports = { Hands };
