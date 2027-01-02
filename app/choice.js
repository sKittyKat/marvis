// A message on its way out, which they can still stop, or pictures with numbers
// to pick one from.
const sheet = document.getElementById("choice");
const list = document.getElementById("list");
const title = document.getElementById("title");
const under = document.getElementById("under");
const foot = document.getElementById("foot");
const close = document.getElementById("close");
close.append(draw("close"));
close.onclick = () => popBridge.close();
const fit = pop(sheet, list);
let kind;

const ring = h("i");
const left = h("span.left");
const time = h("div.prog", { role: "progressbar" }, ring);
const message = h("div.message", { dir: "auto" });
const buttons = h(
  ".two",
  null,
  left,
  btn("sec", "Stop", () => popBridge.act("no")),
  btn("pri", "Send now", () => popBridge.act("yes")),
);
function sending({ text, part, seconds, waits }) {
  if (kind !== "send") {
    list.replaceChildren(message);
    foot.replaceChildren(time, buttons);
    foot.hidden = false;
    kind = "send";
  }
  if (message.textContent !== text) message.textContent = text;
  ring.style.width = `${(part * 100).toFixed(1)}%`;
  left.textContent = waits ? "Listening…" : seconds > 0 ? `Goes out in ${seconds}` : "Sending…";
}
function picking({ items }) {
  kind = "pick";
  foot.hidden = true;
  list.replaceChildren(
    h(
      "div.pictures",
      { "data-count": String(Math.min(items.length, 4)) },
      ...items.map(({ number, name, note, picture, text }) => {
        const image = picture ? h("img", { alt: "", src: picture }) : h("span.copied", { dir: "auto" }, text || "");
        if (picture) image.onload = fit;
        return h("button.one", { type: "button", "aria-label": `Number ${number}${name || text ? ", " + (name || text) : ""}`, onclick: () => popBridge.act("pick", { number }) }, h("span.shot", null, image, h("b.number", null, String(number))), (name || note) && h("span.words", null, name && h("span.name", null, name), note && h("small", null, note)));
      }),
    ),
  );
}
popBridge.show((now) => {
  popped.most = now.most;
  title.textContent = now.title || "";
  under.textContent = now.under || "";
  under.hidden = !now.under;
  if (now.kind === "send") sending(now);
  else picking(now);
  fit();
});
document.onkeydown = (event) => {
  if (event.key === "Escape") popBridge.close();
};
