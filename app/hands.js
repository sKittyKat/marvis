// Runs the small program that reads and works other apps' windows. It keeps
// running with Marvis, so a request doesn't wait for it to start.
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { existsSync } = require("node:fs");
const { join } = require("node:path");

class Hands {
  seq = 0;
  // The program that runs now, and who waits for its answers.
  link = { waiting: new Map() };
  constructor({
    file = join(process.resourcesPath || "", "hands", process.platform === "win32" ? "marvis-hands.exe" : "marvis-hands"),
    start = spawn,
  } = {}) {
    Object.assign(this, { file, start });
  }
  get available() {
    return (process.platform === "win32" || process.platform === "darwin") && existsSync(this.file);
  }
  // The first read of a kind loads parts of Windows. Get that over with.
  warm() {
    if (this.available && !this.link.child) this.ask("ready").catch(() => {});
  }
  // Whether nothing waits for it. Small looks around never stand behind a long step.
  get idle() {
    return !this.link.waiting.size;
  }
  get child() {
    return this.link.child;
  }
  // What runs now goes on with a request of its own, and keeps all it knows of
  // the windows. This one starts anew.
  split() {
    const other = Object.assign(Object.create(Hands.prototype), this);
    this.link = { waiting: new Map() };
    return other;
  }
  // Takes that one over, once the other request is through.
  join(other) {
    this.close();
    this.link = other.link;
    this.seq = Math.max(this.seq, other.seq);
    other.link = { waiting: new Map() };
  }
  open() {
    const { link } = this;
    if (link.child) return link.child;
    // Its own windows are left out, so it can never answer Marvis's questions.
    const child = this.start(this.file, [String(process.pid)], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const gone = () => link.child === child && this.close(link);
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
      else link.waiting.get(answer?.id)?.(answer);
    });
    return (link.child = child);
  }
  ask(op, more = {}, { signal, limit = 20000 } = {}) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(Error("Cancelled"));
      const { link } = this;
      const id = ++this.seq;
      const end = (settle, value) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", stop);
        link.waiting.delete(id);
        settle(value);
      };
      const stop = () => end(reject, Error("Cancelled"));
      const timer = setTimeout(() => {
        end(reject, Error("That app didn’t answer. It may be busy."));
        // An app that hangs can hold on to it. A new one starts clean.
        this.close(link);
      }, limit);
      signal?.addEventListener("abort", stop, { once: true });
      link.waiting.set(id, (answer) =>
        answer.error ? end(reject, Error(answer.error)) : end(resolve, answer),
      );
      try {
        this.open().stdin.write(JSON.stringify({ id, op, ...more }) + "\n");
      } catch (error) {
        end(reject, error);
      }
    });
  }
  close(link = this.link) {
    const { child } = link;
    link.child = null;
    // It puts windows back the way they were and ends by itself.
    child?.stdin.end();
    if (child) setTimeout(() => child.kill(), 1500).unref();
    for (const answer of [...link.waiting.values()])
      answer({ error: "That app didn’t answer. Read the window again." });
  }
}
module.exports = { Hands };
