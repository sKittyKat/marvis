// Korean needs no stroke data. A syllable is put together from its letters, as it
// is by hand, so every one of the 11,172 can be shown, written and checked.
(function (root) {
  const first = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
  const middle = [..."ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ"];
  const last = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];
  const ring = (cx, cy, r) => Array.from({ length: 21 }, (_, i) => [cx - r * Math.sin((i / 20) * 2 * Math.PI), cy - r * Math.cos((i / 20) * 2 * Math.PI)]);
  // Every stroke in order, in a square from 0 to 1.
  const letters = {
    ㄱ: [[[0.12, 0.14], [0.84, 0.14], [0.78, 0.5], [0.66, 0.9]]],
    ㄴ: [[[0.15, 0.1], [0.15, 0.84], [0.9, 0.84]]],
    ㄷ: [[[0.14, 0.14], [0.88, 0.14]], [[0.15, 0.14], [0.15, 0.84], [0.9, 0.84]]],
    ㄹ: [[[0.14, 0.12], [0.84, 0.12], [0.84, 0.48]], [[0.15, 0.48], [0.84, 0.48]], [[0.15, 0.48], [0.15, 0.88], [0.9, 0.88]]],
    ㅁ: [[[0.16, 0.12], [0.16, 0.88]], [[0.16, 0.12], [0.84, 0.12], [0.84, 0.88]], [[0.16, 0.88], [0.84, 0.88]]],
    ㅂ: [[[0.17, 0.08], [0.17, 0.9]], [[0.83, 0.08], [0.83, 0.9]], [[0.17, 0.48], [0.83, 0.48]], [[0.17, 0.9], [0.83, 0.9]]],
    ㅅ: [[[0.5, 0.1], [0.42, 0.45], [0.1, 0.9]], [[0.47, 0.4], [0.9, 0.9]]],
    ㅇ: [ring(0.5, 0.5, 0.4)],
    ㅈ: [[[0.12, 0.14], [0.86, 0.14], [0.52, 0.55], [0.1, 0.9]], [[0.52, 0.5], [0.92, 0.9]]],
    ㅊ: [[[0.38, 0.04], [0.62, 0.1]], [[0.12, 0.28], [0.86, 0.28], [0.52, 0.62], [0.1, 0.94]], [[0.52, 0.58], [0.92, 0.94]]],
    ㅋ: [[[0.12, 0.14], [0.84, 0.14], [0.78, 0.5], [0.66, 0.9]], [[0.14, 0.5], [0.79, 0.47]]],
    ㅌ: [[[0.14, 0.12], [0.88, 0.12]], [[0.15, 0.48], [0.84, 0.48]], [[0.15, 0.12], [0.15, 0.86], [0.9, 0.86]]],
    ㅍ: [[[0.1, 0.14], [0.9, 0.14]], [[0.32, 0.14], [0.36, 0.84]], [[0.68, 0.14], [0.64, 0.84]], [[0.06, 0.86], [0.94, 0.86]]],
    ㅎ: [[[0.38, 0.03], [0.62, 0.08]], [[0.1, 0.25], [0.9, 0.25]], ring(0.5, 0.66, 0.28)],
    ㅏ: [[[0.35, 0.02], [0.35, 0.98]], [[0.35, 0.46], [0.88, 0.46]]],
    ㅑ: [[[0.35, 0.02], [0.35, 0.98]], [[0.35, 0.34], [0.88, 0.34]], [[0.35, 0.6], [0.88, 0.6]]],
    ㅓ: [[[0.12, 0.46], [0.65, 0.46]], [[0.65, 0.02], [0.65, 0.98]]],
    ㅕ: [[[0.12, 0.34], [0.65, 0.34]], [[0.12, 0.6], [0.65, 0.6]], [[0.65, 0.02], [0.65, 0.98]]],
    ㅣ: [[[0.5, 0.02], [0.5, 0.98]]],
    ㅐ: [[[0.22, 0.05], [0.22, 0.95]], [[0.22, 0.46], [0.72, 0.46]], [[0.74, 0.02], [0.74, 0.98]]],
    ㅒ: [[[0.22, 0.05], [0.22, 0.95]], [[0.22, 0.34], [0.72, 0.34]], [[0.22, 0.6], [0.72, 0.6]], [[0.74, 0.02], [0.74, 0.98]]],
    ㅔ: [[[0.04, 0.46], [0.44, 0.46]], [[0.45, 0.05], [0.45, 0.95]], [[0.84, 0.02], [0.84, 0.98]]],
    ㅖ: [[[0.04, 0.34], [0.44, 0.34]], [[0.04, 0.6], [0.44, 0.6]], [[0.45, 0.05], [0.45, 0.95]], [[0.84, 0.02], [0.84, 0.98]]],
    ㅗ: [[[0.5, 0.12], [0.5, 0.7]], [[0.04, 0.72], [0.96, 0.72]]],
    ㅛ: [[[0.34, 0.12], [0.34, 0.7]], [[0.66, 0.12], [0.66, 0.7]], [[0.04, 0.72], [0.96, 0.72]]],
    ㅜ: [[[0.04, 0.28], [0.96, 0.28]], [[0.5, 0.3], [0.5, 0.92]]],
    ㅠ: [[[0.04, 0.28], [0.96, 0.28]], [[0.34, 0.3], [0.32, 0.92]], [[0.66, 0.3], [0.66, 0.92]]],
    ㅡ: [[[0.04, 0.5], [0.96, 0.5]]],
  };
  // Some are also taught with one stroke more.
  const also = {
    ㅈ: [[[0.12, 0.14], [0.86, 0.14]], [[0.5, 0.16], [0.42, 0.5], [0.1, 0.9]], [[0.48, 0.48], [0.9, 0.9]]],
    ㅊ: [[[0.38, 0.04], [0.62, 0.1]], [[0.12, 0.28], [0.86, 0.28]], [[0.5, 0.3], [0.42, 0.58], [0.1, 0.94]], [[0.48, 0.58], [0.9, 0.94]]],
  };
  const pairs = { ㄲ: "ㄱㄱ", ㄸ: "ㄷㄷ", ㅃ: "ㅂㅂ", ㅆ: "ㅅㅅ", ㅉ: "ㅈㅈ", ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ" };
  const mixed = { ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ" };
  const flat = new Set("ㅗㅛㅜㅠㅡ");
  const into = (strokes, [x, y, w, h]) => strokes.map((points) => points.map(([a, b]) => [x + a * w, y + b * h]));
  const put = (letter, place, other) => {
    const pair = pairs[letter];
    if (!pair) return into((other && also[letter]) || letters[letter], place);
    const [x, y, w, h] = place;
    return [...into((other && also[pair[0]]) || letters[pair[0]], [x, y, w * 0.48, h]), ...into((other && also[pair[1]]) || letters[pair[1]], [x + w * 0.52, y, w * 0.48, h])];
  };
  function split(sign) {
    const code = sign.codePointAt(0) - 0xac00;
    if (code < 0 || code > 11171) return;
    return [first[Math.floor(code / 588)], middle[Math.floor((code % 588) / 28)], last[code % 28]];
  }
  const join = (a, b, c = "") => String.fromCodePoint(0xac00 + first.indexOf(a) * 588 + middle.indexOf(b) * 28 + last.indexOf(c));
  function made(sign, other) {
    const parts = split(sign);
    if (!parts) {
      if (mixed[sign]) return [...into(letters[mixed[sign][0]], [0.04, 0.3, 0.58, 0.5]), ...into(letters[mixed[sign][1]], [0.64, 0.05, 0.34, 0.9])];
      if (!letters[sign] && !pairs[sign]) return;
      return put(sign, "ㅏㅑㅓㅕㅣㅐㅒㅔㅖ".includes(sign) ? [0.25, 0.05, 0.5, 0.9] : flat.has(sign) ? [0.05, 0.2, 0.9, 0.6] : [0.12, 0.12, 0.76, 0.76], other);
    }
    const [a, b, c] = parts;
    const mix = mixed[b];
    const low = !!c;
    const out = [];
    if (mix) {
      out.push(...put(a, low ? [0.1, 0.04, 0.42, 0.3] : [0.1, 0.1, 0.44, 0.38], other));
      out.push(...into(letters[mix[0]], low ? [0.04, 0.34, 0.56, 0.24] : [0.04, 0.48, 0.58, 0.34]));
      out.push(...into(letters[mix[1]], low ? [0.62, 0.03, 0.32, 0.55] : [0.63, 0.04, 0.34, 0.92]));
    } else if (flat.has(b)) {
      out.push(...put(a, low ? [0.25, 0.03, 0.5, 0.3] : [0.22, 0.08, 0.56, 0.42], other));
      out.push(...into(letters[b], low ? [0.05, 0.34, 0.9, 0.24] : [0.05, 0.5, 0.9, 0.42]));
    } else {
      out.push(...put(a, low ? [0.08, 0.07, 0.46, 0.42] : [0.06, 0.2, 0.48, 0.6], other));
      out.push(...into(letters[b], low ? [0.57, 0.03, 0.36, 0.55] : [0.57, 0.04, 0.38, 0.92]));
    }
    if (c) out.push(...put(c, [0.2, 0.63, 0.6, 0.33], other));
    return out;
  }
  const scaled = (strokes) => strokes?.map((points) => points.map(([x, y]) => [Math.round(8 + x * 239), Math.round(8 + y * 239)]));
  // How it is written, and another way that is right as well.
  const strokes = (sign) => scaled(made(sign));
  function others(sign) {
    const parts = split(sign) || [sign];
    return parts.some((x) => /[ㅈㅊㅉㄵ]/.test(x)) ? [scaled(made(sign, true))] : [];
  }
  // What it could be taken for.
  const near = { ㅏ: "ㅓㅣ", ㅓ: "ㅏㅣ", ㅑ: "ㅕㅐ", ㅕ: "ㅑㅔ", ㅗ: "ㅜ", ㅜ: "ㅗ", ㅛ: "ㅠ", ㅠ: "ㅛ", ㅐ: "ㅔㅑ", ㅔ: "ㅐㅕ", ㅒ: "ㅖ", ㅖ: "ㅒ", ㅘ: "ㅝ", ㅝ: "ㅘ", ㅙ: "ㅞ", ㅞ: "ㅙ", ㅚ: "ㅟ", ㅟ: "ㅚ", ㄱ: "ㄴ", ㄴ: "ㄱ", ㄷ: "ㅋ", ㅋ: "ㄷ", ㅌ: "ㄹㅁ", ㄹ: "ㅁㅌ", ㅁ: "ㄹㅌ", ㅂ: "ㅍ", ㅍ: "ㅂ", ㅅ: "ㅈ", ㅈ: "ㅅ", ㅊ: "ㅎ", ㅎ: "ㅊ" };
  function alike(sign) {
    const parts = split(sign);
    if (!parts) return [...(near[sign] || "")];
    const out = [];
    parts.forEach((part, i) => {
      for (const other of near[part] || "") {
        const next = parts.slice();
        next[i] = other;
        if (i === 0 ? first.includes(other) : i === 1 ? middle.includes(other) : last.includes(other)) out.push(join(...next));
      }
    });
    return out.slice(0, 7);
  }
  // How it is read, in Latin letters, one syllable at a time.
  const sounds = { ㄱ: "g", ㄲ: "kk", ㄴ: "n", ㄷ: "d", ㄸ: "tt", ㄹ: "r", ㅁ: "m", ㅂ: "b", ㅃ: "pp", ㅅ: "s", ㅆ: "ss", ㅇ: "", ㅈ: "j", ㅉ: "jj", ㅊ: "ch", ㅋ: "k", ㅌ: "t", ㅍ: "p", ㅎ: "h", ㅏ: "a", ㅐ: "ae", ㅑ: "ya", ㅒ: "yae", ㅓ: "eo", ㅔ: "e", ㅕ: "yeo", ㅖ: "ye", ㅗ: "o", ㅘ: "wa", ㅙ: "wae", ㅚ: "oe", ㅛ: "yo", ㅜ: "u", ㅝ: "wo", ㅞ: "we", ㅟ: "wi", ㅠ: "yu", ㅡ: "eu", ㅢ: "ui", ㅣ: "i" };
  const ends = { ㄱ: "k", ㄲ: "k", ㄳ: "k", ㄴ: "n", ㄵ: "n", ㄶ: "n", ㄷ: "t", ㄹ: "l", ㄺ: "k", ㄻ: "m", ㄼ: "l", ㄽ: "l", ㄾ: "l", ㄿ: "p", ㅀ: "l", ㅁ: "m", ㅂ: "p", ㅄ: "p", ㅅ: "t", ㅆ: "t", ㅇ: "ng", ㅈ: "t", ㅊ: "t", ㅋ: "k", ㅌ: "t", ㅍ: "p", ㅎ: "t" };
  function latin(text) {
    const all = [...text].map(split);
    return all
      .map((parts, i) => {
        if (!parts) return text[i];
        const [a, b, c] = parts;
        const before = all[i - 1]?.[2],
          after = all[i + 1]?.[0];
        // A final letter moves over to a vowel that follows.
        const start = a === "ㅇ" && before && before !== "ㅇ" && !pairs[before] ? sounds[before] : a === "ㄹ" && before === "ㄹ" ? "l" : sounds[a];
        let end = !c ? "" : after === "ㅇ" && c !== "ㅇ" && !pairs[c] ? "" : ends[c];
        // Before n and m they are said through the nose: 합니다 is hamnida.
        if (after === "ㄴ" || after === "ㅁ") end = { k: "ng", t: "n", p: "m" }[end] || end;
        return start + sounds[b] + end;
      })
      .join("");
  }
  const all = { first, middle, last, strokes, others, alike, split, join, latin, sounds, is: (sign) => !!split(sign) || !!letters[sign] || !!pairs[sign] || !!mixed[sign] };
  if (typeof module === "object") module.exports = all;
  else root.Hangul = all;
})(typeof self === "object" ? self : this);
