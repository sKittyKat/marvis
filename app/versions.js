// Every version of something visual, with a picture and a number for each
// project, so “the one before” can be found, and comes back if its file is known.
const fs = require("node:fs");
const path = require("node:path");

const most = { all: 400, size: 250e6 };
const line = (text, length) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length);
const plain = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

class Versions {
  // `copies` keeps files as they were before the next change.
  constructor(folder, { copies, on = () => true, now = Date.now } = {}) {
    Object.assign(this, { folder, copies, on, now });
  }
  get file() {
    return path.join(this.folder, "versions.json");
  }
  get all() {
    if (!this.list) {
      try {
        this.list = JSON.parse(fs.readFileSync(this.file, "utf8")).filter((one) => one && typeof one.picture === "string");
      } catch {
        this.list = [];
      }
    }
    return this.list;
  }
  save() {
    fs.mkdirSync(this.folder, { recursive: true });
    fs.writeFileSync(this.file + ".new", JSON.stringify(this.all));
    fs.renameSync(this.file + ".new", this.file);
  }
  picture(one) {
    return path.join(this.folder, one.picture);
  }
  keep(url, { project = "", asked = "", said = "", files = [], app = "" } = {}) {
    const data = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(url || "")?.[1];
    if (!this.on() || !data) return;
    const bytes = Buffer.from(data, "base64");
    const before = this.of(project).at(-1);
    const id = (this.all.at(-1)?.id || 0) + 1;
    const one = { id, project: line(project, 60), number: (before?.number || 0) + 1, asked: line(asked, 200), said: line(said, 200), files: files.slice(0, 4), app, at: this.now(), picture: id + ".jpg", size: bytes.length };
    fs.mkdirSync(this.folder, { recursive: true });
    fs.writeFileSync(this.picture(one), bytes);
    this.all.push(one);
    while (this.all.length > most.all || this.all.reduce((sum, x) => sum + x.size, 0) > most.size) fs.rmSync(this.picture(this.all.shift()), { force: true });
    this.save();
    return one;
  }
  of(project) {
    return this.all.filter((one) => plain(one.project) === plain(project));
  }
  // The file as it was then: the first copy made after it, or the file itself if
  // nothing has changed it since.
  fileOf(one) {
    for (const file of one.files || []) {
      const copy = this.copies?.all.filter((x) => !x.whole && same(x.file, file) && x.at > one.at).sort((a, b) => a.at - b.at)[0];
      if (copy) return { copy, file };
      if (fs.existsSync(file)) return { file };
    }
  }
  when(one) {
    return new Date(one.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  about(project) {
    const all = this.of(project).slice(-8);
    if (!all.length) return;
    return `Versions of “${all[0].project || "other work"}” so far, each kept with a picture: ${all.map((one) => `${one.number} (${this.when(one)}, “${line(one.asked, 60)}”)`).join(", ")}. Use versions to show them or to bring one back.`;
  }
  async use({ do: act, project = "", number } = {}, { current, show } = {}) {
    const name = project || current || "";
    const all = this.of(name);
    if (act === "list" || act === "show") {
      const some = all.length ? all : this.all;
      if (!some.length) return "No versions are kept yet. They are from now on, whenever something visual changes.";
      const last = some.slice(-12);
      if (act === "show") show?.(last.map((one) => ({ number: all.length ? one.number : one.id, name: line(one.asked, 60), note: this.when(one), picture: `data:image/jpeg;base64,${fs.readFileSync(this.picture(one)).toString("base64")}`, path: this.picture(one), about: this.fileOf(one) ? "its file can come back" : "only the picture is kept" })), all.length ? `Versions of ${last[0].project || "your work"}` : "Everything lately");
      return last.map((one) => `${all.length ? one.number : `[${one.id}] ${one.project} ${one.number}`}: ${this.when(one)}, “${line(one.asked, 90)}” → ${line(one.said, 90)}${this.fileOf(one) ? "" : " (only the picture is kept)"}. Picture: ${this.picture(one)}`).join("\n") + (act === "show" ? "\nThey see them now, with these numbers." : "");
    }
    if (act === "back") {
      const one = all.find((x) => x.number === Number(number));
      if (!one) return `There is no version ${number} of that. There are ${all.map((x) => x.number).join(", ") || "none"}.`;
      const found = this.fileOf(one);
      if (!found) return `Only the picture of version ${one.number} is kept: ${this.picture(one)}. Look at it with see and make it that way again, or use the history of the app itself, such as Canva’s version history.`;
      if (!found.copy) return `Nothing has changed since: version ${one.number} is the file as it is now, ${found.file}.`;
      return `Version ${one.number} is back beside the newer one: ${await this.copies.back(found.copy.id)}. Open it if they want to go on with it. Its picture: ${this.picture(one)}`;
    }
    return "do is list, show or back.";
  }
  clear() {
    this.list = [];
    fs.rmSync(this.folder, { recursive: true, force: true });
  }
}
const versionsTool = {
  name: "versions",
  description:
    "Earlier versions of what you made for them, with a picture and a number for each project. Marvis keeps them by itself. `show` puts them on their screen with numbers, for “where is the previous one”, `list` only tells you, and `back` brings the file of one back beside the newer one.",
  parameters: {
    type: "object",
    properties: { do: { type: "string", enum: ["show", "list", "back"] }, project: { type: "string", description: "Which project, if not the one they are on" }, number: { type: "integer", description: "Which version, with back" } },
    required: ["do"],
    additionalProperties: false,
  },
};
module.exports = { Versions, versionsTool };
