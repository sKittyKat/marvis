// The small windows Marvis puts up: boards that show how far something is, and
// notes. Each is as large as what it shows, can be taken by any part of it,
// stays where it was put, and never takes the keyboard by itself.
const { BrowserWindow, ipcMain, nativeImage, screen, shell } = require("electron");
const path = require("node:path");
const { mail, ownShape } = require("./visibility");

const gap = 14;
const crosses = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inside = ({ workArea }, { x, y }, width, height = 60) => x >= workArea.x - width + 60 && x + 60 <= workArea.x + workArea.width && y >= workArea.y && y + Math.min(height, 60) <= workArea.y + workArea.height;
// The first free place, from the upper right corner down and then to the left.
function free(display, { width, height }, others, first) {
  const { workArea } = display;
  const top = workArea.y + gap,
    bottom = workArea.y + workArea.height - gap,
    right = workArea.x + workArea.width - gap;
  const fits = (spot) => !others.some((one) => crosses({ x: spot.x - 4, y: spot.y - 4, width: width + 8, height: height + 8 }, one));
  const below = others.map((one) => one.y + one.height + gap);
  const spots = first && inside(display, first, width) ? [first, ...others.filter((one) => Math.abs(one.x - first.x) < 40).map((one) => ({ x: first.x, y: one.y + one.height + gap }))] : [];
  const edges = [right, ...others.map((one) => one.x - gap)].sort((a, b) => b - a);
  for (const edge of edges) spots.push(...[top, ...below].sort((a, b) => a - b).filter((y) => y >= top).map((y) => ({ x: edge - width, y })));
  return spots.find((spot) => spot.x >= workArea.x && spot.y + height <= bottom && fits(spot)) || { x: right - width - 24 * (others.length % 6), y: top + 24 * (others.length % 6) };
}

