const fs = require("node:fs");
const path = require("node:path");
const { guide } = require("./on-mac");

// What Marvis knows about creative work: one short text for each craft and each
// app. Claude only gets the ones that fit the request and what is in front, and
// each of them once in a conversation.
const plain = (text) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const list = (text) => (text || "").split(",").map(plain).filter(Boolean);

class Skills {
  constructor(folder = path.join(__dirname, "skills")) {
    this.folder = folder;
  }
  get all() {
    if (this.read) return this.read;
    this.read = [];
    this.often = new Map();
    for (const file of fs.readdirSync(this.folder).filter((name) => name.endsWith(".md"))) {
      const text = fs.readFileSync(path.join(this.folder, file), "utf8").replace(/\r/g, "");
      const at = text.indexOf("\n---\n");
      const head = Object.fromEntries(text.slice(0, at).split("\n").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]));
      const words = [...new Set(list(head.words))];
      this.read.push({ id: file.slice(0, -3), name: head.name, apps: list(head.apps), words, tool: !!head.tool, body: guide(text.slice(at + 5).trim()) });
      for (const word of words) this.often.set(word, (this.often.get(word) || 0) + 1);
    }
    return this.read;
  }
  // An app can also be a page in a browser, and then its name is in the title.
  at(skill, exe, title = "") {
    const app = plain(exe);
    const page = / (?:chrome|msedge|firefox|brave|opera|vivaldi|arc|zen) /.test(` ${app} `) ? ` ${plain(title)} ` : "";
    return (!!app && skill.apps.some((name) => app === name || app.startsWith(name + " "))) || (!!page && skill.apps.some((name) => page.includes(` ${name} `)));
  }
  // The ones that fit, the best first.
  fits(text, exe, title) {
    const said = ` ${plain(text)} `;
    const count = said.trim().split(" ").length;
    return this.all
      .map((skill) => {
        // A word that many crafts share says less than one of its own.
        const score = skill.words.reduce((sum, word) => sum + (said.includes(` ${word} `) ? (word.split(" ").length + 0.5) / this.often.get(word) : 0), 0);
        const at = this.at(skill, exe, title);
        // How to work in the app in front matters for nearly everything there.
        return { skill, score: score + (at && (score || count >= (skill.tool ? 3 : 5)) ? (skill.tool ? 2.5 : 1) : 0), at };
      })
      .filter(({ score, at }) => score >= (at ? 1 : 1.2))
      .sort((a, b) => b.score - a.score)
      .map(({ skill }) => skill);
  }
  about(text, exe, told = new Set(), room = 7500, title) {
    const parts = [];
    for (const skill of this.fits(text, exe, title).slice(0, 2)) {
      if (told.has(skill.id) || skill.body.length > room) continue;
      told.add(skill.id);
      room -= skill.body.length;
      parts.push(`## ${skill.name}\n${skill.body}`);
    }
    return parts.length ? "You know this craft. Use what fits here, quietly. What they ask for always comes first:\n" + parts.join("\n\n") : "";
  }
  get names() {
    return this.all.map(({ name }) => name);
  }
  // By its name, or by what it's about.
  find(query) {
    const wanted = plain(query);
    if (!wanted) return;
    return this.all.find(({ name, id }) => plain(name) === wanted || plain(id) === wanted) || this.fits(query)[0] || this.all.find(({ name }) => plain(name).includes(wanted));
  }
}

module.exports = { Skills };
