// Reads the learning data: how characters are written, words and lessons. Each
// file is only opened when somebody learns that language, and let go afterwards.
const fs = require("node:fs");
const path = require("node:path");
const { gunzipSync } = require("node:zlib");

const folder = path.join(__dirname, "data");
// All strokes of one script lie in one piece. Only where each character begins is
// looked up, and a character is unpacked when it's needed.
class Ink {
  constructor(name) {
    const data = fs.readFileSync(path.join(folder, name + ".strokes"));
    const size = data.readUInt32LE(0);
    this.data = data;
    this.at = new Map();
    let at = 4 + size;
    for (const sign of data.toString("utf8", 4, 4 + size)) {
      this.at.set(sign, at);
      for (let n = data[at++]; n > 0; n--) at += 1 + data[at] * 2;
    }
  }
  has(sign) {
    return this.at.has(sign);
  }
  strokes(sign) {
    let at = this.at.get(sign);
    if (at === undefined) return;
    const { data } = this;
    return Array.from({ length: data[at++] }, () => Array.from({ length: data[at++] }, () => [data[at++], data[at++]]));
  }
  get signs() {
    return [...this.at.keys()];
  }
}
const rows = (name) => {
  const file = path.join(folder, name + ".gz");
  if (!fs.existsSync(file)) return [];
  return gunzipSync(fs.readFileSync(file)).toString("utf8").trimEnd().split("\n").map((line) => line.split("\t"));
};
const text = (name) => fs.readFileSync(path.join(folder, name), "utf8").replace(/\r/g, "");
const exists = (name) => fs.existsSync(path.join(folder, name));
module.exports = { Ink, rows, text, exists, folder };
