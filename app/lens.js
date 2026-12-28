// Glass inside the setup window. The mountains behind it are drawn by this page, so it can bend them itself: the rim
// folds the picture over and parts its colors, as the glass on the desktop does (helper/glass/liquid.hlsl).
{
  const pieces = ".sample, .card, .way, .paper, .sum > *, .kc";
  const deep = 15;
  const far = 24;
  const space = "http://www.w3.org/2000/svg";
  const store = document.createElementNS(space, "svg");
  store.setAttribute("aria-hidden", "true");
  store.style.cssText = "height:0;position:absolute;width:0";
  document.body.append(store);
  const maps = new Map();
  // Which way and how far each point looks aside, as a picture: red is across, green is down.
  function map(w, h, corner) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d");
    const image = c.createImageData(w, h);
    const low = Math.min(1, h / (2.2 * deep));
    const depth = deep * low;
    const bend = far * low;
    const r = Math.min(Math.max(corner, depth * 1.5), w / 2, h / 2);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i += 4) {
        const vx = x + 0.5 - w / 2;
        const vy = y + 0.5 - h / 2;
        const qx = Math.abs(vx) - w / 2 + r;
        const qy = Math.abs(vy) - h / 2 + r;
        const ox = Math.max(qx, 0);
        const oy = Math.max(qy, 0);
        const out = Math.hypot(ox, oy);
        const inside = r - out - Math.min(Math.max(qx, qy), 0);
        const nx = out ? ox / out : qx > qy ? 1 : 0;
        const ny = out ? oy / out : qx > qy ? 0 : 1;
        const t = Math.min(1, Math.max(0, inside / depth));
        const push = (1 - t) ** 1.5 * bend;
        const wide = (half, v) => Math.max(0, 1 - (half - Math.abs(v)) / Math.min(half, depth * 5)) ** 2 * bend * 0.22;
        const dx = -Math.sign(vx) * (nx * push + wide(w / 2, vx));
        const dy = -Math.sign(vy) * (ny * push + wide(h / 2, vy));
        image.data[i] = 127.5 + (dx / (2.6 * far)) * 255;
        image.data[i + 1] = 127.5 + (dy / (2.6 * far)) * 255;
        image.data[i + 3] = 255;
      }
    c.putImageData(image, 0, 0);
    return canvas.toDataURL();
  }
  // Red bends least and violet most, so the edges of what is behind it part into colors.
  function filter(w, h, corner) {
    const id = `lens-${w}-${h}-${corner}`;
    if (maps.has(id)) return id;
    // Few sizes are on the screen at once.
    if (maps.size > 24) {
      const [old, node] = maps.entries().next().value;
      node.remove();
      maps.delete(old);
    }
    const only = (at) => [0, 1, 2].map((row) => [0, 1, 2].map((c) => (row === at && c === at ? 1 : 0)).join(" ") + " 0 0").join(" ") + " 0 0 0 1 0";
    const node = document.createElementNS(space, "filter");
    node.id = id;
    for (const [name, value] of Object.entries({ x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" })) node.setAttribute(name, value);
    node.innerHTML =
      `<feImage href="${map(w, h, corner)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>` +
      [0.93, 1, 1.08]
        .map(
          (more, i) =>
            `<feDisplacementMap in="SourceGraphic" in2="map" scale="${2.6 * far * more}" xChannelSelector="R" yChannelSelector="G" result="s${i}"/><feColorMatrix in="s${i}" values="${only(i)}" result="c${i}"/>`,
        )
        .join("") +
      '<feBlend in="c0" in2="c1" mode="screen" result="two"/><feBlend in="two" in2="c2" mode="screen"/>';
    store.append(node);
    maps.set(id, node);
    return id;
  }
  const cut = (piece) => {
    const w = Math.round(piece.offsetWidth);
    const h = Math.round(piece.offsetHeight);
    if (w < 20 || h < 20) return;
    const corner = Math.min(Math.round(parseFloat(getComputedStyle(piece).borderTopLeftRadius)) || 0, h / 2);
    piece.style.setProperty("--lens", `url(#${filter(w, h, corner)})`);
  };
  const sizes = new ResizeObserver((all) => all.forEach(({ target }) => cut(target)));
  new MutationObserver(() => {
    sizes.disconnect();
    for (const piece of document.getElementById("view").querySelectorAll(pieces)) sizes.observe(piece);
  }).observe(document.getElementById("view"), { childList: true, subtree: true });
}
