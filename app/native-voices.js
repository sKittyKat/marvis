// Windows' own voices, for the words of a language in its lessons. Each of them
// was recorded from somebody who grew up with it, so what people copy is right.
// Marvis's own voice speaks every language, but with the melody of English.
const { spawn } = require("node:child_process");
const { existsSync } = require("node:fs");
const { finished } = require("./even");

class NativeVoices {
  constructor({ file, start = spawn } = {}) {
    Object.assign(this, { file, start, next: 1, waiting: new Map(), languages: new Set() });
  }
  has(code) {
    return this.languages.has(code);
  }
  // Ready once it has told which languages there are.
  open() {
    if (this.child || !existsSync(this.file)) return this.ready ?? Promise.resolve();
    const child = (this.child = this.start(this.file, [], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] }));
    let left = Buffer.alloc(0);
    this.ready = new Promise((resolve) => {
      const over = () => {
        if (this.child === child) this.child = this.ready = undefined;
        for (const heard of this.waiting.values()) heard(Buffer.alloc(0));
        this.waiting.clear();
        resolve();
      };
      child.once("error", over);
      child.once("exit", over);
      child.stdin.on("error", () => {});
      child.stdout.on("data", (data) => {
        left = Buffer.concat([left, data]);
        while (left.length >= 8 && left.length >= 8 + left.readInt32LE(4)) {
          const number = left.readInt32LE(0);
          const body = left.subarray(8, 8 + left.readInt32LE(4));
          left = left.subarray(8 + body.length);
          if (number) this.waiting.get(number)?.(body), this.waiting.delete(number);
          else (this.languages = new Set(body.toString().split(" ").filter(Boolean))), resolve();
        }
      });
    });
    return this.ready;
  }
  close() {
    this.child?.stdin.end();
    this.child = this.ready = undefined;
  }
  // Words as SSML, and back comes their sound.
  async say(words, code, speed = 1) {
    await this.open();
    if (!this.child) throw Error("The native voice isn't there.");
    const number = this.next++;
    const wav = await new Promise((resolve) => {
      this.waiting.set(number, resolve);
      this.child.stdin.write([number, code, speed, Buffer.from(words).toString("base64")].join("\t") + "\n");
    });
    const at = wav.indexOf("data", 12, "latin1") + 8;
    if (at < 20) throw Error("The native voice didn't say that.");
    const rate = wav.readUInt32LE(24);
    const samples = Float32Array.from({ length: (Math.min(wav.length, at + wav.readUInt32LE(at - 4)) - at) >> 1 }, (_, i) => wav.readInt16LE(at + i * 2) / 32768);
    return { sound: finished(samples, rate), rate };
  }
}
module.exports = { NativeVoices };
