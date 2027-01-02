// Turns the drawn poses of the Marvis character into one body that can move.
// Every part has the same number of points in every pose, in the same order, so
// any pose can become any other.   node helper/study/marvis.mjs <folder with the SVG files>
import fs from "node:fs";
import path from "node:path";

const folder = path.resolve(process.argv[2]);
const out = path.resolve(import.meta.dirname, "../../app/study/marvis/poses.js");
const files = { hero: "01 Hero Wave", front: "02 Front", side: "03 Side", back: "04 Back", cheer: "05 Cheer", tablet: "06 Tablet", think: "07 Thinking", annoyed: "08 Annoyed", sleep: "09 Sleeping", hug: "10 Star Hug", phones: "11 Headphones", peek: "12 Peek", run: "13 Running", party: "14 Celebrate" };

// ---- Reading a file
const numbers = (text) => (text.match(/-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g) || []).map(Number);
const attribute = (text, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(text)?.[1];
function flat(d) {
  const parts = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g);
  const points = [];
  let [x, y, cx, cy, sx, sy, i, what] = [0, 0, 0, 0, 0, 0, 0, ""];
  const n = () => parseFloat(parts[i++]);
  const line = (px, py) => {
    const long = Math.max(1, Math.ceil(Math.hypot(px - x, py - y) / 1.5));
    const [fx, fy] = [x, y];
    for (let t = 1; t <= long; t++) points.push([fx + ((px - fx) * t) / long, fy + ((py - fy) * t) / long]);
    [x, y] = [cx, cy] = [px, py];
  };
  const curve = (x1, y1, x2, y2, x3, y3) => {
    const [x0, y0] = [x, y];
    for (let k = 1; k <= 30; k++) {
      const b = k / 30,
        a = 1 - b;
      points.push([a * a * a * x0 + 3 * a * a * b * x1 + 3 * a * b * b * x2 + b * b * b * x3, a * a * a * y0 + 3 * a * a * b * y1 + 3 * a * b * b * y2 + b * b * b * y3]);
    }
    [cx, cy, x, y] = [x2, y2, x3, y3];
  };
  while (i < parts.length) {
    if (/[a-zA-Z]/.test(parts[i])) what = parts[i++];
    const own = what === what.toLowerCase();
    const [ox, oy] = own ? [x, y] : [0, 0];
    const kind = what.toLowerCase();
    if (kind === "m") (x = cx = sx = ox + n()), (y = cy = sy = oy + n()), points.push([x, y]), (what = own ? "l" : "L");
    else if (kind === "l") line(ox + n(), oy + n());
    else if (kind === "h") line(ox + n(), y);
    else if (kind === "v") line(x, oy + n());
    else if (kind === "c") curve(ox + n(), oy + n(), ox + n(), oy + n(), ox + n(), oy + n());
    else if (kind === "s") curve(2 * x - cx, 2 * y - cy, ox + n(), oy + n(), ox + n(), oy + n());
    else if (kind === "z") line(sx, sy);
    else throw Error("A path with " + what);
  }
  return points;
}
function read(name) {
  const svg = fs.readFileSync(path.join(folder, files[name] + ".svg"), "utf8");
  const fades = {};
  for (const [, head, body] of svg.matchAll(/<(?:linear|radial)Gradient ([^>]*)>([\s\S]*?)<\/(?:linear|radial)Gradient>/g)) {
    const [a, b, c, d, e, f] = attribute(head, "gradientTransform") ? numbers(attribute(head, "gradientTransform").replace("matrix", "")) : [1, 0, 0, 1, 0, 0];
    const at = (x, y) => [a * x + c * y + e, b * x + d * y + f];
    const stops = [...body.matchAll(/offset="([^"]+)" style="stop-color:(#\w{6})(?:;stop-opacity:([\d.]+))?"/g)].map(([, o, color, alpha = 1]) => [Number(o), color, Number(alpha)]);
    const v = (key) => Number(attribute(head, key));
    fades[attribute(head, "id")] = attribute(head, "r") ? { round: [v("cx"), v("cy"), v("r")], stops } : { from: at(v("x1"), v("y1")), to: at(v("x2"), v("y2")), stops };
  }
  const parts = {};
  const order = [];
  for (const [, tag, body] of svg.matchAll(/<(path|ellipse|circle|polyline|polygon|line)\s([^>]*?)\/>/g)) {
    const id = attribute(body, "id").replace(/_0000\d+_$/, "");
    const m = attribute(body, "transform") ? numbers(attribute(body, "transform").replace("matrix", "")) : undefined;
    const fill = attribute(body, "fill");
    const one = { id, tag, fill: /^url/.test(fill) ? fades[/#([^)]+)/.exec(fill)[1]] : fill, stroke: attribute(body, "stroke"), width: Number(attribute(body, "stroke-width")) || 0, alpha: Number(attribute(body, "opacity") ?? 1) };
    const v = (key) => Number(attribute(body, key));
    if (tag === "path") one.d = attribute(body, "d").replace(/\s+/g, " ").trim();
    if (tag === "ellipse" || tag === "circle") one.oval = { x: v("cx"), y: v("cy"), rx: attribute(body, "r") ? v("r") : v("rx"), ry: attribute(body, "r") ? v("r") : v("ry") };
    if (one.oval && m) {
      const { x, y } = one.oval;
      Object.assign(one.oval, { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5], turn: Math.atan2(m[1], m[0]) });
    }
    if (tag === "line") one.d = `M${v("x1")},${v("y1")}L${v("x2")},${v("y2")}`;
    if (/^poly/.test(tag)) one.d = "M" + attribute(body, "points").trim().split(/\s+/).join("L") + (tag === "polygon" ? "z" : "");
    one.points = one.d ? flat(one.d) : Array.from({ length: 90 }, (_, k) => round(one.oval, (k / 90) * 2 * Math.PI));
    // Two eyes have parts of the same name.
    const key = parts[id] ? id + "_2" : id;
    parts[key] = one;
    order.push(key);
  }
  return { parts, order };
}
const round = ({ x, y, rx, ry, turn = 0 }, at) => {
  const [u, v] = [rx * Math.cos(at), ry * Math.sin(at)];
  return [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)];
};

// ---- The same points in every pose
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function even(points, n, open) {
  const all = open ? points : [...points, points[0]];
  const long = all.slice(1).map((p, i) => far(p, all[i]));
  const whole = long.reduce((a, b) => a + b, 0);
  const out = [];
  let i = 0,
    gone = 0;
  for (let k = 0; k < n; k++) {
    const goal = (whole * k) / (open ? n - 1 : n);
    while (i < long.length - 1 && gone + long[i] < goal) gone += long[i++];
    const t = long[i] ? Math.min(1, (goal - gone) / long[i]) : 0;
    out.push([all[i][0] + (all[i + 1][0] - all[i][0]) * t, all[i][1] + (all[i + 1][1] - all[i][1]) * t]);
  }
  return out;
}
function middle(points) {
  let [area, x, y] = [0, 0, 0];
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    const cross = ax * by - bx * ay;
    area += cross / 2;
    x += ((ax + bx) * cross) / 6;
    y += ((ay + by) * cross) / 6;
  });
  return { x: x / area, y: y / area, area: Math.abs(area) };
}
// Where rays from the middle meet the outline, the first one straight up.
function rays(points, n, center = middle(points)) {
  return Array.from({ length: n }, (_, k) => {
    const at = -Math.PI / 2 + (k / n) * 2 * Math.PI;
    const [dx, dy] = [Math.cos(at), Math.sin(at)];
    let best = 0;
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      const [ax, ay, bx, by] = [a[0] - center.x, a[1] - center.y, b[0] - a[0], b[1] - a[1]];
      const under = dx * by - dy * bx;
      if (Math.abs(under) < 1e-9) return;
      const t = (ax * by - ay * bx) / under,
        u = (ax * dy - ay * dx) / under;
      if (u >= -1e-6 && u <= 1 + 1e-6 && t > best) best = t;
    });
    return [center.x + dx * best, center.y + dy * best];
  });
}
// An arm hangs on its shoulder and points somewhere. Its shape is kept as if it
// pointed to the right, so that it swings from pose to pose.
function limb(part, rim, hand, n) {
  const dense = even(part.points, 180);
  const c = middle(dense);
  let [xx, xy, yy] = [0, 0, 0];
  for (const [x, y] of dense) (xx += (x - c.x) ** 2), (xy += (x - c.x) * (y - c.y)), (yy += (y - c.y) ** 2);
  const spread = Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy);
  const long = Math.sqrt((xx + yy) / 2 + spread) / Math.sqrt(Math.max(1, (xx + yy) / 2 - spread));
  let axis = 0.5 * Math.atan2(2 * xy, xx - yy);
  if (long < 1.22) axis = Math.atan2(hand[1], hand[0]);
  if (Math.cos(axis) * hand[0] + Math.sin(axis) * hand[1] < 0) axis += Math.PI;
  const along = dense.map(([x, y]) => (x - c.x) * Math.cos(axis) + (y - c.y) * Math.sin(axis));
  const from = Math.min(...along) + 0.16 * (Math.max(...along) - Math.min(...along));
  const root = [c.x + Math.cos(axis) * from, c.y + Math.sin(axis) * from];
  const turned = ([x, y]) => [(x - root[0]) * Math.cos(axis) + (y - root[1]) * Math.sin(axis), -(x - root[0]) * Math.sin(axis) + (y - root[1]) * Math.cos(axis)];
  const local = dense.map(turned);
  const own = middle(local);
  const shape = (points) => rays(points, n, own);
  return { root, angle: axis, shape: shape(local), rim: shape(rim ? even(rim.points, 180).map(turned) : local), fade: part.fill.from ? [turned(part.fill.from), turned(part.fill.to)] : undefined };
}
// An eye is a line with a thickness, or a shape with a soft edge: both are an
// upper edge from one end to the other and a lower edge back, and a radius.
const half = 11;
function eye(part) {
  const { oval, width } = part;
  if (oval) {
    const r = 2;
    const core = { ...oval, rx: oval.rx - r, ry: oval.ry - r };
    const edge = Array.from({ length: half * 2 }, (_, k) => round(core, Math.PI + (k < half ? (k / (half - 1)) * Math.PI : Math.PI + ((k - half) / (half - 1)) * Math.PI)));
    return { points: edge, r };
  }
  if (part.fill === "none") {
    const line = even(part.points, half, true);
    // “<” runs the other way round than “>” and “∩”.
    const turned = part.id === "Eye_Right" && part.tag === "polyline" ? line.reverse() : line;
    return { points: [...turned, ...[...turned].reverse()], r: width / 2 };
  }
  // Half closed: a straight lid above, round below.
  const all = part.points;
  const ends = [all.reduce((a, b) => (b[0] < a[0] ? b : a)), all.reduce((a, b) => (b[0] > a[0] ? b : a))];
  const loop = even(all, 200);
  const at = ends.map((end) => loop.reduce((best, p, i) => (far(p, end) < far(loop[best], end) ? i : best), 0));
  const path_ = (from, to) => {
    const way = [];
    for (let i = from; ; i = (i + 1) % loop.length) {
      way.push(loop[i]);
      if (i === to) return way;
    }
  };
  const [one, two] = [path_(at[0], at[1]), path_(at[1], at[0])];
  const high = (way) => way.reduce((sum, [, y]) => sum + y, 0) / way.length;
  const upper = high(one) < high(two) ? one : [...two].reverse();
  const lower = high(one) < high(two) ? two : [...one].reverse();
  return { points: [...even(upper, half, true), ...even(lower, half, true)], r: width / 2 || 1 };
}
// The pale belly is everything below a wave. The body itself cuts it off.
function wave(belly, body, n) {
  const inside = (p) => {
    let least = Infinity;
    for (let i = 0; i < body.length; i++) least = Math.min(least, far(p, body[i]));
    return least > 1.6;
  };
  const loop = even(belly.points, 400);
  const marks = loop.map(inside);
  // The longest run of points that don't lie on the outline of the body.
  let best = [0, 0];
  for (let i = 0; i < loop.length; i++) {
    if (!marks[i] || marks[(i + loop.length - 1) % loop.length]) continue;
    let k = 0;
    while (marks[(i + k) % loop.length] && k < loop.length) k++;
    if (k > best[1]) best = [i, k];
  }
  let line = Array.from({ length: best[1] }, (_, k) => loop[(best[0] + k) % loop.length]);
  if (line[0][0] > line.at(-1)[0]) line.reverse();
  const on = (a, b, by) => {
    const d = far(a, b) || 1;
    return [b[0] + ((b[0] - a[0]) / d) * by, b[1] + ((b[1] - a[1]) / d) * by];
  };
  line = [on(line[Math.min(8, line.length - 1)], line[0], 26), ...even(line, 60, true), on(line.at(-Math.min(9, line.length)), line.at(-1), 26)];
  return even(line, n, true);
}

