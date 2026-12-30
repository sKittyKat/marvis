// Push to talk: the microphone is only open while a key is held down. The system
// tells when the shortcut is pressed, but not when it's let go of, so the key is
// looked at until then, and at no other time.
const { parse } = require("./hotkey");

const codes = { Space: 0x20, Enter: 0x0d, Tab: 0x09, Left: 0x25, Up: 0x26, Right: 0x27, Down: 0x28 };
function codeOf(value) {
  const key = parse(value, process.platform, { alone: true })?.key;
  if (!key) return;
  return /^F\d+$/.test(key) ? 0x6f + Number(key.slice(1)) : codes[key] ?? key.charCodeAt(0);
}
let state;
function isDown(code) {
  state ??= require("koffi").load("user32.dll").func("short __stdcall GetAsyncKeyState(int)");
  return (state(code) & 0x8000) !== 0;
}
const longest = 120000;
class Talk {
  // `start` and `end` are called once for each time the key is held.
  constructor({ start, end, down = isDown, now = Date.now, every = 20 }) {
    Object.assign(this, { start, end, down, now, every });
  }
  get held() {
    return !!this.timer;
  }
  press(value) {
    const code = codeOf(value);
    // A held key can say that it's pressed again and again.
    if (this.timer || !code) return;
    this.at = this.now();
    this.timer = setInterval(() => {
      const ms = this.now() - this.at;
      if (this.down(code) && ms < longest) return;
      clearInterval(this.timer);
      this.timer = undefined;
      this.end({ ms });
    }, this.every);
    this.start();
  }
}
module.exports = { Talk, codeOf, isDown };
