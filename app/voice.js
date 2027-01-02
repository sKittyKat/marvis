const { existsSync } = require("node:fs");
const { join } = require("node:path");
const { PackagedServer } = require("./whisper");

// The voices Marvis can speak with. They are packaged with the program that
// speaks, so nothing it says leaves this computer. `gain` makes them equally loud.
const voices = {
  peter: { name: "Peter", detail: "Low and lively", file: "peter_yearsley", gain: 2.4 },
  george: { name: "George", detail: "Quick and easygoing", file: "george", gain: 1 },
  charles: { name: "Charles", detail: "Deep and calm", file: "charles", gain: 1.2 },
  eve: { name: "Eve", detail: "Bright and lively", file: "eve", gain: 1.2 },
  alba: { name: "Alba", detail: "Casual and quick", file: "alba", gain: 0.8 },
  anna: { name: "Anna", detail: "Clear and calm", file: "anna", gain: 0.9 },
};
const usual = "peter";
const voiceNamed = (id) => (id === "windows" || Object.hasOwn(voices, id) ? id : usual);
const rate = 24000;
const program = process.platform === "win32" ? "pocket-tts.exe" : "pocket-tts";
const settings = "voice.yaml";
// Without internet, whatever a request to its port asks for.
const nowhere = "http://127.0.0.1:9";

