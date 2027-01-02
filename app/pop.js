// What boards and notes share: how they come and go, how large they are, and
// that they can be taken by any part, also by a picture or a button. A press
// that doesn't move is still a click.
const popped = { still: matchMedia("(prefers-reduced-motion: reduce)"), most: 700 };
function pop(sheet, list, { mine } = {}) {
  const ease = getComputedStyle(document.documentElement).getPropertyValue("--spring") || "ease-out";
  popBridge.enter(() => {
    if (!sheet.classList.contains("away")) return;
    sheet.classList.remove("away");
    if (popped.still.matches) return;
    sheet.animate([{ opacity: 0, transform: "scale(0.94)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: ease });
  });
  popBridge.leave(() => sheet.classList.add("away"));
  let grip;
  addEventListener("pointerdown", (event) => {
    if (event.button || grip) return;
    // In words that are being written, a drag selects.
    if (event.target.closest("input:focus, .writes")) return;
    grip = { id: event.pointerId, x: event.screenX, y: event.screenY, target: event.target };
    popBridge.drag("start");
  });
  addEventListener("pointermove", (event) => {
    if (grip?.id !== event.pointerId) return;
    const across = event.screenX - grip.x,
      down = event.screenY - grip.y;
    if (!grip.moves) {
      if (Math.hypot(across, down) < 5) return;
      grip.moves = mine?.(grip.target, across, down) || { move: () => popBridge.drag("move"), end: () => popBridge.drag("end") };
      getSelection().removeAllRanges();
      sheet.setPointerCapture(grip.id);
      sheet.classList.add("taken");
    }
    grip.moves.move(down, event);
  });
  const letGo = (event) => {
    if (grip?.id !== event.pointerId) return;
    const { moves } = grip;
    grip = undefined;
    sheet.classList.remove("taken");
    if (!moves) return popBridge.drag("drop");
    moves.end();
    // The click that follows a drag isn't one.
    const no = (click) => (click.stopPropagation(), click.preventDefault());
    addEventListener("click", no, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", no, { capture: true }), 60);
  };
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) addEventListener(name, letGo);
  // Long ones scroll. The window itself is never higher than most of the screen.
  return function fit() {
    const at = list.scrollTop;
    list.style.maxHeight = "";
    const others = sheet.offsetHeight - list.offsetHeight;
    list.style.maxHeight = `${Math.max(80, popped.most - others)}px`;
    list.classList.toggle("long", list.scrollHeight > list.clientHeight + 1);
    list.scrollTop = at;
    popBridge.size(sheet.offsetHeight);
  };
}
