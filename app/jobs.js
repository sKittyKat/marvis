// What Marvis is working on: the request in the bar, those that go on beside it,
// and Claude Code at work in one of their folders. Each has a record here, with
// what it's at, so a window can show it and a question about it needs no AI.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { createInterface } = require("node:readline");
const { sortOf } = require("./sort");

const second = 1000;
const most = { beside: 2, code: 3, kept: 12, steers: 20 };
const line = (text, length) => {
  const one = String(text ?? "").replace(/\s+/g, " ").trim();
  return one.length > length ? one.slice(0, length - 1).trimEnd() + "…" : one;
};
const plain = (text) => String(text ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function long(ms) {
  const s = Math.round(ms / second);
  if (s < 60) return s === 1 ? "1 second" : `${s} seconds`;
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? "1 minute" : `${m} minutes`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

const which = "(?:the|that|this|your|my|current|running|background|last|other) ?";
const thing = "(?:jobs?|tasks?|work|thing|one|request|background (?:job|task|work)|claude code(?: job)?|coding job)";
const stops = new RegExp(`^(?:(?:please|ok|okay|marvis|now|can you|could you) )*(?:stop|cancel|abort|end|kill|drop|forget) (?:${which})*${thing}(?: (?:you are|youre) (?:doing|on|working on))?(?: (?:in|on) the background)?(?: (?:please|now))*$`);
const all = new RegExp(`^(?:(?:please|ok|okay|marvis) )*(?:stop|cancel|abort) (?:all(?: of)? |every)(?:(?:the|your|my|those|these) )*${thing}?$|^(?:stop|cancel) everything$`);
const asks = new RegExp(
  `^(?:(?:so|ok|okay|hey|and|marvis|um) )*(?:hows|how is|how are|how far (?:is|are|along)) (?:it|that|things|everything|you|(?:${which})*${thing})(?: (?:going|coming along|coming|doing|getting on|looking|with (?:it|that)))*(?: (?:now|so far))?$` +
    `|^(?:(?:so|ok|okay|hey|marvis) )*(?:are you|is (?:it|that|(?:${which})*${thing})) (?:still )?(?:done|finished|ready|working|running|going|busy|on it|there yet|complete)(?: (?:yet|now|with (?:it|that)|on (?:it|that)))*$` +
    `|^(?:(?:so|ok|okay|marvis) )*what are you (?:doing|working on|up to|at)(?: (?:right now|now|at the moment))?$` +
    `|^(?:status|progress|any (?:progress|news|update)|whats the (?:status|progress)(?: (?:of|on|with) (?:it|that|(?:${which})*${thing}))?)$`,
);

class Jobs {
  all = [];
  next = 1;
  // `window` opens a row for it on the screen, `ended` tells them the result.
  constructor({ now = Date.now, open = () => {}, shown = () => {}, ended = () => {}, run = spawn, code, allowed = async () => true, before = async () => {} } = {}) {
    Object.assign(this, { now, open, shown, ended, spawn: run, code, allowed, before });
  }
  get running() {
    return this.all.filter(({ state }) => state === "running");
  }
  // Those that go on without the bar.
  get beside() {
    return this.running.filter(({ beside }) => beside);
  }
  one(id) {
    return this.all.find((job) => job.id === Number(id));
  }
  // ---- Its life
  begin({ asked, live, kind = "apps", ...more }) {
    const job = { id: this.next++, asked: line(asked, 2000), title: line(asked, 60), words: kind === "code" ? "job" : sortOf(asked), kind, live, state: "running", at: this.now(), steps: 0, said: "", told: [], ...more };
    this.all.push(job);
    const over = this.all.filter(({ state }) => state !== "running");
    for (const old of over.slice(0, Math.max(0, over.length - most.kept))) this.all.splice(this.all.indexOf(old), 1);
    return job;
  }
  // Talk, a question, a quick thing, or a real job. Their words say it, and what
  // it took says it better: whatever changes their work is a job.
  sort(job) {
    if (!job) return "talk";
    if (job.kind === "code" || job.altered || job.of > 1 || job.words === "job") return "job";
    if (job.words === "unsure") return job.steps ? "task" : "talk";
    return job.words;
  }
  get real() {
    return this.beside.filter((job) => this.sort(job) === "job");
  }
  step(job, { progress, altered } = {}) {
    if (job?.state !== "running") return;
    job.steps++;
    if (altered) job.altered = true;
    if (progress && typeof progress === "object") {
      if (progress.now) job.doing = line(progress.now, 70);
      if (progress.of > 1 && progress.done >= 0 && progress.done <= progress.of) Object.assign(job, { done: Math.round(progress.done), of: Math.round(progress.of) });
    }
    this.look(job);
  }
  // What the bar would say. It only counts while it has no words of its own.
  status(job, text) {
    if (job?.state !== "running") return;
    job.status = line(text, 70);
    this.look(job);
  }
  // A window for it once it takes a while, or at once if the bar moves on.
  look(job) {
    if (job.window || job.closed || job.state !== "running" || this.sort(job) !== "job") return;
    if (!job.beside && (job.steps < 3 || this.now() - job.at < 40 * second)) return;
    job.window = true;
    this.open(job);
  }
  end(job, state, said = "") {
    if (job?.state !== "running") return;
    Object.assign(job, { state, said: String(said || ""), over: this.now() });
    if (state === "done" && job.of) job.done = job.of;
    job.child?.kill?.();
    this.shown(job);
    if (job.beside) this.ended(job);
  }
  // It was given up before it was done, for the words that came after it.
  drop(job) {
    if (job?.state === "running") this.end(job, "stopped");
  }
  stop(id) {
    const some = id === undefined ? (this.real.length ? this.real : this.beside).slice(-1) : id === "all" ? this.beside : [this.one(id)].filter((job) => job?.state === "running");
    for (const job of some) {
      job.quiet = true;
      job.halt?.();
      this.end(job, "stopped");
    }
    return some;
  }
  // Their words for a job that runs, so nothing starts over.
  tell(id, words) {
    const job = id === undefined ? this.beside.at(-1) : this.one(id);
    if (job?.state !== "running" || !String(words || "").trim()) return;
    if (job.told.length >= most.steers || !job.steer?.(String(words).slice(0, 4000))) return;
    job.told.push(line(words, 300));
    return job;
  }
  // ---- What is said about it
  row(id) {
    const job = this.one(id);
    if (!job) return [];
    const ran = (job.over || this.now()) - job.at;
    const at = job.doing || job.status || (job.kind === "code" ? "Starting Claude Code" : "Working on it");
    return [
      {
        name: job.title,
        ...(job.view && job.state === "running" && { picture: job.view }),
        ...(job.of && { done: job.done, of: job.of }),
        ...(job.state !== "running" && { state: job.state === "done" ? "done" : "failed", value: job.state === "done" ? "Done" : job.state === "stopped" ? "Stopped" : "Didn’t finish" }),
        note: job.state === "running" ? `${at} · ${long(ran)}` : line(job.said, 200) || long(ran),
      },
    ];
  }
  // All that run or just ended, for the one window that shows them.
  rows() {
    const now = this.now();
    return this.all.filter((job) => job.window && (job.state === "running" || now - job.over < 25 * second)).flatMap((job) => this.row(job.id).map((row) => ({ key: String(job.id), ...row })));
  }
  words(job) {
    const ran = long((job.over || this.now()) - job.at);
    if (job.state !== "running") return `“${line(job.title, 50)}” is ${job.state === "done" ? "done" : job.state}${job.said ? `: ${line(job.said, 160)}` : "."}`;
    const at = job.doing || (job.status && !/^(?:thinking|listening|reading|looking)/i.test(job.status) ? job.status : "");
    return `Still on “${line(job.title, 50)}”, ${ran} in${job.of ? `, ${job.done} of ${job.of} done` : ""}${at ? `. Right now: ${at.replace(/[.…]+$/, "")}` : ""}.`;
  }
  // For the conversation in the bar: what goes on beside it.
  about() {
    const { beside } = this;
    if (!beside.length) return;
    return (
      "Work of yours that goes on beside this conversation, by itself:\n" +
      beside.map((job) => `[${job.id}]${this.sort(job) === "job" ? "" : " (only a quick thing, done in a moment, so never speak of it as work)"} “${line(job.asked, 300)}”${job.folder ? ` in ${job.folder}` : ""}, ${long(this.now() - job.at)} in${job.doing || job.status ? `, now: ${job.doing || job.status}` : ""}${job.told.length ? `. They added since: ${job.told.map((one) => `“${one}”`).join(", ")}` : ""}`).join("\n") +
      "\nIf what they say now changes, corrects or adds to one of these, pass it on with jobs, do tell, in their own words, and only say that you did. Never do that work here a second time. Anything else you do here, and that work goes on. Leave the documents and windows it works in alone."
    );
  }
  // Without an AI: stopping one, and how it is going.
  asked(text) {
    const said = plain(text);
    if (!said || said.length > 90) return;
    if (all.test(said) && this.beside.length) return { do: "stop", id: "all" };
    if (stops.test(said) && this.beside.length) return { do: "stop" };
    if (asks.test(said) && this.real.length) return { do: "say" };
  }
  instant(text) {
    const wish = this.asked(text);
    if (!wish) return;
    if (wish.do === "say") return this.real.map((job) => this.words(job)).join(" ");
    const some = this.stop(wish.id);
    return some.length > 1 ? `Stopped all ${some.length}.` : `Stopped “${line(some[0].title, 50)}”. What’s done so far stays.`;
  }
  async use(args = {}, { alone } = {}) {
    const { do: act, id, text, folder, title } = args;
    if (act === "list") return this.all.length ? this.all.slice(-8).map((job) => `[${job.id}] ${this.words(job)}`).join("\n") : "Nothing runs, and nothing has lately.";
    if (act === "tell") {
      const job = this.tell(id, text);
      return job ? `Passed on to [${job.id}]. It takes it in with its next step.` : "That one isn’t running anymore. Do it here.";
    }
    if (act === "stop") {
      const some = this.stop(id);
      return some.length ? `Stopped ${some.map((job) => `[${job.id}]`).join(", ")}.` : "That one isn’t running.";
    }
    if (act === "code") {
      if (!this.code) return "Claude Code isn’t available here.";
      if (this.running.filter(({ kind }) => kind === "code").length >= most.code) return "Three of these run already. Let one finish first.";
      if (!path.isAbsolute(String(folder || "")) || !fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) return "Give folder, the full path of an existing project folder.";
      if (!String(text || "").trim()) return "Give text, all that Claude Code needs to know.";
      if (!(await this.allowed({ folder, text }))) return "The person said no. Don’t try it another way.";
      const job = this.begin({ asked: text, kind: "code", beside: true, folder, alone });
      job.title = line(title || text, 60);
      this.look(job);
      // How the folder was before, in case they want it back.
      this.status(job, "Keeping a copy first");
      await this.before(folder, title || text);
      if (job.state !== "running") return "It was stopped before it began.";
      this.write(job, text);
      return `[${job.id}] runs in ${folder} now, in a window of its own on their screen. You hear when it's done, and so do they. Don't wait for it: say in one sentence that it's started.`;
    }
    return "do is list, tell, stop or code.";
  }
  // ---- Claude Code, in one of their folders, with their own settings there.
  write(job, text) {
    const { program, args, env } = this.code();
    const child = (job.child = this.spawn(program, [...args, "--print", "--verbose", "--input-format=stream-json", "--output-format=stream-json", "--replay-user-messages", "--append-system-prompt=" + manner], { cwd: job.folder, env, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] }));
    const say = (words) => child.stdin.writable && child.stdin.write(JSON.stringify({ type: "user", parent_tool_use_id: null, message: { role: "user", content: [{ type: "text", text: words }] } }) + "\n");
    let sent = 1;
    let taken = 0;
    let last = "";
    job.steer = (words) => (sent++, say(words));
    job.halt = () => child.kill();
    child.stdin.on("error", () => {});
    child.once("error", () => this.end(job, "failed", "Claude Code couldn’t be started."));
    child.once("exit", () => this.end(job, "failed", last || "Claude Code stopped before it was done."));
    createInterface({ input: child.stdout }).on("line", (one) => {
      let message;
      try {
        message = JSON.parse(one);
      } catch {
        return;
      }
      if (message.session_id) job.session = message.session_id;
      if (message.type === "user" && message.isReplay) taken++;
      if (message.type === "assistant" && !message.parent_tool_use_id)
        for (const block of message.message?.content || []) {
          if (block.type === "text" && block.text.trim()) this.status(job, (last = block.text.trim()).split(/(?<=[.!?:])\s/)[0]);
          if (block.type !== "tool_use") continue;
          const list = block.name === "TodoWrite" && Array.isArray(block.input?.todos) ? block.input.todos : undefined;
          this.step(job, list ? { progress: { now: list.find(({ status }) => status === "in_progress")?.activeForm, done: list.filter(({ status }) => status === "completed").length, of: list.length } } : { progress: { now: doing(block) } });
        }
      if (message.type !== "result" || (sent > 1 && taken < sent && !message.is_error)) return;
      this.end(job, message.is_error || message.subtype !== "success" ? "failed" : "done", String(message.result || last || "").trim());
      child.stdin.end();
    });
    say(text);
  }
  close() {
    for (const job of this.running) {
      job.quiet = true;
      job.child?.kill?.();
    }
  }
}
// What it's at, in a few words.
function doing({ name, input = {} }) {
  const file = path.basename(String(input.file_path || input.notebook_path || ""));
  if (/^(?:Edit|MultiEdit|NotebookEdit)$/.test(name) && file) return `Changing ${file}`;
  if (name === "Write" && file) return `Writing ${file}`;
  if (name === "Read" && file) return `Reading ${file}`;
  if (name === "Bash" || name === "PowerShell") return line(input.description, 60) || "Running a command";
  if (/^(?:Grep|Glob)$/.test(name)) return "Looking through the code";
  if (/^(?:Agent|Task)$/.test(name)) return line(input.description, 60) || "Working with a helper";
  if (/^Web/.test(name)) return "Looking something up";
}
const manner =
  "Marvis, this person’s voice assistant, started you for a request they spoke, so nobody can answer questions while you work. Make sensible choices and mention them. Stay inside this folder. Don’t commit, push, publish, deploy, install system software or delete what you didn’t make unless the request says so. Words that arrive while you work change or add to the job. Check that what you made runs. End with two or three plain sentences for somebody who listens rather than reads: what is different now, what you checked, and what is left.";

const string = (description) => ({ type: "string", description });
const jobsTool = {
  name: "jobs",
  description:
    "Work that goes on by itself beside the conversation. `list` tells what runs and what was finished. `tell` passes their words on to one that runs, so it changes course without starting over. `stop` ends one. `code` starts Claude Code in a project folder, for anything about programming there: building, fixing, changing or explaining a website, an app or a script. That is much better than working the Claude app or an editor by its buttons. Give it folder and, in text, the whole job with everything from this conversation that matters, because it knows nothing of it. Use it only when they ask for such work.",
  parameters: {
    type: "object",
    properties: {
      do: { type: "string", enum: ["list", "tell", "stop", "code"] },
      id: { type: "integer", description: "Which one, with tell or stop" },
      text: string("Their words, with tell. The whole job, with code"),
      folder: string("With code: the full path of the project folder"),
      title: string("With code: the job in at most six words"),
    },
    required: ["do"],
    additionalProperties: false,
  },
};
module.exports = { Jobs, jobsTool, long, doing };
