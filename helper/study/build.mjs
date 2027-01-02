// Makes the learning data in app/study/data from open dictionaries. Only needed
// when those change:  node helper/study/build.mjs <folder with the raw files>
// Where everything comes from, and its terms: app/study/data/SOURCES.md
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { gunzipSync, gzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { fromHanzi, fromKanjiVG, packed, partsOf } from "./strokes.mjs";

const { languages } = createRequire(import.meta.url)("../../app/study/languages.js");
const { rows } = createRequire(import.meta.url)("../../app/study/shelf.js");
const raw = path.resolve(process.argv[2]);
const out = path.resolve(import.meta.dirname, "../../app/study/data");
const only = process.argv[3];
const at = (...parts) => path.join(raw, ...parts);
fs.mkdirSync(path.join(out, "words"), { recursive: true });
const zip = (file) => JSON.parse(execFileSync("unzip", ["-p", at(file)], { maxBuffer: 300e6, encoding: "utf8" }));
function csv(text) {
  const rows = [];
  let row = [""],
    inside = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inside) {
      if (c !== '"') row[row.length - 1] += c;
      else if (text[i + 1] === '"') (row[row.length - 1] += '"'), i++;
      else inside = false;
    } else if (c === '"') inside = true;
    else if (c === ",") row.push("");
    else if (c === "\n") rows.push(row), (row = [""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  if (row.length > 1) rows.push(row);
  return rows;
}
const clean = (text) => String(text ?? "").replace(/[\t\r\n]+/g, " ").replace(/\s+/g, " ").trim();
// Without the dictionary's own marks, such as “(v5r, vi)”, and never cut inside brackets.
const marks_ = /\((?:\d|n|s|a|adj|adv|conj|exp|int|col|sl|abbr|id|num|neg|phrase|uk|arch|hum|hon|pol|humble|respectful|honorable|polite|v\d?[a-z]*|pt: [^)]*|[a-z0-9-]{1,5}(?:, ?[a-z0-9-]{1,5})+)\)/gi;
const split = (text) => text.replace(marks_, " ").replace(/, ?(?:id|uk|col|abbr|pol|hum|hon)\)/g, ")").split(/[,;](?![^()]*\))/);
// A few meanings, short enough for a button.
function meanings(all, most = 3, length = 46) {
  const kept = [];
  for (const one of all.map((x) => clean(x).replace(/^[,;. ]+|[,;. ]+$/g, "")).filter(Boolean)) {
    if (kept.some((x) => x.toLowerCase() === one.toLowerCase())) continue;
    if (kept.length && [...kept, one].join(", ").length > length) break;
    kept.push(one);
    if (kept.length >= most) break;
  }
  return kept.join(", ");
}
const write = (name, rows) => {
  const text = rows.map((row) => row.join("\t")).join("\n") + "\n";
  const data = gzipSync(text, { level: 9 });
  fs.writeFileSync(path.join(out, name + ".gz"), data);
  console.log(name.padEnd(12), String(rows.length).padStart(6), "lines", Math.round(data.length / 1000) + " KB");
};
const strokes = (name, all) => {
  const data = packed(all);
  fs.writeFileSync(path.join(out, name + ".strokes"), data);
  console.log(name.padEnd(12), String(all.size).padStart(6), "characters", Math.round(data.length / 1000) + " KB");
};
const han = (text) => [...text].filter((c) => /\p{Script=Han}/u.test(c));

