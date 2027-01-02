// How characters are written, from the open stroke data: every stroke as a few
// points from 0 to 255, in the order and the direction of the hand.
import fs from "node:fs";
import { gunzipSync } from "node:zlib";

// The curves of an SVG path as points that lie close together.
function walk(d) {
  const parts = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g);
  const points = [];
  let x = 0,
    y = 0,
    cx = 0,
    cy = 0,
    what = "",
    i = 0;
  const number = () => parseFloat(parts[i++]);
  const to = (px, py) => points.push([(x = px), (y = py)]);
  const curve = (x1, y1, x2, y2, x3, y3) => {
    const [x0, y0] = [x, y];
    for (let t = 1; t <= 14; t++) {
      const b = t / 14,
        a = 1 - b;
      points.push([a * a * a * x0 + 3 * a * a * b * x1 + 3 * a * b * b * x2 + b * b * b * x3, a * a * a * y0 + 3 * a * a * b * y1 + 3 * a * b * b * y2 + b * b * b * y3]);
    }
    [cx, cy, x, y] = [x2, y2, x3, y3];
  };
  while (i < parts.length) {
    if (/[a-zA-Z]/.test(parts[i])) what = parts[i++];
    const own = what === what.toLowerCase();
    const [ox, oy] = own ? [x, y] : [0, 0];
    switch (what.toLowerCase()) {
      case "m":
      case "l":
        to(ox + number(), oy + number());
        [cx, cy] = [x, y];
        if (what === "m") what = "l";
        if (what === "M") what = "L";
        break;
      case "h":
        to(ox + number(), y);
        break;
      case "v":
        to(x, oy + number());
        break;
      case "c":
        curve(ox + number(), oy + number(), ox + number(), oy + number(), ox + number(), oy + number());
        break;
      case "s":
        curve(2 * x - cx, 2 * y - cy, ox + number(), oy + number(), ox + number(), oy + number());
        break;
      default:
        throw Error("A path with " + what);
    }
  }
  return points;
}
// Leaves out the points that a straight line says as well.
export function thin(points, most) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  let far = 0,
    at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = [points[i][0] - a[0], points[i][1] - a[1]];
    const away = length ? Math.abs(px * dy - py * dx) / length : Math.hypot(px, py);
    if (away > far) [far, at] = [away, i];
  }
  if (far <= most) return [a, b];
  return [...thin(points.slice(0, at + 1), most).slice(0, -1), ...thin(points.slice(at), most)];
}
const byte = (value) => Math.max(0, Math.min(255, Math.round(value)));

// What a character is made of, one step down: 明 is 日 and 月.
export function partsOf(file) {
  const all = new Map();
  for (const [, code, body] of gunzipSync(fs.readFileSync(file)).toString("utf8").matchAll(/<kanji id="kvg:kanji_([0-9a-f]{5})">([\s\S]*?)<\/kanji>/g)) {
    const own = String.fromCodePoint(parseInt(code, 16));
    const found = [];
    const open = [];
    for (const [tag, close, rest] of body.matchAll(/<(\/?)g\b([^>]*)>/g)) {
      if (close) open.pop();
      else {
        const name = /kvg:element="([^"]+)"/.exec(rest)?.[1];
        // The first ones with a name below the character itself.
        if (name && name !== own && open.every((x) => !x || x === own)) found.push(/kvg:original="([^"]+)"/.exec(rest)?.[1] || name);
        open.push(name && name !== own ? name : name || "");
      }
    }
    all.set(own, [...new Set(found)]);
  }
  return all;
}
export function fromKanjiVG(file) {
  const all = new Map();
  const xml = gunzipSync(fs.readFileSync(file)).toString("utf8");
  for (const [, code, body] of xml.matchAll(/<kanji id="kvg:kanji_([0-9a-f]{5})">([\s\S]*?)<\/kanji>/g)) {
    const strokes = [...body.matchAll(/<path [^>]*?\bd="([^"]+)"/g)].map(([, d]) => thin(walk(d), 0.55).map(([x, y]) => [byte((x * 255) / 109), byte((y * 255) / 109)]));
    all.set(String.fromCodePoint(parseInt(code, 16)), strokes);
  }
  return all;
}
// Here each stroke comes with the line along its middle. Its y goes upwards.
export function fromHanzi(file, wanted) {
  const all = new Map();
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line || !wanted.has([...line.slice(14, 18)][0])) continue;
    const { character, medians } = JSON.parse(line);
    all.set(character, medians.map((one) => thin(one, 5).map(([x, y]) => [byte((x * 255) / 1024), byte(((900 - y) * 255) / 1024)])));
  }
  return all;
}
// One file: all characters as text, then the strokes of each.
export function packed(all) {
  const text = Buffer.from([...all.keys()].join(""), "utf8");
  const head = Buffer.alloc(4);
  head.writeUInt32LE(text.length);
  const bytes = [];
  for (const strokes of all.values()) {
    bytes.push(strokes.length);
    for (const points of strokes) bytes.push(points.length, ...points.flat());
  }
  return Buffer.concat([head, text, Buffer.from(bytes)]);
}
