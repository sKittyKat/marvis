// Small talk with Claude Sonnet, which answers in about half the time. It only
// talks. Whatever needs the computer, the web or a second thought it hands on,
// and then the usual Claude gets the request as if nothing had happened.
const { instructions } = require("./chat");

const turns = 30;
class Fast {
  talks = true;
  // A conversation with Claude Code, which `make` starts.
  constructor({ make, on = () => true, model = "claude-sonnet-5-6", extra = () => "" }) {
    Object.assign(this, { make, on, model, extra, patience: 4500, name: "Claude Sonnet", told: new WeakSet() });
  }
  get ready() {
    return !!this.live && !this.live.closed && this.open;
  }
  // Starting takes a moment, so it begins when somebody starts to talk.
  async wake() {
    if (!this.on()) return this.close();
    if (this.live && !this.live.closed) return;
    const live = (this.live = this.make());
    this.open = false;
    this.count = 0;
    this.told = new WeakSet();
    live.onError = () => this.live === live && this.close();
    live.onEvent = ({ method, params }) => this.turn?.(method, params);
    try {
      await live.open({ model: this.model, tools: [], searches: false, system: instructions + this.extra() });
      if (this.live === live) this.open = true;
    } catch {
      if (this.live === live) this.close();
    }
  }
  close() {
    const { live } = this;
    this.live = undefined;
    this.open = false;
    live?.close();
  }
  async *stream({ text, recent = [], known = "", time = "" }, { signal } = {}) {
    const { live } = this;
    if (!live || live.closed || signal?.aborted) return;
    const before = recent.filter((one) => !this.told.has(one)).slice(-6);
    for (const one of before) this.told.add(one);
    const parts = [
      time && `(${time})`,
      known && "What you know about them. “I” and “my” in it are them, not you. Use it only where it fits, and don’t recite it:\n" + known,
      before.length && "Said a moment ago, before this:\n" + before.map(({ asked, said }) => `They: ${String(asked || "").slice(0, 400)}\nYou: ${String(said || "Done.").slice(0, 400)}`).join("\n"),
    ].filter(Boolean);
    const waiting = [];
    let wake = () => {};
    let over = false;
    let id;
    this.turn = (method, params) => {
      if (id && (params.turnId || params.turn?.id) !== id) return;
      if (method === "item/agentMessage/delta") waiting.push(params.delta);
      if (method === "turn/completed") over = true;
      wake();
    };
    const stop = () => {
      over = true;
      if (id) live.interrupt(id);
      wake();
    };
    signal?.addEventListener("abort", stop, { once: true });
    try {
      const started = await live.begin([...(parts.length ? [{ type: "text", text: parts.join("\n\n") }] : []), { type: "text", text }], "low");
      id = started.turn.id;
      if (signal?.aborted) stop();
      for (;;) {
        while (waiting.length) yield waiting.shift();
        if (over) return;
        await new Promise((resolve) => (wake = resolve));
      }
    } finally {
      signal?.removeEventListener("abort", stop);
      // What it says to itself from now on is for nobody.
      if (!over && id) live.interrupt(id);
      // A long conversation gets slower, and the next one knows the last requests.
      if (++this.count >= turns && this.live === live) {
        this.close();
        this.wake();
      }
    }
  }
}
module.exports = { Fast };
