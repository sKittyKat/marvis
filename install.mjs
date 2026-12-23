// Turns the installed Opensky 0.9.12 into Marvis, or back.
//   node install.mjs                 back up, then install
//   node install.mjs --undo          put Opensky back
//   node install.mjs --to <folder>   build a copy to try, without touching Windows
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const here = import.meta.dirname;
const at = process.argv.indexOf("--to");
const trial = at > 0 ? path.resolve(process.argv[at + 1]) : null;
const undo = process.argv.includes("--undo");
const installed = path.join(process.env.LOCALAPPDATA, "Programs", "opensky");
const folder = trial ?? installed;
const me = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8"));
const name = me.productName;
// What Marvis is built on. Another version has other files.
const base = "0.9.12";
const program = path.join(folder, name + ".exe");
const original = path.join(folder, "Opensky.exe");
// Electron looks for the part that handles crashes under the program's name.
const crashes = (name) => path.join(folder, name + "_wer.dll");
const code = path.join(folder, "resources/app.asar");
const helper = path.join(folder, "resources/hands");
const icon = path.join(folder, "resources/logo.ico");
const kept = {
  code: path.join(here, "backup", `app-${base}.asar`),
  program: path.join(here, "backup", `Opensky-${base}.exe`),
};

// An asar is a list of files as JSON, then the files one after another.
function read(file) {
  const all = fs.readFileSync(file);
  const list = JSON.parse(all.toString("utf8", 16, 16 + all.readUInt32LE(12)));
  return { list, body: all.subarray(8 + all.readUInt32LE(4)) };
}
function* files(node, name = "") {
  for (const [key, entry] of Object.entries(node.files)) {
    const full = name ? name + "/" + key : key;
    if (entry.files) yield* files(entry, full);
    else if (!entry.unpacked && !entry.link) yield [full, entry];
  }
}
const contents = ({ body }, entry) =>
  body.subarray(Number(entry.offset), Number(entry.offset) + entry.size);
const sha = (data) => createHash("sha256").update(data).digest("hex");
function integrity(data) {
  const blockSize = 4194304;
  const blocks = [];
  for (let i = 0; i < data.length || !i; i += blockSize)
    blocks.push(sha(data.subarray(i, i + blockSize)));
  return { algorithm: "SHA256", hash: sha(data), blockSize, blocks };
}
// Everything here in app/ and assets/, with the libraries of the original.
function pack(asar) {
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

// The two small programs in helper/ are built with the compiler of Windows.
const run = (file, args) =>
  execFileSync(file, args, { encoding: "utf8", windowsHide: true });
function compile(source, to, refs = []) {
  const net = path.join(
    process.env.SystemRoot,
    "Microsoft.NET/Framework64/v4.0.30319",
  );
  run(path.join(net, "csc.exe"), [
    ...["/nologo", "/codepage:65001", "/optimize+", "/target:exe"],
    ...["/platform:x64", "/out:" + to, "/lib:" + path.join(net, "WPF")],
    ...refs.map((ref) => `/r:${ref}.dll`),
    path.join(here, "helper", source),
  ]);
}
const powershell = (...args) =>
  run("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args]);
const windows = (from, to, name, icon, version) =>
  process.stdout.write(
    powershell("-File", path.join(here, "helper/windows.ps1"), from, to, icon, name, version),
  );

// Written beside it first, so a failure never leaves half a file.
function put(data, file) {
  fs.writeFileSync(file + ".new", data);
  fs.renameSync(file + ".new", file);
}
// A copy that is the same to the last byte, or none.
function keep(from, to) {
  if (fs.existsSync(to)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to + ".new");
  if (sha(fs.readFileSync(to + ".new")) !== sha(fs.readFileSync(from)))
    throw Error("The backup doesn’t match. Nothing was changed.");
  fs.renameSync(to + ".new", to);
}
const versionOf = (asar) =>
  JSON.parse(contents(asar, asar.list.files["package.json"])).version;
const untouched = (asar) => !asar.list.files.app.files["claude.js"];

if (trial && !fs.existsSync(code))
  fs.cpSync(installed, trial, { recursive: true });
if (!fs.existsSync(code))
  throw Error(`Install Opensky ${base} first. Marvis is built on it.`);
const open = powershell(
  "-Command",
  `@(Get-Process Opensky, ${name} -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '${folder.replaceAll("'", "''")}\\*' }).Count`,
);
if (Number(open))
  throw Error(`${name} is still open. Quit it, then run this again.`);

const current = read(code);
if (undo) {
  if (untouched(current)) console.log("Opensky is already the original.");
  else {
    put(fs.readFileSync(kept.program), original);
    put(fs.readFileSync(kept.code), code);
    fs.rmSync(program, { force: true });
    fs.rmSync(crashes(name), { force: true });
    fs.rmSync(helper, { recursive: true, force: true });
    if (!trial) windows(program, original, "Opensky", original, base);
    fs.rmSync(icon, { force: true });
    console.log("Opensky is back as it was.");
  }
} else {
  if (untouched(current)) {
    if (versionOf(current) !== base)
      throw Error(
        `Marvis is built on Opensky ${base}, and this is ${versionOf(current)}. Nothing was changed.`,
      );
    keep(code, kept.code);
  }
  if (fs.existsSync(original)) keep(original, kept.program);
  const result = pack(read(kept.code));
  // The program file is large, so it's only made again for a reason.
  const sources = ["helper/program.cs", "assets/icon.ico", "package.json"];
  const made = fs.existsSync(program) && fs.statSync(program).mtimeMs;
  if (sources.some((file) => fs.statSync(path.join(here, file)).mtimeMs > made)) {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "marvis-"));
    try {
      const maker = path.join(work, "program.exe");
      compile("program.cs", maker);
      run(maker, [kept.program, program + ".new", path.join(here, "assets/icon.ico"), name, me.version]);
      fs.renameSync(program + ".new", program);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
      fs.rmSync(program + ".new", { force: true });
    }
  }
  fs.rmSync(helper, { recursive: true, force: true });
  fs.mkdirSync(helper, { recursive: true });
  compile("hands.cs", path.join(helper, "marvis-hands.exe"), [
    ...["UIAutomationClient", "UIAutomationTypes", "WindowsBase"],
    ...["System.Web.Extensions", "System.Data"],
  ]);
  if (fs.existsSync(crashes("Opensky"))) fs.copyFileSync(crashes("Opensky"), crashes(name));
  put(result, code);
  fs.copyFileSync(path.join(here, "assets/icon.ico"), icon);
  fs.rmSync(original, { force: true });
  if (!trial) windows(original, program, name, icon, me.version);
  console.log(`${name} ${me.version} is in ${folder}`);
}
