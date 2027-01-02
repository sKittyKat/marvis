// Puts Marvis.app into a disk image to give away, and the same as a zip.
//   node helper/mac/image.mjs <folder with Marvis.app> <where to>
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const [from, to] = process.argv.slice(2).map((one) => path.resolve(one));
const { version, productName: name } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../../package.json"), "utf8"));
const run = (file, args) => execFileSync(file, args, { stdio: ["ignore", "ignore", "inherit"] });
const shelf = path.join(from, "image");
fs.rmSync(shelf, { recursive: true, force: true });
fs.mkdirSync(shelf, { recursive: true });
fs.mkdirSync(to, { recursive: true });
run("ditto", [path.join(from, name + ".app"), path.join(shelf, name + ".app")]);
fs.symlinkSync("/Applications", path.join(shelf, "Applications"));
fs.writeFileSync(
  path.join(shelf, "First start.txt"),
  `1. Drag Marvis onto Applications.
2. Open Marvis from Applications. macOS says that it can't check who made it,
   because Marvis has no paid certificate from Apple. Press Done.
3. Open System Settings, Privacy & Security, scroll down to "Marvis was blocked"
   and press Open Anyway. That's only needed once for each version.
4. Marvis asks for Accessibility (to work in your apps), Screen Recording (to
   look at how something looks) and the microphone (to hear you).
5. For Claude, install Claude Code from claude.com/claude-code and sign in.
`,
);
const image = path.join(to, `${name}-${version}-mac-arm64.dmg`);
fs.rmSync(image, { force: true });
run("hdiutil", ["create", "-volname", name, "-srcfolder", shelf, "-fs", "HFS+", "-format", "ULFO", "-ov", image]);
const zip = path.join(to, `${name}-${version}-mac-arm64.zip`);
fs.rmSync(zip, { force: true });
run("ditto", ["-c", "-k", "--keepParent", path.join(from, name + ".app"), zip]);
fs.rmSync(shelf, { recursive: true, force: true });
const sums = [image, zip].map((file) => `${createHash("sha256").update(fs.readFileSync(file)).digest("hex")}  ${path.basename(file)}`).join("\n") + "\n";
fs.writeFileSync(path.join(to, "SHA256SUMS"), sums);
console.log(sums + [image, zip].map((file) => `${path.basename(file)} ${Math.round(fs.statSync(file).size / 1e6)} MB`).join("\n"));
