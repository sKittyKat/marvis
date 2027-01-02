// Holds the grammar lessons to their format.  node helper/study/check.mjs [ja-5 …]
// A lesson is one line:  pattern | how it is built | meaning | sentence | translation | wrong ; wrong ; wrong
import fs from "node:fs";
import path from "node:path";

const folder = path.resolve(import.meta.dirname, "../../app/study/grammar");
const only = process.argv.slice(2);
let bad = 0;
const seen = new Map();
const wrong = (file, n, text) => (bad++, bad <= 60 && console.log(`${file}:${n}  ${text}`));
const plain = (text) => text.replace(/\[[^\]]*\]/g, "").replace(/[{}]/g, "");
for (const file of fs.readdirSync(folder).filter((name) => name.endsWith(".txt"))) {
  const name = file.slice(0, -4);
  const code = name.split("-")[0];
  const here = !only.length || only.includes(name);
  let level = 0;
  const count = {};
  fs.readFileSync(path.join(folder, file), "utf8").split(/\r?\n/).forEach((line, i) => {
    const say = (text) => here && wrong(file, i + 1, text);
    if (!line.trim()) return;
    if (line.startsWith("#")) return (level = Number(line.slice(1))) ? undefined : say("a heading is “# ” and the level's number");
    if (!level) return say("no level yet: begin with “# 1”");
    count[level] = (count[level] || 0) + 1;
    const parts = line.split("|").map((x) => x.trim());
    if (parts.length !== 6) return say(`${parts.length} parts, not 6`);
    const [pattern, built, meaning, sentence, translation, others] = parts;
    if (parts.some((x) => !x)) say("an empty part");
    const key = code + "|" + pattern;
    if (seen.has(key)) say(`“${pattern}” is also at ${seen.get(key)}`);
    seen.set(key, `${file}:${i + 1}`);
    if (built.length > 110) say("how it is built is longer than 110 characters");
    if (meaning.length > 60) say("the meaning is longer than 60 characters");
    if (translation.length > 110) say("the translation is longer than 110 characters");
    const gaps = [...sentence.matchAll(/\{([^{}]+)\}/g)];
    if (gaps.length !== 1 || (sentence.match(/[{}]/g) || []).length !== 2) return say("the sentence needs exactly one {answer}");
    const answer = plain(gaps[0][1]);
    const choices = others.split(";").map((x) => plain(x.trim()));
    if (choices.length !== 3 || choices.some((x) => !x)) say("three wrong answers, with “;” between them");
    if (new Set([answer, ...choices]).size !== choices.length + 1) say("two answers are the same");
    if (plain(sentence).length > 90) say("the sentence is longer than 90 characters");
    if (code === "ja") {
      if (/\p{Script=Han}(?![\p{Script=Han}々\[])/u.test(sentence + " " + others)) say("a kanji without its [reading]: " + sentence);
      if (/\[[^\]]*[^ぁ-ゖー\]][^\]]*\]/.test(sentence + others)) say("a reading that isn't hiragana");
      if (sentence.trim().split(" ").length < 2) say("no spaces between the phrases");
    } else if (code === "zh" && sentence.trim().split(" ").length < 2) say("no spaces between the words");
  });
  if (here) console.log(name.padEnd(8), Object.entries(count).map(([n, k]) => `level ${n}: ${k}`).join(", "));
}
console.log(bad ? `${bad} to mend` : "All good");
process.exitCode = bad ? 1 : 0;
