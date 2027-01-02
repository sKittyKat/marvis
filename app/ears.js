// The better ears: Parakeet Ultra, a speech model that runs on this computer.
// It hears about twice as well as the small one that comes with Marvis, and
// answers in a fraction of the time. That one stays as the fallback.
const fs = require("node:fs");
const { cpus } = require("node:os");
const path = require("node:path");
const { gunzipSync } = require("node:zlib");
const { download } = require("./download");

const from = "https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8/resolve/4b0343cafa24552cee726dedd0c36d7aaf97d87d/";
const model = [
  { name: "encoder.int8.onnx", size: 653312951, digest: "11c856ea0e80397aeff33bdb14ff80e7adf67d331da1797626a9c57b16aa1250" },
  { name: "decoder.int8.onnx", size: 11845274, digest: "1fab98fe6c12aded87d2da66272cc9e148d0a0044ce3850a12fe56302ec4a922" },
  { name: "joiner.int8.onnx", size: 6355277, digest: "8a71aaccfdba3d451775507a889afd2257d2e754463fd81095a8c8f290f924c2" },
  { name: "tokens.txt", size: 93939, digest: "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d" },
];
// The program that runs it, and the files in it that are needed.
const runtime = {
  url: "https://registry.npmjs.org/sherpa-onnx-win-x64/-/sherpa-onnx-win-x64-2.0.4.tgz",
  size: 9321134,
  algorithm: "sha512",
  encoding: "base64",
  digest: "Lf1A2KpglbuiGpGDZYmZmsCmo52VzpKJD/3UU2ZGbva1vx2SdrOy6regSTJEJ5+qLS+eyJTYZ6O78gwWNFPR3g==",
  files: ["sherpa-onnx.node", "sherpa-onnx-c-api.dll", "onnxruntime.dll", "onnxruntime_providers_shared.dll"],
};
if (process.platform === "darwin")
  Object.assign(runtime, {
    url: "https://registry.npmjs.org/sherpa-onnx-darwin-arm64/-/sherpa-onnx-darwin-arm64-2.0.4.tgz",
    size: 10822267,
    digest: "s4NckU2HXB+cdWVELMnSGcTEzPUXB4lHGipESIuCWnUdsLWE68YmGuxczykgaWqci5uHFp2Szd19YRcjsSAv4Q==",
    files: ["sherpa-onnx.node", "libsherpa-onnx-c-api.dylib", "libonnxruntime.dylib"],
  });
// Where there is a strong one: Windows on Intel or AMD, and Macs with an Apple chip.
const fits = (process.platform === "win32" && process.arch === "x64") || (process.platform === "darwin" && process.arch === "arm64");
// A second model for those who speak Indonesian too, also mixed with English.
const fromMore = "https://huggingface.co/csukuangfj2/sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25/resolve/68818b2313fe77bd06f6a7c5068ff3ef59d02b8a/";
const moreModel = [
  { name: "tokenizer/merges.txt", size: 1671853, digest: "8831e4f1a044471340f7c0a83d7bd71306a5b867e95fd870f74d0c5308a904d5" },
  { name: "tokenizer/vocab.json", size: 2776833, digest: "ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910" },
  { name: "tokenizer/tokenizer_config.json", size: 12487, digest: "4942d005604266809309cabc9f4e9cb89ce855d59b14681fdc0e1cc62ea26c4c" },
  { name: "conv_frontend.onnx", size: 44148281, digest: "d22dc4423e0940e49884e903d2ea2f7e5567c14fc1aed97e4e26d6b8f208ef9e" },
  { name: "encoder.int8.onnx", size: 182491662, digest: "60748d3e6744a57c9c91e1b17424a6c2990567e8adceb0783940c03ed98fa9d9" },
  { name: "decoder.int8.onnx", size: 755914231, digest: "4f6885be5959ae26af3089d38ee7972c5fafbeeb1cf8d5e76eab6d8b61ca5771" },
];
const moreSize = moreModel.reduce((sum, one) => sum + one.size, 0);
const size = model.reduce((sum, one) => sum + one.size, runtime.size);

// Takes some files out of a packed npm package.
function untar(packed, names) {
  const all = gunzipSync(packed, { maxOutputLength: 200e6 });
  const found = new Map();
  for (let at = 0; at + 512 <= all.length; ) {
    const name = all.toString("utf8", at, at + 100).replace(/\0.*$/s, "");
    if (!name) break;
    const length = parseInt(all.toString("ascii", at + 124, at + 136), 8) || 0;
    const base = name.slice(name.lastIndexOf("/") + 1);
    if (names.includes(base)) found.set(base, all.subarray(at + 512, at + 512 + length));
    at += 512 + Math.ceil(length / 512) * 512;
  }
  return found;
}

const threads = () => String(Math.min(4, Math.max(2, cpus().length >> 1)));

