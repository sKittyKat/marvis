// Whether a character was written right. What was drawn is laid over how it is
// written, stroke by stroke, and what is off is said the way a teacher would.
// Works the same in the pop-up and in tests, and knows nothing of either.
(function (root) {
  const count = 24;
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const length = (points) => points.slice(1).reduce((sum, p, i) => sum + far(points[i], p), 0);
  // The same number of points for every stroke, evenly spread along it.
  function even(points, n = count) {
    const all = length(points);
    if (!all) return Array.from({ length: n }, () => points[0].slice());
    const out = [points[0].slice()];
    let gone = 0,
      i = 1,
      from = points[0];
    for (let k = 1; k < n - 1; k++) {
      const goal = (all * k) / (n - 1);
      while (i < points.length - 1 && gone + far(from, points[i]) < goal) (gone += far(from, points[i])), (from = points[i++]);
      const step = far(from, points[i]) || 1;
      const t = Math.min(1, (goal - gone) / step);
      out.push([from[0] + (points[i][0] - from[0]) * t, from[1] + (points[i][1] - from[1]) * t]);
    }
    out.push(points.at(-1).slice());
    return out;
  }
  function box(strokes) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const points of strokes) for (const [x, y] of points) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  }
  // Moves and sizes the drawing so that it lies over the other one. Small, big or
  // in a corner isn't wrong. Flat ones, such as 一, keep their shape.
  function laid(strokes, onto) {
    const [a, b] = [box(strokes), box(onto)];
    const big = Math.max(b.w, b.h) / Math.max(a.w, a.h, 1);
    const thin = Math.min(b.w, b.h) < 0.28 * Math.max(b.w, b.h) || Math.min(a.w, a.h) < 0.2 * Math.max(a.w, a.h);
    const sx = thin ? big : Math.min(big * 1.3, Math.max(big / 1.3, b.w / Math.max(1, a.w)));
    const sy = thin ? big : Math.min(big * 1.3, Math.max(big / 1.3, b.h / Math.max(1, a.h)));
    return strokes.map((points) => points.map(([x, y]) => [(x - a.x) * sx + b.x, (y - a.y) * sy + b.y]));
  }
  const between = (a, b) => a.reduce((sum, p, i) => sum + far(p, b[i]), 0) / a.length;
  // How alike two strokes are, from 0 (the same) up. Place, direction along the
  // way and length count. One that is drawn backwards is noticed.
  function unlike(a, b, size) {
    const place = between(a, b) / size;
    let turn = 0,
      sum = 0;
    for (let i = 1; i < a.length; i++) {
      const [ax, ay, bx, by] = [a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1], b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]];
      const [la, lb] = [Math.hypot(ax, ay), Math.hypot(bx, by)];
      if (!la || !lb) continue;
      turn += (1 - (ax * bx + ay * by) / (la * lb)) * lb;
      sum += lb;
    }
    // In a short stroke the direction is mostly chance.
    const long = Math.min(1, length(b) / (size * 0.22));
    const [pa, pb] = [length(a), length(b)];
    const size_ = Math.abs(Math.log((pa + size * 0.05) / (pb + size * 0.05)));
    return place * 2.2 + (sum ? turn / sum : 0) * 0.55 * long + size_ * 0.16;
  }
  // Which drawn stroke is which, with the least that doesn't fit in all.
  function paired(drawn, wanted, size) {
    const cost = drawn.map((a) => wanted.map((b) => Math.min(unlike(a, b, size), unlike(a.slice().reverse(), b, size) + 0.12)));
    const rows = drawn.length,
      columns = wanted.length,
      n = Math.max(rows, columns);
    const at = (i, j) => (i < rows && j < columns ? cost[i][j] : 0.9);
    // The Hungarian method.
    const u = Array(n + 1).fill(0),
      v = Array(n + 1).fill(0),
      p = Array(n + 1).fill(0),
      way = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i;
      let j0 = 0;
      const least = Array(n + 1).fill(Infinity),
        used = Array(n + 1).fill(false);
      do {
        used[j0] = true;
        const i0 = p[j0];
        let delta = Infinity,
          j1 = 0;
        for (let j = 1; j <= n; j++) {
          if (used[j]) continue;
          const now = at(i0 - 1, j - 1) - u[i0] - v[j];
          if (now < least[j]) (least[j] = now), (way[j] = j0);
          if (least[j] < delta) (delta = least[j]), (j1 = j);
        }
        for (let j = 0; j <= n; j++) used[j] ? ((u[p[j]] += delta), (v[j] -= delta)) : (least[j] -= delta);
        j0 = j1;
      } while (p[j0]);
      do {
        const j1 = way[j0];
        p[j0] = p[j1];
        j0 = j1;
      } while (j0);
    }
    const of = Array(rows).fill(-1);
    for (let j = 1; j <= columns; j++) if (p[j] <= rows) of[p[j] - 1] = j - 1;
    return of;
  }
  const limits = { stroke: 0.62, all: 0.36 };
  // { ok, score 0 to 100, notes: [{ what, stroke }], of: which stroke each is }
  function judge(drawing, reference, { strict = 1 } = {}) {
    const real = drawing.filter((points) => points.length);
    if (!real.length) return { ok: false, score: 0, notes: [{ what: "empty" }], of: [] };
    const wanted = reference.map((points) => even(points));
    const size = Math.max(60, box(reference).w, box(reference).h);
    let mine = laid(real, reference).map((points) => even(points));
    let of = paired(mine, wanted, size);
    // Lies better once it is known which is which: one long tail shouldn't push
    // everything else aside.
    const shift = [0, 0];
    let n = 0;
    of.forEach((j, i) => {
      if (j < 0) return;
      const [a, b] = [box([mine[i]]), box([wanted[j]])];
      shift[0] += b.x - a.x;
      shift[1] += b.y - a.y;
      n++;
    });
    if (n) mine = mine.map((points) => points.map(([x, y]) => [x + shift[0] / n, y + shift[1] / n]));
    of = paired(mine, wanted, size);
    const notes = [];
    const marks = Array(wanted.length).fill(1.1);
    of.forEach((j, i) => {
      if (j < 0) return notes.push({ what: "extra", drawn: i });
      const straight = unlike(mine[i], wanted[j], size),
        back = unlike(mine[i].slice().reverse(), wanted[j], size);
      marks[j] = Math.min(straight, back);
      if (marks[j] > limits.stroke / strict) notes.push({ what: "shape", stroke: j, drawn: i });
      else if (back + 0.14 < straight && length(wanted[j]) > size * 0.12) notes.push({ what: "backwards", stroke: j, drawn: i });
    });
    wanted.forEach((_, j) => !of.includes(j) && notes.push({ what: "missing", stroke: j }));
    const mean = marks.reduce((a, b) => a + b, 0) / marks.length;
    const wrong = notes.some(({ what }) => ["extra", "missing", "shape"].includes(what));
    // The order only matters once everything else is there.
    const order = of.filter((j) => j >= 0);
    if (!wrong)
      for (let i = 0; i < order.length; i++)
        if (order[i] !== i) {
          notes.push({ what: "order", stroke: i, drawn: order.indexOf(i) });
          break;
        }
    const score = Math.round(Math.max(0, Math.min(100, 112 - mean * 155 - notes.length * 4)));
    return { ok: !wrong && mean < limits.all / strict, clean: !notes.length, score, notes, of };
  }
  // One stroke while they learn: is it the next one?
  function next(points, reference, at) {
    const wanted = even(reference[at]),
      size = 255;
    const mine = even(points);
    const here = unlike(mine, wanted, size),
      back = unlike(mine.slice().reverse(), wanted, size);
    if (here < 0.5) return { ok: true };
    if (back < 0.4 && length(wanted) > 30) return { ok: false, what: "backwards" };
    const other = reference.findIndex((one, i) => i > at && unlike(mine, even(one), size) < 0.34);
    if (other > 0) return { ok: false, what: "order", stroke: other };
    return { ok: false, what: "shape" };
  }
  // Which of these it looks like most, for “that is 土, not 士”.
  function closest(drawing, all, most = 3) {
    const n = drawing.length;
    const found = [];
    for (const [sign, strokes] of all) {
      if (Math.abs(strokes.length - n) > 0) continue;
      const { score, ok } = judge(drawing, strokes);
      if (score > 40) found.push({ sign, score, ok });
    }
    return found.sort((a, b) => b.score - a.score).slice(0, most);
  }
  // A quick look at whether it could be this at all: where each stroke begins and
  // ends, in the order they were drawn. Far apart is surely something else.
  function rough(drawing, reference) {
    if (drawing.length !== reference.length) return Infinity;
    const mine = laid(drawing, reference);
    let sum = 0;
    for (let i = 0; i < mine.length; i++) sum += far(mine[i][0], reference[i][0]) + far(mine[i].at(-1), reference[i].at(-1));
    return sum / mine.length / 2;
  }
  const nth = (i) => ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"][i] || `${i + 1}${[, "st", "nd", "rd"][(i + 1) % 10] && Math.floor((i + 1) / 10) % 10 !== 1 ? [, "st", "nd", "rd"][(i + 1) % 10] : "th"}`;
  // The one thing that helps most, in a sentence.
  function words({ notes, ok }, reference) {
    const has = (what) => notes.filter((one) => one.what === what);
    const [missing, extra, shape, back, order] = ["missing", "extra", "shape", "backwards", "order"].map(has);
    if (has("empty").length) return "Draw it first.";
    if (missing.length && !shape.length && !extra.length) return missing.length === 1 ? `The ${nth(missing[0].stroke)} stroke is missing.` : `${missing.length} strokes are missing. It has ${reference.length}.`;
    if (extra.length && !shape.length && !missing.length) return extra.length === 1 ? `One stroke too many. It has ${reference.length}.` : `${extra.length} strokes too many. It has ${reference.length}.`;
    if (shape.length === 1 && !missing.length && !extra.length) return `The ${nth(shape[0].stroke)} stroke goes another way.`;
    if (!ok) return "";
    if (order.length) return `Right, but the ${nth(order[0].stroke)} stroke comes earlier. Watch the order.`;
    if (back.length) return `Right, but the ${nth(back[0].stroke)} stroke goes the other way.`;
    return "";
  }
  const all = { even, box, laid, judge, next, closest, rough, words, nth };
  if (typeof module === "object") module.exports = all;
  else root.Strokes = all;
})(typeof self === "object" ? self : this);
