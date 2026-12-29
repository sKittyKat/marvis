// A note, or all of them in one window. What they write or tick goes to the
// main process at once, which keeps it and says how the note looks now.
const sheet = document.getElementById("note");
const list = document.getElementById("list");
const title = document.getElementById("title");
const text = document.getElementById("text");
const items = document.getElementById("items");
const ended = document.getElementById("ended");
const adder = document.getElementById("adder");
const add = document.getElementById("add");
const more = document.getElementById("more");
const soon = document.getElementById("soon");
const foot = document.getElementById("foot");
const { act } = popBridge;
const drawn = {
  tick: '<path d="m5.500 12.500 4.200 4.200L18.500 7.500"/>',
  pin: '<path d="M9 4h6l-.8 6 2.800 3H7l2.800-3zM12 13v7"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.400L17 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  all: '<rect x="4" y="4" width="7" height="7" rx="1.800"/><rect x="13" y="4" width="7" height="7" rx="1.800"/><rect x="4" y="13" width="7" height="7" rx="1.800"/><rect x="13" y="13" width="7" height="7" rx="1.800"/>',
  list: '<circle cx="6" cy="7" r="2"/><circle cx="6" cy="17" r="2"/><path d="M11 7h9M11 17h9"/>',
};
const colors = ["clear", "yellow", "pink", "blue", "green", "purple"];
const rows = new Map();
let now,
  open = false,
  lists = false;

// ---- writing in place

const waiting = new Map();
const plain = (node) => node.textContent.replace(/\u00a0/g, " ");
function later(node, send) {
  clearTimeout(waiting.get(node)?.timer);
  waiting.set(node, { send, timer: setTimeout(() => flush(node), 400) });
}
function flush(node) {
  for (const [one, { send, timer }] of node ? [[node, waiting.get(node)]] : [...waiting]) {
    if (!send) continue;
    clearTimeout(timer);
    waiting.delete(one);
    send(plain(one));
  }
}
function write(node, event) {
  if (node.classList.contains("writes")) return;
  node.contentEditable = "plaintext-only";
  node.classList.add("writes");
  node.focus();
  const at = event && document.caretPositionFromPoint(event.clientX, event.clientY);
  const range = document.createRange();
  if (at && node.contains(at.offsetNode)) range.setStart(at.offsetNode, at.offset);
  else {
    range.selectNodeContents(node);
    range.collapse(false);
  }
  getSelection().removeAllRanges();
  getSelection().addRange(range);
}
function writable(node, send, { lines, next } = {}) {
  node.addEventListener("click", (event) => write(node, event));
  node.addEventListener("input", () => {
    later(node, send);
    if (!plain(node).trim()) node.textContent = "";
    fit();
  });
  node.addEventListener("keydown", (event) => {
    if (event.key === "Escape" || (event.key === "Enter" && (!lines || event.ctrlKey))) {
      event.preventDefault();
      event.stopPropagation();
      node.blur();
      if (event.key === "Enter") next?.();
    }
  });
  node.addEventListener("blur", () => {
    node.contentEditable = "false";
    node.classList.remove("writes");
    flush(node);
  });
}
const put = (node, words) => {
  if (!node.classList.contains("writes") && node.textContent !== words) node.textContent = words;
};
writable(title, (words) => act("title", { text: words }), { next: () => (now.items?.length ? add.focus() : write(text)) });
writable(text, (words) => act("text", { text: words }), { lines: true });

// ---- what stands on it

const tool = (name, label, does) => h("button.rnd", { "aria-label": label, title: label, onclick: does }, icon(drawn[name] || icons[name]));
const pin = tool("pin", "Keep in front", () => act("pin", { on: !now.pinned }));
const trash = tool("trash", "Delete", () => (flush(), act("delete")));
document.getElementById("tools").append(
  pin,
  trash,
  tool("close", "Close", () => {
    flush();
    popBridge.close();
  }),
);
const says = h("span.says");
const small = (name, label, does) => h("button.small", { "aria-label": label, title: label, onclick: does }, icon(drawn[name]));
const listed = small("list", "Add things to tick off", () => {
  lists = true;
  draw_();
  add.focus();
});
const dots = colors.map((color) => h("button.dot", { "data-color": color, "aria-label": color, onclick: () => act("color", { color }) }));
foot.append(says, h("span.does", null, ...dots, listed, small("plus", "New note", () => act("new")), small("all", "All notes", () => act("all"))));
adder.onsubmit = (event) => {
  event.preventDefault();
  if (add.value.trim()) act("add", { text: add.value });
  add.value = "";
};
add.onkeydown = (event) => {
  if (event.key !== "Escape") return;
  event.stopPropagation();
  add.blur();
};
more.onclick = () => {
  open = !open;
  draw_();
};

