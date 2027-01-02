// Draws the character from his points. Only this knows about colours and paths.
(function (root) {
  const { poses, props, chest } = typeof module === "object" ? require("./poses") : root.MarvisPoses;
  const rgb = (c, i = 0) => `rgb(${Math.round(c[i])},${Math.round(c[i + 1])},${Math.round(c[i + 2])})`;
  // A closed line through the points, without corners.
  function outline(pen, points) {
    const n = points.length;
    pen.beginPath();
    pen.moveTo((points[n - 2] + points[0]) / 2, (points[n - 1] + points[1]) / 2);
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n;
      pen.quadraticCurveTo(points[i], points[i + 1], (points[i] + points[j]) / 2, (points[i + 1] + points[j + 1]) / 2);
    }
    pen.closePath();
  }
  function fade(pen, line, colors) {
    const out = pen.createLinearGradient(line[0], line[1], line[2], line[3]);
    out.addColorStop(0, rgb(colors)), out.addColorStop(0.48, rgb(colors, 3)), out.addColorStop(1, rgb(colors, 6));
    return out;
  }
  const arm = [53, 102, 248, 41, 87, 236, 28, 70, 224];
  const foot = [21, 56, 194, 28, 68, 210, 36, 80, 228];
  const night = [27, 34, 70, 19, 25, 57, 11, 16, 43];
  const hood = [79, 132, 253, 67, 120, 252, 55, 108, 251];
  const ready = new Map();
  const shape = (d) => ready.get(d) || (ready.set(d, new Path2D(d)), ready.get(d));
  // One piece of something he holds, as it was drawn.
  function piece(pen, one) {
    const path = one.d ? shape(one.d) : new Path2D();
    if (one.oval) path.ellipse(one.oval[0], one.oval[1], one.oval[2], one.oval[3], one.oval[4], 0, 2 * Math.PI);
    const before = pen.globalAlpha;
    pen.globalAlpha = before * (one.alpha ?? 1);
    if (one.fill) {
      if (typeof one.fill === "string") pen.fillStyle = one.fill;
      else {
        const f = one.fill;
        const made = f.round ? pen.createRadialGradient(f.round[0], f.round[1], 0, f.round[0], f.round[1], f.round[2]) : pen.createLinearGradient(...f.from, ...f.to);
        for (const [o, color, alpha] of f.stops) made.addColorStop(o, alpha < 1 ? color + Math.round(alpha * 255).toString(16).padStart(2, "0") : color);
        pen.fillStyle = made;
      }
      pen.fill(path);
    }
    if (one.stroke) {
      pen.strokeStyle = one.stroke;
      pen.lineWidth = one.width;
      pen.lineCap = pen.lineJoin = "round";
      pen.stroke(path);
    }
    pen.globalAlpha = before;
  }
  // Where a piece has its middle, in the numbers of its own file.
  const middles = new Map();
  function middle(one) {
    if (one.oval) return one.oval;
    if (!middles.has(one.d)) {
      // Only the points that are given outright are needed for that.
      const [x, y] = /M\s*(-?[\d.]+)[ ,]*(-?[\d.]+)/.exec(one.d).slice(1).map(Number);
      middles.set(one.d, [x, y]);
    }
    return middles.get(one.d);
  }
  function eye(pen, points, r) {
    pen.beginPath();
    pen.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) pen.lineTo(points[i], points[i + 1]);
    pen.closePath();
    pen.lineWidth = r * 2;
    pen.lineJoin = pen.lineCap = "round";
    pen.fillStyle = pen.strokeStyle = "#fff";
    pen.fill();
    pen.stroke();
  }
  // things: what is there besides him, each as { how much, time }. behind: cuts
  // away what the window hides of him.
  function draw(pen, one, things = {}, { behind } = {}) {
    const { place } = one;
    const held = (pose, key, how, { free, each } = {}) => {
      const thing = things[key === "marks" ? pose + "Marks" : key];
      if (!thing || thing.now < 0.01) return;
      pen.save();
      // With him, or beside him without his leaning and breathing.
      if (!free) pen.transform(place.c * place.sx, place.s * place.sx, -place.s * place.sy, place.c * place.sy, place.ox, place.oy);
      const { size, at } = poses[pose];
      pen.scale(size, size);
      pen.translate(-at[0], -at[1]);
      pen.globalAlpha = Math.min(1, Math.max(0, thing.now * (how?.alpha ?? 1.6)));
      how?.all?.(pen, thing);
      props[pose][key].forEach((part, i) => {
        if (!each) return piece(pen, part);
        pen.save();
        if (each(pen, part, i, thing) !== false) piece(pen, part);
        pen.restore();
      });
      pen.restore();
    };
    const about = (x, y, by, turned = 0) => {
      pen.translate(x, y);
      pen.rotate(turned);
      pen.scale(by, by);
      pen.translate(-x, -y);
    };
    // His shadow on the air below him: smaller and fainter the higher he is.
    const up = Math.min(1, Math.max(0, one.high / 190));
    if (!behind) {
      pen.save();
      pen.globalAlpha = 0.17 * (1 - up * 0.6) * (one.shadowShow ?? 1);
      pen.fillStyle = "rgb(60,105,245)";
      pen.beginPath();
      pen.ellipse(place.ox, one.below || 0, one.shadow[0] * (1 - up * 0.3), Math.max(1, one.shadow[1]) * (1 - up * 0.2), 0, 0, 2 * Math.PI);
      pen.fill();
      pen.restore();
    }
    pen.save();
    behind?.(0);
    const phones = { all: (p, t) => p.translate(0, -(1 - t.now) * 70), alpha: 1.3 };
    held("phones", "phonesBack", phones);
    // When he turns, his tail is seen from its edge for a moment. Then it's too
    // thin to be drawn.
    let wide = 0;
    for (let i = 0, t = one.tail; i < t.length; i += 2) wide += (t[i] * t[(i + 3) % t.length] - t[(i + 2) % t.length] * t[i + 1]) / 2;
    const thick = Math.min(1, Math.max(0, (Math.abs(wide) - 90) / 260));
    const tail = () => {
      pen.globalAlpha *= thick;
      outline(pen, one.tail);
      pen.fillStyle = fade(pen, one.tailFade, one.tailColor);
      pen.fill();
      pen.globalAlpha = 1;
    };
    if (one.tailFront < 0.99) tail();
    for (const key of ["footL", "footR"]) {
      outline(pen, one[key]);
      pen.fillStyle = fade(pen, one[key + "Fade"], foot);
      pen.fill();
    }
    if (one.soleShow > 0.01) {
      pen.save();
      outline(pen, one.footR);
      pen.clip();
      pen.globalAlpha = Math.min(1, one.soleShow);
      outline(pen, one.sole);
      pen.fillStyle = "#1B40D2";
      pen.fill();
      pen.restore();
    }
    outline(pen, one.trunk);
    pen.fillStyle = fade(pen, one.trunkFade, hood);
    pen.fill();
    const limb = (key, alpha) => {
      if (alpha < 0.01) return;
      pen.globalAlpha = Math.min(1, alpha);
      if (one[key + "Edge"] > 0.01) {
        pen.globalAlpha = Math.min(1, alpha) * Math.min(1, one[key + "Edge"]);
        outline(pen, one[key + "Rim"]);
        pen.fillStyle = "#1637CC";
        pen.fill();
        pen.globalAlpha = Math.min(1, alpha);
      }
      outline(pen, one[key]);
      pen.fillStyle = fade(pen, one[key + "Fade"], arm);
      pen.fill();
      pen.globalAlpha = 1;
    };
    for (const key of ["armL", "armR"]) if (one[key + "Front"] < 0.99) limb(key, 1);
    outline(pen, one.body);
    pen.fillStyle = fade(pen, one.bodyFade, one.bodyColor);
    pen.fill();
    pen.save();
    pen.clip();
    if (one.shadeShow > 0.01) {
      pen.globalAlpha = Math.min(1, one.shadeShow);
      outline(pen, one.shade);
      pen.fillStyle = rgb(one.shadeColor);
      pen.fill();
      pen.globalAlpha = 1;
    }
    const wave = one.belly;
    pen.beginPath();
    pen.moveTo(wave[0], wave[1]);
    for (let i = 2; i < wave.length - 2; i += 2) pen.quadraticCurveTo(wave[i], wave[i + 1], (wave[i] + wave[i + 2]) / 2, (wave[i + 1] + wave[i + 3]) / 2);
    pen.lineTo(wave.at(-2), wave.at(-1));
    pen.lineTo(wave.at(-2) + 60, 300), pen.lineTo(wave[0], 300);
    pen.closePath();
    pen.fillStyle = fade(pen, one.bellyFade, one.bellyColor);
    pen.fill();
    if (one.hoodShow > 0.01) {
      pen.globalAlpha = Math.min(1, one.hoodShow);
      outline(pen, one.hood);
      pen.fillStyle = fade(pen, one.hoodFade, hood);
      pen.fill();
      pen.globalAlpha = 1;
    }
    if (one.chest[2] > 0.5) {
      pen.save();
      pen.translate(one.chest[0], one.chest[1]);
      pen.rotate(one.chest[3]);
      pen.scale(one.chest[2] / chest.wide, one.chest[2] / chest.wide);
      pen.translate(-chest.at[0], -chest.at[1]);
      pen.fillStyle = "#D9E4FE";
      pen.fill(shape(chest.d));
      pen.restore();
    }
    outline(pen, one.rim);
    pen.fillStyle = "#6B9BFE";
    pen.fill();
    outline(pen, one.visor);
    pen.fillStyle = fade(pen, one.visorFade, night);
    pen.fill();
    pen.clip();
    for (const key of ["eyeL", "eyeR"]) {
      eye(pen, one[key], one[key + "R"]);
      if (one[key + "DotShow"] < 0.01) continue;
      const [x, y, rx, ry, turned] = one[key + "Dot"];
      pen.globalAlpha = Math.min(1, one[key + "DotShow"]);
      pen.fillStyle = "#28305E";
      pen.beginPath();
      pen.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), turned, 0, 2 * Math.PI);
      pen.fill();
      pen.globalAlpha = 1;
    }
    pen.restore();
    if (one.tailFront > 0.01) {
      pen.globalAlpha = Math.min(1, one.tailFront);
      if (one.tailEdge > 0.01 && thick > 0.9) {
        outline(pen, one.tail);
        pen.strokeStyle = `rgba(22,55,204,${Math.min(1, one.tailEdge)})`;
        pen.lineWidth = 3.4;
        pen.stroke();
      }
      tail();
      pen.globalAlpha = 1;
    }
    held("phones", "phonesFront", phones);
    // He holds the star against himself: one arm behind it, one around it.
    const holds = things.star?.now > 0.01;
    if (holds) limb("armL", one.armLFront);
    const grow = (x, y) => ({ all: (p, t) => about(x, y, 0.35 + 0.65 * t.now), alpha: 1.4 });
    held("tablet", "tablet", grow(215, 255));
    held("hug", "star", { all: (p, t) => about(151, 207, Math.max(0.01, t.now), (1 - t.now) * -0.9 + Math.sin(t.time * 1.9) * 0.05), alpha: 2.5 }, { each: (p, part, i, t) => i || about(151, 207, 1 + Math.sin(t.time * 3) * 0.08) });
    pen.restore();
    // His hands may hold on to the edge.
    pen.save();
    behind?.(1);
    for (const key of ["armL", "armR"]) if (!(holds && key === "armL")) limb(key, one[key + "Front"]);
    held("tablet", "hand", grow(215, 255));
    // ---- What flies around him
    const pop = { alpha: 2 };
    const marks = (pose, x, y) =>
      held(pose, "marks", pop, { free: true, each: (p, part, i, t) => about(x, y, Math.max(0.01, t.now) * (1 + 0.06 * Math.sin(t.time * 7 + i * 1.4)), 0) });
    marks("hero", 150, 140), marks("cheer", 118, 128), marks("tablet", 225, 108), marks("hug", 112, 142);
    pen.save();
    // Peeking, he is that much lower than in front.
    pen.translate(0, -125);
    marks("peek", 285, 104);
    pen.restore();
    held("phones", "marks", pop, { each: (p, part, i, t) => about(86, 130, 0.8 + 0.2 * t.now + 0.08 * Math.sin(t.time * 7)) });
    held("think", "question", pop, { free: true, each: (p, part, i, t) => about(263, 113, Math.max(0.01, t.now), Math.sin(t.time * 2.1) * 0.13 * (i ? 0 : 1)) });
    held("annoyed", "swirl", pop, { free: true, each: (p, part, i, t) => (about(247, 84, Math.max(0.01, t.now), Math.sin(t.time * 3.1 + i * 0.5) * 0.11), p.translate(Math.sin(t.time * 5 + i) * 1.2, 0)) });
    held("phones", "notes", pop, {
      free: true,
      each: (p, part, i, t) => {
        const second = i > 2;
        const beat = t.time * 3.4 + (second ? 1.6 : 0);
        p.translate(Math.sin(beat * 0.5) * 3 - 20, -Math.abs(Math.sin(beat)) * 5 + (1 - t.now) * 14);
        about(second ? 303 : 266, second ? 124 : 94, Math.max(0.01, t.now), Math.sin(beat) * 0.09);
      },
    });
    held("sleep", "z", { alpha: 1 }, {
      free: true,
      each: (p, part, i, t) => {
        const way = (t.time * 0.33 + (2 - i) * 0.33) % 1;
        const [x, y] = middle(part);
        p.globalAlpha *= Math.sin(way * Math.PI) ** 0.7;
        p.translate(Math.sin(way * 7 + i) * 4 - 4, 12 - way * 26);
        about(x + 7, y + 7, 0.75 + way * 0.35);
      },
    });
    held("run", "speed", { alpha: 1 }, { free: true, each: (p, part, i, t) => { const way = (t.time * 2.6 + i * 0.45) % 1; p.globalAlpha *= Math.sin(way * Math.PI); p.translate(24 - way * 46, 0); } });
    held("party", "confetti", { alpha: 3 }, {
      free: true,
      each: (p, part, i, t) => {
        // Thrown from his middle, slowed by the air, and then falling.
        const [x, y] = middle(part);
        const time = t.time - (i % 3) * 0.05;
        if (time < 0) return false;
        const out = 1 - Math.exp(-time * 5.5);
        const fall = Math.max(0, time - 0.28);
        p.globalAlpha *= Math.min(1, Math.max(0, 2.1 - time));
        p.translate((190 - x) * (1 - out) + Math.sin(time * 4 + i) * 5 * Math.min(1, fall * 2), (170 - y) * (1 - out) + 30 * fall + 34 * fall * fall);
        about(x, y, 1, time * (i % 2 ? 4.5 : -3.8));
      },
    });
    pen.restore();
  }
  const all = { draw, outline };
  if (typeof module === "object") module.exports = all;
  else root.MarvisDraw = all;
})(typeof self === "object" ? self : this);
