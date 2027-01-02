// Takes the translations of graded English words out of the whole English
// Wiktionary (from kaikki.org), into one small file to build from.
//   node helper/study/wiktionary.mjs <folder with the raw files>
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";

const raw = path.resolve(process.argv[2]);
const words = new Set();
for (const name of ["cefrj.csv", "c1c2.csv"]) for (const line of fs.readFileSync(path.join(raw, name), "utf8").split("\n").slice(1)) words.add(line.split(",")[0].split("/")[0].trim().toLowerCase());
const out = fs.createWriteStream(path.join(raw, "translations.jsonl"));
const worse = /archaic|obsolete|dated|dialectal|rare|regional|slang|vulgar|derogatory|historical|alternative|misspelling|poetic|literary/;
let seen = 0,
  kept = 0;
for await (const line of createInterface({ input: fs.createReadStream(path.join(raw, "wiktionary-en.jsonl.gz")).pipe(createGunzip({ chunkSize: 1 << 20 })), crlfDelay: Infinity })) {
  seen++;
  if (!line.includes('"translations"')) continue;
  const one = JSON.parse(line);
  if (!words.has(one.word?.toLowerCase())) continue;
  const senses = new Map();
  for (const { lang_code: code, code: old, word, roman, sense = "", tags = [] } of [...(one.translations || []), ...(one.senses || []).flatMap((x) => x.translations || [])]) {
    const lang = code || old;
    if (!lang || !word || word.length > 40 || tags.some((tag) => worse.test(tag))) continue;
    const all = senses.get(sense) ?? senses.set(sense, {}).get(sense);
    const list = (all[lang] ??= []);
    if (list.length < 3) list.push([word, roman || "", tags.filter((tag) => /^(?:masculine|feminine|neuter|common-gender|plural)$/.test(tag))[0]?.[0] || ""]);
  }
  if (!senses.size) continue;
  kept++;
  out.write(JSON.stringify({ word: one.word, pos: one.pos, senses: [...senses].slice(0, 6) }) + "\n");
}
out.end(() => console.log(`${seen} entries read, ${kept} kept`));
