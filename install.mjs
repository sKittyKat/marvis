// Turns the app it's built on, once installed, into Marvis, or back.
//   node install.mjs                 back up, then install
//   node install.mjs --undo          put the first app back
//   node install.mjs --to <folder>   build a copy to try, without touching Windows
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const here = import.meta.dirname;
const me = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8"));
const name = me.productName;
// The app whose program files Marvis uses. Another version has other files.
const first = "Opensky";
const base = "0.9.12";

const undo = process.argv.includes("--undo");
const at = process.argv.indexOf("--to");
const trial = at > 0 ? path.resolve(process.argv[at + 1]) : null;
const { LOCALAPPDATA, APPDATA } = process.env;
const programs = {
  own: path.join(LOCALAPPDATA, "Programs", name),
  first: path.join(LOCALAPPDATA, "Programs", first.toLowerCase()),
};
const settings = {
  own: path.join(APPDATA, name),
  first: path.join(APPDATA, first),
};
const installed = fs.existsSync(programs.own) ? programs.own : programs.first;
let folder = trial ?? installed;
const file = (...parts) => path.join(folder, ...parts);

const kept = {
  code: path.join(here, "backup", `app-${base}.asar`),
  program: path.join(here, "backup", `${first}-${base}.exe`),
  files: path.join(here, "backup", "files"),
  windows: path.join(here, "backup", "windows"),
};
// What else has the first name in it. Electron looks for the part that handles
// crashes under the program's name.
const helper = (name) => `resources/controls/${name.toLowerCase()}-controls.exe`;
const others = {
  uninstaller: `Uninstall ${first}.exe`,
  updates: "resources/app-update.yml",
  licence: "resources/LICENSE",
  crashes: first + "_wer.dll",
  controls: helper(first),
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

const run = (file, args) =>
  execFileSync(file, args, { encoding: "utf8", windowsHide: true });
// The small programs in helper/ are built with the compiler of Windows.
function compile(source, to, refs = [], ...more) {
  const net = path.join(
    process.env.SystemRoot,
    "Microsoft.NET/Framework64/v4.0.30319",
  );
  run(path.join(net, "csc.exe"), [
    ...["/nologo", "/codepage:65001", "/optimize+", "/target:exe"],
    ...["/platform:x64", "/out:" + to, "/lib:" + path.join(net, "WPF")],
    ...refs.map((ref) => `/r:${ref}.dll`),
    ...[source, ...more].map((one) => path.join(here, "helper", one)),
  ]);
}
const powershell = (...args) =>
  run("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args]);
function windows(from, was, now, version, icon, ...more) {
  fs.mkdirSync(kept.windows, { recursive: true });
  const say = { from, to: folder, was, name: now, version, icon };
  process.stdout.write(
    powershell(
      ...["-File", path.join(here, "helper/windows.ps1")],
      ...Object.entries(say).flatMap(([key, value]) => ["-" + key, value]),
      ...["-kept", kept.windows, ...more],
    ),
  );
}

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
// Marvis's voice is too large for this repository, so its files come from the
// people who made them, once. Each has to be exactly the file that was tested.
async function voice() {
  const list = JSON.parse(fs.readFileSync(path.join(here, "helper/voice.json"), "utf8"));
  const shelf = path.join(here, "backup", "voice");
  fs.mkdirSync(shelf, { recursive: true });
  const get = async (url, size, digest, to) => {
    if (fs.existsSync(to) && sha(fs.readFileSync(to)) === digest) return;
    console.log(`Downloading ${path.basename(to)}, ${(size / 1e6).toFixed(1)} MB, from ${new URL(url).host}`);
    const res = await fetch(url);
    if (!res.ok) throw Error(`${url} answered ${res.status}`);
    const data = Buffer.from(await res.arrayBuffer());
    if (sha(data) !== digest) throw Error(`${path.basename(to)} isn’t the file it should be`);
    put(data, to);
  };
  const { program } = list;
  const zip = path.join(shelf, "program.zip");
  await get(program.url, program.size, program.sha256, zip);
  for (const [file, [from, size, digest]] of Object.entries(list.files))
    await get(list.from + from, size, digest, path.join(shelf, file));
  const to = file("resources/voice");
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to);
  // -m, because the dates in it aren't ones that Windows can store.
  run(path.join(process.env.SystemRoot, "System32/tar.exe"), ["-xmf", zip, "-C", to, "--strip-components=1"]);
  for (const one of Object.keys(list.files)) fs.copyFileSync(path.join(shelf, one), path.join(to, one));
  fs.copyFileSync(path.join(here, "helper/voice.yaml"), path.join(to, "voice.yaml"));
  fs.copyFileSync(path.join(here, "helper/voice.txt"), path.join(to, "NOTICE.txt"));
}
// The programs and the settings go to folders with the other name, or neither.
function move(from, to) {
  const pairs = [
    [programs[from], programs[to]],
    [settings[from], settings[to]],
  ];
  const done = [];
  for (const [a, b] of pairs) {
    if (!fs.existsSync(a) || a === b) continue;
    if (fs.existsSync(b)) {
      if (a === programs[from]) throw Error(`There is already something in ${b}`);
      console.log(`${b} is used as it is, and ${a} stays.`);
      continue;
    }
    try {
      fs.renameSync(a, b);
      done.push([a, b]);
    } catch (error) {
      for (const [a, b] of done.reverse()) fs.renameSync(b, a);
      throw Error(`Couldn’t rename ${a}. Close what is open in it, then run this again.`, { cause: error });
    }
  }
  folder = programs[to];
}

if (trial && !fs.existsSync(file("resources/app.asar")))
  fs.cpSync(installed, trial, { recursive: true });
if (!fs.existsSync(file("resources/app.asar")))
  throw Error(`Install ${first} ${base} first. Marvis uses its program files.`);
const open = powershell(
  "-Command",
  `@(Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith('${folder.replaceAll("'", "''")}\\') }).Count`,
);
if (Number(open))
  throw Error(`${name} is still open. Quit it, then run this again.`);

const from = folder;
const current = read(file("resources/app.asar"));
if (undo && untouched(current)) console.log(`${first} is already the original.`);
else if (undo) {
  if (!trial) move("own", "first");
  for (const one of Object.values(others)) {
    fs.mkdirSync(path.dirname(file(one)), { recursive: true });
    put(fs.readFileSync(path.join(kept.files, one)), file(one));
  }
  put(fs.readFileSync(kept.program), file(first + ".exe"));
  put(fs.readFileSync(kept.code), file("resources/app.asar"));
  for (const one of [name + ".exe", name + "_wer.dll", helper(name), "resources/remove.ps1", "resources/logo.ico"])
    fs.rmSync(file(one), { force: true });
  for (const one of ["resources/hands", "resources/voice"])
    fs.rmSync(file(one), { recursive: true, force: true });
  if (!trial) windows(from, name, first, base, file(first + ".exe"), "-back");
  console.log(`${first} is back as it was.`);
} else {
  // Everything that will be needed to go back is kept before anything changes.
  if (untouched(current)) {
    if (versionOf(current) !== base)
      throw Error(
        `Marvis uses ${first} ${base}, and this is ${versionOf(current)}. Nothing was changed.`,
      );
    keep(file("resources/app.asar"), kept.code);
  }
  if (fs.existsSync(file(first + ".exe"))) keep(file(first + ".exe"), kept.program);
  for (const one of Object.values(others))
    if (fs.existsSync(file(one))) keep(file(one), path.join(kept.files, one));
  for (const one of [kept.code, kept.program, ...Object.values(others).map((one) => path.join(kept.files, one))])
    if (!fs.existsSync(one)) throw Error(`${one} is missing. Nothing was changed.`);

  const icon = path.join(here, "assets/icon.ico");
  const work = file("new");
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work);
  const made = {};
  try {
    const maker = path.join(work, "maker.exe");
    compile("program.cs", maker);
    const program = name + ".exe";
    // The program file is large, so it's only made again for a reason.
    const sources = ["helper/program.cs", "assets/icon.ico", "package.json"];
    const time = fs.existsSync(file(program)) && fs.statSync(file(program)).mtimeMs;
    if (sources.some((one) => fs.statSync(path.join(here, one)).mtimeMs > time)) {
      made[program] = "program.exe";
      run(maker, [kept.program, path.join(work, "program.exe"), icon, program, name, name, me.version]);
    }
    made[helper(name)] = "controls.exe";
    run(maker, [
      ...[path.join(kept.files, others.controls), path.join(work, "controls.exe"), "-"],
      ...[path.basename(helper(name)), name + " screen controls", name, me.version],
    ]);
    made["resources/hands/marvis-hands.exe"] = "hands.exe";
    compile("hands.cs", path.join(work, "hands.exe"), [
      ...["UIAutomationClient", "UIAutomationTypes", "WindowsBase"],
      ...["System.Web.Extensions", "System.Data", "System.Drawing", "System.Windows.Forms"],
    ], "shield.cs", "programs.cs", "around.cs");
    made["resources/hands/marvis-play.exe"] = "play.exe";
    compile("play.cs", path.join(work, "play.exe"), ["System.Web.Extensions", "System.Drawing"], "shield.cs");
    made["resources/hands/marvis-keep.exe"] = "keep.exe";
    compile("keep.cs", path.join(work, "keep.exe"));
    // This one is built already. Its source needs tools that few people have.
    made["resources/hands/marvis-glass.exe"] = "glass.exe";
    fs.copyFileSync(path.join(here, "helper/glass/marvis-glass.exe"), path.join(work, "glass.exe"));
    made["resources/app.asar"] = "app.asar";
    fs.writeFileSync(path.join(work, "app.asar"), pack(read(kept.code)));
    if (!trial && folder !== programs.own) move("first", "own");
    fs.rmSync(file("resources/hands"), { recursive: true, force: true });
    for (const [to, one] of Object.entries(made)) {
      fs.mkdirSync(path.dirname(file(to)), { recursive: true });
      fs.renameSync(file("new", one), file(to));
    }
  } finally {
    fs.rmSync(file("new"), { recursive: true, force: true });
  }
  fs.copyFileSync(icon, file("resources/logo.ico"));
  fs.copyFileSync(path.join(here, "helper/remove.ps1"), file("resources/remove.ps1"));
  fs.copyFileSync(path.join(kept.files, others.crashes), file(name + "_wer.dll"));
  for (const one of [first + ".exe", ...Object.values(others)])
    fs.rmSync(file(one), { force: true });
  fs.copyFileSync(path.join(here, "LICENSE"), file(others.licence));
  await voice().catch((error) => {
    fs.rmSync(file("resources/voice"), { recursive: true, force: true });
    console.log(`Without its own voice for now: ${error.message.split("\n")[0]}. A voice of Windows speaks instead. Run this again to try once more.`);
  });
  if (!trial) windows(from, first, name, me.version, file("resources/logo.ico"));
  console.log(`${name} ${me.version} is in ${folder}`);
}
