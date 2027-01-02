// Does it start at all, and what does this Mac allow?
import fs from "node:fs";
import { picture, start, wait } from "./app.mjs";
const [app, pics] = process.argv.slice(2);
fs.mkdirSync(pics, { recursive: true });
const one = await start(app);
try {
  const bar = await one.page("bar.html");
  await wait(2500);
  console.log("main:", JSON.stringify(await one.main.run(`(() => { const e = require("electron"); return { version: e.app.getVersion(), name: e.app.getName(), path: e.app.getAppPath(), trusted: e.systemPreferences.isTrustedAccessibilityClient(false), screen: e.systemPreferences.getMediaAccessStatus("screen"), mic: e.systemPreferences.getMediaAccessStatus("microphone"), windows: e.BrowserWindow.getAllWindows().map((w) => [w.getTitle(), w.isVisible(), w.getBounds()]) }; })()`)));
  await bar.run(`marvis.send("command", "set a timer for 20 minutes")`);
  await wait(1500);
  console.log("bar:", JSON.stringify(await bar.run(`document.body.innerText.replace(/\\s+/g, " ").slice(0, 300)`)));
  picture(pics + "/first.png");
} finally {
  await one.stop();
  console.log("--- it said\n" + one.said().slice(-3500));
}
