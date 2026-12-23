// The tile that people drag into a list in System Settings.
const $ = (id) => document.getElementById(id);
let kind = "ctl";
$("tile").ondragstart = (event) => {
  event.preventDefault();
  marvis.send("drag");
};
// Dragging always has another way: Finder shows Marvis, and the + button
// below the list adds it.
$("tile").onclick = () => {
  $("text").textContent = tr(
    "Press + below the list, then choose Marvis. Finder shows where it is.",
  );
  marvis.send("reveal");
};
$("later").onclick = () => marvis.send("later");
marvis.on((name, state) => {
  if (name !== "access") return;
  const [input, screen] = $("pips").children;
  input.className = state.input === "ready" ? "now" : "";
  screen.className = state.screen === "ready" ? "now" : "";
});
marvis.invoke("setup", "helperKind").then(async (now) => {
  kind = now;
  const prefs = await marvis.invoke("settings");
  setPlatform(prefs.platform);
  setUiLanguage(prefs.locale);
  $("title").textContent = tr("Drag Marvis into the list");
  $("text").textContent = tr(
    kind === "ctl"
      ? "This turns on “Click and type”. Your Mac may ask for Touch ID."
      : "This turns on “See your screen”. If your Mac offers “Quit & Reopen”, choose it.",
  );
  $("later").textContent = tr("Not now");
  $("tile").setAttribute("aria-label", tr("Add Marvis to the list"));
});
