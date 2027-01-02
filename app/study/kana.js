// Romaji as it's typed, to kana. Both the usual ways of writing it are right.
(function (root) {
  const rows = { "": "あいうえお", k: "かきくけこ", s: "さしすせそ", t: "たちつてと", n: "なにぬねの", h: "はひふへほ", m: "まみむめも", r: "らりるれろ", g: "がぎぐげご", z: "ざじずぜぞ", d: "だぢづでど", b: "ばびぶべぼ", p: "ぱぴぷぺぽ" };
  const sounds = new Map(Object.entries(rows).flatMap(([start, all]) => [...all].map((kana, i) => [start + "aiueo"[i], kana])));
  for (const [start, kana] of Object.entries({ ky: "き", sy: "し", sh: "し", ty: "ち", ch: "ち", ny: "に", hy: "ひ", my: "み", ry: "り", gy: "ぎ", zy: "じ", j: "じ", jy: "じ", dy: "ぢ", by: "び", py: "ぴ" })) for (const [vowel, small] of Object.entries({ a: "ゃ", u: "ゅ", o: "ょ", e: "ぇ" })) sounds.set(start + vowel, kana + small);
  for (const [text, kana] of Object.entries({ shi: "し", chi: "ち", tsu: "つ", fu: "ふ", ji: "じ", ya: "や", yu: "ゆ", yo: "よ", wa: "わ", wo: "を", fa: "ふぁ", fi: "ふぃ", fe: "ふぇ", fo: "ふぉ", va: "ゔぁ", vi: "ゔぃ", vu: "ゔ", ve: "ゔぇ", vo: "ゔぉ", thi: "てぃ", dhi: "でぃ", we: "うぇ", wi: "うぃ", "-": "ー" })) sounds.set(text, kana);
  function kana(text, final = true) {
    let out = "";
    let rest = text.toLowerCase().replace(/ā/g, "aa").replace(/ī/g, "ii").replace(/ū/g, "uu").replace(/ē/g, "ee").replace(/ō/g, "ou");
    while (rest) {
      const found = [4, 3, 2, 1].map((n) => rest.slice(0, n)).find((one) => sounds.has(one));
      if (found) {
        out += sounds.get(found);
        rest = rest.slice(found.length);
      } else if (/^nn/.test(rest)) {
        out += "ん";
        rest = rest.slice(/^nn(?:[aiueoy]|$)/.test(rest) && rest.length > 2 ? 1 : 2);
      } else if (/^n['’]/.test(rest)) {
        out += "ん";
        rest = rest.slice(2);
      } else if (/^n(?:[^aiueoy]|$)/.test(rest) && (rest.length > 1 || final)) {
        out += "ん";
        rest = rest.slice(1);
      } else if (/^m[bp]/.test(rest)) {
        out += "ん";
        rest = rest.slice(1);
      } else if (/^([bcdfghjkpqrstvwyz])\1/.test(rest) || /^tch/.test(rest)) {
        out += "っ";
        rest = rest.slice(1);
      } else {
        out += rest[0];
        rest = rest.slice(1);
      }
    }
    return out;
  }
  const all = { kana, sounds };
  if (typeof module === "object") module.exports = all;
  else root.Kana = all;
})(typeof self === "object" ? self : this);
