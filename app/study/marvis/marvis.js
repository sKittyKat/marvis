// The character in the study window: he comes in, teaches, reacts, waits and
// goes. Nothing here knows about lessons. It is told what to do and say.
class Marvis {
  // layer: the clear sheet around the study window, where he floats. sheet: what the
  // study window shows. where: an element he may point at, by name. waits: he
  // has been waiting a while. poked: somebody clicked him. reach: where he can be
  // clicked. carry: they take him along, and the window with him.
  constructor(layer, sheet, { where = () => undefined, waits = () => {}, poked = () => {}, reach = () => {}, carry = () => {} } = {}) {
    Object.assign(this, { layer, sheet, where, waits, reach });
    this.scale = 0.56;
    this.size = { w: 350, h: 320, x: 175, ground: 250 };
    const page = layer.document;
    const canvas = (this.canvas = page.createElement("canvas"));
    canvas.className = "marvis";
    canvas.style.width = this.size.w + "px";
    canvas.style.height = this.size.h + "px";
    page.body.append(canvas);
    this.pen = canvas.getContext("2d");
    this.calm = matchMedia("(prefers-reduced-motion: reduce)");
    this.rig = new MarvisRig.Rig(MarvisActs.looks.peek);
    // Where the study window is on the layer, until he is told.
    this.at = { side: "left", left: 320, top: 200, width: 1060, height: 900, room: [900, 170, 900] };
    this.spot = "under";
    this.place = { x: 0, y: 0, vx: 0, vy: 0 };
    this.behind = this.wanted = true;
    this.things = {};
    this.time = this.touched = 0;
    this.home = "rest";
    this.blinks = 1.5;
    this.idles = 6;
    this.mood = "awake";
    this.pointer = { x: 0, y: 0, at: -9 };
    this.gesture = -1;
    addEventListener("pointermove", (event) => this.noticed({ x: event.clientX + this.at.left, y: event.clientY + this.at.top }));
    addEventListener("pointerdown", (event) => this.noticed({ x: event.clientX + this.at.left, y: event.clientY + this.at.top }, true));
    addEventListener("keydown", () => this.noticed());
    document.addEventListener("visibilitychange", () => this.run());
    // Clicks go through the sheet, but not through him.
    let from;
    canvas.addEventListener("pointerdown", ({ button, screenX, screenY, pointerId }) => {
      if (button) return;
      canvas.setPointerCapture(pointerId);
      from = [screenX, screenY];
      this.told = undefined;
      this.pressed = true;
      this.noticed();
    });
    canvas.addEventListener("pointermove", ({ screenX, screenY }) => {
      if (!from) return;
      if (!this.carried && Math.hypot(screenX - from[0], screenY - from[1]) < 6) return;
      if (!this.carried) (this.carried = true), carry("start", from), this.now?.one.must || this.react("carried");
      carry("move");
    });
    const drop = ({ type }) => {
      if (this.carried) carry("end"), this.now?.name === "carried" && this.act(this.back?.name ?? this.home, this.back);
      // While he speaks he only makes a face, and goes on.
      else if (from && type === "pointerup" && this.time - (this.poked_ ?? -9) > 1.6) (this.poked_ = this.time), poked() && !this.now?.one.must && this.react(["surprised", "wink", "bounce"][Math.floor(Math.random() * 3)]);
      this.carried = this.pressed = this.told = from = undefined;
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, drop);
  }
  // The window was put somewhere, or moved. He comes after it.
  moved({ moved: [dx, dy] = [0, 0], ...at }) {
    this.at = at;
    const { place } = this;
    if (!this.put) {
      this.put = true;
      this.side = at.side;
      Object.assign(place, this.spots()[this.spot]);
    } else {
      // He goes with the window, and feels the wind.
      this.wind = Math.max(-900, Math.min(900, (this.wind || 0) + dx * 9));
      if (dy) this.rig.push("squash", Math.max(-0.5, Math.min(0.5, dy * -0.02)));
    }
    this.run();
  }
  get left() {
    return this.side === "left";
  }
  // The places he can be at, in pixels of the layer. What counts is the point
  // below his feet.
  spots() {
    const { at, scale: k } = this;
    const { offsetWidth: w, offsetHeight: h } = this.sheet;
    const beside = (by) => (this.left ? at.left + by : at.left + w - by);
    // His head and the bubble above it stay on the screen.
    const highest = Math.max(0, at.top - at.room[1]) + (this.bubble?.high || 46) + 262 * k;
    const focus = this.focus?.() ?? at.top + 130;
    const home = Math.max(highest, Math.min(at.top + h - 8, focus + 120 * k));
    return {
      // Further off when he points, so that his hand ends before the word.
      home: { x: beside(this.aims ? -110 : -94), y: home },
      // Behind the upper edge: out of sight, looking over it, and above it.
      under: { x: beside(86), y: at.top + 285 * k },
      edge: { x: beside(86), y: at.top + 125 * k },
      over: { x: beside(10), y: at.top - 8 },
      // Behind the side.
      beneath: { x: beside(120), y: home },
      corner: { x: beside(-6), y: home },
      outside: { x: this.place.x < at.left + w / 2 ? at.left - 106 * k : at.left + w + 106 * k, y: home },
    };
  }
  // ---- What he is told
  act(name, { aim } = {}) {
    if (!this.put) return void (this.next = { name, aim });
    // Over the edge if there is room above the window, and round its side if not.
    if ((name === "enter" || name === "leave") && this.at.room[1] < 158) name += "Side";
    const one = MarvisActs.acts[name];
    if (!one) return;
    // Until he is all there, he finishes coming in.
    if (this.now?.one.must && this.time - this.now.at < this.now.one.for) return void (this.next = { name, aim });
    this.next = this.back = undefined;
    this.now = { name, one, aim, at: this.time, beat: -1 };
    this.idles = 6 + Math.random() * 5;
    this.run();
  }
  // Something in between, and then back to what he was doing.
  react(name) {
    const back = this.back || (this.now && !this.now.one.idle ? { name: this.now.name, aim: this.now.aim } : undefined);
    this.act(name);
    this.back = back;
  }
  // What he does when there is nothing else: wait, watch them write, listen.
  rest(name = "rest") {
    const before = this.home;
    this.home = name;
    if (this.resting && before !== name) this.act(name);
  }
  get resting() {
    return !this.now || this.now.name === this.home || this.now.one.idle;
  }
  // He speaks for so long, and this loud from one moment to the next.
  speak(ms, level) {
    this.voice = { from: this.time, to: this.time + ms / 1000, level };
    this.say();
    this.run();
  }
  quiet() {
    if (this.voice) this.voice.to = Math.min(this.voice.to, this.time);
  }
  // His hands go along with what he says.
  say() {
    const { gestures } = MarvisActs;
    const plain = ["talk", "tell", "rest", "attend", "nods", "happy"].includes(this.now?.name);
    if (!plain) return void this.rig.push("faceY", 46);
    this.gesture = (this.gesture + 1 + Math.floor(Math.random() * (gestures.length - 1))) % gestures.length;
    this.hands = { ...gestures[this.gesture], until: this.time + 0.62 };
  }
  // He saw them move, so he looks, or wakes up.
  noticed(point, press) {
    if (point) {
      const far = Math.hypot(point.x - this.pointer.x, point.y - this.pointer.y);
      if (!press && far < 2) return;
      Object.assign(this.pointer, { ...point, at: this.time });
    }
    this.touched = this.time;
    if (this.mood === "asleep" || this.mood === "drowsy") {
      const slept = this.mood === "asleep";
      this.mood = "awake";
      this.act(slept ? "wake" : "surprised");
      if (slept) this.waits("woke");
    }
    this.mood = "awake";
    this.run();
  }
  // Something happened in the lesson, which counts as company.
  busy() {
    this.touched = this.time;
    this.mood = "awake";
    this.asked = false;
  }
  // He saw a stroke that was right.
  sees() {
    this.rig.push("faceY", 52);
    this.busy();
  }
  // Something to do without words.
  does({ act, aim, home }) {
    if (home) this.rest(home);
    if (act) this.act(act, { aim });
  }
  // ---- Moving
  run() {
    if (this.going) this.wake?.();
    if (this.going || document.hidden) return;
    // One clock, however often he is told something.
    this.going = true;
    let last;
    const step = (time) => {
      if (document.hidden) return void (this.going = false);
      const passed = last === undefined ? 1 / 60 : (time - last) / 1000;
      // About 55 pictures a second are smooth on any screen.
      if (passed < 0.0145) return void requestAnimationFrame(step);
      last = time;
      this.tick(Math.min(0.1, passed));
      if (this.put && this.now) this.draw();
      // While he only breathes, 24 are plenty, and asleep 12. In between nothing runs.
      if (this.lazy) this.pause = setTimeout(() => ((this.pause = undefined), requestAnimationFrame(step)), this.mood === "asleep" ? 76 : 34);
      else requestAnimationFrame(step);
    };
    this.wake = () => this.pause && (clearTimeout(this.pause), (this.pause = undefined), requestAnimationFrame(step));
    requestAnimationFrame(step);
  }
  tick(dt) {
    this.time += dt;
    const { rig, time } = this;
    if (!this.put) return;
    if (!this.now) this.act(this.next?.name || this.home, this.next);
    // To the other side: in behind the window, and out again over there.
    if (this.side !== this.at.side && this.now.name !== "across" && !this.now.one.stays) this.act("across");
    const { now } = this;
    const speaking = this.voice && time < this.voice.to;
    this.beats(now);
    const passed = time - now.at;
    if (this.next && passed > now.one.for) this.act(this.next.name, this.next);
    else if (this.back && !now.one.stays && passed > (now.one.for || 0)) this.act(this.back.name, this.back);
    else if (passed > (now.one.for || 0) && !speaking && !now.one.stays && now.name !== this.home) this.act(this.home);
    // His voice moves him.
    rig.level = speaking ? this.voice.level[Math.floor(((time - this.voice.from) / (this.voice.to - this.voice.from)) * this.voice.level.length)] || 0 : rig.level * 0.8;
    if (this.calm.matches) rig.level = 0;
    rig.more.talk.goal = speaking ? 1 : 0;
    this.look(now);
    this.blink(dt);
    this.wait(speaking, dt);
    for (const one of Object.values(this.things)) {
      const [w, z] = one.goal ? [15, 0.56] : [19, 1];
      one.speed += (w * w * (one.goal - one.now) - 2 * z * w * one.speed) * dt;
      one.now = Math.max(0, one.now + one.speed * dt);
      one.time += dt;
    }
    this.float(dt);
    this.wind = (this.wind || 0) * Math.exp(-dt * 7);
    rig.drift = ((this.place.vx + this.wind) / this.scale) * (this.left ? 1 : -1);
    rig.step(dt);
    this.lazy = !speaking && !rig.moving && Math.abs(this.place.vx) + Math.abs(this.place.vy) < 6 && time - this.pointer.at > 0.4 && !Object.values(this.things).some((one) => one.goal || one.now > 0.02);
  }
  // He glides to where he wants to be, a little past it and back.
  float(dt) {
    const { place } = this;
    const { at, sheet, scale: k } = this;
    // In and out he goes round the edge, never through the window.
    const through = this.behind !== this.wanted;
    if (this.behind) this.round = ["beneath", "corner"].includes(this.spot) ? "outside" : this.spot === "home" ? this.round : "over";
    const spot = !through ? this.spot : this.wanted ? (["beneath", "corner"].includes(this.spot) ? "outside" : "over") : this.round || "over";
    const to = this.spots()[spot];
    const quick = { under: 9, edge: 10, over: 11.5, outside: 11.5, beneath: 8, corner: 9, home: this.now.one.must ? 7 : 4.6 }[spot];
    const calm = spot === "home" ? 0.78 : 0.9;
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      place.vx += (quick * quick * (to.x - place.x) - 2 * calm * quick * place.vx) * step;
      place.vy += (quick * quick * (to.y - place.y) - 2 * calm * quick * place.vy) * step;
      place.x += place.vx * step;
      place.y += place.vy * step;
    }
    // Up and down, as on slow water.
    this.bob = this.calm.matches || this.behind ? 0 : Math.sin(this.time * 1.55) * 4.5 + Math.sin(this.time * 0.83) * 2;
    // Where he can be clicked.
    const him = this.behind ? [0, 0] : [Math.round(place.x), Math.round(place.y - 128 * k)];
    if (him.some((v, i) => Math.abs(v - (this.told?.[i] ?? -99)) > 4)) (this.told = him), this.reach(this.behind ? undefined : [...him, ...(this.pressed ? [500, 500] : [88 * k, 122 * k])]);
    // Out of sight he turns round.
    if (this.behind && this.side !== at.side && place.x - 100 * k > at.left && place.x + 100 * k < at.left + sheet.offsetWidth) this.side = at.side;
    this.grasp = (this.grasp || 0) + ((this.spot === "edge" ? 13 : 0) - (this.grasp || 0)) * Math.min(1, dt * 14);
    if (!through) return;
    const clear = place.y < at.top + 3 || (this.left ? place.x + 96 * k < at.left : place.x - 96 * k > at.left + sheet.offsetWidth);
    if (clear) this.behind = this.wanted;
  }
  beats(now) {
    const { beats, every } = now.one;
    const passed = every ? (this.time - now.at) % every : this.time - now.at;
    if (every && passed < now.passed) now.beat = -1;
    now.passed = passed;
    while (now.beat + 1 < beats.length && beats[now.beat + 1][0] <= passed) this.beat(now, beats[++now.beat]);
  }
  beat(now, [, look, { set = {}, with: things = [], jump, push, pace = 1, aim, spot = "home", behind = false } = {}]) {
    const { rig } = this;
    const still = this.calm.matches;
    rig.to(MarvisActs.looks[look], still ? 2.4 : pace);
    this.set = still ? { ...Object.fromEntries(["lean", "gazeX", "gazeY", "faceX", "faceY"].filter((name) => set[name]).map((name) => [name, set[name]])), breath: 0, wag: 0 } : set;
    rig.set(this.set);
    this.shown = look;
    this.aims = aim && now.aim;
    this.spot = spot;
    this.wanted = behind;
    if (jump && !still) rig.jump(jump);
    if (push && !still) for (const [name, speed] of Object.entries(push)) rig.push(name, speed);
    for (const name of things) {
      const one = (this.things[name] ??= { now: 0, speed: 0, time: 0 });
      if (!one.goal && one.now < 0.05) one.time = 0;
      one.goal = 1;
    }
    for (const [name, one] of Object.entries(this.things)) if (!things.includes(name)) one.goal = 0;
  }
  // From the layer to his own measure. On the right side he is mirrored.
  own(x, y) {
    return [((x - this.place.x) / this.scale) * (this.left ? 1 : -1), (y - this.place.y) / this.scale];
  }
  look(now) {
    const { rig, set = {} } = this;
    const more = { ...set };
    const near = (v, most) => Math.max(-most, Math.min(most, v));
    const target = this.aims && this.where(this.aims);
    let eyes;
    if (target) {
      const box = target.getBoundingClientRect();
      // To its nearer edge and no further, so that the hand doesn't cover it.
      const [x, y] = this.own((this.left ? box.left - 7 : Math.min(box.right, box.left + 150) + 7) + this.at.left, box.top + Math.min(box.height * 0.5, 90) + this.at.top);
      const [sx, sy] = this.last?.armRRoot || [60, -110];
      const lean = rig.more.lean.now * MarvisRig.rad;
      const angle = Math.atan2(y - sy, Math.max(12, x - sx)) - lean;
      rig.goal[MarvisRig.at.armRAngle[0]] = Math.max(-0.9, Math.min(1.45, angle));
      this.long ??= MarvisRig.bounds(MarvisRig.get(MarvisActs.looks.point, "armRShape")).x1;
      more.reachR = Math.max(0.74, Math.min(1.34, Math.hypot(x - sx, y - sy) / this.long - 0.05));
      eyes = [x, y];
    } else if (set.gazeX === undefined && this.time - this.pointer.at < 2.6) eyes = this.own(this.pointer.x, this.pointer.y);
    if (eyes && set.gazeX === undefined) {
      more.gazeX = near((eyes[0] - 10) / 34, 7);
      more.gazeY = near((eyes[1] + 145) / 30, 6);
      more.faceX = (set.faceX || 0) + near(eyes[0] / 60, 4);
    }
    if (this.hands && this.time < this.hands.until && !this.calm.matches) for (const [name, by] of Object.entries(this.hands)) if (name !== "until") more[name] = (name.startsWith("reach") ? by : (more[name] || 0) + by);
    rig.set(more);
    rig.more.lid.goal = this.shuts > 0 ? 0.04 : 1;
  }
  blink(dt) {
    this.shuts = Math.max(0, (this.shuts || 0) - dt);
    this.blinks -= dt;
    if (this.blinks > 0) return;
    if (!MarvisActs.shut.has(this.shown)) this.shuts = 0.085;
    // Now and then twice in a row.
    this.blinks = Math.random() < 0.16 ? 0.26 : 2 + Math.random() * 3.6;
  }
  // Nobody does anything: he looks round, scratches his head, and nods off.
  wait(speaking, dt) {
    if (speaking || this.held) return void (this.touched = Math.max(this.touched, this.time - 3));
    const alone = this.time - this.touched;
    if (alone > 150 && this.mood !== "asleep") return (this.mood = "asleep"), this.bubble?.clear(), this.act("sleep");
    if (alone > 95 && this.mood === "awake") return (this.mood = "drowsy"), this.bubble?.clear(), this.act("drowsy"), this.waits("drowsy");
    if (this.mood !== "awake" || !this.resting) return;
    if (alone > 26 && !this.asked) return (this.asked = true), this.act("wonder"), this.waits("long");
    this.idles -= dt;
    if (this.idles > 0 || this.now.one.idle || this.calm.matches) return;
    // While they write or listen he stays with them, and only his tail is bored.
    const all = this.home === "rest" || this.home === "attend" ? ["glance", "lookRound", "flick", "shift", "hum", "step", "bounce", "stretch", "flick", "glance"] : ["flick"];
    const next = all[Math.floor(Math.random() * all.length)];
    if (this.home === "watch" || this.home === "hear") this.rig.push("tailTurn", 380), (this.idles = 5 + Math.random() * 5);
    else this.act(next);
  }
  draw() {
    const { pen, size } = this;
    const k = Math.max(1, this.layer.devicePixelRatio || 1);
    if (this.canvas.width !== Math.round(size.w * k)) (this.canvas.width = Math.round(size.w * k)), (this.canvas.height = Math.round(size.h * k));
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, this.canvas.width, this.canvas.height);
    pen.setTransform(k * this.scale * (this.left ? 1 : -1), 0, 0, k * this.scale, size.x * k, size.ground * k);
    this.last = this.rig.frame();
    const { place, at, sheet, scale } = this;
    const y = place.y + this.bob;
    this.last.below = -this.bob / scale + 6;
    this.last.shadowShow = this.behind || this.spot !== "home" ? 0 : Math.max(0, 1 - Math.abs(place.vy) / 260);
    // What the study window hides of him.
    const behind = (front) => {
      const by = front * this.grasp;
      const [l, t] = [(at.left + by - place.x) / scale, (at.top + by - y) / scale];
      const [w, h, round] = [(sheet.offsetWidth - by * 2) / scale, (sheet.offsetHeight - by * 2) / scale, 22 / scale];
      pen.beginPath();
      pen.rect(-2000, -2000, 4000, 4000);
      pen.roundRect(this.left ? l : -l - w, t, w, h, round);
      pen.clip("evenodd");
    };
    MarvisDraw.draw(pen, this.last, this.things, { behind: this.behind ? behind : undefined });
    this.canvas.style.transform = `translate(${(place.x - size.x).toFixed(2)}px, ${(y - size.ground).toFixed(2)}px)`;
    this.bubble?.follow(place.x, y - (256 + Math.max(0, this.rig.high)) * scale, this);
  }
}

