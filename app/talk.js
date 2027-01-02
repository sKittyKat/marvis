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
// The same keys as a Mac numbers them.
const macCodes = { 0x20: 49, 0x0d: 36, 0x09: 48, 0x25: 123, 0x26: 126, 0x27: 124, 0x28: 125, 0x70: 122, 0x71: 120, 0x72: 99, 0x73: 118, 0x74: 96, 0x75: 97, 0x76: 98, 0x77: 100, 0x78: 101, 0x79: 109, 0x7a: 103, 0x7b: 111, 0x7c: 105, 0x7d: 107, 0x7e: 113, 0x7f: 106, 0x80: 64, 0x81: 79, 0x82: 80, 0x83: 90 };
[0, 11, 8, 2, 14, 3, 5, 4, 34, 38, 40, 37, 46, 45, 31, 35, 12, 15, 1, 17, 32, 9, 13, 7, 16, 6].forEach((code, i) => (macCodes[65 + i] = code));
[29, 18, 19, 20, 21, 23, 22, 26, 28, 25].forEach((code, i) => (macCodes[48 + i] = code));
let state;
function isDown(code) {
  if (process.platform === "darwin") {
    state ??= require("koffi").load("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics").func("bool CGEventSourceKeyState(int, uint16_t)");
    return macCodes[code] !== undefined && state(1, macCodes[code]);
  }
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
