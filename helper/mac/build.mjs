// Makes Marvis.app for Macs with an Apple chip. Run it on a Mac:
//   node helper/mac/build.mjs <folder>
// It gets the app that Marvis is built on, once, checks it, and puts Marvis in.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { headerHash, pack, read } from "../asar.mjs";

const here = path.resolve(import.meta.dirname, "../..");
const me = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8"));
const name = me.productName;
const first = "Opensky";
const base = {
  url: "https://github.com/saadkamal/opensky/releases/download/v0.9.12/Opensky-0.9.12-mac-arm64.zip",
  sha256: "20fcca18566ca633e760ca6644f3c69912b61fb8f39f7617c4e990fe192ca045",
};
const id = "io.github.skittykat.marvis";
const out = path.resolve(process.argv[2] || path.join(here, "build"));
const run = (file, args, options) => execFileSync(file, args, { encoding: "utf8", ...options });

if (process.platform !== "darwin") throw Error("This needs a Mac.");
fs.mkdirSync(out, { recursive: true });

// ---- The app it is built on
const shelf = path.join(here, "backup");
fs.mkdirSync(shelf, { recursive: true });
const zip = path.join(shelf, path.basename(base.url));
const sha = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
if (!fs.existsSync(zip) || sha(zip) !== base.sha256) {
  console.log(`Downloading ${path.basename(zip)}`);
  const res = await fetch(base.url);
  if (!res.ok) throw Error(`${base.url} answered ${res.status}`);
  fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  if (sha(zip) !== base.sha256) throw Error("That isn’t the file it should be.");
}
const app = path.join(out, name + ".app");
fs.rmSync(app, { recursive: true, force: true });
const raw = path.join(out, "raw");
fs.rmSync(raw, { recursive: true, force: true });
run("ditto", ["-x", "-k", zip, raw]);
fs.renameSync(path.join(raw, first + ".app"), app);
fs.rmSync(raw, { recursive: true, force: true });
const at = (...parts) => path.join(app, "Contents", ...parts);

// ---- Its name, everywhere macOS and Electron look for it
const plist = (file, sets) => {
  for (const [key, value] of Object.entries(sets)) {
    try {
      run("plutil", ["-replace", key, "-string", value, file]);
    } catch (error) {
      throw Error(`Couldn’t set ${key} in ${file}`, { cause: error });
    }
  }
};
fs.renameSync(at("MacOS", first), at("MacOS", name));
for (const one of fs.readdirSync(at("Frameworks")).filter((one) => one.startsWith(first + " Helper"))) {
  const now = one.replace(first, name);
  fs.renameSync(at("Frameworks", one), at("Frameworks", now));
  const program = now.replace(/\.app$/, "");
  const inside = at("Frameworks", now, "Contents");
  fs.renameSync(path.join(inside, "MacOS", one.replace(/\.app$/, "")), path.join(inside, "MacOS", program));
  const kind = /\((\w+)\)/.exec(now)?.[1];
  plist(path.join(inside, "Info.plist"), { CFBundleName: program, CFBundleDisplayName: program, CFBundleExecutable: program, CFBundleIdentifier: `${id}.helper${kind ? "." + kind : ""}` });
}
const asar = at("Resources", "app.asar");
const original = read(asar);
fs.writeFileSync(asar, pack(original, here));
plist(at("Info.plist"), {
  CFBundleName: name,
  CFBundleDisplayName: name,
  CFBundleExecutable: name,
  CFBundleIdentifier: id,
  CFBundleShortVersionString: me.version,
  CFBundleVersion: me.version,
  CFBundleIconFile: "icon.icns",
  NSMicrophoneUsageDescription: "Marvis listens while voice control is on. What you say becomes text on this Mac.",
  NSAppleEventsUsageDescription: "Marvis works in your apps through their own scripting, such as Photoshop, Word or Finder.",
  // Electron checks the app's own files against this.
  "ElectronAsarIntegrity.Resources/app\\.asar.hash": headerHash(asar),
});
fs.rmSync(at("Resources", "app-update.yml"), { force: true });

// ---- The icon
const icons = path.join(out, "icon.iconset");
fs.rmSync(icons, { recursive: true, force: true });
fs.mkdirSync(icons);
for (const size of [16, 32, 128, 256, 512])
  for (const scale of [1, 2]) run("sips", ["-z", String(size * scale), String(size * scale), path.join(here, "assets/icon.png"), "--out", path.join(icons, `icon_${size}x${size}${scale > 1 ? "@2x" : ""}.png`)], { stdio: "ignore" });
run("iconutil", ["-c", "icns", icons, "-o", at("Resources", "icon.icns")]);
fs.rmSync(icons, { recursive: true, force: true });

// ---- What works in other apps
const source = path.join(here, "helper/mac/hands.swift");
if (!process.env.SKIP_HANDS) {
  fs.mkdirSync(at("Resources", "hands"), { recursive: true });
  run("swiftc", ["-O", "-swift-version", "5", "-target", "arm64-apple-macos13.0", "-o", at("Resources", "hands", "marvis-hands"), source], { stdio: "inherit" });
}

// ---- Marvis's own voices, from the people who made them
const list = JSON.parse(fs.readFileSync(path.join(here, "helper/voice.json"), "utf8"));
const voices = path.join(shelf, "voice");
fs.mkdirSync(voices, { recursive: true });
const get = async (url, digest, to) => {
  if (fs.existsSync(to) && sha(to) === digest) return to;
  console.log(`Downloading ${path.basename(to)}`);
  const res = await fetch(url);
  if (!res.ok) throw Error(`${url} answered ${res.status}`);
  fs.writeFileSync(to, Buffer.from(await res.arrayBuffer()));
  if (sha(to) !== digest) throw Error(`${path.basename(to)} isn’t the file it should be`);
  return to;
};
const packed = await get(list.mac.url, list.mac.sha256, path.join(voices, "program-mac.tar.gz"));
fs.mkdirSync(at("Resources", "voice"));
run("tar", ["-xzf", packed, "-C", at("Resources", "voice"), "--strip-components=1"]);
for (const [file, [from, , digest]] of Object.entries(list.files)) fs.copyFileSync(await get(list.from + from, digest, path.join(voices, file)), at("Resources", "voice", file));
fs.copyFileSync(path.join(here, "helper/voice.yaml"), at("Resources", "voice", "voice.yaml"));
fs.copyFileSync(path.join(here, "helper/voice.txt"), at("Resources", "voice", "NOTICE.txt"));
fs.chmodSync(at("Resources", "voice", "pocket-tts"), 0o755);

// ---- Signed without a certificate, as Macs with an Apple chip run nothing unsigned
const rights = path.join(here, "helper/mac/rights.plist");
const sign = (file, more = []) => run("codesign", ["--force", "--sign", "-", "--timestamp=none", ...more, file], { stdio: ["ignore", "pipe", "pipe"] });
for (const one of fs.globSync("Resources/**/*", { cwd: at() }).map((one) => at(one)))
  // The libraries in it keep the signature they came with.
  if (fs.statSync(one).isFile() && !/\.(?:node|dylib)$/.test(one) && /Mach-O/.test(run("file", ["-b", one]))) sign(one, ["--entitlements", rights]);
for (const one of fs.readdirSync(at("Frameworks"))) sign(at("Frameworks", one), /Helper/.test(one) ? ["--entitlements", rights] : ["--deep"]);
sign(app, ["--entitlements", rights]);
run("codesign", ["--verify", "--deep", "--strict", app], { stdio: "inherit" });
console.log(`${name} ${me.version} is in ${app}`);
