const { crc32, inflateRawSync } = require("node:zlib");

// Reads the files in a ZIP file, in memory. A skill somebody made comes as one,
// so nothing in it is trusted: not its sizes, and not its names.
const damaged = () => Error("That ZIP file is damaged.");
// A name inside of it as a path below a folder, or nothing.
function safePath(name) {
  const parts = String(name ?? "").replace(/\\/g, "/").split("/").filter((part) => part && part !== ".");
  const bad = (part) => part === ".." || part.length > 100 || /[<>:"|?*\u0000-\u001f]|[. ]$/.test(part) || /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part);
  if (!parts.length || parts.some(bad) || /^\/|^[a-z]:/i.test(name)) return;
  const path = parts.join("/");
  return path.length > 180 ? undefined : path;
}
// `wanted` gets a path and a size, and says whether to unpack that one.
function unzip(data, { wanted = () => true, most = 5000, bytes = 60e6 } = {}) {
  let end = data.length - 22;
  const first = Math.max(0, end - 65535);
  while (end >= first && data.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < first) throw Error("That isn’t a ZIP file.");
  const count = data.readUInt16LE(end + 10);
  let at = data.readUInt32LE(end + 16);
  if (count > most || at === 0xffffffff) throw Error("That ZIP file is too big.");
  const files = [];
  const left = [];
  try {
    for (let i = 0; i < count; i++) {
      if (data.readUInt32LE(at) !== 0x02014b50) throw damaged();
      const [flags, method] = [data.readUInt16LE(at + 8), data.readUInt16LE(at + 10)];
      const [sum, packed, size] = [16, 20, 24].map((more) => data.readUInt32LE(at + more));
      const [name, extra, comment] = [28, 30, 32].map((more) => data.readUInt16LE(at + more));
      const link = ((data.readUInt32LE(at + 38) >>> 16) & 0o170000) === 0o120000;
      const start = data.readUInt32LE(at + 42);
      const called = data.toString("utf8", at + 46, at + 46 + name);
      at += 46 + name + extra + comment;
      if (/[\\/]$/.test(called)) continue;
      const path = safePath(called);
      if (!path || link || !wanted(path, size)) {
        left.push(called.slice(0, 200));
        continue;
      }
      if (flags & 1) throw Error("That ZIP file has a password.");
      if ((bytes -= size) < 0) throw Error("That ZIP file is too big.");
      if (data.readUInt32LE(start) !== 0x04034b50 || ![0, 8].includes(method)) throw damaged();
      const from = start + 30 + data.readUInt16LE(start + 26) + data.readUInt16LE(start + 28);
      const raw = data.subarray(from, from + packed);
      const body = method ? inflateRawSync(raw, { maxOutputLength: size || 1 }) : raw;
      if (body.length !== size || crc32(body) !== sum) throw damaged();
      files.push({ path, data: Buffer.from(body) });
    }
  } catch (error) {
    // Reading past the end, or more in it than it said.
    throw /ZIP/.test(error.message) ? error : damaged();
  }
  return { files, left };
}
module.exports = { unzip, safePath };
