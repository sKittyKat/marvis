// How words are written for a voice. A word of Japanese is more than its sounds:
// 箸 and 橋 are both はし, and only the melody tells them apart. So lessons hand
// over the reading with a mark after the last high beat, はꜜし and はしꜜ, or ꜛ
// at the start where it never falls. A sentence comes as 漢字[かんじ], as it's written.
const fall = "ꜜ",
  flat = "ꜛ";
const small = /[ゃゅょぁぃぅぇぉャュョァィゥェォ]/;
// The beats of a word: きょ is one, and っ, ん and ー each are one too.
const beats = (kana) => [...kana].reduce((all, one) => (small.test(one) && all.length ? (all[all.length - 1] += one) : all.push(one), all), []);
// `pitch`: after which beat the voice falls, 0 for never.
function marked(kana, pitch) {
  if (!Number.isInteger(pitch) || pitch < 0) return kana;
  if (!pitch) return flat + kana;
  const all = beats(kana);
  return pitch > all.length ? kana : all.slice(0, pitch).join("") + fall + all.slice(pitch).join("");
}
// Only the sounds, for a voice that has its own idea of the melody.
const plain = (text) => text.replace(/[ꜜꜛ]/g, "").replace(/[\p{Script=Han}々]+\[([^\]]*)\]/gu, "$1");

// As Windows wants it: in katakana, spelled as usual, and a fall stands behind a ー.
const spelled = (text) =>
  text
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96))
    .replace(/[ヂヅヲ]/g, (c) => ({ ヂ: "ジ", ヅ: "ズ", ヲ: "オ" })[c])
    .replace(flat, "")
    .replace(/ꜜ(ー?)/, "$1'");
// Kanji with two common readings in the same place. Here the lesson's own counts.
const twofold = /(?:明日|開|描|空|辛|他|家|一日|何|人気|上手|下手|大人|入|止|行|汚|怒|被|抱|床|角|表|後|方|生|音|声|額|市場|工場|風車|今日|昨日|私|日本|七|四|九)\[([^\]]*)\]/g;
const safe = (text) => text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
// For one of Windows' own voices.
function forNative(text, code) {
  if (code === "ja" && /[ꜜꜛ]/.test(text)) return `<phoneme alphabet="sapi" ph="${spelled(text)}">${safe(plain(text))}</phoneme>`;
  return safe(text.replace(twofold, "$1").replace(/\[[^\]]*\]/g, ""));
}
module.exports = { marked, plain, forNative, beats };