// These voices speak English. Anything else is better read by Windows.
const english = /\b(?:the|you|your|it|it's|is|and|of|that|this|i|i'm|i've|to|my|what|done|sure|here)\b/i;
// Two of these, and it's Indonesian.
const indonesian = /\b(?:yang|dan|di|ke|dari|ini|itu|sudah|belum|tidak|nggak|gak|bukan|untuk|buat|saya|aku|kamu|anda|dengan|akan|bisa|ada|jadi|juga|lagi|sama|karena|kalau|atau|apa|mau|siap|selesai|terus|semua|satu|dua|baru|tolong|oke|sekarang|nanti|udah|aja|dong|ya|nya)\b/gi;
const isIndonesian = (words) => new Set((String(words).toLowerCase().match(indonesian) || [])).size >= Math.min(2, Math.ceil(String(words).trim().split(/\s+/).length / 3)) && !/\b(?:the|is|are|was|and|of|to|you|your|it's|i'm)\b/i.test(words);

function speaksEnglish(words, language) {
  if (isIndonesian(words)) return false;
  if (/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(words)) return false;
  return !language || language === "auto" ? english.test(words) : /^en\b/i.test(language);
}

// Louder without a hard edge: only what would go over the top is rounded off.
function louder(sample, gain) {
  const x = (sample / 32768) * gain;
  const size = Math.abs(x);
  const y = size <= 0.8 ? size : 0.8 + 0.2 * Math.tanh((size - 0.8) / 0.2);
  return Math.round(Math.sign(x) * y * 32767);
}

class Speaker extends PackagedServer {
  constructor(dir, { name = usual, resting = 600000, patience = 8000, ...options } = {}) {
    super(dir, { list: [program], timeout: 10000, ...options });
    Object.assign(this, { name, resting, patience, secret: false, failed: 0 });
    this.env = {
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      USERPROFILE: dir,
      ...(process.platform === "darwin" && { HOME: dir, TMPDIR: process.env.TMPDIR || "/tmp" }),
      HF_HUB_OFFLINE: "1",
      HTTP_PROXY: nowhere,
      HTTPS_PROXY: nowhere,
      NO_PROXY: "127.0.0.1",
    };
  }
  available() {
    return [program, settings, "model.safetensors", "tokenizer.json", ...Object.values(voices).map((v) => v.file + ".safetensors")].every((name) =>
      existsSync(join(this.dir, name)),
    );
  }
  // Relative names, because the folder can have characters it can't open.
  args(port) {
    this.speaks = this.name;
    return [
      ["serve", "--host", "127.0.0.1", "--port", String(port)],
      ["--config", settings, "--quantize"],
      ["--default-voice", "./" + voices[this.name].file + ".safetensors"],
    ].flat();
  }
  healthy(health) {
    return health?.status === "healthy";
  }
  async warm() {}
  use(name) {
    this.name = Object.hasOwn(voices, name) ? name : usual;
  }
  // It gives its memory back while there is nothing to say, and is ready again
  // in less than a second.
  sleep() {
    clearTimeout(this.tired);
    this.url = null;
    const { child } = this;
    this.child = null;
    child?.kill();
  }
  async ready() {
    clearTimeout(this.tired);
    this.tired = setTimeout(() => this.sleep(), this.resting);
    this.tired.unref?.();
    let url = await this.start();
    if (this.speaks !== this.name) {
      this.sleep();
      url = await this.start();
    }
    return url;
  }
  // Makes the sound of these words already, while it's still too early to say
  // them. If something else is said instead, nobody ever hears it.
  prepare(words) {
    if (this.early?.words === words) return;
    this.forget();
    const stopped = new AbortController();
    const early = (this.early = { words, stopped, sounds: [], at: Date.now() });
    const on = () => early.next?.();
    (async () => {
      try {
        for await (const sound of this.fresh(words, stopped.signal)) {
          early.sounds.push(sound);
          on();
        }
      } catch (error) {
        early.error = error;
      }
      early.done = true;
      on();
    })();
  }
  forget() {
    this.early?.stopped.abort();
    this.early = null;
  }
  // The sound of the words, piece by piece: 16 bits, one channel, 24000 a second.
  async *say(words, stopped) {
    const { early } = this;
    if (early?.words !== words || early.error) {
      this.forget();
      return yield* this.fresh(words, stopped);
    }
    this.early = null;
    const stop = () => early.stopped.abort();
    stopped.addEventListener("abort", stop, { once: true });
    if (stopped.aborted) stop();
    try {
      for (let i = 0; ; ) {
        if (i < early.sounds.length) yield early.sounds[i++];
        else if (early.error) throw early.error;
        else if (early.done) return;
        else await new Promise((resolve) => (early.next = resolve));
      }
    } finally {
      stopped.removeEventListener("abort", stop);
      stop();
    }
  }
  // One stumble at the start shouldn't change the voice, so it tries again.
  async *fresh(words, stopped) {
    for (let again = false; ; again = true) {
      let some = false;
      try {
        for await (const sound of this.speak(words, stopped)) {
          some = true;
          yield sound;
        }
        this.failed = 0;
        return;
      } catch (error) {
        if (some || stopped.aborted || this.closed) throw error;
        this.sleep();
        // Somebody waits for the answer, so not for ten seconds twice.
        if (!again && error.name !== "TimeoutError") continue;
        this.failed++;
        this.failedAt = Date.now();
        throw error;
      }
    }
  }
  // Where it can't run, nobody waits for it before every sentence. It gets
  // another chance after a while, in case the computer was only busy.
  get works() {
    return this.failed < 3 || Date.now() - this.failedAt > 600000;
  }
  async *speak(words, stopped) {
    const url = await this.ready();
    stopped.throwIfAborted();
    const { gain } = voices[this.speaks];
    const stuck = new AbortController();
    let watch;
    const wait = () => {
      clearTimeout(watch);
      watch = setTimeout(() => stuck.abort(Error("The voice doesn’t answer.")), this.patience);
    };
    wait();
    try {
      const form = new FormData();
      form.append("text", words);
      const signal = AbortSignal.any([stopped, stuck.signal]);
      const res = await this.request(url + "/tts", { method: "POST", body: form, redirect: "error", signal });
      if (!res.ok) throw Error("The voice returned " + res.status + ".");
      let left = Buffer.alloc(0);
      let head = 44;
      let silent = true;
      for await (const part of res.body) {
        wait();
        left = Buffer.concat([left, part]);
        if (left.length < head + 2) continue;
        left = left.subarray(head);
        head = 0;
        const count = left.length >> 1;
        let from = 0;
        // Every sentence begins with a breath of silence. Nobody has to wait for it.
        if (silent) {
          while (from < count && Math.abs(left.readInt16LE(from * 2)) * gain < 260) from++;
          silent = from === count;
          from = silent ? count : Math.max(0, from - rate / 50);
        }
        const sound = new Int16Array(count - from);
        for (let i = from; i < count; i++) sound[i - from] = louder(left.readInt16LE(i * 2), gain);
        left = left.subarray(count * 2);
        if (sound.length) yield sound;
      }
    } catch (error) {
      stopped.throwIfAborted();
      // A program that hangs is started again for the next sentence.
      if (stuck.signal.aborted) this.sleep();
      throw error;
    } finally {
      clearTimeout(watch);
    }
  }
  close() {
    clearTimeout(this.tired);
    super.close();
  }
}

module.exports = { Speaker, voices, voiceNamed, speaksEnglish, isIndonesian, rate };
