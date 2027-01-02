// The square to write in. It shows how a character is written, follows the
// pointer, and lays the right strokes over what was drawn.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
class Ink {
  constructor({ size = 272, drawn = () => {}, stroke = () => true } = {}) {
    Object.assign(this, { size, drawn, stroke, strokes: [], marks: [] });
    const canvas = (this.canvas = document.createElement("canvas"));
    canvas.className = "ink writes";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Write here");
    canvas.style.width = canvas.style.height = size + "px";
    this.pen = canvas.getContext("2d");
    this.sharp();
    canvas.onpointerdown = (event) => this.down(event);
    canvas.onpointermove = (event) => this.move(event);
    canvas.onpointerup = canvas.onpointercancel = (event) => this.up(event);
    // A pen must not scroll the page or select anything.
    canvas.style.touchAction = "none";
  }
  sharp() {
    const k = Math.max(1, devicePixelRatio || 1);
    if (this.k === k) return;
    this.k = k;
    this.canvas.width = this.canvas.height = Math.round(this.size * k);
  }
  // From 0 to 255 on both sides, as in the data.
  at(event) {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    return [((event.clientX - left) / width) * 255, ((event.clientY - top) / height) * 255];
  }
  down(event) {
    if (event.button || this.locked || this.now) return;
    event.preventDefault();
    event.stopPropagation();
    this.canvas.setPointerCapture(event.pointerId);
    // What was shown goes as soon as they write again.
    if (this.fresh) this.clear();
    this.still();
    this.id = event.pointerId;
    this.now = [this.at(event)];
    this.draw();
  }
  move(event) {
    if (!this.now || event.pointerId !== this.id) return;
    for (const one of event.getCoalescedEvents?.() || [event]) {
      const next = this.at(one);
      const last = this.now.at(-1);
      if (Math.hypot(next[0] - last[0], next[1] - last[1]) > 1.2) this.now.push(next);
    }
    this.draw();
  }
  up(event) {
    if (!this.now || event.pointerId !== this.id) return;
    const points = this.now;
    this.now = undefined;
    // A dot is a stroke as well, but a slip isn't.
    if (points.length < 2) points.push([points[0][0] + 3, points[0][1] + 3]);
    if (this.stroke(points) !== false) {
      this.strokes.push(points);
      this.drawn(this.strokes);
    }
    this.draw();
  }
  undo() {
    this.strokes.pop();
    this.draw();
    this.drawn(this.strokes);
  }
  clear() {
    this.still();
    Object.assign(this, { strokes: [], marks: [], fresh: false, guide: undefined, faint: false });
    this.draw();
  }
  still() {
    cancelAnimationFrame(this.frame);
    this.playing = undefined;
  }
  // ---- Showing
  // Stroke by stroke, as a hand would. Resolves when it's over or stopped.
  play(strokes, { from = 0, to = strokes.length, color = "--color-accent", pace = 1, keep = true } = {}) {
    this.still();
    const long = strokes.map((points) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0));
    const mine = (this.playing = { strokes, color, at: from, part: 0 });
    return new Promise((resolve) => {
      let last;
      const step = (time) => {
        if (this.playing !== mine) return resolve(false);
        const passed = last === undefined ? 0 : Math.min(50, time - last);
        last = time;
        mine.part += calm.matches ? 1 : (passed * pace) / (170 + long[mine.at] * 2.1);
        if (mine.part >= 1.28) {
          mine.at++;
          mine.part = 0;
        }
        if (mine.at >= to) {
          this.playing = keep ? { ...mine, at: to, part: 0 } : undefined;
          this.draw();
          return resolve(true);
        }
        this.draw();
        this.frame = requestAnimationFrame(step);
      };
      this.frame = requestAnimationFrame(step);
    });
  }
  line(points, part = 1) {
    const { pen } = this;
    const all = part >= 1 ? points : cut(points, ease(Math.max(0, part)));
    pen.beginPath();
    pen.moveTo(...all[0]);
    if (all.length < 3) for (const p of all.slice(1)) pen.lineTo(...p);
    else {
      for (let i = 1; i < all.length - 1; i++) pen.quadraticCurveTo(...all[i], (all[i][0] + all[i + 1][0]) / 2, (all[i][1] + all[i + 1][1]) / 2);
      pen.lineTo(...all.at(-1));
    }
    pen.stroke();
  }
  // A canvas doesn't know light-dark(), so an element says what the colour is now.
  color(name) {
    this.probe ??= Object.assign(document.createElement("i"), { hidden: true });
    if (!this.probe.isConnected) document.body.append(this.probe);
    this.probe.style.color = `var(${name})`;
    return getComputedStyle(this.probe).color;
  }
  draw() {
    const { pen, size, k } = this;
    const look = getComputedStyle(this.canvas);
    const color = (name) => this.color(name);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, size * k, size * k);
    pen.setTransform((size * k) / 255, 0, 0, (size * k) / 255, 0, 0);
    pen.lineCap = pen.lineJoin = "round";
    // The middle of the square helps with the size of the parts.
    if (this.cross !== false) {
      pen.strokeStyle = color("--color-line");
      pen.lineWidth = 0.9;
      pen.beginPath();
      pen.moveTo(127.5, 14);
      pen.lineTo(127.5, 241);
      pen.moveTo(14, 127.5);
      pen.lineTo(241, 127.5);
      pen.stroke();
    }
    if (this.glyph) {
      pen.fillStyle = color("--color-fill-hover");
      pen.font = `${this.glyph.size}px ${look.fontFamily}`;
      pen.textAlign = "center";
      pen.textBaseline = "alphabetic";
      pen.fillText(this.glyph.text, this.glyph.x, this.glyph.y);
    }
    pen.lineWidth = 10.5;
    if (this.guide) {
      pen.strokeStyle = color("--color-fill-hover");
      for (const points of this.guide) this.line(points);
    }
    pen.strokeStyle = look.color;
    pen.globalAlpha = this.faint ? 0.28 : 1;
    this.strokes.forEach((points, i) => {
      pen.strokeStyle = this.marks.includes(i) ? color("--color-red") : look.color;
      this.line(points);
    });
    pen.globalAlpha = 1;
    pen.strokeStyle = look.color;
    if (this.now) this.line(this.now);
    const { playing } = this;
    if (playing) {
      pen.strokeStyle = color(playing.color);
      pen.lineWidth = playing.thin ? 5 : 10.5;
      for (let i = 0; i < playing.at; i++) this.line(playing.strokes[i]);
      if (playing.at < playing.strokes.length && playing.part > 0) this.line(playing.strokes[playing.at], playing.part);
    }
  }
}
// The first part of a line, by its length.
function cut(points, part) {
  const long = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let left = long.reduce((a, b) => a + b, 0) * part;
  const out = [points[0]];
  for (let i = 0; i < long.length; i++) {
    if (long[i] >= left) {
      const t = long[i] ? left / long[i] : 0;
      out.push([points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t]);
      break;
    }
    left -= long[i];
    out.push(points[i + 1]);
  }
  return out.length > 1 ? out : [points[0], points[0]];
}
// The middle line of a letter in the font they see, for alphabets without strokes.
const skeletons = new Map();
function skeleton(text, font) {
  const key = font + text;
  if (skeletons.has(key)) return skeletons.get(key);
  const { size, fromMask } = Glyphs;
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  const place = fitted(pen, text, font, size, 0.74);
  pen.font = `${place.size}px ${font}`;
  pen.textAlign = "center";
  pen.textBaseline = "alphabetic";
  pen.fillText(text, place.x, place.y);
  const { data } = pen.getImageData(0, 0, size, size);
  const mask = new Uint8Array(size * size);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 110 ? 1 : 0;
  const out = fromMask(mask, size, size);
  skeletons.set(key, out);
  return out;
}
// How large and where a letter has to be drawn to fill the square well.
function fitted(pen, text, font, size, part) {
  pen.font = `100px ${font}`;
  pen.textAlign = "center";
  pen.textBaseline = "alphabetic";
  const m = pen.measureText(text);
  const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
    h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const by = (size * part) / Math.max(w, h, 1);
  return { size: 100 * by, x: size / 2 + ((m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2) * by, y: size / 2 + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * by };
}
