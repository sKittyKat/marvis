// Windows moves a window and draws in it at different moments. The bar grows from
// its center, so for a frame it stood in the wrong place. Here the window keeps
// one width and its empty sides are cut away, for the eye and for clicks. The
// rest of Marvis still sees a window that is as large as the bar.
function steady(win, room = 400) {
  const get = win.getBounds.bind(win);
  const set = win.setBounds.bind(win);
  let { width, height } = get();
  let side = 0;
  let shape = "";
  win.getBounds = () => {
    const { x, y } = get();
    return { x: x + side, y, width, height };
  };
  win.setBounds = (bounds) => {
    ({ width, height } = bounds);
    const total = Math.max(room, width);
    side = Math.round((total - width) / 2);
    const next = { x: bounds.x - side, y: bounds.y, width: total, height };
    const now = get();
    // At a fractional scale Windows can report a little more than was asked for.
    const near = (key) => Math.abs(now[key] - next[key]) <= 1;
    if (now.x !== next.x || now.y !== next.y || !near("width") || !near("height"))
      set(next);
    const cut = { x: side, y: 0, width, height };
    if (shape === JSON.stringify(cut)) return;
    shape = JSON.stringify(cut);
    win.setShape([cut]);
  };
}

// The bar fades in when its window appears and fades out before it goes. What
// has to be gone at once, such as for a picture of the screen, still hides the
// window itself.
class Curtain {
  constructor(win, tell, time = 240) {
    Object.assign(this, { win, tell, time });
    win.on("show", () => this.open());
  }
  get closing() {
    return !!this.timer;
  }
  // Somebody opened it again before it was gone.
  stay() {
    clearTimeout(this.timer);
    this.timer = null;
  }
  open() {
    this.stay();
    this.tell("enter");
  }
  close(hide) {
    this.stay();
    this.tell("leave");
    if (!this.win.isVisible()) return hide();
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.win.isDestroyed()) hide();
    }, this.time);
  }
}
module.exports = { Curtain, steady };
