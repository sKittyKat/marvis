// What they decide in a small window: whether a message really goes out, and
// which of some pictures they like.
const second = 1000;
const most = { items: 12, text: 2000 };
const line = (text, length) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length);

class Choices {
  // `make` opens a window, `listening` says whether somebody is talking now.
  constructor({ make, now = Date.now, listening = () => false, seconds = () => 6, picked = () => {} }) {
    Object.assign(this, { make, now, listening, seconds, picked });
  }
  // ---- A message, a few seconds before it goes
  get holding() {
    return !!this.held;
  }
  send({ app, who, text, signal }) {
    this.held?.end(false);
    return new Promise((resolve) => {
      const all = Math.max(2, this.seconds()) * second;
      let left = all;
      let last = this.now();
      let waited = 0;
      const win = this.make({ width: 380, closed: () => end(false), act: (what) => end(what === "yes") });
      const show = () => win.show({ kind: "send", title: who ? `To ${line(who, 60)}` : "Sending this", under: app ? `In ${line(app, 40)}` : "", text: String(text || "").slice(0, most.text) || "(You see it in the app.)", part: Math.max(0, left / all), seconds: Math.ceil(left / second), waits: waited > 0 });
      const end = (yes) => {
        if (this.held?.end !== end) return;
        this.held = undefined;
        clearInterval(timer);
        signal?.removeEventListener("abort", stop);
        win.close();
        resolve(yes);
      };
      const stop = () => end(false);
      this.held = { end };
      signal?.addEventListener("abort", stop, { once: true });
      const timer = setInterval(() => {
        const now = this.now();
        const passed = now - last;
        last = now;
        // While somebody talks it waits. It could be “no, don’t”.
        if (this.listening() && waited < 8 * second) waited += passed;
        else {
          waited = 0;
          left -= passed;
        }
        if (left <= 0) return end(true);
        show();
      }, 250);
      if (signal?.aborted) return stop();
      show();
    });
  }
  // Their words while it waits. Says whether they were about it.
  hears(text) {
    if (!this.held) return false;
    const said = String(text || "").toLowerCase();
    if (/\b(?:stop|don['’]?t|do not|wait|cancel|no|nope|not yet|hold on|hang on|jangan|tunggu|batal)\b/.test(said)) return this.held.end(false), true;
    if (/^\W*(?:(?:yes|yeah|ok|okay|sure|go|go ahead|send it|send|now|do it|kirim)\b\W*)+$/.test(said)) return this.held.end(true), true;
    return false;
  }
  // ---- Pictures with numbers
  pick({ title, items, under = "Say the number, or click one." }) {
    this.leave();
    const all = items.slice(0, most.items).map((one, i) => ({ number: one.number ?? i + 1, ...one }));
    const shown = { title: line(title, 80) || "Which one?", items: all, at: this.now() };
    shown.win = this.make({
      width: all.length === 1 ? 420 : all.length === 2 ? 560 : 720,
      closed: () => this.leave(),
      act: (what, { number } = {}) => {
        const one = what === "pick" && all.find((x) => x.number === number);
        if (!one) return;
        this.leave();
        this.picked(one, shown);
      },
    });
    shown.win.show({ kind: "pick", title: shown.title, under, items: all.map(({ number, name, note, picture, text }) => ({ number, name: line(name, 60), note: line(note, 90), picture, text: picture ? undefined : line(text, 140) })) });
    this.shown = shown;
    return all;
  }
  leave() {
    const { shown } = this;
    if (!shown) return;
    this.shown = undefined;
    this.last = { ...shown, win: undefined, at: this.now() };
    shown.win.close();
  }
  // For Claude: what “number two” means.
  about() {
    const one = this.shown || (this.last && this.now() - this.last.at < 600 * second && this.last);
    if (!one) return;
    return `${this.shown ? "On their screen now" : "Shown to them a moment ago"}, pictures with numbers, “${one.title}”: ${one.items.map(({ number, name, path, about }) => `${number}: ${line(name, 60) || "no name"}${path ? ` (${path})` : ""}${about ? `, ${line(about, 120)}` : ""}`).join("; ")}. “Number two” or “the second one” means one of these.`;
  }
}
const pickTool = {
  name: "pick",
  description:
    "Shows pictures side by side with numbers in a window on their screen, and they click one or say its number. Use it whenever they should choose, such as between versions of a design, a layout, a logo or a picture. When something is a matter of taste and they haven’t said exactly how, make three or four small, clearly different versions first and let them pick, before you work one out in full. Every picture is an image file (path), or a window or a part of it. End your turn right after it with one short question.",
  parameters: {
    type: "object",
    properties: {
      title: { type: "string", description: "What they choose, in a few words" },
      items: {
        type: "array",
        minItems: 1,
        maxItems: most.items,
        items: {
          type: "object",
          properties: {
            path: { type: "string", description: "Full path of an image file" },
            window: { type: "string", description: "Or a window, such as w2" },
            area: { type: "array", items: { type: "integer" }, minItems: 4, maxItems: 4, description: "The part of it, x, y, width, height from 0 to 1000" },
            name: { type: "string", description: "A short name that says what is different" },
          },
          required: ["name"],
        },
      },
    },
    required: ["title", "items"],
    additionalProperties: false,
  },
};
module.exports = { Choices, pickTool };