// The program alone, for the voices of other languages.
const runs = (dir) => runtime.files.slice(0, 3).every((name) => fs.existsSync(path.join(dir, name)));
async function getRuntime(dir, { signal, request } = {}) {
  const packed = path.join(dir, "runtime.tgz");
  await download(runtime, packed, { signal, request });
  for (const [name, data] of untar(fs.readFileSync(packed), runtime.files)) fs.writeFileSync(path.join(dir, name), data);
  fs.rmSync(packed, { force: true });
}

class Ears {
  // `folder` can change while Marvis runs, `second` is the small speech server.
  constructor(second, { folder, on = () => true, more = () => false, fork, changed = () => {}, request = fetch } = {}) {
    Object.assign(this, { second, folder, on, more, fork, changed, request });
  }
  // Beside the folder of the first one.
  get moreFolder() {
    return this.folder() + "-more";
  }
  get moreHere() {
    return moreModel.every(({ name, size }) => fs.statSync(path.join(this.moreFolder, name), { throwIfNoEntry: false })?.size === size);
  }
  get here() {
    const dir = this.folder();
    return [...model.map(({ name }) => name), ...runtime.files.slice(0, 3)].every((name) => fs.existsSync(path.join(dir, name)));
  }
  get active() {
    return fits && this.on() && !this.failed && this.here;
  }
  get incomplete() {
    return this.second.incomplete && !this.active;
  }
  get inferenceMs() {
    return this.child ? this.ms : this.second.inferenceMs;
  }
  // Where speech goes now. Whoever asks gets the small one if this can't run.
  async start() {
    if (this.closed) throw Error("Marvis is closing.");
    if (!this.active) {
      this.end();
      return this.second.start();
    }
    if (this.url) return this.url;
    this.starting ??= this.launch().finally(() => (this.starting = undefined));
    try {
      return await this.starting;
    } catch (error) {
      console.warn("Marvis's better ears didn't start.", error.message);
      // Not again and again. The next start of Marvis tries once more.
      if ((this.tries = (this.tries || 0) + 1) >= 2) this.failed = true;
      return this.second.start();
    }
  }
  get both() {
    return !!this.more() && this.moreHere;
  }
  // The second model hears again what the first one isn't sure of. It takes a
  // gigabyte, so it only runs while it is needed.
  other() {
    if (this.closed || !this.both) return Promise.reject(Error("There is none."));
    clearTimeout(this.otherOver);
    this.otherOver = setTimeout(() => this.endOther(), 600000);
    this.otherOver.unref?.();
    return (this.second_ ??= new Promise((resolve, reject) => {
      const child = (this.otherChild = this.fork(path.join(__dirname, "ears-host.js"), [this.folder(), threads(), this.moreFolder]));
      const gone = () => {
        if (this.otherChild === child) this.otherChild = this.second_ = undefined;
        reject(Error("It ended."));
      };
      child.once("message", ({ url }) => resolve(url));
      child.once("exit", gone);
    }));
  }
  endOther() {
    const { otherChild } = this;
    clearTimeout(this.otherOver);
    this.otherChild = this.second_ = undefined;
    otherChild?.kill();
  }
  launch() {
    return new Promise((resolve, reject) => {
      const child = (this.child = this.fork(path.join(__dirname, "ears-host.js"), [this.folder(), threads()]));
      const slow = setTimeout(() => done(Error("It took too long.")), 60000);
      const done = (error) => {
        clearTimeout(slow);
        if (this.child === child) this.child = this.url = undefined;
        child.kill();
        reject(error);
      };
      child.once("message", ({ url, ms }) => {
        clearTimeout(slow);
        this.ms = ms;
        this.tries = 0;
        // Both at once would only take memory.
        this.second.pause?.();
        resolve((this.url = url));
      });
      child.once("exit", (code) => done(Error("It ended with " + code + ".")));
    });
  }
  // Until somebody needs it again.
  rest() {
    if (this.starting) return;
    this.endOther();
    if (this.child) this.end();
    this.second.pause?.();
  }
  end() {
    const { child } = this;
    this.child = this.url = undefined;
    child?.kill();
  }
  close() {
    this.closed = true;
    this.end();
    this.endOther();
    this.stop?.abort();
    this.stopMore?.abort();
    this.second.close();
  }
  available() {
    return this.active || this.second.available();
  }
  report() {
    return { here: this.here, on: this.on(), runs: this.active, size, loading: this.loading, problem: this.problem, more: { here: this.moreHere, on: this.more(), size: moreSize, loading: this.loadingMore, problem: this.moreProblem }, can: fits };
  }
  // Gets it once, after they said so. A stopped download goes on where it was.
  async get() {
    if (this.stop || this.here) return;
    this.stop = new AbortController();
    const { signal } = this.stop;
    const dir = this.folder();
    this.problem = undefined;
    let done = 0;
    let told = 0;
    const progress = (have) => {
      this.loading = Math.min(0.99, (done + have) / size);
      if (Date.now() - told < 500) return;
      told = Date.now();
      this.changed();
    };
    try {
      for (const one of model) {
        await download({ ...one, url: from + one.name }, path.join(dir, one.name), { signal, progress, request: this.request });
        done += one.size;
      }
      const packed = path.join(dir, "runtime.tgz");
      await download(runtime, packed, { signal, progress, request: this.request });
      for (const [name, data] of untar(fs.readFileSync(packed), runtime.files)) fs.writeFileSync(path.join(dir, name), data);
      fs.rmSync(packed, { force: true });
      this.failed = false;
      this.tries = 0;
    } catch (error) {
      if (error.kind !== "cancelled") this.problem = error.kind || "failed";
    } finally {
      this.stop = this.loading = undefined;
      this.changed();
    }
  }
  cancel() {
    this.stop?.abort();
  }
  async getMore() {
    if (this.stopMore || this.moreHere) return;
    this.stopMore = new AbortController();
    const { signal } = this.stopMore;
    this.moreProblem = undefined;
    let done = 0;
    let told = 0;
    const progress = (have) => {
      this.loadingMore = Math.min(0.99, (done + have) / moreSize);
      if (Date.now() - told < 500) return;
      told = Date.now();
      this.changed();
    };
    try {
      for (const one of moreModel) {
        const to = path.join(this.moreFolder, one.name);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        await download({ ...one, url: fromMore + one.name }, to, { signal, progress, request: this.request });
        done += one.size;
      }
    } catch (error) {
      if (error.kind !== "cancelled") this.moreProblem = error.kind || "failed";
    } finally {
      this.stopMore = this.loadingMore = undefined;
      this.changed();
    }
  }
  cancelMore() {
    this.stopMore?.abort();
  }
}

