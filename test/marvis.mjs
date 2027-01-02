// Every look of the character into every other one, also when he is interrupted
// halfway: nothing may jump, tear off or collapse.   node test/marvis.mjs [part of parts]
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Rig } = require("../app/study/marvis/rig.js");
const { looks, acts } = require("../app/study/marvis/acts.js");

const names = Object.keys(looks);
const [part, parts] = (process.argv[2] || "1/1").split("/").map(Number);
const area = (p) => {
  let sum = 0;
  for (let i = 0; i < p.length; i += 2) sum += p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1];
  return Math.abs(sum / 2);
};
const inside = (p, x, y) => {
  let yes = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) yes = !yes;
  return yes;
};
const beyond = (p, x, y) => {
  if (inside(p, x, y)) return 0;
  let least = Infinity;
  for (let i = 0; i < p.length; i += 2) least = Math.min(least, Math.hypot(p[i] - x, p[i + 1] - y));
  return least;
};
const worst = {};
const note = (what, value, limit, where) => {
  const one = (worst[what] ??= { value: 0, limit, bad: 0 });
  if (value > one.value) Object.assign(one, { value, where });
  if (value > limit) one.bad++, (one.list ??= new Map()).set(where, Math.max(value, one.list.get(where) || 0));
};
const moving = ["body", "visor", "tail", "footL", "footR", "armL", "armR", "eyeL", "eyeR"];
function watch(rig, label, before, rest) {
  const now = rig.frame();
  for (const key of moving) {
    let most = 0;
    for (let i = 0; i < now[key].length; i++) {
      if (!Number.isFinite(now[key][i])) note("not a number", 1, 0, label + " " + key);
      if (before) most = Math.max(most, Math.abs(now[key][i] - before[key][i]));
    }
    // At 60 pictures a second. He is 250 high.
    note("step of " + key, most, key.startsWith("arm") ? 62 : key === "tail" ? 46 : 40, label);
  }
  const t = now.tail;
  note("tail from his head", Math.max(beyond(now.body, t[0], t[1]), beyond(now.body, t[78], t[79])), 16, label);
  for (const arm of ["armL", "armR"]) {
    note("shoulder from his side", beyond(now.body, ...now[arm + "Root"]), 24, label + " " + arm);
    note("arm shrinks to", 1 - area(now[arm]) / rest[arm], 0.45, label + " " + arm);
  }
  for (const foot of ["footL", "footR"]) {
    let least = Infinity;
    for (let i = 0; i < now[foot].length; i += 2) least = Math.min(least, beyond(now.body, now[foot][i], now[foot][i + 1]), beyond(now.trunk, now[foot][i], now[foot][i + 1]));
    note("foot from his body", least, 5, label + " " + foot);
  }
  note("body shrinks to", 1 - area(now.body) / rest.body, 0.3, label);
  return now;
}
const size = (look) => {
  const now = new Rig(looks[look]).frame();
  return { body: area(now.body), armL: area(now.armL), armR: area(now.armR) };
};
const sizes = Object.fromEntries(names.map((name) => [name, size(name)]));
let pairs = 0,
  seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
names.forEach((from, n) => {
  if (n % parts !== part - 1) return;
  for (const to of names) {
    if (from === to) continue;
    pairs++;
    const third = names[Math.floor(random() * names.length)];
    for (const cut of [0, 4 + Math.floor(random() * 9)]) {
      const rig = new Rig(looks[from]);
      const least = Object.fromEntries(["body", "armL", "armR"].map((key) => [key, Math.min(sizes[from][key], sizes[to][key], cut ? sizes[third][key] : Infinity)]));
      rig.to(looks[to]);
      let before = rig.frame();
      for (let i = 0; i < 48; i++) {
        if (i === cut && cut) rig.to(looks[third]);
        rig.step(1 / 60);
        before = watch(rig, `${from} > ${to}${cut ? ` > ${third}` : ""}`, before, least);
      }
    }
  }
});
let bad = 0;
for (const [what, one] of Object.entries(worst)) {
  if (one.bad) bad++;
  console.log((one.bad ? "BAD " : "ok  ") + what.padEnd(24), one.value.toFixed(2).padStart(7), "of at most", one.limit, one.bad ? `in ${one.list.size}: ${[...one.list].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a, b]) => a + " " + b.toFixed(1)).join("; ")}` : "(" + one.where + ")");
}
console.log(`${pairs} changes of look, each once to the end and once interrupted. ${Object.keys(acts).length} acts.`);
process.exit(bad ? 1 : 0);