// His words, in a bubble above his head. They come as he says them.
class Bubble {
  constructor(marvis, { ruby = (text) => [text], over = () => {}, points = () => {} } = {}) {
    Object.assign(this, { marvis, ruby, over, points, timers: [] });
    const page = marvis.layer.document;
    const node = (this.node = page.createElement("div"));
    node.className = "bubble";
    node.setAttribute("role", "status");
    page.body.append(node);
    marvis.bubble = this;
    this.high = 46;
  }
  // Above his head, as far as the window and the screen let it. Its tip stays on him.
  follow(x, y, { at, left, sheet, wanted }) {
    // As much as the screen and the sheet have beside the window.
    const free = Math.min(left ? at.left : at.width - at.left - sheet.offsetWidth, at.room[left ? 0 : 2]);
    const room = Math.max(150, Math.min(262, free - 18));
    if (room !== this.room) this.node.style.maxWidth = (this.room = room) + "px";
    // It goes when he goes.
    if (wanted !== this.gone) this.node.style.opacity = (this.gone = wanted) ? 0 : 1;
    const wide = this.node.offsetWidth;
    if (!wide) return;
    const [from, to] = left ? [at.left - free + 6, at.left - 10 - wide] : [at.left + sheet.offsetWidth + 10, at.left + sheet.offsetWidth + free - 6 - wide];
    const near = Math.max(from, Math.min(to, x - wide / 2));
    this.node.style.transform = `translate(${near.toFixed(1)}px, ${Math.max(y - 14, Math.max(0, at.top - at.room[1]) + this.node.offsetHeight + 4).toFixed(1)}px) translateY(-100%)`;
    this.node.style.setProperty("--tip", `${Math.max(20, Math.min(wide - 20, x - near)).toFixed(1)}px`);
    this.high += (this.node.offsetHeight + 24 - this.high) * 0.12;
  }
  // parts: [{ text, own, act, aim }]. spoken: whether his voice will come along.
  tell({ id, parts, spoken, lang, leftward, home }) {
    this.stop();
    this.id = id;
    this.parts = parts;
    this.spoken = spoken;
    this.talking = true;
    if (home) this.marvis.rest(home);
    const line = this.marvis.layer.document.createElement("p");
    this.words = parts.map(({ text, own }) => {
      const pieces = own ? [text] : text.split(/(?<=\s)/);
      return pieces.map((piece) => {
        const word = this.marvis.layer.document.createElement("span");
        word.className = own ? "own" : "";
        if (own) (word.lang = lang), (word.dir = leftward ? "rtl" : "auto");
        word.append(...(own ? this.ruby(piece) : [piece]));
        line.append(word);
        return word;
      });
    });
    // The bubble before stays until he begins to speak.
    this.line = parts.some(({ text }) => text) ? line : undefined;
    this.done = -1;
    const first = parts[0];
    this.does(first);
    // The voice needs a moment. If it doesn't come, the words do without it.
    this.timers.push(setTimeout(() => this.id === id && this.done < 0 && this.alone(), spoken ? 1500 + (first?.pause || 0) : 60));
  }
  does({ act, aim } = {}) {
    if (!act) return;
    this.marvis.act(act, { aim });
    if (aim) this.points(aim);
  }
  // What he said belongs to what is no longer there.
  clear() {
    const old = this.node.firstChild;
    if (!old || this.marvis.calm.matches) return void this.node.replaceChildren();
    old.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(0.94)" }], { duration: 170, fill: "forwards", easing: "ease-in" }).onfinish = () => old.remove();
  }
  // His voice begins with a part, which takes so long.
  voice({ id, part, wait = 0, ms, level }) {
    if (id !== this.id) return;
    this.timers.push(setTimeout(() => id === this.id && this.part(part, ms, level), wait));
  }
  part(i, ms, level) {
    if (i <= this.done) return;
    // What nobody said aloud, such as a word without a voice, is shown by now.
    for (let k = this.done + 1; k < i; k++) this.show(k, 0);
    this.done = i;
    if (i > 0) this.does(this.parts[i]);
    if (level) this.marvis.speak(ms, level);
    this.show(i, ms);
  }
  show(i, ms) {
    const words = this.words[i] || [];
    if (words.length && this.line) this.node.replaceChildren(this.line), (this.line = undefined);
    const long = words.reduce((sum, word) => sum + word.textContent.length, 0) || 1;
    let gone = 0;
    for (const word of words) {
      const at = (gone / long) * ms * 0.94;
      gone += word.textContent.length;
      if (at < 20) word.classList.add("said");
      else this.timers.push(setTimeout(() => word.classList.add("said"), at));
    }
  }
  // Without a voice: as quickly as one reads.
  alone() {
    const { id } = this;
    let at = 0;
    this.parts.forEach(({ text, pause }, i) => {
      if (i <= this.done) return;
      const ms = 130 + text.length * 27;
      if (pause) return void (at += pause);
      this.timers.push(setTimeout(() => id === this.id && this.part(i, ms, Array.from({ length: Math.ceil(ms / 60) }, (_, k) => 0.25 + 0.3 * Math.abs(Math.sin(k * 1.3)))), at));
      at += ms + 90;
    });
    this.timers.push(setTimeout(() => this.finished({ id }), at + 260));
  }
  finished({ id }) {
    if (id !== this.id || !this.talking) return;
    for (let i = this.done + 1; i < this.words.length; i++) this.show(i, 0);
    this.talking = false;
    this.marvis.quiet();
    this.over(id);
  }
  stop() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    if (this.talking) this.marvis.quiet();
    this.talking = false;
  }
}
