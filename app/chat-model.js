// The models for plain conversation that can run on this computer, and the
// program that runs them. Nothing is downloaded until somebody asks for it.
const childProcess = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { PackagedServer } = require("./whisper");
const { download } = require("./download");

const hugging = "https://huggingface.co/";
const github = "https://github.com/PrismML-Eng/llama.cpp/releases/download/prism-b12397-30256a2/";
// `needs` is the free graphics memory in MB before one is loaded.
const models = [
  {
    id: "bonsai",
    name: "Bonsai 2.5 27B",
    file: "Ternary-Bonsai-2.5-27B-PTQ1_0.gguf",
    url: hugging + "prism-ml/Ternary-Bonsai-2.5-27B-GGUF/resolve/28a7093cc25bc151cc2b284c5570f12ce343fdcf/Ternary-Bonsai-2.5-27B-PTQ1_0.gguf",
    size: 5993834848,
    digest: "929560ec9d37cf3cadd4b00cc87b51c570082a628dd830b4692dc0b2ed18dbbe",
    needs: 6700,
    sampling: { temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0, presence_penalty: 1.0 },
    // The same tool twice in a row is fine.
    careful: { temperature: 0.4, top_p: 0.8, top_k: 20, min_p: 0 },
  },
  {
    id: "gemma",
    name: "Gemma 4 E4B",
    file: "gemma-4-E4B_q4_0-it.gguf",
    url: hugging + "google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c/gemma-4-E4B_q4_0-it.gguf",
    size: 5154941280,
    digest: "676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee",
    needs: 4200,
    sampling: { temperature: 1, top_p: 0.95, top_k: 64, min_p: 0 },
    // Left to choose, it says that it did something instead of doing it. So
    // with tools it always has to pick one, and talking is one of them.
    picks: true,
    careful: { temperature: 0.2, top_p: 0.95, top_k: 64, min_p: 0 },
  },
];
const program = {
  file: "llama-server.exe",
  parts: [
    { file: "llama.zip", url: github + "llama-prism-b12397-30256a2-bin-win-cuda-13.3-x64.zip", size: 224702509, digest: "204a94955d4c2b00248f5dc404556a0c83b879184d7ec5238b9e30706cd24eb0" },
    { file: "cudart.zip", url: github + "cudart-llama-bin-win-cuda-13.3-x64.zip", size: 390970417, digest: "1462a050eb4c684921ba51dcc4cc488a036674c3e73e9945ee705b854808d03e" },
  ],
};
const system = (name) => path.join(process.env.SystemRoot || "C:\\Windows", "System32", name);

class ChatServer extends PackagedServer {
  constructor(folder, model, keep, options = {}) {
    super(path.join(folder, "llama"), { timeout: 60000, ...options, list: [program.file] });
    this.models = path.join(folder, "models");
    this.model = model;
    // It ends with Marvis, also when Marvis crashes.
    const { spawn } = this;
    this.spawn = (file, args, how) => (keep ? spawn(keep, [file, ...args], how) : spawn(file, args, how));
  }
  folder() {
    return this.models;
  }
  args(port, prefix) {
    return [
      ["--host", "127.0.0.1", "--port", String(port), "--api-prefix", prefix],
      ["--model", this.model.file, "--gpu-layers", "99", "--flash-attn", "on"],
      ["--ctx-size", "8192", "--parallel", "1", "--cache-ram", "0"],
      ["--offline", "--no-ui", "--jinja", "--reasoning", "off"],
    ].flat();
  }
  async warm() {}
}

// Free graphics memory in MB. Nothing if this isn't an NVIDIA card.
function freeMemory() {
  return new Promise((resolve) => {
    childProcess.execFile(
      system("nvidia-smi.exe"),
      ["--query-gpu=memory.free", "--format=csv,noheader,nounits"],
      { windowsHide: true, timeout: 4000 },
      (error, out) => {
        const all = error ? [] : String(out).trim().split("\n").map(Number).filter(Number.isFinite);
        resolve(all.length ? Math.max(...all) : undefined);
      },
    );
  });
}

