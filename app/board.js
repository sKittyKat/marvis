// A board. It draws what the main process reads, and counts down by itself.
const board = document.getElementById("board");
const list = document.getElementById("rows");
const title = document.getElementById("title");
const foot = document.getElementById("foot");
const close = document.getElementById("close");
close.append(draw("close"));
close.onclick = () => popBridge.close();
const fit = pop(board, list);
const rows = new Map();
const put = (node, text) => {
  if (node.textContent !== (text || "")) node.textContent = text || "";
  node.hidden = !text;
};
const make = (name) => document.createElementNS("http://www.w3.org/2000/svg", name);
const tick = '<path d="m5.500 12.500 4.200 4.200L18.500 7.500"/>';

function group(key) {
  const one = {
    root: h("section.row"),
    image: h("img", { alt: "" }),
    name: h("b.name"),
    tick: icon(tick),
    value: h("span.value"),
    fill: h("i"),
    note: h("span"),
    rest: h("span.rest"),
    more: h("div.more"),
  };
  one.shot = h("button.shot", { "aria-label": "Show in its folder", onclick: () => popBridge.act("open", { key }) }, one.image);
  one.shot.hidden = true;
  one.tick.classList.add("tick");
  one.bar = h("div.prog", { role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100" }, one.fill);
  one.low = h("div.low", null, one.note, one.rest);
  one.line = make("svg");
  one.line.setAttribute("class", "line");
  one.line.setAttribute("viewBox", "0 0 100 34");
  one.line.setAttribute("preserveAspectRatio", "none");
  one.line.setAttribute("aria-hidden", "true");
  one.area = make("path");
  one.area.setAttribute("class", "area");
  one.path = make("path");
  one.line.append(one.area, one.path);
  one.root.append(one.shot, h("div.top", null, one.name, one.tick, one.value), one.bar, one.line, one.low, one.more);
  one.image.onload = fit;
  return one;
}
function trend(one, all, top) {
  const show = all?.length > 2;
  one.line.style.display = show ? "" : "none";
  if (!show) return;
  const low = top ? 0 : Math.min(...all),
    high = top || Math.max(...all);
  const span = high - low || 1;
  const at = all.map((value, i) => `${((100 * i) / (all.length - 1)).toFixed(2)} ${(32 - (30 * (value - low)) / span).toFixed(2)}`);
  one.path.setAttribute("d", "M" + at.join("L"));
  one.area.setAttribute("d", `M0 34L${at.join("L")}L100 34Z`);
}
// Coarse while there is plenty of time, by the second at the end.
function until(ms) {
  const all = Math.max(0, Math.ceil(ms / 1000));
  const [hours, minutes, seconds] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60];
  const two = (n) => String(n).padStart(2, "0");
  if (hours >= 48) return `${Math.floor(hours / 24)} days ${hours % 24} h`;
  return hours ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
}
let ahead = 0,
  clock;
function count() {
  let any = false;
  for (const { of } of rows.values()) {
    if (!of?.until) continue;
    const one = rows.get(of.key);
    const left = of.until - Date.now() - ahead;
    any ||= left > 0;
    put(one.value, left > 0 ? until(left) : "Now");
    one.root.classList.toggle("done", left <= 0);
    if (of.from) {
      one.bar.hidden = false;
      one.fill.style.width = `${Math.min(100, Math.max(0, 100 * (1 - left / (of.until - of.from))))}%`;
    }
  }
  clearTimeout(clock);
  if (any) clock = setTimeout(count, 1000 - ((Date.now() + ahead) % 1000));
}

popBridge.show((now) => {
  popped.most = now.most;
  ahead = now.now - Date.now();
  put(title, now.title);
  title.title = now.title;
  const keep = new Set(now.rows.map(({ key }) => key));
  for (const [key, one] of rows)
    if (!keep.has(key)) {
      one.root.remove();
      rows.delete(key);
    }
  now.rows.forEach((of, i) => {
    let one = rows.get(of.key);
    if (!one) rows.set(of.key, (one = group(of.key)));
    if (list.children[i] !== one.root) list.insertBefore(one.root, list.children[i] || null);
    one.of = of;
    one.root.className = `row ${of.state || ""}`;
    put(one.name, of.name);
    one.tick.style.display = of.state === "done" ? "" : "none";
    if (!of.until) put(one.value, of.value);
    one.bar.hidden = of.part === undefined;
    if (of.part !== undefined) {
      one.fill.style.width = `${(of.part * 100).toFixed(2)}%`;
      one.bar.setAttribute("aria-valuenow", String(Math.round(of.part * 100)));
      one.bar.setAttribute("aria-label", of.name || now.title);
    }
    trend(one, of.line, of.top);
    put(one.note, of.note);
    one.note.hidden = false;
    put(one.rest, of.rest);
    one.low.hidden = !of.note && !of.rest;
    put(one.more, of.more);
    if (of.picture && one.image.src !== of.picture) {
      one.image.src = of.picture;
      one.shot.hidden = false;
    }
    if (!of.picture) one.shot.hidden = true;
    one.shot.classList.toggle("opens", !!of.opens);
  });
  put(foot, now.foot);
  count();
  fit();
});
popBridge.picture((key, url) => {
  const one = rows.get(key);
  if (!one) return;
  one.image.src = url;
  one.shot.hidden = false;
});
document.onkeydown = (event) => {
  if (event.key === "Escape") popBridge.close();
};