// ---- Every pose
const hands = {
  hero: [[-0.6, -0.8], [0.6, 0.8]],
  front: [[-0.3, 0.95], [0.3, 0.95]],
  side: [[-0.2, 0.97]],
  back: [[-0.35, 0.93], [0.35, 0.93]],
  cheer: [[-0.7, -0.7], [0.6, -0.8]],
  tablet: [[1, 0], [0.25, 0.97]],
  think: [[1, 0], [-0.3, -0.95]],
  annoyed: [[-0.05, 1], [0.1, 1]],
  sleep: [[-1, 0.1], [-1, 0.15]],
  hug: [[-0.2, 0.97], [-1, 0.1]],
  phones: [[-0.45, 0.9], [-0.1, -1]],
  peek: [[-1, 0.15], [1, 0.15]],
  run: [[1, -0.1], [0.5, -0.85]],
  party: [[-0.6, -0.8], [0.6, -0.8]],
};
// Which arms and tails lie in front of the body: [left arm, right arm, tail].
const before = { hero: [1, 1, 0], front: [0, 1, 0], side: [1, 0, 1], back: [0, 0, 0], cheer: [1, 0, 0], tablet: [1, 0, 0], think: [1, 1, 0], annoyed: [1, 0, 0], sleep: [0, 1, 1], hug: [1, 1, 0], phones: [1, 1, 0], peek: [1, 1, 0], run: [1, 0, 0], party: [1, 0, 0] };
const count = { body: 56, visor: 40, arm: 28, foot: 22, tail: 40, wave: 18, shade: 30 };
const raw = Object.fromEntries(Object.keys(files).map((name) => [name, read(name)]));
const outline = (name) => raw[name].parts[name === "sleep" ? "Head_Shape" : "Body_Shape"].points;
const frontArea = middle(outline("front")).area;
const sizes = Object.fromEntries(Object.keys(files).map((name) => [name, Math.sqrt(frontArea / middle(outline(name)).area)]));
// Here the body isn't whole, so the face says how large he is.
sizes.peek = 1.02;
sizes.sleep = 1.18;
const poses = {};
const props = {};
const hex = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
for (const name of Object.keys(files)) {
  const { parts, order } = raw[name];
  const shadow = parts.Ground_Shadow?.oval || { x: 202, y: 196, rx: 0, ry: 0 };
  const k = sizes[name];
  const place = ([x, y]) => [(x - shadow.x) * k, (y - shadow.y) * k];
  const scaled = (part) => part && { ...part, points: part.points.map(place), width: part.width * k, oval: part.oval && { ...part.oval, x: (part.oval.x - shadow.x) * k, y: (part.oval.y - shadow.y) * k, rx: part.oval.rx * k, ry: part.oval.ry * k }, fill: part.fill?.from ? { ...part.fill, from: place(part.fill.from), to: place(part.fill.to) } : part.fill };
  const get = (id) => scaled(parts[id]);
  const pose = (poses[name] = { size: k, at: [shadow.x, shadow.y] });
  const color = (part) => (part.fill.stops ? (part.fill.stops.length > 2 ? part.fill.stops.map(([, c]) => hex(c)) : [hex(part.fill.stops[0][1]), mix(hex(part.fill.stops[0][1]), hex(part.fill.stops[1][1]), 0.48), hex(part.fill.stops[1][1])]) : [hex(part.fill), hex(part.fill), hex(part.fill)]);
  const solid = (part, n, by = rays) => part && { points: by(part.points, n), fade: [part.fill.from, part.fill.to], color: color(part) };
  pose.shadow = [shadow.rx * k, shadow.ry * k];
  const body = get(name === "sleep" ? "Head_Shape" : "Body_Shape");
  pose.body = solid(body, count.body);
  if (name === "sleep") pose.trunk = solid(get("Body_Shape"), count.body);
  const visor = get("Visor");
  if (visor) pose.visor = solid(visor, count.visor);
  const edge = get("Visor_Rim");
  if (edge) {
    const [a, b] = [middle(edge.points), middle(visor.points)];
    pose.rim = [a.x - b.x, a.y - b.y];
  }
  for (const [key, id] of [["footL", "Foot_Left_Shape"], ["footR", name === "sleep" ? "Foot_Shape" : "Foot_Right_Shape"]]) if (parts[id]) pose[key] = solid(get(id), count.foot);
  const tail = get(name === "sleep" ? "Hood_Shape" : "Tail_Shape");
  if (tail) {
    let line = tail.points;
    // Lying down, the hood stands on its lower edge, and the tip is above.
    if (name === "sleep") {
      const start = line.reduce((best, p, i) => (p[0] + p[1] * 0.4 > line[best][0] + line[best][1] * 0.4 ? i : best), 0);
      line = [...line.slice(start), ...line.slice(0, start)].reverse();
      // The other way round, as he lies down from looking at them.
      line.reverse();
    }
    pose.tail = { points: even(line, count.tail), fade: [tail.fill.from, tail.fill.to], color: color(tail) };
  }
  const arm = (id, hand) => {
    const part = get(id);
    return part && { ...limb(part, get(id.replace("_Shape", "_Rim")), hand, count.arm), color: color(part), edged: !!parts[id.replace("_Shape", "_Rim")] };
  };
  pose.armL = arm(name === "peek" ? "Hand_Left_Shape" : "Arm_Left_Shape", hands[name][0]);
  pose.armR = arm(name === "peek" ? "Hand_Right_Shape" : "Arm_Right_Shape", hands[name][1]);
  pose.before = before[name];
  const belly = get("Belly");
  if (belly) pose.belly = { points: wave(belly, even(body.points, 700), count.wave), fade: belly.fill.from ? [belly.fill.from, belly.fill.to] : [[0, -60], [0, 0]], color: color(belly) };
  const shade = get("Hip") || get("Side_Shade") || get("Lower_Back");
  if (shade) pose.shade = { points: rays(shade.points, count.shade), color: hex(shade.fill) };
  const hood = name === "back" && get("Hood_Shape");
  if (hood) pose.hood = solid(hood, count.body);
  const sole = get("Sole");
  if (sole) pose.sole = { points: rays(sole.points, count.shade), color: hex(sole.fill) };
  const star = get("Chest_Star");
  if (star) pose.chest = [middle(star.points).x, middle(star.points).y, Math.max(...star.points.map(([x]) => x)) - Math.min(...star.points.map(([x]) => x))];
  const eyes = [scaled(parts.Eye_Left || parts.Eye || parts.Eye_White), scaled(parts.Eye_Right || parts.Eye_White_00000055678706254438042430000005157601535880046740_ || parts.Eye_White_2 || (name === "run" ? parts.Eye_White : undefined))];
  const pupils = name === "think" ? [get("Pupil"), get("Pupil_2")] : name === "run" ? [undefined, get("Pupil")] : [];
  if (name === "think") eyes[1] = get("Eye_White_2");
  if (name === "run") eyes[1] = get("Eye_White");
  pose.eyes = eyes.map((part, i) => {
    if (!part) return;
    const { points, r } = eye(part);
    const c = [points.reduce((sum, p) => sum + p[0], 0) / points.length, points.reduce((sum, p) => sum + p[1], 0) / points.length];
    const dot = pupils[i]?.oval;
    // “>” is “^” on its side. It's kept upright, so that an eye turns into it.
    const turn = part.tag === "polyline" ? Math.atan2(points[half - 1][1] - points[0][1], points[half - 1][0] - points[0][0]) : 0;
    const upright = points.map(([x, y]) => [(x - c[0]) * Math.cos(turn) + (y - c[1]) * Math.sin(turn), -(x - c[0]) * Math.sin(turn) + (y - c[1]) * Math.cos(turn)]);
    return { at: c, points: upright, turn, r, pupil: dot && [dot.x - c[0], dot.y - c[1], dot.rx, dot.ry, dot.turn || 0] };
  });
  // Everything he holds or that flies around him stays as it was drawn.
  const thing = (ids) =>
    ids.map((id) => {
      const part = parts[id];
      const fill = part.fill === "none" ? undefined : part.fill;
      return { id, ...(part.d ? { d: part.d } : { oval: [part.oval.x, part.oval.y, part.oval.rx, part.oval.ry, part.oval.turn || 0].map((x) => Number(x.toFixed(3))) }), ...(fill && { fill: fill.stops ? { ...(fill.round ? { round: fill.round } : { from: fill.from.map((x) => Number(x.toFixed(2))), to: fill.to.map((x) => Number(x.toFixed(2))) }), stops: fill.stops } : fill }), ...(part.stroke && { stroke: part.stroke, width: part.width }), ...(part.alpha < 1 && { alpha: part.alpha }) };
    });
  const after = (from, to) => order.slice(order.indexOf(from), order.indexOf(to) + 1);
  const own = {
    hero: { marks: ["Mark_1", "Mark_2"] },
    cheer: { marks: ["Mark_1", "Mark_2"] },
    tablet: { tablet: after("Glass", "Detail_6"), hand: ["Hand_Right_Shape"], marks: ["Mark_1", "Mark_2"] },
    think: { question: ["Hook", "Dot"] },
    annoyed: { swirl: ["Loop_1", "Loop_2", "Loop_3"] },
    sleep: { z: ["Z_1", "Z_2", "Z_3"] },
    hug: { star: ["Star_Glow", "Star_Shape"], marks: ["Mark_1", "Mark_2"] },
    phones: { phonesBack: ["Right_Cup", "Right_Cushion", "Right_Slider"], phonesFront: after("Left_Slider", "Left_Cup_Disc"), notes: after("Head", "Beam"), marks: ["Mark"] },
    peek: { ledge: ["Ledge_Shape"], marks: ["Mark_1", "Mark_2"] },
    run: { speed: ["Line_1", "Line_2"] },
    party: { confetti: order.filter((id) => /^Confetti/.test(id)) },
  }[name];
  for (const [key, ids] of Object.entries(own || {})) (props[name] ??= {})[key] = thing(ids);
  // Drawn for white paper, they would be lost on a bright screen.
  for (const line of props[name]?.speed || []) line.fill = "#9FBCFF";
}
const star = raw.front.parts.Chest_Star;
const starAt = middle(star.points);
const starWide = Math.max(...star.points.map(([x]) => x)) - Math.min(...star.points.map(([x]) => x));
const short = (value) => (typeof value === "number" ? Number(value.toFixed(Math.abs(value) < 8 ? 2 : 1)) : value);
const flatten = (value) => (Array.isArray(value) ? (Array.isArray(value[0]) && value[0].length === 2 && typeof value[0][0] === "number" ? value.flat().map(short) : value.map(flatten)) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([a, b]) => [a, a === "angle" ? Number(b.toFixed(4)) : a === "size" ? Number(b.toFixed(4)) : flatten(b)])) : short(value));
const keep = (things) => JSON.stringify(things);
fs.mkdirSync(path.dirname(out), { recursive: true });
const text = `// Made by helper/study/marvis.mjs from the drawn poses. Not written by hand.\n(function (root) {\n  const poses = ${JSON.stringify(Object.fromEntries(Object.entries(poses).map(([a, b]) => [a, flatten(b)])))};\n  const props = ${keep(props)};\n  const chest = ${JSON.stringify({ at: [short(starAt.x), short(starAt.y)], wide: short(starWide), d: star.d })};\n  const all = { poses, props, chest };\n  if (typeof module === "object") module.exports = all;\n  else root.MarvisPoses = all;\n})(typeof self === "object" ? self : this);\n`;
fs.writeFileSync(out, text);
for (const [name, pose] of Object.entries(poses)) console.log(name.padEnd(8), "size", pose.size.toFixed(2), "arms", [pose.armL, pose.armR].map((a) => (a ? Math.round((a.angle * 180) / Math.PI) : "-")).join(" "), "eyes", pose.eyes.map((e) => (e ? e.r.toFixed(1) + (e.pupil ? "p" : "") : "-")).join(" "), Object.keys(props[name] || {}).join(","));
console.log(Math.round(text.length / 1000) + " KB");