function item({ id }) {
  const one = { root: h("div.item", { role: "listitem" }), words: h("b"), when: h("small") };
  one.check = h("button.check", { role: "checkbox", onclick: () => act("tick", { id, on: !one.of.done }) }, icon(drawn.tick));
  one.off = h("button.off", { "aria-label": "Remove", onclick: () => act("drop", { id }) }, icon(icons.close));
  writable(one.words, (words) => act("item", { id, text: words }), { next: () => add.focus() });
  one.root.append(one.check, one.words, one.off, one.when);
  one.root.dataset.id = id;
  return one;
}
// Things that change their place go there, rather than jump.
function moves(change) {
  const before = new Map([...rows.values()].map(({ root }) => [root, root.isConnected && root.checkVisibility() ? root.getBoundingClientRect().top : undefined]));
  change();
  if (popped.still.matches) return;
  for (const { root } of rows.values()) {
    const was = before.get(root);
    if (!root.checkVisibility()) continue;
    const from = was === undefined ? undefined : was - root.getBoundingClientRect().top;
    if (from === undefined) root.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
    else if (Math.abs(from) > 1) root.animate([{ transform: `translateY(${from}px)` }, { transform: "none" }], { duration: 340, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  }
}
function draw_() {
  const { overview } = now;
  sheet.classList.toggle("all", !!overview);
  if (overview) return overall();
  sheet.dataset.color = now.color;
  put(title, now.title);
  put(text, now.text);
  text.hidden = !now.text && !text.classList.contains("writes") && (now.items.length > 0 || now.tasks || lists);
  adder.hidden = !now.items.length && !now.tasks && !lists;
  add.placeholder = now.tasks ? "Add something to do…" : "Add…";
  const done = now.items.filter((one) => one.done);
  moves(() => {
    const keep = new Set(now.items.map(({ id }) => id));
    for (const [id, one] of rows)
      if (!keep.has(id)) {
        one.root.remove();
        rows.delete(id);
      }
    for (const [box, all] of [
      [items, now.items.filter((one) => !one.done)],
      [ended, done],
    ])
      all.forEach((of, i) => {
        let one = rows.get(of.id);
        if (!one) rows.set(of.id, (one = item(of)));
        if (box.children[i] !== one.root) box.insertBefore(one.root, box.children[i] || null);
        one.of = of;
        one.root.className = `item${of.done ? " done" : ""}${of.late ? " late" : ""}`;
        one.check.setAttribute("aria-checked", String(!!of.done));
        one.check.setAttribute("aria-label", of.text);
        put(one.words, of.text);
        one.when.textContent = of.late ? `${of.when}, late` : of.when;
        one.when.hidden = !of.when;
      });
    // A few that are done stay in sight. More are behind one line.
    ended.hidden = done.length > 3 && !open;
    more.hidden = done.length <= 3;
    more.textContent = `${open ? "Hide" : "Show"} ${done.length} done`;
    more.setAttribute("aria-expanded", String(open));
  });
  soon.replaceChildren(...(now.reminders.length ? [h("h2", null, "Coming up"), ...now.reminders.map((one) => h("p", null, h("span", null, one.text), h("span", null, one.when)))] : []));
  soon.hidden = !now.reminders.length;
  says.textContent = now.items.length ? (done.length === now.items.length ? "All done" : done.length ? `${done.length} of ${now.items.length} done` : "") : "";
  pin.setAttribute("aria-pressed", String(now.pinned));
  pin.title = now.pinned ? "Let other windows cover it" : "Keep in front";
  trash.hidden = now.tasks;
  listed.hidden = !adder.hidden;
  for (const dot of dots) dot.setAttribute("aria-pressed", String(dot.dataset.color === now.color));
  fit();
}
function overall() {
  for (const node of [text, adder, pin, trash, listed, ...dots]) node.hidden = true;
  title.textContent = now.title;
  title.style.pointerEvents = "none";
  const one = (note) => h("button.one", { onclick: () => act("show", { id: note.id }) }, h("i.dot", { "data-color": note.color }), h("b", null, note.title), h("small", null, note.date), note.note && h("small.text", null, note.note));
  items.replaceChildren(...now.notes.map(one));
  soon.hidden = true;
  ended.replaceChildren(...(now.gone.length ? [h("section.gone", null, h("h2", null, "Recently deleted"), ...now.gone.map((note) => h("p", null, h("span", null, note.title), h("button", { onclick: () => act("back", { id: note.id }) }, "Put back"))))] : []));
  says.textContent = now.notes.length ? "" : "No notes yet";
  fit();
}

// A thing to do goes up and down on its list. Anything else takes the window.
function lift(target, across, down) {
  const root = target.closest?.("#items .item");
  const all = [...items.children];
  if (!root || now.overview || all.length < 2 || Math.abs(across) > Math.abs(down)) return;
  const at = all.indexOf(root);
  const places = all.map((one) => ({ top: one.offsetTop, height: one.offsetHeight }));
  const { top, height } = places[at];
  let to = at;
  items.classList.add("moving");
  root.classList.add("lifted");
  return {
    move(by) {
      const y = Math.max(places[0].top, Math.min(places.at(-1).top + places.at(-1).height - height, top + by));
      root.style.transform = `translateY(${y - top}px)`;
      const middle = y + height / 2;
      to = places.findIndex((one) => middle < one.top + one.height);
      if (to < 0) to = all.length - 1;
      all.forEach((one, i) => {
        if (one !== root) one.style.transform = i > at && i <= to ? `translateY(${-height}px)` : i < at && i >= to ? `translateY(${height}px)` : "";
      });
    },
    end() {
      const from = root.getBoundingClientRect().top;
      items.classList.remove("moving");
      root.classList.remove("lifted");
      for (const one of all) one.style.transform = "";
      all.splice(at, 1);
      all.splice(to, 0, root);
      items.append(...all);
      if (!popped.still.matches) root.animate([{ transform: `translateY(${from - root.getBoundingClientRect().top}px)` }, { transform: "none" }], { duration: 220, easing: "ease-out" });
      if (to !== at) act("order", { ids: [...items.children, ...ended.children].map((one) => +one.dataset.id) });
    },
  };
}
const fit = pop(sheet, list, { mine: lift });
popBridge.show((next) => {
  popped.most = next.most;
  now = next;
  draw_();
});
popBridge.leave(() => flush());
popBridge.type(() => write(now.title || now.items?.length ? title : text));
document.onkeydown = (event) => {
  if (event.key !== "Escape") return;
  flush();
  popBridge.close();
};
