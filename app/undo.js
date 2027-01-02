// “Undo that”: what the last request changed goes back, also when it was many
// steps: in Photoshop, Illustrator, InDesign and After Effects through their own
// history, files through the copies that were kept first.
const second = 1000;
const line = (text, length) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, length);
const names = { photoshop: "Photoshop", illustrator: "Illustrator", indesign: "InDesign", aftereffects: "After Effects" };
const mark = "Before Marvis";

// A snapshot in the History panel. Only the last three of them stay.
const snapshot = `(function () {
  if (!app.documents.length) return "";
  var doc = app.activeDocument, mine = [], i;
  for (i = 0; i < doc.historyStates.length; i++) if (doc.historyStates[i].snapshot && doc.historyStates[i].name.indexOf("${mark}") === 0) mine.push(doc.historyStates[i].name);
  while (mine.length > 2) {
    try { var gone = new ActionDescriptor(), one = new ActionReference(); one.putName(charIDToTypeID("SnpS"), mine.shift()); gone.putReference(charIDToTypeID("null"), one); executeAction(charIDToTypeID("Dlt "), gone, DialogModes.NO); } catch (e) { break; }
  }
  var d = new ActionDescriptor(), to = new ActionReference(), at = new ActionReference();
  to.putClass(charIDToTypeID("SnpS")); d.putReference(charIDToTypeID("null"), to);
  at.putProperty(charIDToTypeID("HstS"), charIDToTypeID("CrnH")); d.putReference(charIDToTypeID("From"), at);
  d.putString(charIDToTypeID("Nm  "), NAME); d.putEnumerated(charIDToTypeID("Usng"), charIDToTypeID("HstS"), charIDToTypeID("FllD"));
  executeAction(charIDToTypeID("Mk  "), d, DialogModes.NO);
  return doc.name;
})()`;
const scripts = {
  before: {
    photoshop: (name) => snapshot.replace("NAME", JSON.stringify(name)),
    illustrator: () => `app.documents.length ? app.activeDocument.name : ""`,
    indesign: () => `app.documents.length ? app.activeDocument.undoHistory.length + "|" + app.activeDocument.name : ""`,
    aftereffects: () => `app.project && app.project.file ? app.project.file.name : "project"`,
  },
  back: {
    photoshop: ({ name, doc }) => `(function () { var d; try { d = app.documents.getByName(${JSON.stringify(doc)}); } catch (e) { return "gone"; } app.activeDocument = d; for (var i = d.historyStates.length - 1; i >= 0; i--) if (d.historyStates[i].snapshot && d.historyStates[i].name === ${JSON.stringify(name)}) { d.activeHistoryState = d.historyStates[i]; return "ok"; } return "gone"; })()`,
    illustrator: ({ count, doc }) => `(function () { if (!app.documents.length || app.activeDocument.name !== ${JSON.stringify(doc)}) return "gone"; for (var i = 0; i < ${count}; i++) app.undo(); app.redraw(); return "ok"; })()`,
    indesign: ({ before, doc }) => `(function () { if (!app.documents.length || app.activeDocument.name !== ${JSON.stringify(doc)}) return "gone"; var d = app.activeDocument, i = 0; while (d.undoHistory.length > ${before} && i++ < 200) d.undo(); return "ok"; })()`,
    // The helper puts a group around every script, and undoing inside one isn't allowed.
    aftereffects: ({ count }) => `app.endUndoGroup(); for (var i = 0; i < ${count}; i++) app.executeCommand(16); app.beginUndoGroup("Marvis"); "ok"`,
  },
};
const wishes = /^(?:(?:please|no|nope|oh no|wait|hey|marvis|ok(?:ay)?)[, ]+)*(?:(?:can|could) you )?(?:undo|revert|take back|roll back|cancel out|batalkan) ?(?:that|it|this|all(?: of)?(?: that| it)?|everything|your (?:last )?(?:step|steps|change|changes|work)|the last (?:step|change|thing|changes)(?: you (?:did|made))?|what(?:ever)? you (?:just )?(?:did|changed|made)|the changes(?: you (?:just )?made)?|(?:everything|all) you (?:just )?did|yang tadi|tadi)?[.! ]*(?:please)?[.! ]*$|^(?:please )?(?:put|change|turn|make) (?:it|that|everything) back(?: (?:the way|how|like|to (?:how|what)) it was(?: before)?)?[.! ]*$/i;

class Undo {
  constructor({ hands, copies, now = Date.now }) {
    Object.assign(this, { hands, copies, now });
  }
  // The newest request that changed something is the one that counts.
  open(key, asked) {
    if (this.did?.key !== key) this.did = { key, asked, at: this.now(), apps: new Map(), files: new Map() };
    this.did.last = this.now();
    return this.did;
  }
  // Before the first script of a request that changes a document.
  async before(app, key, asked, { signal } = {}) {
    if (!names[app]) return;
    const did = this.open(key, asked);
    const known = did.apps.get(app);
    if (known) return void known.count++;
    const name = `${mark} ${new Date(this.now()).toLocaleTimeString("en-GB")}`;
    const text = (await this.hands.ask("script", { app, code: scripts.before[app](name) }, { signal, limit: 20000 }).catch(() => ({}))).text || "";
    if (!text) return;
    const at = app === "indesign" ? text.indexOf("|") : -1;
    did.apps.set(app, { name, count: 1, before: Number(text.slice(0, Math.max(0, at))) || 0, doc: text.slice(at + 1) });
  }
  // Files that a script was about to change.
  files(key, asked, kept) {
    if (!kept?.length) return;
    const did = this.open(key, asked);
    for (const one of kept) if (!did.files.has(one.file.toLowerCase())) did.files.set(one.file.toLowerCase(), one);
  }
  // Plain “undo” soon after his own work means that work. Later it's theirs.
  knows(text) {
    const { did } = this;
    if (!did || !(did.apps.size || did.files.size) || !wishes.test(text.trim())) return false;
    const bare = /^\W*(?:please )?undo[.! ]*$/i.test(text);
    return this.now() - did.last < (bare ? 90 : 900) * second;
  }
  async back({ signal } = {}) {
    const { did } = this;
    this.did = undefined;
    const good = [],
      bad = [];
    for (const [app, one] of did.apps) {
      const { text } = await this.hands.ask("script", { app, code: scripts.back[app](one) }, { signal, limit: 30000 }).catch((error) => ({ text: error.message }));
      (text === "ok" ? good : bad).push(app === "aftereffects" ? names[app] : `“${line(one.doc, 40)}” in ${names[app]}`);
    }
    let files = 0;
    for (const one of did.files.values())
      try {
        await this.copies.back(one.id, { replace: true });
        files++;
      } catch {
        bad.push(`“${one.file.split(/[\\/]/).at(-1)}”`);
      }
    if (files) good.push(files === 1 ? `“${[...did.files.values()][0].file.split(/[\\/]/).at(-1)}”` : `${files} files`);
    const both = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]);
    const words = good.length ? `Undone. ${both(good)} ${good.length > 1 || files > 1 ? "are" : "is"} how ${good.length > 1 || files > 1 ? "they were" : "it was"} before “${line(did.asked, 60)}”.` : "";
    const rest = bad.length ? ` I couldn’t put ${both(bad)} back.` : "";
    return (words + rest).trim() || undefined;
  }
}
module.exports = { Undo, undoes: wishes };
