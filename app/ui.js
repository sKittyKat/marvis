// Small builders shared by Marvis's windows. Text always goes in as text, so
// a page, a file name or an AI reply can't add markup to these windows.
const icon = (body) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "i");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = body;
  return svg;
};
const icons = {
  go: '<path d="m9.5 6 6 6-6 6"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  muted:
    '<path d="M15 10.500V6a3 3 0 0 0-5.800-1.100M9 9v3a3 3 0 0 0 4.600 2.500M5 11a7 7 0 0 0 11 5.700M19 11a7 7 0 0 1-.7 3.100M12 18v3M4 4l16 16"/>',
  back: '<path d="m14.5 6-6 6 6 6"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" stroke="none"/>',
  gear: '<path d="M4 7h7m4 0h5M4 17h3m4 0h9"/><circle cx="13" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  send: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500z"/><path d="M8.500 10h7"/>',
  here: '<rect x="3" y="5" width="18" height="11" rx="2"/><path d="M1.500 19.500h21M10 10.500v-1a2 2 0 0 1 4 0v1M9.500 10.500h5v3h-5z"/>',
  server:
    '<rect x="3.500" y="4" width="17" height="6.500" rx="2"/><rect x="3.500" y="13.500" width="17" height="6.500" rx="2"/><path d="M7 7.25h.01M7 16.750h.01M11 7.25h6M11 16.750h6"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  key: '<circle cx="8" cy="15" r="4.500"/><path d="m11.500 11.500 8-8M16 7l3 3"/>',
};
const draw = (name) => icon(icons[name]);
// The signs of the pages in Settings, white on their colors.
const tiles = {
  ai: ["#5e5ce6", '<rect x="7" y="7" width="10" height="10" rx="2.500"/><path d="M10 3.500V7m4-3.500V7m-4 10v3.500m4-3.500v3.500M3.500 10H7m-3.500 4H7m10-4h3.500M17 14h3.500"/>'],
  voice: ["#ff9500", icons.mic],
  memory: ["#ff2d55", '<path d="M5.500 18.500v-13A2 2 0 0 1 7.500 3.500h11v13h-11a2 2 0 0 0 0 4h11"/><path d="M9.500 8h5"/>'],
  skills: ["#28b04a", '<path d="M12 20.500V11.500M12 12c0-4.200 2.800-7 7.500-7.500 0 4.700-2.800 7.500-7.500 7.500M12 15.500c0-3.200-2.300-5.300-6-5.500 0 3.500 2.300 5.500 6 5.500"/>'],
  plans: ["#ff3b30", '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.300 1.200H4.700zM10 20.500a2.200 2.200 0 0 0 4 0"/>'],
  ask: ["#007aff", '<path d="M12 3.500 19 6v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z"/><path d="m9 11.800 2.200 2.200L15 10"/>'],
  access: ["#636366", icons.lock],
  shortcut: ["#8e8e93", '<rect x="3" y="6" width="18" height="12" rx="2.500"/><path d="M7 10.200h.01M10.400 10.200h.01M13.700 10.200h.01M17 10.200h.01M8.500 14h7"/>'],
  show: ["#32ade6", '<rect x="3.500" y="4.500" width="17" height="15" rx="3"/><path d="M3.500 9h17"/>'],
  login: ["#28b04a", '<path d="M12 4v7.500M7.300 7a7 7 0 1 0 9.400 0"/>'],
  more: ["#8e8e93", '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>'],
  commands: ["#28b04a", icons.chat],
  instructions: ["#af52de", '<path d="m5 19 .900-4L15.500 5.400l3.100 3.100L9 18.100zM13 8l3 3"/>'],
  updates: ["#8e8e93", '<path d="M12 4.500v10m-4-4 4 4 4-4M5.500 19h13"/>'],
  again: ["#007aff", '<path d="M18.500 12a6.500 6.500 0 1 1-1.900-4.600L19 9.500M19 5v4.500h-4.500"/>'],
};
const tile = (name) =>
  name && h("span.sign", { style: "--of:" + tiles[name][0] }, icon(tiles[name][1]));
// Between two groups of rows.
const gap = () => h("i.gap");

// h("button.btn.pri", { onclick }, "Continue")
function h(name, props, ...children) {
  const [tag, ...classes] = name.split(".");
  const node = document.createElement(tag || "div");
  if (classes.length) node.className = classes.join(" ");
  if (tag === "button") node.type = "button";
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) node[key] = value;
    else if (key === "style") node.style.cssText = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}
const platformName = (platform) =>
  platform === "darwin" ? "mac" : platform === "win32" ? "win" : "linux";
function setPlatform(platform) {
  document.documentElement.classList.add(platformName(platform));
}
const btn = (kind, text, onclick, props) =>
  h("button.btn." + kind, { onclick, ...props }, text);
