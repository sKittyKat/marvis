// Says where the glass behind this window goes. Another program draws it, in a window right below this one, so the page
// tells it the shape of everything with data-pane, at every step while something moves.
{
  const kinds = { bar: 0, sheet: 1, card: 2, tag: 3, dialog: 4 };
  const night = matchMedia("(prefers-color-scheme: dark)");
  const near = (value) => Math.round(value * 100) / 100;
  let before = "",
    until = 0,
    frame;
  const tell = () => {
    const k = devicePixelRatio;
    const sheets = [];
    let on = false;
    for (const node of document.querySelectorAll("[data-pane]")) {
      if (!node.checkVisibility()) continue;
      const { left, top, width, height } = node.getBoundingClientRect();
      if (width < 6 || height < 6) continue;
      on ||= !node.closest(".away");
      const corner = parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0;
      sheets.push([left, top, width, height, corner].map((one) => near(one * k)).concat(kinds[node.dataset.pane] ?? 1));
    }
    const say = { on, dark: document.documentElement.matches(".night, .day") ? document.documentElement.matches(".night") : night.matches, scale: Math.round(k * 100), sheets };
    const now = JSON.stringify(say);
    if (now === before) return;
    before = now;
    paneBridge.tell(say);
  };
  const step = () => {
    tell();
    frame = performance.now() < until ? requestAnimationFrame(step) : undefined;
  };
  // Anything that changes may be the start of a movement.
  const stir = () => {
    until = performance.now() + 700;
    if (!frame) step();
  };
  const changes = new MutationObserver(stir);
  const start = () => {
    changes.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden", "data-pane"] });
    for (const name of ["transitionrun", "transitionend", "animationstart"]) document.addEventListener(name, stir);
    document.addEventListener("visibilitychange", stir);
    addEventListener("resize", stir);
    night.addEventListener("change", stir);
    stir();
  };
  paneBridge.on((glass) => {
    document.documentElement.classList.toggle("glass", glass);
    before = "";
    stir();
  });
  if (document.body) start();
  else addEventListener("DOMContentLoaded", start);
}
