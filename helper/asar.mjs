import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

// An asar is a list of files as JSON, then the files one after another.
export function read(file) {
  const all = fs.readFileSync(file);
  const list = JSON.parse(all.toString("utf8", 16, 16 + all.readUInt32LE(12)));
  return { list, body: all.subarray(8 + all.readUInt32LE(4)) };
}
export function* files(node, name = "") {
  for (const [key, entry] of Object.entries(node.files)) {
    const full = name ? name + "/" + key : key;
    if (entry.files) yield* files(entry, full);
    else if (!entry.unpacked && !entry.link) yield [full, entry];
  }
}
export const contents = ({ body }, entry) =>
  body.subarray(Number(entry.offset), Number(entry.offset) + entry.size);
export const sha = (data) => createHash("sha256").update(data).digest("hex");
function integrity(data) {
  const blockSize = 4194304;
  const blocks = [];
  for (let i = 0; i < data.length || !i; i += blockSize)
    blocks.push(sha(data.subarray(i, i + blockSize)));
  return { algorithm: "SHA256", hash: sha(data), blockSize, blocks };
}
// Everything here in app/ and assets/, with the libraries of the original.
export function pack(asar, here) {
  const tree = (dir) => ({
    files: Object.fromEntries(
      fs
        .readdirSync(dir, { withFileTypes: true })
        .map((e) => [
          e.name,
          e.isDirectory()
            ? tree(path.join(dir, e.name))
            : { from: path.join(dir, e.name) },
        ]),
    ),
  });
  const list = {
    files: {
      app: tree(path.join(here, "app")),
      assets: tree(path.join(here, "assets")),
      node_modules: structuredClone(asar.list.files.node_modules),
      "package.json": { from: path.join(here, "package.json") },
    },
  };
  const bodies = [];
  let offset = 0;
  for (const [, entry] of files(list)) {
    let data;
    if (entry.from) {
      data = fs.readFileSync(entry.from);
      delete entry.from;
      Object.assign(entry, { size: data.length, integrity: integrity(data) });
    } else data = contents(asar, entry);
    entry.offset = String(offset);
    offset += data.length;
    bodies.push(data);
  }
  const json = Buffer.from(JSON.stringify(list));
  const padded = Math.ceil(json.length / 4) * 4;
  const head = Buffer.alloc(16 + padded);
  head.writeUInt32LE(4, 0);
  head.writeUInt32LE(8 + padded, 4);
  head.writeUInt32LE(4 + padded, 8);
  head.writeUInt32LE(json.length, 12);
  json.copy(head, 16);
  return Buffer.concat([head, ...bodies]);
}
// What Electron compares before it runs any of it: the list at the beginning.
export function headerHash(file) {
  const all = fs.readFileSync(file);
  return sha(all.subarray(16, 16 + all.readUInt32LE(12)));
}
