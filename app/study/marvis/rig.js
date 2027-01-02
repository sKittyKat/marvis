// The body of the Marvis character. All of him is one list of numbers: where
// every point of every part is. A look is the same list as a goal, and springs
// pull each number there. So any look can turn into any other at any moment,
// also in the middle of a movement, and nothing can ever jump.
(function (root) {
  const { poses } = typeof module === "object" ? require("./poses") : root.MarvisPoses;
  const turn = 2 * Math.PI;
  const rad = Math.PI / 180;
  // ---- The list
  // [name, how many numbers, which spring]
  const plan = [
    ["body", 112, "body"], ["bodyFade", 4, "body"], ["bodyColor", 9, "color"],
    ["trunk", 112, "body"], ["trunkFade", 4, "body"],
    ["visor", 80, "face"], ["visorFade", 4, "face"], ["rim", 2, "face"],
    ["footL", 44, "foot"], ["footLFade", 4, "foot"], ["footR", 44, "foot"], ["footRFade", 4, "foot"],
    ["tail", 80, "tail"], ["tailFade", 4, "tail"], ["tailColor", 9, "color"], ["tailFront", 1, "depth"], ["tailEdge", 1, "depth"],
    ["armLRoot", 2, "body"], ["armLAngle", 1, "arm"], ["armLShape", 56, "arm"], ["armLRim", 56, "arm"], ["armLFade", 4, "arm"], ["armLFront", 1, "depth"], ["armLEdge", 1, "depth"],
    ["armRRoot", 2, "body"], ["armRAngle", 1, "arm"], ["armRShape", 56, "arm"], ["armRRim", 56, "arm"], ["armRFade", 4, "arm"], ["armRFront", 1, "depth"], ["armREdge", 1, "depth"],
    ["belly", 36, "belly"], ["bellyFade", 4, "belly"], ["bellyColor", 9, "color"],
    ["shade", 60, "body"], ["shadeColor", 3, "color"], ["shadeShow", 1, "color"],
    ["hood", 112, "body"], ["hoodFade", 4, "body"], ["hoodShow", 1, "color"],
    ["sole", 60, "foot"], ["soleShow", 1, "color"],
    ["chest", 3, "face"],
    ["eyeLAt", 2, "face"], ["eyeL", 44, "eye"], ["eyeLR", 1, "eye"], ["eyeLTurn", 1, "eye"], ["eyeLDot", 5, "eye"], ["eyeLDotShow", 1, "eye"],
    ["eyeRAt", 2, "face"], ["eyeR", 44, "eye"], ["eyeRR", 1, "eye"], ["eyeRTurn", 1, "eye"], ["eyeRDot", 5, "eye"], ["eyeRDotShow", 1, "eye"],
    ["shadow", 2, "body"],
  ];
  // How quickly each kind follows, and how much it swings past. The face turns
  // first, the body follows, the arms swing a little, and the tail comes last.
  const springs = { face: [17, 0.9], body: [14, 0.82], belly: [13, 0.78], eye: [25, 1], arm: [14.5, 0.74], foot: [17, 0.9], tail: [10.5, 0.6], color: [15, 1], depth: [26, 1] };
  const at = {};
  let size = 0;
  for (const [name, n] of plan) (at[name] = [size, n]), (size += n);
  const quick = new Float64Array(size),
    calm = new Float64Array(size);
  for (const [name, n, spring] of plan) quick.fill(springs[spring][0], at[name][0], at[name][0] + n), calm.fill(springs[spring][1], at[name][0], at[name][0] + n);
  // The tail is held where it grows, and freer the nearer to its tip.
  for (let i = 0; i < 80; i++) {
    const far = Math.min(i >> 1, 39 - (i >> 1)) / 19;
    const t = far * far * (3 - 2 * far);
    quick[at.tail[0] + i] = springs.body[0] + (springs.tail[0] - springs.body[0]) * t;
    calm[at.tail[0] + i] = springs.body[1] + (springs.tail[1] - springs.body[1]) * t;
  }
  const shifted = (points, x, y) => points.map((v, i) => v + (i % 2 ? y : x));
  const shrunk = (points, by, cx, cy) => points.map((v, i) => (i % 2 ? cy + (v - cy) * by : cx + (v - cx) * by));
  const bounds = (points) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < points.length; i += 2) (x0 = Math.min(x0, points[i])), (x1 = Math.max(x1, points[i])), (y0 = Math.min(y0, points[i + 1])), (y1 = Math.max(y1, points[i + 1]));
    return { x0, y0, x1, y1, x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  };
  // The light on an arm as a middle, a direction and a length. So it turns when it
  // changes sides, and never folds up into a hard line.
  const slope = ([ax, ay, bx, by]) => [(ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay) / 2];
  const wraps = [at.armLFade[0] + 2, at.armRFade[0] + 2, at.eyeLTurn[0], at.eyeRTurn[0]];
  const wide = (p) => {
    let sum = 0;
    for (let i = 0; i < p.length; i += 2) sum += p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1];
    return sum / 2;
  };
  // Peeking, he stands behind the ledge. What it hides is the lower half of him
  // as he stands in front of it.
  const sunk = 125;
  function whole(pose) {
    const { front } = poses;
    const fill = (own, like) => own.points.map((v, i, all) => (all[i - (i % 2) + 1] > -9 ? like.points[i] : v - (i % 2 ? sunk : 0)));
    const up = (one, by = -sunk) => ({ ...one, root: [one.root[0], one.root[1] + by] });
    return { ...pose, body: { ...front.body, points: fill(pose.body, front.body) }, visor: { ...front.visor, points: fill(pose.visor, front.visor) }, armL: up(pose.armL), armR: up(pose.armR), eyes: pose.eyes.map((eye) => ({ ...eye, at: [eye.at[0], eye.at[1] - sunk] })), footL: front.footL, footR: front.footR, belly: front.belly, rim: front.rim, tail: { ...front.tail, points: shrunk(front.tail.points, 0.3, 20, -190) }, shadow: front.shadow };
  }
  // A drawn pose as one list. What a pose doesn't show is either tucked away
  // behind him or stays where it is and only fades: NaN means “stay”.
  function list(name) {
    const pose = name === "peek" ? whole(poses.peek) : poses[name];
    const { front } = poses;
    const out = new Float64Array(size).fill(NaN);
    const put = (key, values) => values && out.set(values, at[key][0]);
    const one = (key, value) => (out[at[key][0]] = value);
    const box = bounds(pose.body.points);
    put("body", pose.body.points), put("bodyFade", pose.body.fade.flat()), put("bodyColor", pose.body.color.flat());
    put("trunk", pose.trunk?.points || shrunk(pose.body.points, 0.7, box.x, box.y));
    put("trunkFade", (pose.trunk || pose.body).fade.flat());
    // From behind, his face is round the corner.
    const aside = (points) => points.map((v, i) => (i % 2 ? v : box.x1 + 3 + (v - box.x1) * 0.02));
    const visor = pose.visor || { points: aside(poses.side.visor.points), fade: poses.side.visor.fade };
    put("visor", visor.points), put("visorFade", visor.fade.flat()), put("rim", pose.rim || [0, 0]);
    for (const foot of ["footL", "footR"]) {
      const own = pose[foot];
      const hidden = pose.trunk ? bounds(pose.trunk.points) : { x: box.x + (foot === "footL" ? -18 : 18), y: -62 };
      const from = bounds(front[foot].points);
      put(foot, own?.points || shifted(shrunk(front[foot].points, 0.8, from.x, from.y), hidden.x - from.x, hidden.y - from.y));
      put(foot + "Fade", (own || front[foot]).fade.flat());
    }
    put("tail", pose.tail.points), put("tailFade", pose.tail.fade.flat()), put("tailColor", pose.tail.color.flat()), one("tailFront", pose.before[2]), one("tailEdge", name === "side" ? 1 : 0);
    ["armL", "armR"].forEach((arm, i) => {
      // From the side, his other arm is behind him, near the edge it comes round.
      const own = pose[arm] || { ...front[arm], root: [box.x + 30, -100], angle: 95 * rad };
      // Arms swing round outside of him, never across his face.
      let { angle } = own;
      if (arm === "armL" && angle < -60 * rad) angle += turn;
      if (arm === "armR" && angle > 200 * rad) angle -= turn;
      // An arm that was drawn behind him has no dark edge yet. In front it needs one.
      const middle = bounds(own.shape);
      const edge = own.edged ? own.rim : own.shape.map((v, i) => (i % 2 ? middle.y + (v - middle.y) * 1.07 : middle.x + (v - middle.x) * 1.035));
      put(arm + "Root", own.root), one(arm + "Angle", angle), put(arm + "Shape", own.shape), put(arm + "Rim", edge), put(arm + "Fade", slope(own.fade));
      one(arm + "Front", pose[arm] ? pose.before[i] : 0), one(arm + "Edge", own.edged && pose.before[i] ? 1 : 0);
    });
    const belly = pose.belly || { ...front.belly, points: shifted(front.belly.points, 0, 120) };
    put("belly", belly.points), put("bellyFade", belly.fade.flat()), put("bellyColor", belly.color.flat());
    if (pose.shade) put("shade", pose.shade.points), put("shadeColor", pose.shade.color);
    one("shadeShow", pose.shade ? 1 : 0);
    if (pose.hood) put("hood", pose.hood.points), put("hoodFade", pose.hood.fade.flat());
    one("hoodShow", pose.hood ? 1 : 0);
    if (pose.sole) put("sole", pose.sole.points);
    one("soleShow", pose.sole ? 1 : 0);
    const face = bounds(visor.points);
    put("chest", pose.chest || [face.x + 14, face.y1 + 26, 0]);
    ["eyeL", "eyeR"].forEach((key, i) => {
      const own = pose.eyes[i];
      const like = own || { ...poses.side.eyes[0], at: [box.x1 + 16, pose.visor ? poses.side.eyes[0].at[1] : face.y], pupil: undefined };
      put(key + "At", own ? own.at : name === "back" ? [box.x1 + 14 + i * 4, face.y] : like.at);
      put(key, like.points), one(key + "R", like.r), one(key + "Turn", like.turn || 0);
      if (like.pupil) put(key + "Dot", like.pupil);
      one(key + "DotShow", like.pupil ? 1 : 0);
    });
    put("shadow", pose.shadow);
    return out;
  }
  const drawn = Object.fromEntries(Object.keys(poses).map((name) => [name, list(name)]));
  // ---- Looks made of his own parts
  const get = (values, key) => values.slice(at[key][0], at[key][0] + at[key][1]);
  const slant = (values) => {
    const [a, b] = [get(values, "eyeLAt"), get(values, "eyeRAt")];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  // Some drawn bodies have a dent where an arm lies. With the arm elsewhere, it
  // would show, so the outline goes straight over it.
  function rounded(points) {
    const all = Array.from({ length: points.length / 2 }, (_, i) => [points[i * 2], points[i * 2 + 1]]);
    const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const run = (list) => list.reduce((out, p) => { while (out.length > 1 && side(out.at(-2), out.at(-1), p) <= 0) out.pop(); return out.push(p), out; }, []);
    const sorted = [...all].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const hull = [...run(sorted).slice(0, -1), ...run([...sorted].reverse()).slice(0, -1)];
    const box = bounds(points);
    return all.flatMap(([x, y]) => {
      const [dx, dy] = [x - box.x, y - box.y];
      let far = 1;
      hull.forEach((a, i) => {
        const b = hull[(i + 1) % hull.length];
        const [ax, ay, bx, by] = [a[0] - box.x, a[1] - box.y, b[0] - a[0], b[1] - a[1]];
        const under = dx * by - dy * bx;
        const t = (ax * by - ay * bx) / under,
          u = (ax * dy - ay * dx) / under;
        if (u >= 0 && u <= 1 && t > far) far = t;
      });
      return [box.x + dx * far, box.y + dy * far];
    });
  }
  // like: the drawn pose it starts from. eyes: those of another pose, tilt: how far
  // they hang outwards, which makes half closed ones look sad.
  // arms: [angle, like which pose, in front, where the shoulder is moved].
  function look({ like = "front", eyes, tilt = 0, wide = 1, left, right, tail, face }) {
    const out = drawn[like].slice();
    if (left || right) out.set(rounded(get(out, "body")), at.body[0]);
    const from = (key, name) => out.set(get(drawn[name], key), at[key][0]);
    if (eyes) {
      for (const key of ["eyeL", "eyeR"]) {
        from(key, eyes);
        out[at[key + "Turn"][0]] = get(drawn[eyes], key + "Turn")[0] + slant(out) - slant(drawn[eyes]) + (key === "eyeL" ? -tilt : tilt) * rad;
        from(key + "R", eyes), from(key + "DotShow", eyes);
        if (out[at[key + "DotShow"][0]]) from(key + "Dot", eyes);
      }
    }
    if (wide !== 1) for (const key of ["eyeL", "eyeR"]) for (let i = at[key][0]; i < at[key][0] + 44; i++) out[i] *= wide;
    for (const [arm, own] of [["armL", left], ["armR", right]]) {
      if (!own) continue;
      const [angle, shape, before = 1, dx = 0, dy = 0] = own;
      if (shape) for (const part of ["Shape", "Rim", "Fade"]) from(arm + part, shape);
      out[at[arm + "Angle"][0]] = angle * rad;
      out[at[arm + "Front"][0]] = before;
      out[at[arm + "Edge"][0]] = before;
      out[at[arm + "Root"][0]] += dx;
      out[at[arm + "Root"][0] + 1] += dy;
    }
    if (tail) for (const part of ["tail", "tailFade", "tailColor"]) from(part, tail);
    if (face) for (const key of ["visor", "eyeLAt", "eyeRAt"]) for (let i = 0; i < at[key][1]; i++) out[at[key][0] + i] += face[i % 2];
    return out;
  }
  // ---- Small movements on top, each a number with a spring of its own
  const extras = {
    // [at rest, how quickly, how much it swings]
    x: [0, 9, 1], lean: [0, 11, 0.7], squash: [0, 20, 0.42], gazeX: [0, 20, 1], gazeY: [0, 20, 1], faceX: [0, 14, 0.9], faceY: [0, 14, 0.9], lid: [1, 44, 1],
    armL: [0, 13, 0.6], armR: [0, 13, 0.6], reachL: [1, 15, 0.7], reachR: [1, 15, 0.7], tailTurn: [0, 8, 0.45],
    wave: [0, 9, 1], scratch: [0, 10, 1], clap: [0, 10, 1], pump: [0, 10, 1], run: [0, 10, 1], nod: [0, 11, 1], shake: [0, 11, 1], poke: [0, 10, 1], sway: [0, 6, 1], tap: [0, 10, 1], talk: [0, 9, 1], breath: [1, 4, 1], wag: [1, 5, 1], tremble: [0, 12, 1],
  };
  const names = Object.keys(extras);
  const between = (v, low, high) => Math.min(high, Math.max(low, v));
  // What passes from behind him to the front does so within two or three pictures.
  const shown = (v) => between((v - 0.32) / 0.36, 0, 1);

  class Rig {
    constructor(first = drawn.front) {
      this.now = first.slice();
      for (let i = 0; i < size; i++) if (Number.isNaN(this.now[i])) this.now[i] = drawn.front[i] || drawn.side[i] || drawn.back[i] || drawn.cheer[i] || drawn.think[i] || 0;
      this.tailWide = wide(this.now.subarray(at.tail[0], at.tail[0] + 80));
      this.speed = new Float64Array(size);
      this.goal = this.now.slice();
      this.pace = 1;
      this.more = Object.fromEntries(names.map((name) => [name, { now: extras[name][0], speed: 0, goal: extras[name][0] }]));
      this.time = 0;
      // He floats: a jump carries him up, and the air lets him down again softly.
      this.high = 0;
      this.fall = 0;
      this.phase = { wave: 0, scratch: 0, clap: 0, pump: 0, run: 0, nod: 0, shake: 0, poke: 0, sway: 0, tap: 0, breath: 0, wag: 0 };
      this.level = 0;
      this.still = false;
    }
    // Where he should get to. Numbers a look leaves open stay as they are.
    to(goal, pace = 1) {
      this.pace = pace;
      for (let i = 0; i < size; i++) this.goal[i] = Number.isNaN(goal[i]) ? this.goal[i] : goal[i];
      // Directions take the short way round.
      for (const i of wraps) this.goal[i] += turn * Math.round((this.now[i] - this.goal[i]) / turn);
      this.tailWide = wide(this.goal.subarray(at.tail[0], at.tail[0] + 80));
    }
    set(changes) {
      for (const name of names) this.more[name].goal = changes[name] ?? extras[name][0];
    }
    change(changes) {
      for (const [name, value] of Object.entries(changes)) this.more[name].goal = value;
    }
    push(name, speed) {
      this.more[name].speed += speed;
    }
    jump(height) {
      this.fall += height * 15.5;
    }
    get moving() {
      return Math.abs(this.high) > 2 || Math.abs(this.fall) > 12 || names.some((name) => !["breath", "wag", "lid", "gazeX", "gazeY"].includes(name) && Math.abs(this.more[name].speed) > 0.02 * (Math.abs(this.more[name].now) + 1) && Math.abs(this.more[name].now - this.more[name].goal) > 0.01) || ["wave", "scratch", "clap", "pump", "run", "nod", "shake", "poke", "talk", "tap", "tremble"].some((name) => this.more[name].now > 0.03) || this.busy > 0.4;
    }
    step(passed) {
      let left = Math.min(0.1, passed);
      while (left > 1e-6) {
        const dt = Math.min(1 / 120, left);
        left -= dt;
        this.tick(dt);
      }
    }
    tick(dt) {
      const { now, speed, goal, pace, more } = this;
      this.time += dt;
      let busy = 0;
      for (let i = 0; i < size; i++) {
        const w = quick[i] * pace;
        speed[i] += (w * w * (goal[i] - now[i]) - 2 * calm[i] * w * speed[i]) * dt;
        now[i] += speed[i] * dt;
      }
      for (const key of ["body", "visor", "armLAngle", "armRAngle", "tail"]) {
        const scale = key.endsWith("Angle") ? 60 : 1;
        for (let i = at[key][0]; i < at[key][0] + Math.min(20, at[key][1]); i++) busy = Math.max(busy, Math.abs(speed[i]) * scale * 0.05);
      }
      this.busy = busy;
      for (const name of names) {
        const one = more[name];
        const [, w, z] = extras[name];
        one.speed += (w * w * (one.goal - one.now) - 2 * z * w * one.speed) * dt;
        one.now += one.speed * dt;
      }
      const before = this.fall;
      this.fall += (-8.4 * 8.4 * this.high - 2 * 0.42 * 8.4 * this.fall) * dt;
      this.high += this.fall * dt;
      // Where the air catches him, his weight is felt.
      if (before < 0 && this.high < 0) more.squash.speed += between((this.fall - before) / 260, 0, 1);
      const rate = { wave: 2.3, scratch: 5.2, clap: 3.4, pump: 2.6, run: 3.1, nod: 2.1, shake: 1.9, poke: 1.7, sway: 0.75, tap: 2.2, breath: this.more.breath.goal > 1.4 ? 0.2 : 0.29, wag: 0.4 };
      for (const name of Object.keys(rate)) this.phase[name] += rate[name] * turn * dt;
    }
    // ---- What he looks like right now, in points
    frame() {
      const { now, more, phase } = this;
      const value = (name) => more[name].now;
      const wave = (name, lag = 0) => Math.sin(phase[name] - lag) * value(name);
      const part = (key) => now.subarray(at[key][0], at[key][0] + at[key][1]);
      const breath = wave("breath");
      const talk = value("talk") * this.level;
      const shiver = value("tremble") * Math.sin(this.time * 70) * 1.2;
      const press = between(value("squash") + wave("clap") * 0.02 + Math.abs(wave("run")) * 0.05 + Math.abs(Math.sin(phase.pump)) * value("pump") * 0.035 + talk * 0.03 - between(this.fall / 9000, -0.05, 0.09), -0.32, 0.42);
      const [sx, sy] = [1 + press * 0.62 - breath * 0.006, 1 - press + breath * 0.014];
      const lean = value("lean") * rad + wave("sway") * 0.035 + wave("run", 0.6) * 0.03 + wave("shake") * 0.02;
      const [c, s] = [Math.cos(lean), Math.sin(lean)];
      const [ox, oy] = [value("x") + shiver, -this.high - Math.abs(wave("run")) * 9];
      // From his own place to that of the picture.
      const put = (x, y) => {
        const [u, v] = [x * sx, y * sy];
        return [u * c - v * s + ox, u * s + v * c + oy];
      };
      const all = (points, dx = 0, dy = 0) => {
        const out = new Float64Array(points.length);
        for (let i = 0; i < points.length; i += 2) [out[i], out[i + 1]] = put(points[i] + dx, points[i + 1] + dy);
        return out;
      };
      const fade = (points, dx, dy) => all(points, dx, dy);
      const nod = Math.sin(phase.nod) * value("nod");
      const fx = value("faceX") + wave("shake") * 9;
      const fy = value("faceY") + nod * 5 + talk * 1.2;
      const out = { place: { sx, sy, c, s, ox, oy }, high: this.high };
      out.body = all(part("body")), out.bodyFade = fade(part("bodyFade")), out.bodyColor = part("bodyColor");
      out.trunk = all(part("trunk")), out.trunkFade = fade(part("trunkFade"));
      out.visor = all(part("visor"), fx, fy), out.visorFade = fade(part("visorFade"), fx, fy);
      out.rim = all(part("visor"), fx + part("rim")[0], fy + part("rim")[1]);
      // Feet hang below him, swing a little, and come after when he moves.
      const feet = (key, side) => {
        const step = Math.sin(phase.run + (side ? Math.PI : 0)) * value("run");
        const tap = side ? Math.max(0, Math.sin(phase.tap)) * value("tap") : 0;
        const points = part(key);
        const out = new Float64Array(points.length);
        const hang = between(this.fall * 0.012, -9, 9) + Math.sin(this.time * 1.7 + side * 1.9) * 1.6 * value("breath");
        const drift = between(-(this.drift || 0) * 0.035, -12, 12) + Math.sin(this.time * 1.25 + side * 2.3) * 1.8 * value("breath");
        for (let i = 0; i < points.length; i += 2) {
          const [x, y] = put(points[i], points[i + 1]);
          // The sole more than the ankle.
          const low = between((points[i + 1] + 45) / 45, 0, 1);
          out[i] = x + step * 15 + drift * low;
          out[i + 1] = y - Math.max(0, step) * 9 - tap * 7 + hang * low;
        }
        return out;
      };
      out.footL = feet("footL", 0), out.footLFade = fade(part("footLFade")), out.footR = feet("footR", 1), out.footRFade = fade(part("footRFade"));
      // The tail turns about where it grows, its tip more than its root.
      const tail = part("tail").slice();
      const [rx, ry] = [(tail[0] + tail[76]) / 2, (tail[1] + tail[77]) / 2];
      const wag = value("tailTurn") * rad + wave("wag") * 0.075 + wave("clap", 0.5) * 0.06 + wave("run", 1) * 0.12 - (this.drift || 0) * 0.0009 - this.fall * 0.00016 * Math.sign(bounds(tail).x - rx || 1);
      for (let i = 0; i < tail.length; i += 2) {
        const [x, y] = [tail[i] - rx, tail[i + 1] - ry];
        const by = wag * between(Math.hypot(x, y) / 60, 0, 1.15);
        tail[i] = rx + x * Math.cos(by) - y * Math.sin(by);
        tail[i + 1] = ry + x * Math.sin(by) + y * Math.cos(by);
      }
      out.tail = all(tail), out.tailFade = fade(part("tailFade")), out.tailColor = part("tailColor"), // It only comes to the front once it's on its side of him.
      out.tailFront = shown(part("tailFront")[0]) * between(wide(part("tail")) / (this.tailWide || 1) / 0.25 - 1.6, 0, 1), out.tailEdge = part("tailEdge")[0];
      for (const [arm, side] of [["armL", -1], ["armR", 1]]) {
        const up = arm === "armL" ? "L" : "R";
        const root = part(arm + "Root");
        // Everything his arms do besides: wave, scratch, clap, pump, swing, breathe.
        const does = (side < 0 ? wave("wave") * 0.3 : wave("wave", 1.2) * 0.06) + (side > 0 ? wave("scratch") * 0.13 : 0) + wave("clap") * 0.34 * side + Math.sin(phase.pump + (side > 0 ? 0 : 0.5)) * value("pump") * 0.2 * side + wave("run", side > 0 ? 0 : Math.PI) * 0.55 - wave("breath", 0.7) * 0.022 * side + (talk * 0.1 + value("talk") * 0.07 * Math.sin(this.time * 2.7 + side)) * -side;
        const angle = part(arm + "Angle")[0] + value(arm) * rad + does;
        const reach = value("reach" + up) + (side > 0 ? (wave("scratch", 1.1) * 0.05 + wave("poke") * 0.07) : 0);
        const [ac, as] = [Math.cos(angle), Math.sin(angle)];
        const light = part(arm + "Fade");
        const [lx, ly] = [Math.cos(light[2]) * light[3], Math.sin(light[2]) * light[3]];
        const swing = (points) => {
          const turned = new Float64Array(points.length);
          for (let i = 0; i < points.length; i += 2) {
            const [u, v] = [points[i] * reach, points[i + 1]];
            [turned[i], turned[i + 1]] = put(root[0] + u * ac - v * as, root[1] + u * as + v * ac);
          }
          return turned;
        };
        out[arm] = swing(part(arm + "Shape")), out[arm + "Rim"] = swing(part(arm + "Rim")), out[arm + "Fade"] = swing([light[0] - lx, light[1] - ly, light[0] + lx, light[1] + ly]);
        out[arm + "Front"] = shown(part(arm + "Front")[0]), out[arm + "Edge"] = part(arm + "Edge")[0];
        out[arm + "Root"] = put(root[0], root[1]);
      }
      out.belly = all(part("belly")), out.bellyFade = fade(part("bellyFade")), out.bellyColor = part("bellyColor");
      for (const key of ["shade", "hood", "sole"]) out[key + "Show"] = part(key + "Show")[0], (out[key] = all(part(key)));
      out.shadeColor = part("shadeColor"), out.hoodFade = fade(part("hoodFade"));
      const chest = part("chest");
      const [el, er] = [part("eyeLAt"), part("eyeRAt")];
      out.chest = [...put(chest[0], chest[1]), chest[2], lean + Math.atan2(er[1] - el[1], Math.max(20, er[0] - el[0])) * 0.8];
      for (const key of ["eyeL", "eyeR"]) {
        const [ex, ey] = part(key + "At");
        const points = part(key);
        const show = between(value("lid"), 0.06, 1.2);
        const r = part(key + "R")[0];
        // A blink closes along the slant of the face.
        const [a, b] = [part("eyeLAt"), part("eyeRAt")];
        const by = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const [ec, es] = [Math.cos(by), Math.sin(by)];
        const own = part(key + "Turn")[0];
        const [tc, ts] = [Math.cos(own), Math.sin(own)];
        const squeezed = new Float64Array(points.length);
        for (let i = 0; i < points.length; i += 2) {
          const [px, py] = [points[i] * tc - points[i + 1] * ts, points[i] * ts + points[i + 1] * tc];
          const u = px * ec + py * es,
            v = (-px * es + py * ec) * show;
          squeezed[i] = u * ec - v * es + ex + fx + value("gazeX");
          squeezed[i + 1] = u * es + v * ec + ey + fy + value("gazeY");
        }
        out[key] = all(squeezed);
        out[key + "R"] = Math.max(0.6, r);
        const dot = part(key + "Dot");
        out[key + "Dot"] = [...put(ex + fx + value("gazeX") * 1.5 + dot[0], ey + fy + value("gazeY") * 1.5 + dot[1] * show), dot[2], dot[3] * show, dot[4]];
        out[key + "DotShow"] = part(key + "DotShow")[0];
      }
      out.shadow = part("shadow");
      return out;
    }
  }
  const all = { Rig, drawn, look, at, size, get, bounds, extras, rad };
  if (typeof module === "object") module.exports = all;
  else root.MarvisRig = all;
})(typeof self === "object" ? self : this);