class PopWindows {
  // display: where Marvis is. aside: whether its windows are away for a picture.
  constructor({ display, aside }) {
    Object.assign(this, { display, aside, all: new Set() });
    const mine = (name, fn) =>
      ipcMain.on("pop:" + name, (event, ...args) => {
        const one = [...this.all].find(({ win }) => !win.isDestroyed() && win.webContents === event.sender);
        if (one && event.senderFrame === event.sender.mainFrame) fn(one, ...args);
      });
    mine("size", (one, height) => Number.isFinite(height) && this.size(one, Math.ceil(height)));
    mine("close", (one) => one.closed());
    mine("drag", (one, state) => this.drag(one, state));
    mine("act", (one, what, value) => typeof what === "string" && one.act?.(what, value && typeof value === "object" ? value : {}));
  }
  // saved: where it goes first. moved: they put it somewhere.
  make({ page, width, closed, saved = () => undefined, moved = () => {}, act, pinned = true }) {
    const win = new BrowserWindow({
      width,
      height: 80,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      hasShadow: false,
      show: false,
      skipTaskbar: true,
      title: "Marvis",
      webPreferences: { preload: path.join(__dirname, "pop-preload.js"), sandbox: true, contextIsolation: true },
    });
    ownShape(win);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (event) => event.preventDefault());
    const one = { win, width, closed, saved, moved, act, send: mail(win.webContents), pictures: new Map() };
    this.all.add(one);
    this.pin(one, pinned);
    // Such as with Alt+F4.
    win.on("close", (event) => {
      if (one.ends) return;
      event.preventDefault();
      closed();
    });
    win.webContents.once("render-process-gone", () => closed());
    win.loadFile(path.join(__dirname, page + ".html"));
    return {
      show: (data) => this.show(one, data),
      front: (type) => this.front(one, type),
      close: () => this.close(one),
    };
  }
  // Above other apps, but a film or a game in full screen covers it.
  pin(one, on) {
    if (one.pinned === on) return;
    one.pinned = on;
    one.win.setAlwaysOnTop(on, "floating");
  }
  show(one, data) {
    if (one.win.isDestroyed()) return;
    if (data.pinned !== undefined) this.pin(one, data.pinned);
    const rows = data.rows?.map(({ picture, ...row }) => {
      // A live view comes as it is, and a file is made smaller first.
      const live = picture?.startsWith("data:image/");
      if (picture && !live) this.picture(one, row.key, picture);
      return { ...row, picture: live ? picture : picture && one.pictures.get(row.key)?.url };
    });
    one.send("pop:show", { ...data, ...(rows && { rows }), most: Math.round((one.placed ? screen.getDisplayMatching(one.win.getBounds()) : this.display()).workArea.height * 0.72) });
  }
  front(one, type) {
    if (one.win.isDestroyed()) return;
    if (type) one.type = true;
    if (!one.placed) return;
    one.win.moveTop();
    if (!one.type) return;
    one.type = false;
    one.win.focus();
    one.send("pop:type");
  }
  // A small picture of the newest frame. While it's still being written, the one before stays.
  async picture(one, key, file) {
    const last = one.pictures.get(key);
    if (last?.file === file || last?.busy) return;
    const next = { ...last, busy: true };
    one.pictures.set(key, next);
    const small = await nativeImage.createThumbnailFromPath(path.normalize(file), { width: 640, height: 640 }).catch(() => null);
    next.busy = false;
    if (!small || small.isEmpty() || one.win.isDestroyed()) return;
    Object.assign(next, { file, url: `data:image/jpeg;base64,${small.toJPEG(84).toString("base64")}` });
    one.send("pop:picture", key, next.url);
  }
  size(one, height) {
    const { win, width } = one;
    if (win.isDestroyed() || height < 20 || height > 5000 || (one.placed && height === one.height)) return;
    one.height = height;
    if (one.placed) {
      const { x, y } = win.getBounds();
      const { workArea } = screen.getDisplayMatching(win.getBounds());
      win.setBounds({ x, y: one.grip ? y : Math.max(workArea.y, Math.min(y, workArea.y + workArea.height - height)), width, height });
      return this.settle(one);
    }
    const own = one.saved();
    const kept = own?.x !== undefined && screen.getAllDisplays().find((display) => inside(display, own, width, height));
    const display = kept || this.display();
    const { workArea } = display;
    const first = own?.right !== undefined ? { x: workArea.x + workArea.width - own.right - width, y: workArea.y + own.top } : undefined;
    win.setBounds({ ...(kept ? { x: own.x, y: Math.max(workArea.y, Math.min(own.y, workArea.y + workArea.height - height)) } : free(display, { width, height }, this.others(one), first)), width, height });
    one.placed = true;
    one.put = !!kept;
    if (this.aside()) return void (one.away = true);
    // Its first picture is drawn unseen, or an empty window would flash.
    win.setOpacity(0);
    win.showInactive();
    setTimeout(() => {
      if (win.isDestroyed()) return;
      win.setOpacity(1);
      one.send("pop:enter");
      if (one.type) this.front(one);
    }, 50);
  }
  others(one) {
    return [...this.all].filter((other) => other !== one && other.placed && !other.win.isDestroyed()).map(({ win }) => win.getBounds());
  }
  // One that grew moves those below it further down, unless they were put there.
  settle(one) {
    const at = one.win.getBounds();
    for (const other of this.all) {
      if (other === one || other.put || !other.placed || other.win.isDestroyed()) continue;
      const own = other.win.getBounds();
      if (own.y < at.y || !crosses(at, own)) continue;
      const { width, height } = other;
      other.win.setBounds({ ...free(screen.getDisplayMatching(at), { width, height }, this.others(other)), width, height });
    }
  }
  drag(one, state) {
    if (one.win.isDestroyed() || !one.placed) return;
    const at = screen.getCursorScreenPoint();
    const from = one.win.getBounds();
    if (state === "start") return void (one.grip = { x: at.x - from.x, y: at.y - from.y });
    if (!one.grip) return;
    const now = { x: at.x - one.grip.x, y: at.y - one.grip.y };
    one.win.setBounds({ ...now, width: one.width, height: one.height });
    if (state !== "end") return;
    one.grip = undefined;
    one.put = true;
    // Its upper edge stays in reach.
    const { workArea } = screen.getDisplayMatching(one.win.getBounds());
    const y = Math.max(workArea.y, Math.min(now.y, workArea.y + workArea.height - 48));
    if (y !== now.y) one.win.setBounds({ x: now.x, y, width: one.width, height: one.height });
    one.moved({ x: now.x, y, right: workArea.x + workArea.width - now.x - one.width, top: y - workArea.y });
  }
  // Marvis takes a picture of the screen, and these don't belong in it.
  hide() {
    for (const one of this.all) {
      if (one.win.isDestroyed() || !one.win.isVisible()) continue;
      one.away = true;
      one.win.hide();
    }
  }
  back() {
    for (const one of this.all) {
      if (!one.away || one.win.isDestroyed()) continue;
      one.away = false;
      one.win.showInactive();
      one.send("pop:enter");
    }
  }
  // Marvis itself is closed. What was open is open again the next time.
  end() {
    for (const one of this.all) {
      one.ends = true;
      if (!one.win.isDestroyed()) one.win.destroy();
    }
    this.all.clear();
  }
  close(one) {
    this.all.delete(one);
    one.ends = true;
    if (one.win.isDestroyed()) return;
    one.send("pop:leave");
    setTimeout(() => one.win.isDestroyed() || one.win.destroy(), one.placed ? 190 : 0);
  }
}
// Shows the file in its folder. It never opens or runs one.
const reveal = (file) => shell.showItemInFolder(path.normalize(file));
module.exports = { PopWindows, free, reveal };
