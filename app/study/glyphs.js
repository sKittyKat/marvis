// Letters of alphabets whose strokes are written nowhere. The letter itself, as
// the computer draws it, is thinned to its middle line, and what was drawn by
// hand is laid over it. Any way of writing it counts, as long as it looks right.
(function (root) {
  const size = 96;
  // Peels a shape down to lines of one dot (Zhang and Suen).
  function thin(mask, w, h) {
    const on = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? mask[y * w + x] : 0);
    for (let changed = true; changed; ) {
      changed = false;
      for (const step of [0, 1]) {
        const gone = [];
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            if (!mask[y * w + x]) continue;
            const p = [on(x, y - 1), on(x + 1, y - 1), on(x + 1, y), on(x + 1, y + 1), on(x, y + 1), on(x - 1, y + 1), on(x - 1, y), on(x - 1, y - 1)];
            const n = p.reduce((a, b) => a + b, 0);
            if (n < 2 || n > 6) continue;
            let turns = 0;
            for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) turns++;
            if (turns !== 1) continue;
            if (step ? p[0] * p[2] * p[6] || p[0] * p[4] * p[6] : p[0] * p[2] * p[4] || p[2] * p[4] * p[6]) continue;
            gone.push(y * w + x);
          }
        for (const i of gone) mask[i] = 0;
        if (gone.length) changed = true;
      }
    }
    return mask;
  }
  const points = (mask, w) => {
    const out = [];
    for (let i = 0; i < mask.length; i++) if (mask[i]) out.push([i % w, Math.floor(i / w)]);
    return out;
  };
  // Dots along what was drawn.
  function dots(strokes, gap = 3) {
    const out = [];
    for (const stroke of strokes)
      for (let i = 0; i < stroke.length; i++) {
        const [a, b] = [stroke[i], stroke[i + 1]];
        out.push(a);
        if (!b) continue;
        const n = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap);
        for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }
    return out;
  }
  const box = (all) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of all) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  };
  // Both in a square of 1, in the middle. A hand makes letters wider or
  // narrower, so a part of that difference is taken away.
  function even(all, a, like) {
    const big = Math.max(a.w, a.h, 1);
    let [sx, sy] = [1 / big, 1 / big];
    if (like && Math.min(a.w, a.h) > 0.15 * big && Math.min(like.w, like.h) > 0.15 * Math.max(like.w, like.h)) {
      const want = like.w / like.h / (a.w / a.h);
      const by = Math.sqrt(Math.min(1.5, Math.max(0.67, want)));
      (sx *= by), (sy /= by);
    }
    return all.map(([x, y]) => [(x - a.x) * sx, (y - a.y) * sy]);
  }
  const few = (all, most = 160) => (all.length <= most ? all : Array.from({ length: most }, (_, i) => all[Math.floor((i * all.length) / most)]));
  function away(from, to) {
    let sum = 0,
      far = 0;
    for (const [x, y] of from) {
      let least = Infinity;
      for (const [u, v] of to) least = Math.min(least, (x - u) ** 2 + (y - v) ** 2);
      least = Math.sqrt(least);
      sum += least;
      if (least > 0.13) far++;
    }
    return sum / from.length + (0.25 * far) / from.length;
  }
  // The small parts of a shape: the dots of ث, й or ä. Everything that hangs
  // together is one part.
  function pieces(mask, w, h) {
    const seen = new Uint8Array(mask.length);
    const out = [];
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i] || seen[i]) continue;
      const part = [];
      const open = [i];
      seen[i] = 1;
      while (open.length) {
        const at = open.pop();
        const [x, y] = [at % w, Math.floor(at / w)];
        part.push([x, y]);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const [u, v] = [x + dx, y + dy];
            const next = v * w + u;
            if (u >= 0 && v >= 0 && u < w && v < h && mask[next] && !seen[next]) (seen[next] = 1), open.push(next);
          }
      }
      out.push(part);
    }
    return out;
  }
  // What matters of a shape: dots all along it, and where its small parts are.
  function shape(all, parts) {
    const whole = box(all);
    const big = Math.max(whole.w, whole.h, 1);
    const small = parts.length > 1 ? parts.map(box).filter(({ w, h }) => Math.max(w, h) < big * 0.27) : [];
    return { all: few(all), whole, small: small.length < parts.length ? small.map(({ x, y }) => [(x - whole.x) / big, (y - whole.y) / big]) : [] };
  }
  const fromMask = (mask, w, h) => {
    const parts = pieces(mask.slice(), w, h);
    return shape(points(thin(mask, w, h), w), parts);
  };
  const fromStrokes = (strokes) => shape(dots(strokes), strokes);
  // 0 is the same, and about 0.1 is another letter.
  function unlike(drawn, glyph) {
    if (!drawn.all.length || !glyph.all.length) return 1;
    const a = even(drawn.all, drawn.whole, glyph.whole),
      b = (glyph.even ??= even(glyph.all, glyph.whole));
    const [there, back] = [away(a, b), away(b, a)];
    const middle = (all) => all.reduce((sum, [, y]) => sum + y, 0) / all.length;
    const apart = Math.abs(drawn.small.length - glyph.small.length);
    // Above or below tells ن from ب.
    const side = drawn.small.length && glyph.small.length && Math.abs(middle(drawn.small) - middle(glyph.small)) > 0.35;
    return Math.max(there, back) * 0.6 + Math.min(there, back) * 0.4 + Math.min(2, apart) * 0.022 + (side ? 0.06 : 0);
  }
  // forms: the letter, small and large. others: the rest of the alphabet.
  function judge(strokes, forms, others = [], limit = 0.11) {
    const drawn = strokes.all ? strokes : fromStrokes(strokes);
    const own = Math.min(...forms.map((form) => unlike(drawn, form)));
    let best;
    for (const { sign, forms: all } of others) {
      const far = Math.min(...all.map((form) => unlike(drawn, form)));
      if (far < own * 0.82 && far < limit && (!best || far < best.far)) best = { sign, far };
    }
    return { right: own < limit && !best, far: own, like: best?.sign };
  }
  const all = { size, fromMask, fromStrokes, unlike, judge };
  if (typeof module === "object") module.exports = all;
  else root.Glyphs = all;
})(typeof self === "object" ? self : this);