const two = (...buttons) => h(".two", null, ...buttons);
const round = (kind, label, name, onclick, props) =>
  h(
    "button.rnd" + (kind && "." + kind),
    { "aria-label": label, title: label, onclick, ...props },
    draw(name),
  );
const words = (title, detail, warn) =>
  h(
    "div",
    null,
    title,
    detail && h("small" + (warn ? ".warn" : ""), null, detail),
  );
// A row that opens something. It shows its current value.
const opens = (title, detail, onclick, { value, warn, page, ...props } = {}) =>
  h(
    "button.ln",
    { onclick, ...props },
    tile(page),
    words(title, detail, warn),
    h("span.r", null, value, draw("go")),
  );
const row = (title, detail, right, status, page) =>
  h(
    ".ln",
    null,
    status && h("span.st." + status),
    tile(page),
    words(title, detail),
    right && h("span.r", null, right),
  );
// The whole row flips the switch. If saving fails it flips back and says why.
function toggles(title, detail, on, change, { page, ...props } = {}) {
  const node = h(
    "button.ln",
    { role: "switch", "aria-checked": String(!!on), ...props },
    tile(page),
    words(title, detail),
    h("span.r", null, h("span.sw")),
  );
  node.onclick = async () => {
    const next = node.getAttribute("aria-checked") !== "true";
    node.setAttribute("aria-checked", String(next));
    node.disabled = true;
    try {
      await change(next);
    } catch (error) {
      node.setAttribute("aria-checked", String(!next));
      throw error;
    } finally {
      node.disabled = false;
    }
  };
  return node;
}
// A value on a line. It follows the hand at once and is saved on letting go.
function slider(title, detail, value, { min, max, step, shows, moves }, change) {
  const now = h("span", null, shows(value));
  const node = h("input.range", { type: "range", min, max, step, value: String(value), "aria-label": title, "aria-valuetext": shows(value) });
  const fill = () => node.style.setProperty("--at", ((node.value - min) / (max - min)) * 100 + "%");
  fill();
  node.oninput = () => {
    now.textContent = shows(+node.value);
    node.setAttribute("aria-valuetext", now.textContent);
    fill();
    moves?.(+node.value);
  };
  node.onchange = () => change(+node.value);
  return h(".ln.tall", null, h("div.whole", null, h("div.top", null, title, h("span.r", null, now)), node, detail && h("small", null, detail)));
}
// One choice at a time. Arrow keys move, as in any radio group.
function choose(group, options, current, change) {
  const pick = async (node, value) => {
    const before = options.find((o) => o.node.ariaChecked === "true");
    mark(value);
    node.focus();
    try {
      await change(value);
    } catch (error) {
      mark(before?.value);
      throw error;
    }
  };
  const mark = (value) => {
    const chosen = options.some((o) => o.value === value);
    for (const [i, o] of options.entries()) {
      o.node.ariaChecked = String(o.value === value);
      o.node.tabIndex = (chosen ? o.value === value : i === 0) ? 0 : -1;
    }
  };
  for (const { node, value } of options) {
    node.setAttribute("role", "radio");
    node.onclick = () => pick(node, value);
  }
  group.setAttribute("role", "radiogroup");
  group.onkeydown = (event) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
      event.key
    ];
    if (!step) return;
    const list = options.filter((o) => !o.node.disabled);
    const at = list.findIndex((o) => o.node === document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    const next = list[(at + step + list.length) % list.length];
    next.node.click();
  };
  group.append(...options.map((o) => o.node));
  mark(current);
  return group;
}
const choices = (label, list, current, change) =>
  choose(
    h(".mds", { "aria-label": label }),
    list.map(({ value, title, detail, badge, disabled }) => ({
      value,
      node: h(
        "button.md",
        { disabled },
        h("i"),
        h("span", null, title, detail && h("small", null, detail)),
        badge && h("em", null, badge),
      ),
    })),
    current,
    change,
  );
const segments = (label, list, current, change) =>
  choose(
    h("span.seg", { "aria-label": label }),
    list.map(([value, text]) => ({ value, node: h("button", null, text) })),
    current,
    change,
  );
const tip = (text, kind) => h("p.tip" + (kind ? "." + kind : ""), null, text);
const safe = (text, warn) =>
  h(".safe" + (warn ? ".warn" : ""), null, draw("lock"), h("span", null, text));
const caps = (keys, kind) =>
  h(
    ".caps" + (kind ? "." + kind : ""),
    null,
    ...keys.map((k) => h("b", null, k)),
  );
// Errors cross from the main process with a technical prefix.
const reason = (error) =>
  error.message.replace(/^Error invoking remote method '[^']+': Error: /, "");