// Names it can't know come out as the usual word that sounds the same: “Jon”
// for John. Where they know such a name, that is the one they mean.
const sound = (word) => {
  let code = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "")
    .replace(/^(?:ae|ai|ei)/, "e")
    .replace(/sh|sch|(?<=^s)(?=ean)/g, "x")
    .replace(/^s(?=x)/, "")
    .replace(/^(?:kn|gn)/, "n")
    .replace(/^wr/, "r")
    .replace(/^wh/, "w")
    .replace(/ph/g, "f")
    .replace(/th/g, "0")
    .replace(/ck|q|c(?![eiy])/g, "k")
    .replace(/c|z/g, "s")
    .replace(/dg|j/g, "g")
    .replace(/v/g, "f")
    .replace(/(.)\1+/g, "$1");
  const first = /^[aeiouy]/.test(code) ? "a" : "";
  code = code.replace(/[aeiouyhw]/g, "");
  return first + code;
};
function namer(names) {
  const known = new Map();
  const exact = new Set();
  for (const name of names) {
    if (!/^\p{Lu}[\p{L}]{2,20}$/u.test(name)) continue;
    exact.add(name.toLowerCase());
    const key = sound(name);
    // Two that sound the same, and nobody knows which.
    if (key.length >= 2) known.set(key, known.has(key) && known.get(key) !== name ? null : name);
  }
  return (text) =>
    text.replace(/\p{L}[\p{L}'’]*/gu, (word, at) => {
      const bare = word.replace(/['’]s$/, "");
      // Only what it took for a name itself, never a plain word. The first one
      // of a sentence always has a capital, so that says nothing.
      if (!/^\p{Lu}\p{Ll}{2,}$/u.test(bare) || exact.has(bare.toLowerCase()) || common.test(bare)) return word;
      if (/(?:^|[.!?]\s*)$/.test(text.slice(0, at)) && word === bare) return word;
      const name = known.get(sound(bare));
      return name && (same.some((all) => all.includes(bare.toLowerCase()) && all.includes(name.toLowerCase())) || (Math.min(name.length, bare.length) >= 4 && apart(name.toLowerCase(), bare.toLowerCase()) <= 2)) ? name + word.slice(bare.length) : word;
    });
}
const same = [["sean", "shawn", "shaun"], ["jon", "john"], ["steven", "stephen"], ["brian", "bryan"], ["eric", "erik"], ["kris", "chris"]];
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
// What the model knows. In other languages the small one does better.
const speaks = new Set("bg hr cs da nl en et fi fr de el hu it lv lt mt pl pt ro sk sl es sv ru uk".split(" "));
// An English sentence has none of these. It lost its way, and the small one tries.
const strange = /[\p{Script=Cyrillic}\p{Script=Greek}]|[ąćęłńśźżħġċřčšžđőűăţșț]/iu;
const common = /^(?:the|this|that|these|those|then|there|they|and|but|can|could|would|should|what|when|where|which|who|why|how|open|close|show|make|send|put|take|give|tell|turn|find|look|play|stop|start|okay|yes|yeah|now|just|let|also|not|please|thanks|thank|hey|hello|have|has|had|was|were|will|with|from|for|his|her|him|she|you|your|our|are|all|any|one|two|three|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)$/i;
module.exports = { Ears, getRuntime: fits && getRuntime, runs, namer, sound, untar, size, speaks, strange };