// Loads a model when a conversation may come, and gives the graphics card back
// once nobody talks, a game or a heavy app is in front, or memory runs out.
class ChatModel {
  constructor({ settings, keep, first, busy = () => false, changed = () => {}, memory = freeMemory, Server = ChatServer, request = fetch, idle = 600000, every = 4000, now = Date.now }) {
    Object.assign(this, { settings, keep, first, busy, changed, memory, Server, request, idle, every, now });
    this.state = "resting";
    this.used = 0;
  }
  get on() {
    return !!this.settings().on || this.asked;
  }
  // Small talk stays here, or everything does.
  get talks() {
    const { on, talk = on } = this.settings();
    return !!talk;
  }
  get local() {
    return !!this.settings().local;
  }
  // Somebody asked for it in words, a moment ago.
  get asked() {
    return this.now() - (this.wanted?.at ?? -Infinity) < this.idle;
  }
  // The one that answers, or would.
  get name() {
    return (this.loaded || this.choices()[0])?.name;
  }
  get folder() {
    return this.settings().folder;
  }
  at(...names) {
    return path.join(this.folder, ...names);
  }
  size(file) {
    try {
      return fs.statSync(file).size;
    } catch {
      return 0;
    }
  }
  has(model) {
    return this.size(this.at("models", model.file)) === model.size;
  }
  get program() {
    return this.size(this.at("llama", program.file)) > 0;
  }
  // The one they chose, or the strongest first.
  choices() {
    const model = (this.asked && this.wanted.model) || this.settings().model;
    const chosen = models.filter(({ id }) => id === model);
    return (chosen.length ? chosen : models).filter((one) => this.has(one));
  }
  get ready() {
    return !!this.server?.url && this.on && this.state === "ready";
  }
  tell(state) {
    if (this.state === state) return;
    this.state = state;
    this.changed(this.report());
  }
  report() {
    return {
      on: this.talks,
      local: this.local,
      state: this.on ? this.state : "off",
      model: this.loaded?.id,
      name: this.name,
      folder: this.folder,
      program: this.program,
      choice: this.settings().model || "auto",
      models: models.map((one) => ({ id: one.id, name: one.name, size: one.size, here: this.has(one), getting: this.job?.id === one.id ? this.job.done / this.job.total : undefined })),
      problem: this.problem,
    };
  }
  // Starts loading, and never makes anybody wait for it.
  wake() {
    if (!this.on || this.closed) return Promise.resolve(false);
    if (this.ready) return Promise.resolve(true);
    this.waking ??= this.load()
      .catch(() => (this.tell("failed"), false))
      .finally(() => (this.waking = undefined));
    return this.waking;
  }
  // They asked for it by name, so it also loads beside a heavy app and right
  // after it failed. There still has to be room for it.
  async need(model) {
    this.wanted = { at: this.now(), model };
    this.failed = undefined;
    const right = this.choices();
    if (this.waking) await this.waking;
    if (this.loaded && !right.includes(this.loaded)) {
      this.rest();
      this.freed = this.now();
    }
    return this.wake();
  }
  // The card is for something else. What they asked for in words comes first.
  taken() {
    return !this.local && !this.asked && this.busy();
  }
  async load() {
    if (this.now() - (this.failed || -Infinity) < 60000) return false;
    const all = this.choices();
    if (!this.program || !all.length) return this.tell("missing"), false;
    if (this.taken()) return this.tell("busy"), false;
    let free, model;
    for (let i = 0; ; i++) {
      free = await this.memory();
      model = all.find(({ needs }) => free === undefined || free >= needs);
      // The one before it takes a moment to let go of the memory.
      if (model || i >= 6 || this.now() - (this.freed || -Infinity) > 5000) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!model) return this.tell("full"), false;
    if (!this.on || this.closed) return false;
    this.tell("loading");
    const server = (this.server = new this.Server(this.folder, model, this.keep));
    this.loaded = model;
    try {
      await server.start();
    } catch {
      this.failed = this.now();
      if (this.server === server) this.rest("failed");
      return false;
    }
    if (this.server !== server) return server.close(), false;
    this.used = this.now();
    // It reads the long part of every request once, now rather than then.
    if (this.first) {
      const { messages, tools } = this.first(model);
      for await (const _ of this.turn(messages, { tools, most: 1 })) break;
    }
    if (this.server !== server) return false;
    this.tell("ready");
    this.timer = setInterval(() => this.look(), this.every);
    this.timer.unref?.();
    return true;
  }
  async look() {
    if (!this.ready) return this.rest(this.on ? "resting" : "off");
    if (this.answering) return;
    // For a single request it stays only a little while beside a game.
    if (!this.local && this.busy() && (!this.asked || this.now() - this.used > 30000)) return this.rest("busy");
    if (this.now() - this.used > this.idle) return this.rest("resting");
    const { server } = this;
    const free = await this.memory();
    // Something else needs the card now. Twice in a row, as it can be a moment.
    this.tight = free !== undefined && free < 150 ? (this.tight || 0) + 1 : 0;
    if (this.tight >= 2 && this.server === server) this.rest("full");
  }
  rest(state = "resting") {
    clearInterval(this.timer);
    this.server?.close();
    this.server = this.loaded = undefined;
    this.tight = 0;
    this.tell(state);
  }
  // After a change in Settings.
  apply() {
    const { model } = this.settings();
    this.failed = this.wanted = undefined;
    if (!this.on || (model && model !== "auto" && this.loaded && this.loaded.id !== model) || (this.server && this.server.models !== this.at("models"))) this.rest();
    if (this.on) return this.wake();
    this.changed(this.report());
  }
  // Says the answer piece by piece.
  async *stream(messages, how) {
    for await (const { text } of this.turn(messages, how)) if (text) yield text;
  }
  // The same with tools: pieces of text, and at the end the calls it wants.
  async *turn(messages, { signal, most = 260, tools } = {}) {
    const { server, loaded } = this;
    if (!server?.url) throw Error("The local model isn’t ready.");
    this.answering = true;
    try {
      const reply = await this.request(server.url + "/v1/chat/completions", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages,
          stream: true,
          max_tokens: most,
          cache_prompt: true,
          ...((tools && loaded.careful) || loaded.sampling),
          chat_template_kwargs: { enable_thinking: false },
          ...(tools && { tools, tool_choice: loaded.picks ? "required" : "auto", parallel_tool_calls: true }),
        }),
        signal,
      });
      if (!reply.ok) throw Error("The local model answered with " + reply.status + ".");
      const read = new TextDecoder();
      let rest = "";
      const calls = [];
      const wants = function* () {
        for (const { name, args } of calls.splice(0).filter(Boolean))
          try {
            yield { call: { name, args: JSON.parse(args || "{}") } };
          } catch {
            // Cut off in the middle. Half a call is none.
          }
      };
      for await (const some of reply.body) {
        rest += read.decode(some, { stream: true });
        const lines = rest.split("\n");
        rest = lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") return void (yield* wants());
          const { content, tool_calls: more = [] } = JSON.parse(data).choices?.[0]?.delta || {};
          if (content) yield { text: content };
          for (const { index = 0, function: part } of more || []) {
            const call = (calls[index] ??= { name: "", args: "" });
            call.name += part?.name || "";
            call.args += part?.arguments || "";
          }
        }
      }
      yield* wants();
    } finally {
      this.answering = false;
      this.used = this.now();
    }
  }
  // One download at a time. A file only gets its name once its checksum fits.
  get(id) {
    const model = models.find((one) => one.id === id);
    if (!model || this.job) return this.job?.work;
    const parts = [...(this.program ? [] : program.parts.map((one) => ({ ...one, to: this.at("downloads", one.file) }))), ...(this.has(model) ? [] : [{ ...model, to: this.at("models", model.file) }])];
    const control = new AbortController();
    const job = (this.job = { id, control, done: 0, total: parts.reduce((sum, { size }) => sum + size, 0) || 1 });
    this.problem = undefined;
    let last = 0;
    job.work = (async () => {
      let before = 0;
      for (const { to, ...part } of parts) {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        await download(part, to, {
          signal: control.signal,
          progress: (done) => {
            job.done = before + done;
            if (this.now() - last < 400) return;
            last = this.now();
            this.changed(this.report());
          },
        });
        before += part.size;
      }
      if (!this.program) await this.unpack();
    })()
      .catch((error) => {
        if (error.kind !== "cancelled") this.problem = error.kind || "failed";
      })
      .finally(() => {
        this.job = undefined;
        this.changed(this.report());
        this.apply();
      });
    this.changed(this.report());
    return job.work;
  }
  async unpack() {
    // Under another name until it is whole.
    const to = this.at("llama.new");
    fs.rmSync(to, { recursive: true, force: true });
    fs.mkdirSync(to, { recursive: true });
    for (const { file } of program.parts)
      await new Promise((resolve, reject) =>
        childProcess.execFile(system("tar.exe"), ["-xf", this.at("downloads", file), "-C", to], { windowsHide: true }, (error) => (error ? reject(error) : resolve())),
      );
    fs.rmSync(this.at("llama"), { recursive: true, force: true });
    fs.renameSync(to, this.at("llama"));
    fs.rmSync(this.at("downloads"), { recursive: true, force: true });
  }
  cancel() {
    this.job?.control.abort();
  }
  close() {
    this.closed = true;
    this.cancel();
    this.rest();
  }
}
module.exports = { ChatModel, ChatServer, chatModels: models, freeMemory };