// After which beat the voice falls in every Japanese word, as its last column.
// Words of other kinds have another melody at times: the first one is the usual.
function melody() {
  const kana = (text) => text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
  const known = new Map();
  const heard = new Map();
  for (const line of fs.readFileSync(at("accents.txt"), "utf8").split(/\r?\n/)) {
    const [word, reading, falls = ""] = line.split("\t");
    const fall = /\d+/.exec(falls)?.[0];
    if (fall === undefined) continue;
    const sound = kana(reading || word);
    if (!known.has(word + "|" + sound)) known.set(word + "|" + sound, fall);
    heard.set(sound, (heard.get(sound) || new Set()).add(fall));
  }
  // Words written in kana are looked up by their sound, if there's only one melody for it.
  const find = (word, reading) => {
    const sound = kana(reading || word);
    return known.get(word + "|" + sound) ?? (reading ? undefined : heard.get(sound)?.size === 1 ? [...heard.get(sound)][0] : undefined);
  };
  const fall = (word, reading) => find(word, reading) ?? (/.する$/.test(word) ? find(word.slice(0, -2), reading.slice(0, -2)) : undefined);
  const words = rows("words/ja").map((row) => [row[0], row[1], row[2], row[3], fall(row[1], row[2]) ?? ""]);
  console.log("words without a melody:", words.filter((row) => !row[4]).length, words.filter((row) => !row[4]).slice(0, 40).map((row) => row[1]).join(" "));
  write("words/ja", words);
  // Kanji are read aloud with their first reading.
  write("kanji", rows("kanji").map(([level, sign, on, kun, meaning, parts]) => [level, sign, on, kun, meaning, parts || "", known.get(sign + "|" + kana((kun || on).split("、")[0])) ?? ""]));
}
function japanese() {
  const level = JSON.parse(fs.readFileSync(at("kanji.json"), "utf8"));
  // Many words have a kanji that nobody uses. Those are learned in kana.
  const inKana = new Map();
  for (const one of zip("jmdict-eng.zip").words) if (one.sense[0]?.misc.includes("uk")) inKana.set(one.id, one.kana[0]?.text);
  const words = [];
  const known = new Set();
  for (const n of [5, 4, 3, 2, 1])
    for (const [id, kana, kanji, means] of csv(fs.readFileSync(at(`x/yomitan-jlpt-vocab-main/original_data/n${n}.csv`), "utf8")).slice(1)) {
      const word = clean((!inKana.has(id) && kanji) || kana).split(/[;・、]/)[0];
      const reading = clean(kana).split(/[;・、]/)[0];
      // “する” verbs and the like stand in several levels. The first one teaches them.
      const key = word + "|" + reading;
      if (!word || known.has(key) || known.has(word + "|")) continue;
      known.add(key);
      if (!kanji) known.add(word + "|");
      const meaning = meanings(split(means));
      if (meaning) words.push([n, word, reading === word ? "" : reading, meaning]);
    }
  write("words/ja", [5, 4, 3, 2, 1].flatMap((n) => byUse(words.filter((row) => row[0] === n).map((row) => [...row.slice(0, 3), small(row[3])]))));
  const all = fromKanjiVG(at("kanjivg.xml.gz"));
  const { characters } = zip("kanjidic2-en.zip");
  const kanji = [];
  const need = new Set(words.flatMap(([, word]) => han(word)));
  for (const one of characters) {
    const n = level[one.literal]?.jlpt_new;
    if ((!n && !need.has(one.literal)) || !all.has(one.literal)) continue;
    const group = one.readingMeaning?.groups?.[0];
    if (!group) continue;
    const readings = (type) => group.readings.filter((x) => x.type === type).map((x) => x.value.replace(/^-|-$/g, "")).filter((x, i, all) => all.indexOf(x) === i && !all.some((y) => y.startsWith(x + "."))).slice(0, 4).join("、");
    kanji.push([n || 1, one.literal, readings("ja_on"), readings("ja_kun"), meanings(group.meanings.filter((x) => x.lang === "en" && !/radical|sign of the|^\d/.test(x.value)).map((x) => x.value), 3, 40), one.misc.frequency || 9999]);
  }
  kanji.sort((a, b) => b[0] - a[0] || a[5] - b[5]);
  // Parts that are characters themselves, each with one word for what it means.
  const parts = partsOf(at("kanjivg.xml.gz"));
  const means = new Map(characters.map((one) => [one.literal, one.readingMeaning?.groups?.[0]?.meanings.find((x) => x.lang === "en")?.value.replace(/\(.*?\)/g, "").trim()]));
  for (const [a, b] of Object.entries({ 亻: "person", 氵: "water", 扌: "hand", 艹: "grass", 辶: "road", 宀: "roof", 忄: "heart", 阝: "hill", 糸: "thread", 刂: "knife", 攵: "strike", 疒: "illness", 囗: "enclosure", 冖: "cover", 灬: "fire", 礻: "altar", 衤: "clothes", 犭: "animal", 彳: "step", 广: "building", 厂: "cliff", 罒: "net", 癶: "footsteps", 隹: "bird", 殳: "weapon", 頁: "head", 竹: "bamboo", 門: "gate", 訁: "say", 飠: "food", 釒: "metal" })) means.set(a, b);
  const made = (sign) => {
    const all = (parts.get(sign) || []).filter((x) => means.get(x));
    return all.length >= 2 && all.length <= 4 ? all.map((x) => x + " " + means.get(x)).join("、") : "";
  };
  write("kanji", kanji.map((row) => [...row.slice(0, 5), made(row[1])]));
  const kana = [];
  for (let c = 0x3041; c <= 0x3096; c++) kana.push(String.fromCodePoint(c));
  for (let c = 0x30a1; c <= 0x30fc; c++) kana.push(String.fromCodePoint(c));
  const wanted = [...kana, ...kanji.map((row) => row[1]), "々"];
  const missing = wanted.filter((c) => !all.has(c));
  if (missing.length) console.log("no strokes for", missing.join(""));
  strokes("ja", new Map(wanted.filter((c) => all.has(c)).map((c) => [c, all.get(c)])));
}
const marks = { a: "āáǎàa", e: "ēéěèe", i: "īíǐìi", o: "ōóǒòo", u: "ūúǔùu", ü: "ǖǘǚǜü" };
function chinese() {
  const [names, ...rows] = csv(fs.readFileSync(at("hsk30.csv"), "utf8"));
  const col = (row, name) => row[names.indexOf(name)];
  const dictionary = new Map();
  for (const line of gunzipSync(fs.readFileSync(at("cedict.txt.gz"))).toString("utf8").split("\n")) {
    const m = /^(\S+) (\S+) \[([^\]]+)\] \/(.+)\/\s*$/.exec(line);
    if (!m) continue;
    const all = m[4].split("/").filter((x) => !/^(?:CL:|variant of|old variant|surname |also written|see |Taiwan pr|abbr\. for)/.test(x));
    if (all.length) (dictionary.get(m[2]) ?? dictionary.set(m[2], []).get(m[2])).push({ parts: m[3].toLowerCase().replace(/u:/g, "ü").split(" "), all });
  }
  const sound = ({ parts }) => parts.map(tone).join("");
  const bare = ({ parts }) => parts.join("").replace(/[1-5]/g, "");
  const near = (pinyin) => pinyin.toLowerCase().replace(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ]/g, "");
  const flat = (pinyin) => [...pinyin.toLowerCase()].map((c) => Object.entries(marks).find(([, all]) => all.includes(c))?.[0] ?? c).join("").replace(/[^a-zü]/g, "");
  const words = [];
  const known = new Set();
  const first = new Map();
  for (const row of rows) {
    const word = clean(col(row, "Simplified")).split(/[|｜（(]/)[0];
    const pinyin = clean(col(row, "Pinyin")).split("|")[0];
    const n = col(row, "Level") === "7-9" ? 7 : Number(col(row, "Level"));
    if (!word || !n || known.has(word)) continue;
    const found = dictionary.get(word) || [];
    const one = found.find((x) => sound(x) === near(pinyin)) || found.find((x) => bare(x) === flat(pinyin)) || found[0];
    if (!one) continue;
    known.add(word);
    words.push([n, word, pinyin, meanings(said(one.all))]);
    // A sign is read here as it is in the first word that has it.
    [...word].forEach((c, i) => /\p{Script=Han}/u.test(c) && !first.has(c) && first.set(c, { n, sound: one.parts.length === [...word].length ? tone(one.parts[i]) : "" }));
  }
  write("words/zh", [1, 2, 3, 4, 5, 6, 7].flatMap((n) => byUse(words.filter((row) => row[0] === n && row[3]))));
  // One that is a word by itself is read as that word.
  for (const [, word, pinyin] of words) if (first.has(word)) first.get(word).sound = pinyin;
  const signs = [];
  for (const [c, { n, sound: here }] of first) {
    const all = dictionary.get(c) || [];
    const one = all.find((x) => sound(x) === here) || all[0];
    signs.push([n, c, here || (one ? sound(one) : ""), one ? meanings(said(one.all), 3, 40) : ""]);
  }
  signs.sort((a, b) => a[0] - b[0]);
  write("hanzi", signs);
  strokes("zh", fromHanzi(at("hanzi-graphics.txt"), new Set(first.keys())));
}
// Remarks go, unless they are all there is.
const said = (all) => all.flatMap((x) => x.split(";")).map((x) => x.replace(/\([^)]*\)/g, "").trim() || x.replace(/[()]/g, "")).filter((x) => !/^(?:used in|Kangxi|abbr)/.test(x));
// “xue2” as “xué”.
function tone(sound) {
  return sound.replace(/5/g, "").replace(/([a-zü]+)([1-4])/g, (_, text, n) => {
    const i = /a|e|ou/.test(text) ? text.search(/a|e|ou/) : text.search(/[iouü](?=[^iouü]*$)/);
    return i < 0 ? text : text.slice(0, i) + marks[text[i]][n - 1] + text.slice(i + 1);
  });
}
function korean() {
  const dir = at("x", fs.readdirSync(at("x")).find((name) => name.startsWith("korean-dict")));
  const found = [];
  const often = new Map();
  for (const file of fs.readdirSync(dir).filter((name) => name.endsWith(".xml"))) {
    const xml = fs.readFileSync(path.join(dir, file), "utf8");
    for (const [, text] of xml.matchAll(/att="example" val="([^"]+)"/g)) for (const word of text.match(/[가-힣]+/g) || []) for (let n = 1; n <= Math.min(5, word.length); n++) often.set(word.slice(0, n), (often.get(word.slice(0, n)) || 0) + 1);
    for (const [, entry] of xml.matchAll(/<LexicalEntry [^>]*>([\s\S]*?)<\/LexicalEntry>/g)) {
      const level = { 초급: 1, 중급: 3, 고급: 5 }[/att="vocabularyLevel" val="([^"]+)"/.exec(entry)?.[1]];
      const word = /<Lemma>[\s\S]*?att="writtenForm" val="([^"]+)"/.exec(entry)?.[1];
      const part = /att="partOfSpeech" val="([^"]+)"/.exec(entry)?.[1] || "";
      if (!level || !word || /^[-]|[-]$/.test(word)) continue;
      const means = [...entry.matchAll(/att="language" val="영어" \/>\s*<feat att="lemma" val="([^"]+)"/g)].map(([, x]) => x).filter((x) => !/no equivalent/i.test(x));
      const origin = /att="origin" val="([^"]+)"/.exec(entry)?.[1] || "";
      if (means.length) found.push({ level, word, part, origin: /^[\u4e00-\u9fff]+/.test(origin) ? origin.match(/[\u4e00-\u9fff]+/)[0] : "", means });
    }
  }
  // Words that are written the same are one thing to learn. Each of the easiest
  // ones gives its first meaning, the small words of grammar before the things.
  const known = new Map();
  for (const one of found) (known.get(one.word) ?? known.set(one.word, []).get(one.word)).push(one);
  const small = /관형사|대명사|수사|형용사|동사|부사/;
  const all = [...known.values()].map((same) => {
    const level = Math.min(...same.map((x) => x.level));
    const easy = same.filter((x) => x.level === level).sort((a, b) => small.test(b.part) - small.test(a.part));
    return { ...easy[0], means: easy.length > 1 ? easy.map((x) => x.means[0]) : easy[0].means, origin: easy.length > 1 ? "" : easy[0].origin };
  });
  const stem = (word) => word.replace(/(?:하다|다)$/, "") || word;
  for (const one of all) one.often = often.get(stem(one.word).slice(0, 5)) || 0;
  const rows = [];
  // The dictionary has three steps, the exam six. The more usual half comes first.
  for (const level of [1, 3, 5]) {
    const some = all.filter((one) => one.level === level).sort((a, b) => b.often - a.often);
    some.forEach((one, i) => rows.push([level + (i >= some.length / 2 ? 1 : 0), one.word, one.origin, meanings(one.means.flatMap((x) => x.split(/[;,]/)))]));
  }
  write("words/ko", rows.filter((row) => row[3]));
}
// What people say first. Then the more languages have a word for something, the
// more basic it is: all of them say how they call water, few how they call a stapler.
const first = "hello,goodbye,bye,yes,no,please,thank you,thanks,sorry,I,you,he,she,it,we,they,this,that,what,who,where,when,why,how,and,or,but,not,one,two,three,four,five,six,seven,eight,nine,ten,be,have,go,come,do,eat,drink,see,want,know,say,water,food,house,person,man,woman,child,friend,day,night,today,tomorrow,yesterday,now,here,there,good,bad,big,small,very,much,many,more,all,with,in,on,at,to,from,for,my,your,name,mother,father,time,work,school,book,money,day,week,month,year,hot,cold,new,old,right,left".split(",");
let order;
function basic() {
  if (order) return order;
  order = Object.assign(new Map(), { proper: new Set() });
  for (const line of fs.readFileSync(at("translations.jsonl"), "utf8").split("\n")) {
    if (!line) continue;
    const { word, senses } = JSON.parse(line);
    const key = word.toLowerCase();
    if (word !== key) order.proper.add(word);
    order.set(key, Math.max(order.get(key) || 0, ...senses.map(([, all]) => Object.keys(all).length)));
  }
  first.forEach((word, i) => order.set(word.toLowerCase(), 100000 - i));
  return order;
}
// The same for a word that comes with its meaning in English.
const usefulness = (meaning) => {
  const all = basic();
  return Math.max(0, ...meaning.split(", ").slice(0, 2).map((one, i) => (all.get(one.toLowerCase().replace(/^(?:to be|to|a|an|the) /, "")) || 0) / (i + 1)));
};
const proper = /^(?:I|TV|OK|CD|Mr|Mrs|Ms|January|February|March|April|May|June|July|August|September|October|November|December|(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|[A-Z]{2,})\b/;
const small = (meaning) => meaning.split(", ").map((one) => (/^[A-Z][a-z]* ?/.test(one) && !proper.test(one) && basic().has(one.split(/[ (]/)[0].toLowerCase()) && !basic().proper.has(one.split(/[ (]/)[0]) ? one[0].toLowerCase() + one.slice(1) : one)).join(", ");
const byUse = (rows) => rows.map((row) => [row, usefulness(row[3])]).sort((a, b) => a[1] === b[1] ? 0 : b[1] - a[1]).map(([row]) => row);

// All other languages learn the same graded words, each in its own. What a word
// means stands once in a list for all of them.
function others() {
  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const kinds = { noun: ["noun", "name"], verb: ["verb"], adjective: ["adj"], adverb: ["adv"], determiner: ["det", "article"], preposition: ["prep"], pronoun: ["pron"], conjunction: ["conj"], number: ["num"], interjection: ["intj"], "modal auxiliary": ["verb"], "be-verb": ["verb"], "do-verb": ["verb"], "have-verb": ["verb"] };
  const wanted = new Map();
  for (const name of ["cefrj.csv", "c1c2.csv"])
    for (const [head, pos, level] of csv(fs.readFileSync(at(name), "utf8")).slice(1)) {
      const n = levels.indexOf(level) + 1;
      const word = clean(head).split("/")[0];
      if (!n || !kinds[pos]) continue;
      const key = word.toLowerCase();
      const all = wanted.get(key) ?? wanted.set(key, []).get(key);
      if (!all.some((x) => x.pos === pos)) all.push({ n, pos, word });
    }
  for (const word of first) {
    const key = word.toLowerCase();
    const all = wanted.get(key) ?? wanted.set(key, []).get(key);
    if (!all.length) all.push({ n: 1, pos: "interjection", word });
    else if (!all.some((x) => x.n === 1)) all[0].n = 1;
  }
  const [heads, ...greetings] = fs.readFileSync(new URL("./first.txt", import.meta.url), "utf8").trim().split(/\r?\n/).map((line) => line.split("|"));
  const entries = new Map();
  for (const line of fs.readFileSync(at("translations.jsonl"), "utf8").split("\n")) {
    if (!line) continue;
    const one = JSON.parse(line);
    const key = one.word.toLowerCase();
    (entries.get(key) ?? entries.set(key, []).get(key)).push(one);
  }
  const concepts = [];
  const books = new Map([...languages.keys()].filter((code) => !["ja", "ko", "zh"].includes(code)).map((code) => [code, []]));
  const usual = (word) => word.replace(/[\[\]]/g, "").replace(/^(?:der|die|das|ein|eine) /, "").split(/\s*[;/(]\s*| or /)[0].replace(/^[.… ]+|[.… ]+$/g, "").trim();
  for (const [i, word] of heads.entries()) {
    concepts.push([1, word, ""]);
    for (const [code, ...all] of greetings) books.get(code).push([i, ...(all[i].split("=").length > 1 ? all[i].split("=") : [all[i], ""]), ""]);
    wanted.delete(word.toLowerCase());
  }
  for (const all of wanted.values()) {
    const taken = new Set();
    for (const { n, pos, word } of all.sort((a, b) => a.n - b.n).slice(0, 2)) {
      const fit = (entries.get(word.toLowerCase()) || []).filter((one) => kinds[pos].includes(one.pos) || (pos === "interjection" && one.pos === "phrase"));
      // The sense that most languages know is the one people mean.
      const senses = fit.flatMap((one) => one.senses.slice(0, 4));
      const best = senses.sort((a, b) => Object.keys(b[1]).length - Object.keys(a[1]).length)[0];
      if (!best || Object.keys(best[1]).length < 8) continue;
      const id = concepts.length;
      let used = false;
      for (const [code, book] of books) {
        if (code === "en") {
          if (!taken.has(word)) book.push([id, word, "", ""]), (used = true);
          continue;
        }
        const found = (best[1][code] || (code === "nb" && best[1].no) || (code === "zh" && best[1].cmn) || (code === "kmr" && best[1].ku))?.[0];
        if (!found) continue;
        const own = usual(found[0]);
        if (!own || own.length > 34 || /[{}|=<>]/.test(own)) continue;
        book.push([id, own, found[1] && found[1] !== own ? clean(found[1]).split(/[,/]/)[0].slice(0, 40) : "", found[2]]);
        used = true;
      }
      taken.add(word);
      if (used) concepts.push([n, (pos === "verb" ? "to " : "") + word, clean(best[0]).slice(0, 70)]);
    }
  }
  write("concepts", concepts);
  for (const [code, book] of books) {
    // In the order they are learned, and no word twice.
    const seen = new Set();
    const use = (row) => basic().get(concepts[row[0]][1].replace(/^to /, "").toLowerCase()) || 0;
    const rows = book.sort((a, b) => concepts[a[0]][0] - concepts[b[0]][0] || use(b) - use(a)).filter(([, word]) => !seen.has(word) && seen.add(word));
    write("words/" + code, rows.map(([id, ...rest]) => [id, ...rest]).map((row) => row.join("\t").replace(/\t+$/, "").split("\t")));
  }
}
const all = { ja: () => (japanese(), melody()), melody, zh: chinese, ko: korean, others };
for (const [name, make] of Object.entries(all)) if (only ? only.split(",").includes(name) : name !== "melody") make();
