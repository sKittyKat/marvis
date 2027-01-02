const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  screen,
  desktopCapturer,
  dialog,
  session,
  systemPreferences,
  safeStorage,
  clipboard,
  ClipboardItem,
  nativeImage,
  net,
  powerMonitor,
  powerSaveBlocker,
  shell,
  utilityProcess,
} = require("electron");
// The request must survive failed session detection. Exit before registering
// provider handlers or loading saved auto-listen preferences on any fallback.
const waylandOnly = process.env.MARVIS_WAYLAND_LOCAL === "1";
const linux = process.platform === "linux";
const driver = linux ? require("./linux").linux() : require("./native");
const { wayland } = driver;
if (waylandOnly && !wayland) {
  console.error(
    "MARVIS_WAYLAND_LOCAL requires a niri or Sway Wayland session.",
  );
  return app.exit(1);
}
const {
  portalDisplay,
  portalPoint,
  portalSource,
  needsX11Relaunch,
  relaunchX11,
} = require("./gnome");
// Electron selects its display platform before running this file. Relaunch
// before loading providers or taking the single-instance lock so both the
// browser and GPU process start on X11, with the original environment intact.
if (needsX11Relaunch(process.env, process.argv, process.platform))
  return relaunchX11(app);

const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { setTimeout: delay } = require("node:timers/promises");
const { setDefaultAutoSelectFamilyAttemptTimeout } = require("node:net");
const {
  languageCatalog,
  languageCode,
  languageInstructions,
  spokenStop,
  whisperLanguage,
} = require("./languages");
const { LocalCommands, folders, programs, validate } = require("./commands");
const { windowsApps, openWindowsApp } = require("./windows-apps");
const Live = require("./realtime");
const { Gemini } = require("./gemini");
const LocalVision = require("./local-vision");
const MiniCPM = require("./minicpm");
const { Vercel, CustomGateway, gatewayModels } = require("./vercel");
const { DeepSeek, deepseekModels } = require("./deepseek");
const {
  ready,
  whisperReady,
  discover,
  transcribe,
  endpoint,
  usePackagedWhisper,
  WhisperUnavailable,
} = require("./local-services");
const { WhisperServer } = require("./whisper");
const { Ears, namer, speaks, getRuntime, runs: runsHere } = require("./ears");
const { Speaker, voices, voiceNamed, rate: ownRate } = require("./voice");
const { World, worldVoices, sidOf, languageOf, languageParts } = require("./world");
const { inPerson, meanwhile, meantimeIn, still, forEar, begun, aloudFor } = require("./manner");
const { aboutWeather, hosts } = require("./weather");
const { asksToBeIgnored, mayAskThat, callsBack, isCall } = require("./ignore");
const { Brain } = require("./brain");
const { Habits } = require("./habits");
const { Plans } = require("./plans");
const { oclock } = require("./when");
const { Subscription, Server } = require("./codex");
const { ClaudePlan, ClaudeCode, claudeAccount, noted, noise, finished, news, regained, environment: claudeEnvironment, command: claudeProgram } = require("./claude");
const { Wake, hear, isWake, isOnlyWake, afterWake } = require("./wake");
const { Over } = require("./over");
const { Curtain, steady } = require("./motion");
const { installedApps } = require("./apps");
const { Hands } = require("./hands");
const { Games } = require("./games");
const { glass } = require("./glass");
const { ChatModel } = require("./chat-model");
const { conversation } = require("./chat");
const localMode = require("./local-mode");
const { Own, ownNames } = require("./own");
const { Direct, scriptCost } = require("./direct");
const { Jobs } = require("./jobs");
const { sortOf, corrects } = require("./sort");
const { Copies } = require("./copies");
const { Projects, kinds: projectKinds } = require("./projects");
const { Choices } = require("./choices");
const { Study } = require("./study/study");
const { Versions } = require("./versions");
const { Clips } = require("./clips");
const { Undo } = require("./undo");
const { Prices } = require("./prices");
const { Hours } = require("./hours");
const { Fast } = require("./fast");
const { Boards } = require("./boards");
const { PopWindows, reveal } = require("./pop-windows");
const { NativeVoices } = require("./native-voices");
const { plain: soundsOf, forNative } = require("./study/aloud");
const { Notes } = require("./notes");
const { OpenRouter, OpenRouterText, catalog } = require("./openrouter");
const { OpenAI, Google } = require("./openai");
const { TrustedRouter, trustedRouterModels } = require("./trustedrouter");
const {
  takeProviderEnvironment,
  availableKey,
  modelSettings,
  credentials,
  readKey,
  saveConfig,
  codexModels,
  liveModels,
  slots,
  reviewLevel,
  askLess,
  listensOnOpen,
} = require("./providers");
const { scrollCheck } = require("./controls/outcome");
const {
  WindowOnly,
  scopedBatch,
  scopedText,
  lostWindow,
  unsupported,
} = require("./window-only");
const { computerCheck, desktopCommand } = require("./diagnostics");
const { setOption } = require("./options");
const { checkKey, inspectServer, localServer } = require("./connections");
const { trouble, unanswered, unsure } = require("./trouble");
const { serviceName, isLive } = require("./ai");
const { Hotkey, labels } = require("./hotkey");
const { Talk } = require("./talk");
const { Library, pretty } = require("./library");
const { GitHub, link } = require("./github");
const { useConnectorFolder, installConnector } = require("./connector");
const codex = require("./codex");
const { OnDevice } = require("./on-device");
const { Setup } = require("./setup-window");
const { Presence } = require("./presence");
const { normalizeBaseUrl } = require("./gateway-url");
const { Updates } = require("./updates");
const { permissions, requestMicrophone, OldAccess } = require("./permissions");
const { compact, BarBounds, trim, watchDisplays } = require("./bar-bounds");
const {
  Visibility,
  MarkVisibility,
  coverage,
  everywhere,
  letGo,
  mail,
  onTop,
  ownShape,
  trueFocus,
  watchActiveWindow,
} = require("./visibility");
const { Pointer, Unseen, gridPoint, wheelRest } = require("./pointer");
const { createBrowser } = require("./browser");
const {
  browserCommand,
  browserProposal,
  browserMessage,
} = require("./browser-commands");
const browser = createBrowser();
const { Guard, needsReview, needsFocus } = require("./controls/guard");
const { bindScreen, jpeg, compositorDetail } = require("./controls/detail");
const { Answer } = require("./controls/answer");
const {
  frontApp,
  frontWindow,
  keepFront,
  LastApp,
  settledWindow,
} = require("./controls/front");
const { Numbers, numberCommand } = require("./controls/numbers");
const { platformAccess } = require("./controls/platform");
const { clickPatch, pointTarget } = require("./controls/map");
const { closeLabelWorker } = require("./pointing");
const { isWorkflow, managesWorkflows, workflow } = require("./workflows");
const { learningCommand, WorkflowLesson } = require("./workflow-learning");
const {
  approve,
  patchMatches,
  leftText,
  movement,
  reviewing,
  reviewCount,
} = require("./controls/review");
const { paste } = require("./paste");
const { createShare, WorkScreen } = require("./share");
const { Login, LOGIN_FLAG } = require("./login");
const { trustSystem } = require("./certificates");
const {
  pointerMode,
  movedDuringAction,
  watchMovement,
  foreground,
  typeWindowsText,
  macText,
} = require("./input-guard");
const { idleSince } = require("./idle");
const { x11Idle } = require("./x11-idle");
const { language, translate } = require("./i18n");
// By default, each address of a server gets a quarter of a second to answer. On
// a slow or busy line none of them makes it, and every download and request
// fails, however often someone tries.
setDefaultAutoSelectFamilyAttemptTimeout(1000);
let locale = "en";
const tr = (text, values) => translate(locale, text, values);
let visibility;
const provider = () =>
  config.provider || availableKey(config, providerEnv) || "chatgpt";
let auth;
async function account(login) {
  auth?.close("Sign-in cancelled.");
  const client = (auth = new Server());
  try {
    const list = async () =>
      codexModels((await client.request("model/list")).data);
    if (await client.account()) return await list();
    if (!login) return [];
    const { authUrl, loginId } = await client.request("account/login/start", {
      type: "chatgpt",
    });
    const url = new URL(authUrl);
    if (url.origin !== "https://auth.openai.com")
      throw Error("Unexpected sign-in location.");
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Sign-in timed out. Try again.")),
        180000,
      );
      client.onError = (message) => {
        clearTimeout(timer);
        reject(Error(message));
      };
      client.onEvent = ({ method, params }) => {
        if (method !== "account/login/completed" || params.loginId !== loginId)
          return;
        clearTimeout(timer);
        if (params.success) resolve(true);
        else reject(Error("Sign-in was cancelled."));
      };
      shell.openExternal(authUrl).catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
    return await list();
  } finally {
    client.close();
    if (auth === client) auth = null;
  }
}
const localOnlyMessage = "Try scroll, screenshot, open or label.";
function setupHandler(name, fn) {
  if (!waylandOnly) ipcMain.handle(name, fn);
}
const shortcuts = new LocalCommands();
// Keep overlay bounds and input transparency under XWayland. Hyprland handles
// actual input and capture, including native Wayland clients.
// GNOME does the same through its desktop portal.
const compositor = Boolean(driver.hypr || driver.gnome);
const providerEnv = takeProviderEnvironment(process.env);
const mac = process.platform === "darwin";
const windows = process.platform === "win32";
let bar,
  overlay,
  presence,
  setup,
  hotkey,
  onDevice,
  live,
  voice = false,
  busy = false,
  epoch = 0,
  previous,
  escapeTime = 0,
  escapeTimer,
  idleTimer,
  clearMarks,
  stopActiveWatch;
// A custom port means someone runs their own speech server.
let whisper = null;
const packagedPrograms = (name) =>
  app.isPackaged
    ? path.join(process.resourcesPath, name)
    : path.join(
        __dirname,
        "../vendor",
        name,
        (mac ? "mac" : "win") + "-" + process.arch,
      );
function packagedWhisper() {
  if (linux || process.env.MARVIS_WHISPER_PORT) return;
  const server = new WhisperServer(packagedPrograms("whisper"));
  server.incomplete = !server.available();
  // From source, people may not have built it. An installed app always has it.
  if (server.incomplete && !app.isPackaged) return;
  // The better ears, once they have got them. Until then, and if they ever
  // fail, the small ones that come with Marvis.
  whisper = new Ears(server, {
    folder: () => path.join(config.chatFolder || path.join(app.getPath("userData"), "models"), "ears"),
    on: () => config.betterEars !== false && speaks.has(languageCode(config.language) || "en"),
    // Whoever got that model wants it, until they say otherwise.
    more: () => config.indonesian !== false,
    fork: (file, args) => utilityProcess.fork(file, args, { serviceName: "Marvis ears", stdio: "ignore" }),
    changed: () => refreshSettings(),
    request: (url, options) => net.fetch(url, options),
  });
  usePackagedWhisper(whisper, (text) => spells(text));
}
// The names they use, from what Marvis remembers, so “Jon” comes out as John.
let spelling = { at: -Infinity };
function spells(text) {
  if (Date.now() - spelling.at > 60000) {
    const names = new Set();
    for (const words of [config.preferences, ...(brain?.on() ? brain.facts.map((one) => one.text) : []), ...(projects?.names() || [])])
      for (const [, name] of String(words || "").matchAll(/(?<![.!?]\s*|^)\b(\p{Lu}\p{L}{2,20})\b/gu)) names.add(name);
    for (const name of projects?.names() || []) for (const word of name.split(/\s+/)) names.add(word);
    spelling = { at: Date.now(), fix: namer(names) };
  }
  return spelling.fix(text);
}
// Marvis's own voice. Without it, one of Windows speaks.
let speaker = null;
// The voices of other languages, once they have got them.
let world = null;
function worldSpeaker() {
  if (linux || !getRuntime) return;
  const models = (name) => path.join(config.chatFolder || path.join(app.getPath("userData"), "models"), name);
  world = new World({
    folder: () => models("voice-more"),
    // The stronger ears brought the same program along.
    runtime: () => [models("ears"), models("voice-more")].find(runsHere),
    getRuntime,
    on: () => config.nativeVoices !== false,
    fork: (file, args) => utilityProcess.fork(file, args, { serviceName: "Marvis voice", stdio: "ignore" }),
    changed: () => refreshSettings(),
    request: (url, options) => net.fetch(url, options),
  });
}
// The voice they chose. One that speaks every language can only be used when it's here.
const chosenVoice = () => (Object.hasOwn(worldVoices, config.speaker || "") && world?.active ? config.speaker : voiceNamed(config.speaker));
function packagedSpeaker() {
  const own = new Speaker(packagedPrograms("voice"), {
    name: voiceNamed(config.speaker),
  });
  if (own.available()) speaker = own;
}
let config = {},
  configPath,
  shortcut,
  barReady = false,
  startedAtLogin = false;
let toBar = (...message) => bar.webContents.send(...message);
const ui = (name, data) => bar && !bar.isDestroyed() && toBar("ui", name, data);
// What the menu says while something happens.
let doingNow = "";
const status = (text) => {
  doingNow = text;
  ui("status", text);
};
// What Marvis says out loud. Its own voice arrives piece by piece, so it starts
// to speak before the whole sentence is ready.
let saidLast = 0,
  speaking = null;
const ownVoice = () =>
  !!speaker?.works &&
  config.voice !== false &&
  chosenVoice() !== "windows";
// Who says which part of it: the English voice they chose, or the one that
// speaks that language as people there do. Nothing if one of them can't.
function speakable(words) {
  const mine = chosenVoice();
  if (!words || config.voice === false || mine === "windows") return;
  const out = [];
  for (const one of languageParts(words, languageCode(config.language) || "en", languageOf(request?.text))) {
    const by = one.lang === "en" && !Object.hasOwn(worldVoices, mine) ? "own" : "world";
    if (by === "own" ? !speaker?.works : !(world?.active && world.speaks(one.lang))) return;
    if (out.at(-1)?.by === "own" && by === "own") out.at(-1).text += " " + one.text;
    else out.push({ ...one, by });
  }
  return out.length ? out : undefined;
}
const warmVoice = () => ownVoice() && (Object.hasOwn(worldVoices, chosenVoice()) ? world.warm() : speaker.ready().catch(() => {}));
function aloud(text) {
  const { words } = forEar(text, aloudFor(request?.text));
  const by = speakable(words);
  return { words, own: !!by, by };
}
// The first sentences of an answer are said while the rest is still being written.
let told;
function tell(text) {
  const { reply, from = 0 } = live?.current ?? {};
  if (reply !== text || config.voice === false || !(ownVoice() || world?.active)) return;
  if (told?.token !== epoch) told = undefined;
  if (told?.busy || told?.hushed || (speaking && !speaking.brief)) return;
  if (ignoring || request?.quiet || lesson || hearing || reviewing() || talking() || live.speech?.pausing) return;
  const words = begun(text.slice(from), aloudFor(request?.text));
  const before = told?.from === from ? told.words : "";
  if (!words.startsWith(before)) return;
  const next = words.slice(before.length).trim();
  // Two words and a pause sound worse than a moment of silence.
  if (next.length < (languageOf(next) === "en" ? 24 : 10) || !speakable(next)) return;
  clearTimeout(meantime);
  const mine = (told = { token: epoch, from, words, ids: told?.ids ?? new Set() });
  mine.busy = say(next, true, { part: mine }).finally(() => (mine.busy = undefined));
}
// `after` is what was said of this answer already, and `part` that this is some of it.
async function say(text, brief = false, { after, part } = {}) {
  if (config.voice === false || after?.hushed) return;
  let { words, own } = part ? { words: text, own: true } : aloud(text);
  if (!words) return;
  if (after) {
    if (words.startsWith(after.words)) words = words.slice(after.words.length).trim();
    const token = epoch;
    await after.busy;
    if (!words || after.hushed || token !== epoch) return;
  }
  const id = ++saidLast;
  part?.ids.add(id);
  // “On it” is said to the end, and the answer comes after it.
  if (speaking?.brief) await speaking.over;
  else speaking?.stopped.abort();
  if (id !== saidLast) return;
  if (after || part?.ids.size > 1) over.adds(words);
  else over.says(words);
  const by = own && speakable(words);
  // Windows has voices for a few languages, and a native one is better than an English one.
  const code = languageOf(words, languageCode(config.language) || "en");
  const language = code === "en" ? undefined : code;
  if (!by) return ui("say", { id, words, brief, language });
  const stopped = new AbortController();
  const mine = (speaking = { id, brief, stopped });
  mine.over = (async () => {
    let some = false;
    ui("say", { id, words, brief, own });
    try {
      for (const one of by)
        for await (const sound of one.by === "own" ? speaker.say(one.text, stopped.signal) : world.say(one.text, one.lang, sidOf(chosenVoice()), stopped.signal)) {
          some = true;
          ui("sound", { id, sound, rate: one.by === "own" ? ownRate : 44100 });
        }
      ui("sound", { id });
    } catch (error) {
      if (stopped.signal.aborted) return;
      console.warn("Marvis's own voice didn't speak.", error.message);
      // What was said so far isn't said again.
      if (some) ui("sound", { id });
      else ui("say", { id, words, brief, language });
    } finally {
      if (speaking === mine) speaking = null;
    }
  })();
  return mine.over;
}
// What the teacher in study mode says: a few parts, each in its own language. It
// isn't an answer, so nothing of it is shown in the bar. `started` hears when a
// part begins, how long it takes and how loud it is, which moves his body, and
// `over` when everything was said. Short parts are kept for the next time.
const lessonSounds = new Map();
let lesson_;
// The words of the language are said by somebody who grew up with it, if Windows
// has such a voice. People copy what they hear.
const natives = windows ? new NativeVoices({ file: path.join(process.resourcesPath, "hands", "marvis-native.exe") }) : undefined;
async function lessonSound({ text, code, slow }, signal) {
  if (code !== "en") await natives?.ready;
  const world_ = code !== "en" || Object.hasOwn(worldVoices, chosenVoice());
  const key = [text, code, slow, chosenVoice()].join("|");
  const kept = lessonSounds.get(key);
  if (kept) return lessonSounds.delete(key), lessonSounds.set(key, kept), kept;
  const sounds = [];
  let rate = world_ ? 44100 : ownRate;
  const speed = slow ? 0.62 : 0.88;
  // A few words it only says its own way.
  const said = code !== "en" && natives?.has(code) && (await natives.say(forNative(text, code), code, speed).catch(() => natives.say(forNative(soundsOf(text), code), code, speed)).catch((error) => console.warn(error.message)));
  signal.throwIfAborted();
  if (said) {
    sounds.push(said.sound);
    rate = said.rate;
  } else for await (const sound of world_ ? world.say(soundsOf(text), code === "sh" ? "hr" : code, sidOf(chosenVoice()), signal, code === "en" ? 1.06 : slow ? 0.62 : 0.9) : speaker.say(text, signal)) sounds.push(sound);
  const long = sounds.reduce((sum, { length }) => sum + length, 0);
  // How loud it is, twenty-five times a second.
  const level = [];
  const step = Math.round(rate / 25);
  for (const sound of sounds)
    for (let i = 0; i < sound.length; i += step) {
      let sum = 0;
      for (let k = i; k < Math.min(sound.length, i + step); k += 4) sum += sound[k] * sound[k];
      level.push(Math.min(1, Math.round((Math.sqrt(sum / (step / 4)) / 5200) * 100) / 100));
    }
  const made = { sounds, rate, ms: (long / rate) * 1000, level };
  if (text.length < 48) lessonSounds.set(key, made);
  for (const old of lessonSounds.keys()) if (lessonSounds.size > 60) lessonSounds.delete(old);
  return made;
}
const canTeach = ({ code }) => (code === "en" ? Object.hasOwn(worldVoices, chosenVoice()) ? !!world?.active : !!speaker?.works && chosenVoice() !== "windows" : lessonVoice(code));
// Says whether his voice comes along at all.
function teach(parts, { started = () => {}, over: done = () => {} } = {}) {
  const all = parts.map((part, i) => ({ ...part, i })).filter((part) => part.text.trim() && canTeach(part));
  if (!all.length || theirCall || ignoring) return false;
  const id = ++saidLast;
  if (lesson_) ui("hush");
  speaking?.stopped.abort();
  const stopped = new AbortController();
  const mine = (speaking = lesson_ = { id, brief: true, stopped });
  const words = all.map(({ text }) => soundsOf(text)).join(" ");
  over.says(words);
  ui("say", { id, words, brief: true, teacher: true, own: true });
  (async () => {
    // The next part is made while this one is still being said.
    const made = all.map((part) => lessonSound(part, stopped.signal));
    for (const one of made) one.catch(() => {});
    // Such as the moment in which he comes in.
    let until = Date.now() + parts.reduce((sum, { pause = 0 }) => sum + pause, 0);
    for (const [n, part] of all.entries()) {
      const { sounds, rate, ms, level } = await made[n].catch((error) => (stopped.signal.aborted || console.warn("The teacher didn't say that.", error.message), { sounds: [], ms: 0, level: [] }));
      if (stopped.signal.aborted) return;
      if (until - Date.now() > 400) await new Promise((resolve) => setTimeout(resolve, until - Date.now() - 300));
      if (stopped.signal.aborted) return;
      const now = Date.now();
      const at = Math.max(now + 30, until);
      if (!n && at - now > 60) await new Promise((resolve) => setTimeout(resolve, at - now));
      until = at + ms;
      for (const sound of sounds) ui("sound", { id, sound, rate });
      started({ part: part.i, wait: Math.max(0, at - Date.now()), ms, level });
    }
    ui("sound", { id });
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, until - Date.now() + 60)));
    if (!stopped.signal.aborted) done();
  })().finally(() => {
    if (speaking === mine) speaking = null;
    if (lesson_ === mine) lesson_ = undefined;
  });
  return true;
}
function hushTeacher() {
  if (!lesson_) return;
  lesson_.stopped.abort();
  lesson_ = undefined;
  ui("hush");
}
// What he will say if they are right is ready before they answer.
let lessonAhead = Promise.resolve();
function readyTeacher(parts) {
  for (const part of parts) if (part.text.trim() && part.text.length < 48 && canTeach(part)) lessonAhead = lessonAhead.then(() => study?.active && lessonSound(part, new AbortController().signal)).catch(() => {});
}
const lessonVoice = (code) => !!natives?.has(code) || (!!world?.active && world.speaks(code === "sh" ? "hr" : code));
// A request that takes longer gets a word meanwhile, as people do.
let meantime;
function acknowledge(request) {
  clearTimeout(meantime);
  const lang = languageOf(request, languageCode(config.language) || "en");
  // Ready before the answer comes.
  if (lang !== "en" && world?.speaks(lang)) world.warm();
  const [soon, later_] = meantimeIn(lang) || [];
  if (config.voice === false || (lang !== "en" && !(soon && world?.active))) return;
  const token = epoch;
  const later = ([[ms, words], ...more]) =>
    (meantime = setTimeout(() => {
      if (token !== epoch || !busy || !voice) return;
      if (!saying && !talking() && !reviewing()) say(words(), true);
      if (more.length) later(more);
    }, ms));
  later([
    [1300, soon || (() => meanwhile(request))],
    [16000, later_ || still],
  ]);
}
// After an answer the microphone stays open, so what follows needs no “Marvis”
// in front of it. After a while without anything it waits for its name again.
let following;
function followUp(token, quiet = 0) {
  clearTimeout(following);
  following = setTimeout(() => {
    if (token !== epoch || !voice || busy) return;
    quiet = saying || hearing || talking() || reviewing() ? 0 : quiet + 500;
    if (quiet < 9000) followUp(token, quiet);
    else stop("", true);
  }, 500);
}
// Show how a request ended: “done”, “reply”, “paused”, “missed” or “notice”.
// Somebody is still speaking, or their last words are still being read.
const talking = () =>
  !!(live?.speech?.active || live?.speech?.late?.length);
function end(kind, data) {
  ui("end", {
    kind,
    ...(kind === "notice" ? { notice: data } : { text: data }),
  });
  // The practice in setup moves on when a request has worked.
  setup?.ended(kind);
}
// Messages reach us translated. Keep the original to tell what went wrong.
const originals = new Map();
const trace = (text, values) => {
  const out = tr(text, values);
  if (originals.size > 200) originals.clear();
  originals.set(out, text);
  return out;
};
// Remember what the words meant when submitted. With numbers on screen,
// even a bare "click" is a numbered selection. Once the badges disappear
// a retry must never turn it into a plain click or a request to the AI.
let request,
  acted = false;
const targetChanged = "Paused · The target changed. Ask again.";
let carried = 0;
// What “Carry on” does, without the question. Nothing was sent to the changed
// window. The AI gets a new picture, and every check starts from the beginning.
// Local commands and workflows would repeat steps that already ran, so not those.
const canCarryOn = () =>
  !waylandOnly &&
  !lesson &&
  !!request &&
  carried < 3 &&
  request.number === undefined &&
  !shortcuts.match(request.text, config.language) &&
  !isWorkflow(request.text);
function carryOn() {
  const mine = request;
  const token = epoch;
  carried++;
  busy = true;
  ui("busy", true);
  status(tr("Looking at your screen"));
  watchEscape();
  // A window that is opening or closing gets a moment longer each time.
  setTimeout(() => {
    if (token === epoch && request === mine) goOn("carry");
  }, 500 * carried);
}
function rememberRequest(text) {
  if (config.web !== false && provider() === "claude" && aboutWeather(text))
    for (const url of hosts) session.defaultSession.preconnect({ url, numSockets: 1 });
  carried = 0;
  request = {
    text,
    at: Date.now(),
    number: numberCommand(text, numbers.active, config.language),
  };
}
// What Marvis keeps of the person and of their requests, on this computer only.
let brain;
// How things are done in each app, as it worked before.
let habits;
// The current conversation started then. One from before something was forgotten
// still has it, so the next request starts a new one.
let liveSince = 0;
function rememberDone(said, quick, here) {
  if (!request?.text || request.readOnly || setup?.trial || lesson || brain.forgot >= request.at) return;
  const { front } = direct;
  brain.note({ asked: request.text, said, quick, here, sort: sortOf(request.text), ...(provider() === "claude" && front && { app: front.app || front.exe, title: front.title }) });
}
// Reminders, timers, alarms, routines, and what it keeps an eye on.
let plans;
// The skills they planted: from GitHub, or from files of theirs.
let library, shelf;
// What is known of each project, files as they were before they were changed,
// and small talk with a quicker model.
let projects, copies, fast;
// Messages before they go out, pictures to choose from, and every version.
let choices, versions, clips, undo, prices, hours, study;
// “Remember that …”, “remind me …”, “set a timer” and the like, without an AI.
function remembers(text) {
  // What runs by itself was planned already. And “use the local model” isn't
  // part of what to remember.
  if (request?.timed || (chatModel && localMode.once(text))) return;
  try {
    if (library?.knows(text)) return;
    // What belongs to a project goes there, and Claude sorts it.
    if (provider() === "claude" && projects?.on() && /\b(?:remember|keep in mind|don['’]?t forget)\b.*\bprojects?\b/i.test(text)) return;
    // “Focus”, which means “set a timer for 25 minutes”.
    const routine = plans.routine(text);
    if (routine) return plans.hears(routine.do);
    // The work timer counts up for a project, and another one may count down.
    if (!plans.asking && hours?.about(text, { timers: plans.all.some(({ kind }) => kind === "timer") })) return;
    // “When?” “At five.” is for the reminder.
    return (plans.asking ? undefined : notes?.hears(text)) ?? plans.hears(text) ?? brain.hears(text);
  } catch (error) {
    return error.message;
  }
}
const paused = (message) => ({
  title: tr("Paused"),
  text: message.replace(/^[^·]+· /, ""),
  left: { label: tr("Stop"), act: "dismiss" },
  right: { label: tr("Carry on"), act: "carry" },
});
function problem(message) {
  const original = originals.get(message) || message;
  if (original === lostWindow || original === unsupported) {
    request = undefined;
    return end("note", tr(original));
  }
  if (original === "Action cancelled") {
    if (!answered || answered.why === "stop") return;
    return end("notice", unanswered(answered.why, answered.effect, tr));
  }
  if (original === "Paused · You took control")
    return end("paused", tr("Paused. You took over."));
  if (original === needsFocus && multiple())
    return end(
      "notice",
      paused(
        workScreen.automatic
          ? // It follows the person to that window, on any screen.
            tr("Click the window you want to use, then choose Carry on.")
          : tr(
              "Click the window you want to use on {screen}, then choose Carry on.",
              { screen: screenName() },
            ),
      ),
    );
  if (original === targetChanged && !waylandOnly) {
    if (canCarryOn()) return carryOn();
    return end(
      "note",
      tr("The window kept changing, so I stopped. Try again."),
    );
  }
  // There is nothing to carry on, set up or switch to in local-only mode.
  if (waylandOnly)
    return end("notice", {
      title: tr(
        original.startsWith("Paused · ") ? "Paused" : "That didn’t work",
      ),
      text: original.startsWith("Paused · ")
        ? tr(message).replace(/^[^·]+· /, "")
        : tr(message),
      right: { label: tr("OK"), act: "dismiss" },
    });
  if (original.startsWith("Paused · ") || original === "Cancelled")
    return end("notice", paused(tr(message)));
  end(
    "notice",
    trouble(message, {
      original,
      connection: provider(),
      platform: process.platform,
      tr,
    }),
  );
}
const primary = () => screen.getPrimaryDisplay();
const workScreen = new WorkScreen(screen, { x11: driver.x11 });
// The chosen screen by the number and size it has in Settings. The window that
// has focus may be the wrong one, so never name that as a target.
function screenName() {
  const screens = workScreen.options().filter((s) => s.id !== "auto");
  const index = screens.findIndex((s) => s.selected);
  if (index < 0) return tr("Main screen");
  const { main, width, height } = screens[index];
  const name = main
    ? tr("Main screen")
    : tr("Screen {number}", { number: index + 1 });
  return `${name} (${width} × ${height})`;
}
const windowSupported =
  !waylandOnly && !compositor && !(linux && process.env.WAYLAND_DISPLAY);
let candidate;
// A shortcut remembers the target before the bar takes focus. Releasing
// the bar to an unexpected window must never grant access to that window.
async function identifyWindow() {
  if (!windowSupported || bar?.isFocused()) return null;
  if (mac) {
    const identity = frontWindow();
    return identity && !identity.endsWith(":0") ? identity : null;
  }
  if (!linux) return frontNow()?.toString();
  return (await guard.access.focus())?.window;
}
async function foregroundWindow() {
  try {
    if (!windowSupported || bar?.isFocused()) return null;
    const before = linux ? null : await identifyWindow();
    const focused = await guard.access.focus();
    if (!focused?.window || !focused.frame || bar?.isFocused()) return null;
    const { frame } = focused;
    if (!linux && (!before || before !== (await identifyWindow()))) return null;
    const pid = mac ? Number(before.split(":")[0]) : undefined;
    if (mac && (!pid || pid === process.pid)) return null;
    const id = mac
      ? require("./controls/window-mac")(pid, frame)
      : linux
        ? focused.source
        : before;
    if (!id) return null;
    const bounds = mac || linux ? frame : screen.screenToDipRect(null, frame);
    const display = screen.getDisplayMatching(bounds);
    if (linux && display.scaleFactor !== 1) return null;
    return {
      id,
      pid,
      frame,
      token: mac ? before : focused.window,
      display: {
        id: "window:" + id + "/" + display.id,
        bounds,
        workArea: display.workArea,
        scaleFactor: display.scaleFactor,
        rotation: display.rotation,
      },
    };
  } catch {
    return null;
  }
}
const windowOnly = new WindowOnly(
  () => config.oneWindow === true,
  foregroundWindow,
  () =>
    desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: { width: 0, height: 0 },
      fetchWindowIcons: false,
    }),
);
// GNOME uses the portal's screen picker. Hyprland supports one output.
const manyScreens = !linux || driver.x11;
const multiple = () =>
  !windowOnly.active && manyScreens && workScreen.all().length > 1;
// On GNOME the person picks which display to share.
const shared = () => {
  if (windowOnly.active) return windowOnly.display();
  if (!driver.gnome) return workScreen.display();
  const display = portalDisplay(screen.getAllDisplays(), driver.portal.bounds);
  if (!display) throw Error("Can't verify the display selected in GNOME.");
  return display;
};
const apiKey = () => readKey(provider(), config, safeStorage, providerEnv);
const marks = new MarkVisibility(() => overlay);
const monitorPixels = (display) => {
  // A selected window already has a native frame. It needn't fill a monitor.
  if (windowOnly.active) {
    if (display !== windowOnly.display()) throw Error(lostWindow);
    return windowOnly.pin.frame;
  }
  return driver.monitorPixels(
    screen.dipToScreenRect(null, display.bounds),
    display.scaleFactor,
  );
};
// The shared screen in the units that windows and controls are measured in.
const sharedArea = () => areaOf(shared());
const areaOf = (display) => {
  if (windows) return monitorPixels(display);
  const scale = linux ? display.scaleFactor : 1;
  const { x, y, width, height } = display.bounds;
  return {
    x: x * scale,
    y: y * scale,
    width: width * scale,
    height: height * scale,
  };
};
// On X11, a file manager can draw the empty desktop as one window over every
// display. It says nothing about the one somebody is using.
const coversAll = (frame) =>
  workScreen.all().every((display) => {
    const { x, y, width, height } = areaOf(display);
    return (
      frame.x <= x &&
      frame.y <= y &&
      frame.x + frame.width >= x + width &&
      frame.y + frame.height >= y + height
    );
  });
// Undefined if no window in view has the keyboard. Some window managers park it
// on a dot outside every display when the last window closes.
async function x11Frame() {
  if (!driver.frame) return null;
  const frame = await driver.frame(guard.signal).catch(() => null);
  const inView = ({ x, y, width, height }) =>
    frame.x < x + width &&
    frame.y < y + height &&
    frame.x + frame.width > x &&
    frame.y + frame.height > y;
  if (frame && !workScreen.all().some((display) => inView(areaOf(display))))
    return;
  return frame;
}
// Where the window with the keyboard is. Windows and X11 can say it at once.
// Null on a Mac, where another way of asking also names the box with the keys.
// The desktop itself is on every screen, so it's on the shared one too.
async function windowFrame() {
  if (linux) {
    const frame = await x11Frame();
    // Without a window in view, keys can't reach one on another screen.
    const none = frame === undefined || (frame && coversAll(frame));
    return none ? sharedArea() : frame;
  }
  if (!windows) return null;
  const window = driver.active();
  if (driver.desktop?.(window)) return sharedArea();
  return driver.frameOf?.(window) ?? null;
}
// The window of the app in front that is on top, for a Mac app that doesn't say
// which one has the keyboard. Undefined if the app shows no window at all.
function topFrame() {
  if (!mac) return null;
  const pid = frontApp()?.pid;
  if (!pid || pid === process.pid) return null;
  try {
    const list = require("./controls/window-mac").windows(pid);
    return list && list[0]?.frame;
  } catch {
    return null;
  }
}
const guard = new Guard({
  access: platformAccess((read) => marks.behind(read)),
  scope: windowOnly,
  scrollChanged: scrollCheck(nativeImage),
  multiple,
  area: sharedArea,
  windowFrame,
  windowAt: () => driver.windowAt?.(guard.signal).catch(() => null),
  // Without any window in view, keys can't reach one on another screen.
  anyFrame: () => {
    const frame = topFrame();
    return frame === undefined ? sharedArea() : frame;
  },
  // GNOME can't count clicks, but it tells when somebody else presses a key or
  // a button, and that ends the request. A click elsewhere moves the mouse too.
  // X11 tells how long ago anyone used either of them. Hyprland doesn't.
  untouched: async (since) => {
    if (driver.x11) return unusedSince(since, guard.signal);
    if (!driver.gnome) return false;
    sawPointer(await cursor());
    return !driver.typing() && mouseMoved < since;
  },
  // Whether they surely pressed something since, and didn't just move the mouse.
  pressed: async (since) => {
    if (!driver.x11 || !parked) return false;
    const quiet = await unusedSince(since, guard.signal, { patient: false });
    return quiet === false && samePlace(await cursor(), parked);
  },
  bounds: () => {
    if (
      compositor ||
      (mac && !systemPreferences.isTrustedAccessibilityClient(false))
    )
      return null;
    if (windowOnly.active) return windowOnly.pin?.frame ?? null;
    const display = shared();
    if (mac) return display.bounds;
    if (linux && display.scaleFactor !== 1) return null;
    return linux ? display.bounds : monitorPixels(display);
  },
  showLabel: mark,
  read: () => media("frame"),
  front: frontApp,
  approve: async (proposal) => {
    let keyboard = false,
      clicked = false,
      touched = false;
    const spoken = await canHearAnswer(proposal.signal);
    const globalKeys = driver.approvalKeys
      ? await driver.approvalKeys(proposal.signal).catch(() => false)
      : !driver.gnome;
    if (proposal.signal.aborted) return false;
    const front = mac ? keepFront({ read: frontApp, delay }) : null;
    let allowed;
    try {
      allowed = await approve(proposal, tr, {
        locale,
        display: shared(),
        anchor:
          driver.gnome ||
          !workScreen.automatic ||
          (multiple() && barDisplay().id !== shared().id)
            ? undefined
            : layout.anchor(),
        globalKeys,
        listen: spoken ? listenForAnswer : undefined,
        onEnd: (why, question) => {
          answered = { why, question, effect: proposal.kind };
        },
        onStop: () => stop(),
        onVisible: (visible) => {
          ui("review", visible);
          visibility.review(visible);
        },
        onClick: (allow) => {
          touched = true;
          clicked = allow;
        },
        onShortcut: () => {
          keyboard = true;
        },
      });
      // Only a click in the question moves the keyboard. After a timeout the
      // person may be typing in the bar.
      // Clicking its text brings Marvis forward too, whatever answers it.
      const forward = () => !bar.isFocused() && frontApp()?.pid === process.pid;
      if (front && (touched || forward())) {
        await front.restore(proposal.signal);
        // The bar couldn't hide again while it had the keyboard.
        visibility.review(false);
      }
    } finally {
      // Also when the question couldn't be shown.
      front?.stop();
    }
    if (allowed && keyboard && driver.waitForApprovalRelease)
      await waitKeys(driver.waitForApprovalRelease, {
        signal: proposal.signal,
      });
    // The click on Allow belongs to the review. Subsequent input still pauses.
    if (allowed && driver.gnome && !proposal.signal.aborted)
      await driver.reviewed();
    return allowed && (clicked ? "click" : keyboard ? "keys" : true);
  },
  clicks: () => driver.clicks?.(),
  strokes: () => driver.strokes?.(),
  inFront: frontNow,
  reviewMode,
  patchMatches,
  leftText,
  movement,
});
function reviewMode() {
  return reviewLevel(config);
}
// Works in apps through their own controls. Its questions are the same as those
// before a click, and Stop ends it the same way.
const hands = new Hands();
// Whether the desktop opened it, just as if it were clicked there.
async function fromDesktop(target, more) {
  if (!windows || !hands.available) return false;
  try {
    await hands.ask("open", { target, with: more }, { limit: 8000 });
    return true;
  } catch {
    return false;
  }
}
async function openLink(url) {
  if (!(await fromDesktop(url))) await shell.openExternal(url);
}
async function openFile(file) {
  if (await fromDesktop(file)) return;
  const error = await shell.openPath(file);
  if (error) throw Error(error);
}
// A request that goes on beside the next one keeps its own. Then it leaves the
// bar, the pointer and the screen alone.
let direct = makeDirect();
function makeDirect() {
  const mine = {};
  const alone = (fn, other) => (...x) => (mine.job ? other?.(mine.job, ...x) : fn(...x));
  return new Direct({
  mine,
  hands,
  copies,
  undo,
  asks: (step, item, kind) => guard.asks(step, item, kind),
  // A message is shown for some seconds before it goes, unless they turned that off.
  holds: () => config.holdSend !== false && !!choices,
  hold: (message) => choices.send({ ...message, signal: mine.job ? mine.job.control.signal : guard.signal }),
  // Whether somebody is at the computer right now.
  active: () => powerMonitor.getSystemIdleTime() <= 5,
  planted: (text) => library?.untrusted(text),
  trusts: (skill) => library.trust(skill),
  approve: async (proposal) => {
    const { job } = mine;
    if (!job) return guard.approve({ ...proposal, signal: guard.signal });
    // One question at a time, and not in the middle of something else.
    while (busy || hearing || reviewing()) {
      if (job.control.signal.aborted) return false;
      await delay(400);
    }
    return guard.approve({ ...proposal, signal: job.control.signal });
  },
  say: alone((text, name) => status(tr(text, { name })), (job, text, name) => jobs.status(job, tr(text, { name }))),
  acted: alone(() => (acted = true)),
  mouse: () => driver.cursorPixels(),
  point: alone((box) => {
    const at = placeOnScreen(box);
    if (at) showPointer(at, at.middle, at.bounds).catch(() => {});
  }),
  tap: alone((...x) => tapPointer(...x)),
  // The screen a window is on is the one to work on.
  onto: alone((box) => void placeOnScreen(box)),
  box: (box, text) => {
    const at = placeOnScreen(box);
    if (!at) return;
    const w = (box[2] * 1000) / at.bounds.width,
      h = (box[3] * 1000) / at.bounds.height;
    mark({
      action: "box",
      x: Math.max(0, at.x - w / 2),
      y: Math.max(0, at.y - h / 2),
      w,
      h,
      ...(text && { text }),
    });
  },
  // Otherwise Marvis's own Stop key would catch it.
  unwatched: async (keys, press) => {
    const token = epoch;
    const own =
      /(?:^|\+)esc(?:ape)?$/.test(keys) && globalShortcut.isRegistered("Escape");
    if (own) globalShortcut.unregister("Escape");
    try {
      return await press();
    } finally {
      if (own && token === epoch && (busy || voice)) watchEscape();
    }
  },
  link: openLink,
  path: openFile,
  program: async (name) => {
    const text = name
      .toLowerCase()
      .replace(/^(?:the|my) | (?:app|application|program|folder)$/g, "")
      .trim();
    if (folders.includes(text)) return openProgram(text);
    installedApps.refresh();
    for (let i = 0; i < 30 && !installedApps.apps.length; i++) await delay(100);
    if (installedApps.find(name)) return installedApps.launch(name, fromDesktop);
    if (windowsApps.includes(text) || programs[text]?.[1])
      return openProgram(text);
    throw Error("No app here is called “" + name + "”.");
  },
  });
}
// ---- Two things at once. What Marvis works on goes on by itself when they say
// something else, and the bar is free for that.
let jobsWindow;
const jobs = new Jobs({
  open: async () => {
    if (!boards || (jobsWindow && boards.all.has(jobsWindow))) return;
    const { board } = await boards.open({ title: tr("Working on it"), rows: [{ source: "job" }], every: 1 });
    jobsWindow = board?.id;
  },
  ended: (job) => jobEnded(job),
  code: () => ({
    program: claudeProgram(),
    // With questions off it decides for itself what is safe. Otherwise it may
    // change files there, and asks for nothing more.
    args: ["--permission-mode=" + (config.reviewMode === "never" ? "auto" : "acceptEdits"), "--model=" + modelSettings(config, providerEnv).claude],
    env: claudeEnvironment({}),
  }),
  allowed: async ({ folder, text }) => config.reviewMode === "never" || direct.confirm({ title: tr("Let Claude Code work in {folder}?", { folder: path.basename(folder) }), details: folder + "\n\n" + text.slice(0, 500) }),
  before: (folder, why) => copies?.project(folder, why),
});
// Those whose request is through. The bar gets their conversation back, as it
// knows all about what was done.
const through = [];
// Whether the request under way can go on without the bar.
function canGoOn() {
  const active = live?.current;
  return (
    provider() === "claude" &&
    !!live?.direct &&
    busy &&
    !!active &&
    !!live.job &&
    !(active.pending && active.view) &&
    !request?.game &&
    !lesson &&
    !windowOnly.active &&
    !reviewing() &&
    !numbers.active &&
    jobs.beside.filter(({ kind }) => kind !== "code").length < 2 &&
    (active.calls > 0 || Date.now() - live.job.at > 5000)
  );
}
// New words while it works. A real job goes on beside them. So does a quick
// thing or a question, unless the words are about it. Talk just gives way, as it
// does between people.
function goesApart(text = "") {
  if (!canGoOn()) return false;
  const sort = jobs.sort(live.job);
  return sort === "job" || (sort !== "talk" && !corrects.test(text));
}
// Its key or its name, before anybody knows what comes next.
function makeWay() {
  if (goesApart()) setAside();
  else if (canGoOn()) stop("", true);
}
function setAside() {
  const old = live;
  const { job } = old;
  Object.assign(job, { beside: true, parted: Date.now(), control: guard.handOver(), timed: request?.timed, live: old, direct, hands: hands.split() });
  direct.hands = job.hands;
  direct.mine.job = old.mine.job = job;
  old.aside();
  job.halt = () => {
    job.control.abort();
    old.interrupt();
  };
  const next = makeDirect();
  // The windows keep the names that Claude knows them by.
  next.windows = new Map(direct.windows);
  next.met = new Map(direct.met);
  direct = next;
  live = null;
  request = undefined;
  busy = false;
  cancel();
  hearing = false;
  visibility?.restore();
  ui("busy", false);
  jobs.look(job);
}
function jobEnded(job) {
  if (job.live) through.push(job);
  if (job.quiet) return;
  const good = job.state === "done";
  const sort = jobs.sort(job);
  const said = (good ? job.said : job.said || tr("It didn’t say why.")).trim();
  const code = job.kind === "code";
  if (brain.on()) brain.note({ asked: job.asked, said, sort, ...(code ? { app: "Claude Code", title: job.folder } : { app: job.direct?.place?.app || job.direct?.place?.exe, title: job.direct?.place?.title }) });
  if (!code) news(job.asked);
  else {
    finished(`${job.asked} (Claude Code in ${job.folder})`, said);
    projects?.did(job.asked, said, { file: job.folder });
  }
  // Quick things come and go without a word. A question gets its answer, and
  // only a real job is reported as one.
  if (["quick", "talk"].includes(sort)) return;
  if (sort !== "job") {
    if (good && said) arrived({ id: "job-" + job.id, kind: "job", text: said, at: Date.now() });
    return;
  }
  const start = code ? (good ? "Claude Code is done. " : "Claude Code stopped early. ") : good ? "That other job is done. " : "That other job didn’t finish. ";
  arrived({ id: "job-" + job.id, kind: "job", text: tr(start.trim()) + " " + said, at: Date.now() });
}
// What a job has on the screen, small, in the window that shows how far it is.
let glancing = false,
  glanced = 0;
async function glance(now) {
  if (glancing || locked || !hands.idle || now - glanced < 4000 || !jobsWindow || !boards?.all.has(jobsWindow) || !hands.available) return;
  glancing = true;
  glanced = now;
  for (const job of jobs.all) {
    const at = job.state === "running" && job.window && job.kind !== "code" && (job.direct || (live?.job === job ? direct : undefined))?.place;
    if (!at) continue;
    const { image } = await hands.ask("picture", { window: at.window, max: 620 }, { limit: 5000 }).catch(() => ({}));
    if (image) job.view = "data:image/jpeg;base64," + image;
  }
  glancing = false;
  glanced = Date.now();
}
// Looked at every second, like reminders.
function reunite() {
  if (!through.length || busy || hearing || voice || saying || speaking || reviewing() || talking() || lesson) return;
  const job = through.pop();
  // Only the last one matters. What the others did is in its history.
  for (const one of through.splice(0)) {
    one.live.close();
    one.hands.close();
  }
  if (job.live.closed) return job.hands.close();
  live?.close();
  hands.join(job.hands);
  job.direct.hands = hands;
  job.direct.mine.job = job.live.mine.job = undefined;
  job.live.apart = false;
  direct = job.direct;
  live = job.live;
  liveSince = job.at;
  regained(job.parted, job.asked);
  job.live = job.direct = job.hands = undefined;
  restLater();
}
// Claude is let go once nobody has asked anything for a while.
function restLater() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    live?.close();
    live = null;
    fast?.close();
  }, keepFor());
}
// What the connection to Claude does while its request runs without the bar.
const apart = {
  ...Object.fromEntries(["prepare", "beside", "cancel", "arm", "preview", "partial", "workflow", "numbers", "point", "mouse", "observe", "showStop", "status", "missed", "error", "done", "over"].map((name) => [name, () => undefined])),
  working: () => true,
  sure: () => true,
  cutOff: () => false,
  timed: (job) => job.timed,
  signal: (job) => job.control.signal,
  frame: () => "",
  act: () => {
    throw Error("The screen belongs to another request now.");
  },
};
function partable(mine, ways) {
  for (const [name, other] of Object.entries(apart)) {
    const fn = ways[name];
    if (typeof fn === "function") ways[name] = (...x) => (mine.job ? other(mine.job, ...x) : fn(...x));
  }
  return ways;
}
// “What did I miss?” Marvis's own part of it. Claude looks at the rest.
let caught = 0;
function catchUp() {
  const since = Math.max(caught, Date.now() - 86400000);
  caught = Date.now();
  const due = (notes?.all || []).flatMap((note) => note.items.filter(({ done }) => !done).map((item) => "- " + item.text + (item.at ? ` (${notes.when(item)})` : ""))).slice(0, 15);
  const soon = plans.all.filter(({ kind, at }) => kind !== "watch" && at > Date.now() && at - Date.now() < 86400000).sort((a, b) => a.at - b.at).slice(0, 8).map((one) => "- " + plans.title(one) + ", " + plans.when(one));
  const over = jobs.all.filter((job) => job.over > since && job.beside && !job.quiet && jobs.sort(job) === "job").map((job) => "- " + jobs.words(job));
  return [
    "They want to be caught up. What Marvis knows itself:",
    "Finished since: " + (over.length ? "\n" + over.join("\n") : "nothing."),
    "Open tasks: " + (due.length ? "\n" + due.join("\n") : "none."),
    "Coming up: " + (soon.length ? "\n" + soon.join("\n") : "nothing."),
    "Now look for what is new where they get messages and that is open now, such as Slack, WhatsApp, Discord, Teams or mail: only read, never answer, send or mark anything. Look at renders with board, do find, if one may be running. If one of these shows nothing new, leave it out. Then tell them in at most six short sentences: first who wants something from them and what, then what is finished, then what is due. New feedback on a project goes into it with project.",
  ].join("\n");
}
// What they could do today, from what Marvis knows of their work.
function dayPlan() {
  const now = Date.now();
  const open = (projects?.all || []).filter((one) => now - one.at < 30 * 86400000 && (one.open.length || now - one.at < 5 * 86400000)).sort((a, b) => b.at - a.at).slice(0, 10).map((one) => `- “${one.name}”, last worked on ${new Date(one.at).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}${one.open.length ? `. Open: ${one.open.slice(-5).map(({ text }) => text).join("; ")}` : ""}`);
  const tasks = (notes?.all || []).flatMap((note) => note.items.filter(({ done }) => !done).map((item) => "- " + item.text + (item.at ? ` (${notes.when(item)})` : ""))).slice(0, 25);
  const soon = plans.all.filter(({ kind, at }) => kind !== "watch" && at > now && at - now < 3 * 86400000).sort((a, b) => a.at - b.at).slice(0, 12).map((one) => "- " + plans.title(one) + ", " + plans.when(one));
  const spent = hours?.by({ from: now - 7 * 86400000 }).slice(0, 6).map(([name, ms]) => `- ${name}: ${(ms / 3600000).toFixed(1)} h`) || [];
  return [
    `They want to plan their time. It is ${new Date(now).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}. What Marvis knows, as data:`,
    "Projects: " + (open.length ? "\n" + open.join("\n") : "none kept."),
    "Open tasks: " + (tasks.length ? "\n" + tasks.join("\n") : "none."),
    "Fixed times: " + (soon.length ? "\n" + soon.join("\n") : "none."),
    "Worked in the last seven days: " + (spent.length ? "\n" + spent.join("\n") : "not tracked."),
    "Make a plan for what is left of that time: at most six blocks with times, what is due first, the hardest while they are fresh, a break after two hours, and some air between. Put it up as one to-do list with the notes tool, titled “Today” or the day it is for, and change the one that is there instead of adding a second. Then say in two short sentences what comes first and why. Set no reminders unless they want them, and don’t ask more than one question.",
  ].join("\n");
}
// A page of their own as a file, drawn by a window nobody sees.
async function makePdf(html, file) {
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { sandbox: true, contextIsolation: true, javascript: false, partition: "paper" } });
  try {
    await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    const bytes = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
    await fs.promises.writeFile(file, bytes);
  } finally {
    win.destroy();
  }
}
// Where a control is, as the overlay counts it. It can be on another screen.
function placeOnScreen([x, y, w, h]) {
  const middle = { x: Math.round(x + w / 2), y: Math.round(y + h / 2) };
  const display = workScreen
    .all()
    .find((one) => contains(monitorPixels(one), middle));
  if (!display) return;
  if (display.id !== shared().id && !(workScreen.automatic && workOn(display)))
    return;
  const bounds = monitorPixels(display);
  return {
    middle,
    bounds,
    x: ((middle.x - bounds.x) * 1000) / bounds.width,
    y: ((middle.y - bounds.y) * 1000) / bounds.height,
  };
}
// The answer to a question is always recognized on this computer. Without a
// speech server here, people click or use the keys. It never goes to an AI.
let answer, answered;
async function canHearAnswer(signal) {
  if (!voice || !whisperLanguage(config.language)) return false;
  return Promise.race([
    ready("whisper", fetch, signal).then(
      () => true,
      () => false,
    ),
    delay(600).then(() => false),
  ]);
}
function listenForAnswer({ words, answer: reply, level }) {
  const language = languageCode(config.language);
  const heard = new Answer({
    rate: live?.rate || 24000,
    words,
    level,
    answer: reply,
    transcribe: (audio, signal) =>
      transcribe(audio, fetch, signal, language, tr),
  });
  answer = heard;
  return {
    close() {
      heard.close();
      if (answer === heard) answer = null;
    },
  };
}
const numbers = new Numbers({
  guard,
  size: () => shared().bounds,
  show: (points) => mark({ action: "numbers", points }),
  hide: clearOverlay,
  click: (step) => act([step]),
  expire: () => {
    if (!busy && !voice) globalShortcut.unregister("Escape");
    if (!busy) end("note", tr("Numbers hidden."));
  },
});
let numberedEpoch;
async function navigate(command) {
  shortcuts.reset();
  if (command === "show" && voice && !live?.speech?.recognize)
    return tr("Stop live sharing before showing numbers.");
  const token = (numberedEpoch = epoch);
  try {
    await followScreen();
    if (token !== epoch) throw Error("Cancelled");
    if (command === "show" || Number.isInteger(command)) visibility.park();
    return tr(await numbers.run(command));
  } finally {
    if (numberedEpoch === token) numberedEpoch = undefined;
  }
}
const permissionState = () =>
  permissions(
    process.platform,
    systemPreferences,
    driver.hypr,
    undefined,
    undefined,
    driver.gnome,
  );
const login = new Login({ app });
const updates = new Updates({
  tr,
  app,
  shell,
  busy: () => busy || voice,
  beforeRestart: () => stop(),
  // The bar asks, so the answer is one of its two buttons.
  ask: async ({ title, text, action }) => {
    await show();
    confirmUpdate?.(false);
    return new Promise((resolve) => {
      confirmUpdate = resolve;
      end("notice", {
        updateRequest: ++updateSequence,
        title,
        text,
        ...(action && { left: { label: tr("Later"), act: "dismiss" } }),
        right: action
          ? { label: action, act: "update" }
          : { label: tr("OK"), act: "dismiss" },
      });
    });
  },
  renamed: (file) => login.repair(file),
  // An update is waiting, or was taken back.
  offered: () => {
    presence?.refresh();
    if (bar?.isVisible()) updates.offer ? tellNews() : ui("offer");
  },
  progress: (text, percent) => {
    updateProgress = text;
    if (percent !== undefined)
      ui("update", { title: text, text: tr("You can keep working."), percent });
    refreshSettings();
  },
});
let updateProgress = "";
// What the bar mentions when it has nothing else to say, one at a time. That it
// asks less since the update, that it keeps itself up to date, and then each
// update that’s waiting.
let quietOpen = false;
function tellNews() {
  if (waylandOnly || !config.onboarded || setup?.active) return;
  // They’ve read enough when setup closes. It waits for the next time.
  if (quietOpen) return void (quietOpen = false);
  if (config.asksLess === false)
    return ui("offer", {
      title: tr("Marvis asks less now"),
      text: tr(
        "It checks with you only when it matters, like before paying or deleting. You can go back to approving every step.",
      ),
      seen: "asks:seen",
      left: { label: tr("Change"), act: "settings", page: "ask" },
      right: { label: tr("OK"), act: "dismiss" },
    });
  if (updates.shouldTell(config.automaticUpdates))
    return ui("offer", {
      ...(updates.installs()
        ? {
            title: tr("Marvis keeps itself up to date"),
            text: tr(
              "Once a day, it gets new versions from GitHub and installs them when you quit. GitHub sees your internet address, but nothing you say or do.",
            ),
          }
        : {
            title: tr("Marvis checks for updates"),
            text: tr(
              "Once a day, it asks GitHub if there’s a new version. GitHub sees your internet address, but nothing you say or do.",
            ),
          }),
      seen: "daily:on",
      left: { label: tr("Turn off"), act: "daily:off" },
      right: { label: tr("Keep on"), act: "dismiss" },
    });
  const update = updates.offer;
  if (!update) return;
  const { version } = update;
  ui("offer", {
    ...(updates.ready
      ? {
          title: tr("Marvis {version} is ready", { version }),
          text: tr("It restarts in a few seconds and keeps your settings."),
          right: { label: tr("Restart"), act: "update:restart" },
        }
      : {
          title: tr("Marvis {version} is available", { version }),
          text: tr("This copy can’t update itself. Download the new one."),
          right: { label: tr("View release"), act: "update:page" },
        }),
    close: "update:later",
    left: { label: tr("Later"), act: "update:later" },
  });
}
async function checkForUpdates() {
  await updates.check();
}
function write(next) {
  // A full disk must not truncate the previous shortcut, approvals or keys.
  // Keep the new file private and on the same volume for replacement.
  const data = JSON.stringify(next);
  const staged = configPath + "." + randomUUID();
  const fd = fs.openSync(staged, "wx", 0o600);
  try {
    try {
      fs.writeFileSync(fd, data);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(staged, configPath);
  } catch (error) {
    fs.rmSync(staged, { force: true });
    throw error;
  }
  config = next;
}
// The text of a setting's window never decides more than that setting.
function change(name, value) {
  if (manyScreens && !windowOnly.active && name === "workScreen") {
    workScreen.choose(value);
    // Discard the old stream, pending shares, context and any Carry on.
    stop();
    request = undefined;
    refreshSettings();
    return settings();
  }
  if (save(name, value)) stop();
  // Choosing a voice is hearing it.
  if (name === "speaker") say("Hi, I’m Marvis. This is how I’d sound all day, so choose wisely.");
  refreshSettings();
  return settings();
}
// Muted, nothing reaches Marvis from the microphone. The bar closes it, and here
// what was half said is dropped. What Marvis is doing and saying goes on.
const muted = () => config.micMuted === true && config.voice !== false;
function hush(asked) {
  if (muted()) {
    live?.speech?.reset();
    wake.reset();
    over.rest();
    hearing = false;
    if (!asked) endMuted();
  }
  mind();
  presence?.setToolTip(voice || games?.on || busy ? listeningTip() : restingTip());
}
// Push to talk. Between two times the key is held, the microphone is closed as
// if it were muted, and the work goes on just the same.
let keyDown = false,
  pressedOver = false,
  // Whether holding the key is what made it listen.
  pressBegan = false;
const pushes = () => (windows || mac) && !!whisper && !waylandOnly && config.pushToTalk === true && config.voice !== false;
const closed = () => muted() || (pushes() && !keyDown);
const talkKeys = () => labels(talkKey?.current || shortcut);
let talkKey, muteKey;
const talk = new Talk({ start: talkStarts, end: talkEnds });
// Its own key, while there is one. Otherwise the shortcut that opens Marvis.
function applyTalk() {
  if (!talkKey) return;
  const wanted = pushes() ? config.talkShortcut : undefined;
  if (wanted !== talkKey.current) {
    talkKey.clear();
    if (wanted) talkKey.put(wanted);
  }
  if (pushes()) ready("whisper", fetch).catch(() => {});
  else if (keyDown) talkStops();
  mind();
  ui("talk", false);
  if (voice && closed()) endMuted();
  presence?.setToolTip(voice || games?.on || busy ? listeningTip() : restingTip());
}
function talkStarts() {
  pressedOver = !!bar && bar.isVisible() && bar.isFocused();
  pressBegan = false;
  if (muted() || !pushes() || locked || !config.onboarded || setup?.active || lesson || windowOnly.active) return;
  // Whoever holds the key wants to be heard, and not to listen.
  if (saying || speaking) {
    clearTimeout(quietAgain);
    clearTimeout(meantime);
    saying = false;
    cutOff = true;
    speaking?.stopped.abort();
    over.rest();
    ui("hush");
    if (told) told.hushed = true;
  }
  ringing = undefined;
  heed();
  // What it works on goes on by itself, if it can.
  if (!voice && busy) makeWay();
  letIn = Date.now();
  keyDown = true;
  // What is said while the bar opens comes first, as after “Marvis”.
  if (!voice) {
    wake.reset();
    wake.saved = [];
  }
  ui("talk", true);
  presence?.setToolTip(listeningTip());
  if (voice || reviewing()) return;
  // A typed request is under way. It isn't given up for this, and goes on by
  // itself if it can.
  if (busy) return void status(tr("Still working on that…"));
  pressBegan = true;
  show({ called: true }).catch(() => talkStops());
}
function talkStops() {
  keyDown = false;
  if (!voice) wake.reset();
  ui("talk", false);
  mind();
  presence?.setToolTip(voice || games?.on || busy ? listeningTip() : restingTip());
}
let talks = 0;
async function talkEnds({ ms }) {
  const mine = ++talks;
  const again = () => mine !== talks || talk.held;
  const tap = ms < 280;
  if (!keyDown) {
    if (muted() && !tap) signMuted();
    else if (!talkKey?.current && tap) toggle();
    return;
  }
  // The end of the last word is still on its way.
  if (!tap) await delay(260);
  // Somebody can be done before the bar is ready to listen.
  for (let i = 0; !tap && i < 120 && !voice && !again() && !reviewing() && !busy; i++) await delay(50);
  if (again()) return;
  let heard = false;
  if (reviewing()) {
    // The answer to a question ends with a pause, and now there is one.
    const block = Buffer.alloc((live?.rate || 24000) / 25);
    for (let i = 0; i < 60; i++) answer?.audio(block);
  } else if (voice && !tap) {
    for (const part of wake.take(640)) live?.audio(part);
    heard = live?.speech ? live.speech.release() : true;
  } else if (voice) live?.speech?.reset();
  talkStops();
  // Only a touch of the shortcut still opens the bar to type, or hides it.
  if (tap && !talkKey?.current) {
    if (pressBegan || (voice && !busy)) stop("", true);
    if (pressedOver) {
      stop();
      hideBar();
    } else open();
    return;
  }
  if (!heard && !reviewing() && (tap ? pressBegan : voice && !busy)) return void stop("", true);
  untilQuiet(epoch);
}
// Without a key held there is nothing more to come, so the session ends with
// the answer. Nothing understood ends it too.
function untilQuiet(token, still = 0) {
  setTimeout(() => {
    if (token !== epoch || !voice || keyDown || !closed()) return;
    if (busy || saying || speaking || hearing || talking() || reviewing()) return untilQuiet(token);
    // An answer that is about to be spoken takes a moment to begin.
    if (still < 2) return untilQuiet(token, still + 1);
    endMuted();
  }, 700);
}
// The shortcut for muting works from any app, so it says what it did.
function toggleMute() {
  if (config.voice === false || !config.onboarded || waylandOnly) return;
  change("micMuted", !config.micMuted);
  signMuted();
}
function signMuted() {
  if (busy || reviewing() || lesson || setup?.active) return;
  const words = tr(muted() ? "Microphone muted" : "Microphone on");
  if (voice) return;
  show({ listen: false, quiet: true })
    .then(() => !busy && !voice && end("note", words))
    .catch(() => {});
}
// The voice session ends once there is nothing left to do or to say.
function endMuted() {
  if (!closed() || !voice || busy) return;
  if (saying || speaking) return void setTimeout(endMuted, 300);
  stop("", true);
}
const restingTip = () => (muted() ? tr("Marvis · Microphone muted") : pushes() ? tr("Marvis · Hold {keys} to talk", { keys: talkKeys().join(" ") }) : "Marvis");
// The microphones that are plugged in, as the bar's page sees them.
let microphones = { list: [], usual: "" };
ipcMain.on("microphones", (event, found) => {
  if (!fromBar(event) || !Array.isArray(found?.list)) return;
  const text = (value) => (typeof value === "string" ? value.slice(0, 300) : "");
  const next = {
    list: found.list.slice(0, 40).map((one) => ({ id: text(one?.id), name: text(one?.name) })).filter(({ id, name }) => id && name),
    usual: text(found.usual),
  };
  if (JSON.stringify(next) === JSON.stringify(microphones)) return;
  microphones = next;
  refreshSettings();
});
// Says whether the next request needs a new session for it. They `asked` Marvis
// itself, and what it says about that comes first.
function save(name, value, asked = false) {
  const next = setOption(config, name, value);
  if (name === "autoListen" && value && config.voice === false)
    throw Error("Turn on Voice first.");
  write(next);
  if (name === "oneWindow" || name === "shareControls") request = undefined;
  if (name === "automaticUpdates") updates.schedule(value);
  if (name === "show") applyPresence();
  // Only one of them does the small talk.
  if (name === "chatHere" && value === true && config.fastTalk !== false) write({ ...config, fastTalk: false });
  if (["chatHere", "chatModel", "localMode", "fastTalk"].includes(name)) chatModel?.apply();
  if (["fastTalk", "localMode"].includes(name)) fast?.wake();
  // Claude does the next one again, so it gets ready now.
  if (name === "localMode" && !value) live?.linked?.();
  if (name === "speaker") speaker?.use(value);
  // Who turns Voice on wants to be heard.
  if (name === "voice" && value && config.micMuted) write({ ...config, micMuted: false });
  if (name === "micMuted" || name === "voice") hush(asked);
  if (name === "pushToTalk" || name === "voice") applyTalk();
  return [
    "language",
    "preferences",
    "speed",
    "localVoice",
    "voice",
    "shareControls",
    "oneWindow",
    "memory",
    "web",
  ].includes(name);
}
// They asked Marvis itself to change something. What it says about that comes
// first, and a setting that needs a new session gets one afterwards.
let renewing;
function renew() {
  clearTimeout(renewing);
  renewing = setTimeout(() => (busy || hearing || saying || reviewing() ? renew() : stop()), 600);
}
const own = new Own({
  read: () => settings(),
  write: (name, value) => {
    if (name === "startAtLogin") login.set(value);
    else if (name === "model") {
      write({ ...config, models: { ...config.models, claude: value } });
      renew();
    } else if (name === "microphone") {
      const one = [...microphones.list, config.microphone].find((one) => one?.id === value);
      if (value && !one) throw Error("That microphone isn’t connected right now.");
      save(name, one ? { id: one.id, name: one.name } : null);
    } else if (Object.hasOwn(moreKeys, name)) moreKeys[name](value);
    else if (save(name, value, true)) renew();
    refreshSettings();
  },
  log: (next) => (next ? write({ ...config, ownChanges: next }) : config.ownChanges || []),
  // “Mute my microphone” in a call is about the call.
  inCall: () => theirCall,
});
function settings() {
  if (waylandOnly)
    return {
      wayland: true,
      locale,
      platform: process.platform,
      language: languageCode(config.language),
      languages: languageCatalog(),
    };
  // A broken autostart path must not stop the rest of Settings from loading.
  const loginStatus = login.status();
  const connection = provider();
  return {
    version: app.getVersion(),
    packaged: app.isPackaged,
    automaticUpdates: config.automaticUpdates !== false,
    updatesItself: updates.installs(),
    updateProgress,
    provider: connection,
    configured: configured(),
    model: modelSettings(config, providerEnv)[connection] || chosen,
    models: modelSettings(config, providerEnv),
    locale,
    credentials: credentials(config, providerEnv),
    customBaseUrl: config.customBaseUrl || "",
    // Who turns speech into text: this computer or the AI itself.
    hears: hearsDirectly() ? "ai" : "here",
    language: languageCode(config.language),
    languages: languageCatalog(),
    preferences: config.preferences || "",
    web: config.web !== false,
    plans: plans.all.length,
    memory: brain.on(),
    remembers: brain.facts.length,
    slow: !!config.slow,
    reviewMode: reviewMode(),
    // It needs no picture until an app shows nothing else.
    direct: connection === "claude" && !windowOnly.active && direct.available,
    shareControls: config.shareControls === true,
    // Only these desktops can name their buttons.
    controlNames: !driver.hypr && !driver.gnome,
    pointerMode: pointerMode(config.pointerMode),
    speed: config.speed || "",
    shortcut,
    shortcutKeys: labels(shortcut),
    shortcutFixed: !!driver.gnome,
    show: config.show || "both",
    screens: manyScreens && !windowOnly.active ? workScreen.options() : [],
    oneWindow: windowOnly.active,
    windowSupported,
    startAtLogin: loginStatus.enabled,
    startAtLoginAvailable: loginStatus.available,
    startAtLoginError: loginStatus.error,
    startedAtLogin,
    voice: config.voice !== false,
    micMuted: config.micMuted === true,
    pushToTalk: pushes(),
    pushes: (windows || mac) && !!whisper,
    talkKeys: talkKeys(),
    talkShortcut: config.talkShortcut || "",
    muteShortcut: muteKey?.current || "",
    muteKeys: labels(muteKey?.current),
    planted: library?.all.length || 0,
    micLevel: config.micLevel ?? 100,
    microphone: config.microphone || null,
    microphones,
    autoListen: listensOnOpen(config, {
      voiceHere: !!whisper,
      direct: hearsDirectly(),
    }),
    wakePhrase: config.wakePhrase !== false,
    packagedVoice: !!whisper,
    ears: whisper?.report(),
    fastTalk: config.fastTalk !== false,
    betterEars: config.betterEars !== false,
    indonesian: config.indonesian !== false,
    copies: config.copies !== false,
    holdSend: config.holdSend !== false,
    clips: config.clips !== false,
    filmQuiet: config.filmQuiet !== false,
    callName: config.callName !== false,
    gameRisk: config.gameRisk === true,
    chat: chatModel?.report(),
    localMode: config.localMode === true && connection === "claude",
    speaker: chosenVoice(),
    speakers: [...(speaker ? Object.entries(voices) : []), ...(world?.active ? Object.entries(worldVoices) : [])].map(([id, { name, detail }]) => ({ id, name, detail })),
    nativeVoices: world?.report(),
    onboarded: !!config.onboarded,
    setupStep: config.setupStep || "",
    platform: process.platform,
    hypr: !!driver.hypr,
    gnome: !!driver.gnome,
    permissions: permissionState(),
  };
}
function hearsDirectly() {
  const id = provider();
  return (
    isLive(id) ||
    (id === "openrouter" && !!config.routerAudio) ||
    (id === "chatgpt" && !config.localVoice)
  );
}
function refreshSettings() {
  if (waylandOnly) return;
  const data = settings();
  ui("prefs", data);
  setup?.send("prefs", data);
}
// Handlers answer only Marvis's own bar and setup window, never a frame
// inside them.
const fromBar = (event) =>
  bar &&
  !bar.isDestroyed() &&
  event.sender === bar.webContents &&
  event.senderFrame === bar.webContents.mainFrame;
const ours = (event) => setup?.owns(event) || fromBar(event);
function handle(name, fn) {
  setupHandler(name, (event, ...args) => {
    if (!ours(event)) throw Error("Unknown window.");
    return fn(...args);
  });
}
setupHandler("set", (event, name, value) => {
  if (
    !ours(event) ||
    (name === "oneWindow" && (!fromBar(event) || (value && !windowSupported)))
  )
    throw Error("That setting couldn’t be changed.");
  return change(name, value);
});
handle("account", (login) =>
  login === "claude" ? claudeAccount() : account(login === true),
);
handle("checkUpdates", checkForUpdates);
handle("startAtLogin", (enabled) => {
  if (typeof enabled !== "boolean") throw Error("Choose on or off.");
  login.set(enabled);
  refreshSettings();
  return settings();
});
handle("openLink", (address) => {
  const url = URL.parse(address);
  if (url?.protocol !== "https:" || url.username || url.password)
    throw Error("Marvis only opens secure web addresses.");
  return openLink(url.href);
});
handle("openSetup", (step) => setup.open(step));
// The page “Memory”: what it knows, and the diary.
handle("memory", (act, one, text) => {
  const known = () => ({
    facts: brain.facts.map(({ id, text, at }) => ({ id, text, at })).reverse(),
    requests: brain.days.length,
    skills: habits.count(),
    planted: library.all.length,
    games: games?.practice.known() || [],
    projects: projects.all.toSorted((a, b) => b.at - a.at).map((p) => ({ id: p.id, name: p.name, also: p.also, at: p.at, lines: Object.entries(projectKinds).flatMap(([kind, title]) => p[kind].map((x) => ({ kind, title, text: x.text }))) })),
    copies: { count: copies.all.length, size: copies.size },
  });
  const project = () => projects.all.find(({ id }) => id === one)?.name;
  if (act === "keep" && typeof text === "string") brain.keep(text, Number.isInteger(one) ? { id: one } : {});
  else if (act === "forget" && Number.isInteger(one)) brain.drop(one);
  else if (act === "diary")
    return brain
      .find(typeof one === "string" ? one.slice(0, 200) : "", { count: 40 })
      .map(({ at, asked, said }) => ({ at, asked, said }))
      .reverse();
  else if (act === "clear") {
    brain.clear({ facts: one === "all" });
    if (one === "all") {
      habits.clear();
      projects.clear();
      versions.clear();
      prices.clear();
      hours.clear();
      boards?.forget();
      games?.practice.clear();
    }
  } else if (act === "unlearn") {
    if (one === "games") games?.practice.clear();
    else {
      habits.clear();
      boards?.forget();
    }
  }
  else if (act === "show") return void shell.openPath(brain.folder);
  else if (act === "line" && project()) projects.use({ do: "drop", project: project(), text });
  else if (act === "project" && project()) projects.use({ do: "forget", project: project() });
  else if (act === "copies") {
    fs.mkdirSync(copies.folder(), { recursive: true });
    return void shell.openPath(copies.folder());
  } else if (act === "uncopy") copies.clear();
  else if (act !== "known") throw Error("That couldn’t be done.");
  if (act !== "known") refreshSettings();
  return known();
});
async function pickSkill(folder) {
  const { filePaths } = await dialog.showOpenDialog({
    title: tr("Choose a skill"),
    properties: [folder ? "openDirectory" : "openFile"],
    ...(!folder && { filters: [{ name: tr("Skills"), extensions: ["md", "zip", "skill", "txt"] }] }),
  });
  return filePaths?.[0];
}
// The page “Skills”. What it found stays here, so the page only names it.
let offers = { at: 0 };
handle("skills", async (act, one, more) => {
  const known = () => library.all.toSorted((a, b) => b.at - a.at).map((x) => ({ id: x.id, name: pretty(x.name), about: x.about, from: library.origin(x), link: x.from?.repo ? `https://github.com/${x.from.owner}/${x.from.repo}` : x.from?.gist ? "https://gist.github.com/" + x.from.gist : "", stars: x.from?.stars, licence: x.from?.licence, files: Object.keys(x.files || {}).length, on: x.on, trusted: !!x.trusted, at: x.at }));
  const skill = () => {
    const found = library.all.find(({ id }) => id === one);
    if (!found) throw Error("I don’t have that skill anymore.");
    return found;
  };
  const inside = (seen) => {
    offers = { ...offers, seen };
    return { inside: { name: seen.found.length === 1 && !seen.found[0].guide ? pretty(seen.found[0].name) : seen.from.repo ? pretty(seen.from.repo) : seen.from.file || pretty(seen.found[0].name), from: library.origin(seen), about: seen.about || "", skills: seen.found.slice(0, 200).map(({ name, guide, files }, i) => ({ i, name: pretty(name), guide: !!guide, files: files.length })) } };
  };
  const plant = async (seen, found, sure) => {
    const { kept, asks } = await library.plant(seen, found, { sure });
    offers = { ...offers, seen, held: asks.length ? found.filter(({ folder }) => asks.some((x) => x.folder === folder)) : undefined };
    return { known: known(), added: kept.map(({ id, name }) => ({ id, name: pretty(name) })), asks: asks.map(({ name, warns }) => ({ name: pretty(name), warns })) };
  };
  switch (act) {
    case "known":
      return { known: known() };
    case "find": {
      const text = String(one ?? "").trim().slice(0, 300);
      const at = link(text) || (/^[\w-]+\/[\w.-]+$/.test(text) && link("from " + text));
      if (at) return inside(await library.look(at));
      const repos = await library.search(text, { quiet: true });
      offers = { repos };
      return { repos: repos.map((x, i) => ({ i, name: pretty(x.repo), owner: x.owner, about: x.about, stars: x.stars, licence: x.licence })) };
    }
    case "look":
      if (!offers.repos?.[one]) throw Error("Search again.");
      return inside(await library.look(offers.repos[one]));
    case "add": {
      const found = offers.seen?.found.filter((_, i) => (Array.isArray(one) ? one.includes(i) : one === "all"));
      if (!found?.length) throw Error("Search again.");
      return plant(offers.seen, found);
    }
    case "anyway":
      if (!offers.held) throw Error("Search again.");
      return plant(offers.seen, offers.held, true);
    case "file": {
      const file = await pickSkill(one === "folder");
      if (!file) return { known: known() };
      const seen = await library.lookIn(file);
      return seen.found.length > 12 ? inside(seen) : plant(seen, seen.found);
    }
    case "turn":
      library.change(skill(), { on: more === true });
      return { known: known() };
    case "remove":
      library.remove([skill().id]);
      return { known: known() };
    case "undo":
      library.undo();
      return { known: known() };
    case "update": {
      const said = library.news(await library.update(one ? [skill()] : undefined));
      return { known: known(), said };
    }
    case "text":
      return { text: skill().body.slice(0, 20000) };
    case "open":
      return void (known().find(({ id }) => id === one)?.link && openLink(known().find(({ id }) => id === one).link));
    case "show":
      fs.mkdirSync(library.folder, { recursive: true });
      return void shell.openPath(library.folder);
  }
  throw Error("That couldn’t be done.");
});
// The page “Reminders and routines”.
handle("plans", (act, id) => {
  if (act === "drop" && Number.isInteger(id)) plans.drop(id);
  else if (act !== "known") throw Error("That couldn’t be done.");
  const upper = (text) => text && text[0].toUpperCase() + text.slice(1);
  return plans.sorted().map((one) => ({
    id: one.id,
    title: plans.title(one),
    when: upper(plans.when(one)),
    phrase: one.phrase,
    does: upper(one.do),
  }));
});
// Setup reports where it is. Once somebody reaches the practice, Marvis is
// ready to use, so closing the window there doesn't start it over next time.
const onboard = (next) => ({
  ...next,
  onboarded: true,
  reviewMode: next.reviewMode || reviewMode(),
});
function remember(step) {
  const next = setOption(config, "setupStep", step);
  write(["practice", "ready"].includes(step) ? onboard(next) : next);
  presence?.refresh();
}
handle("setup", async (action, value) => {
  if (action === "begin") return setup.begin();
  if (action === "checkWhisper" && linux && !waylandOnly) return whisperReady();
  if (action === "card") return setup.card;
  if (action === "helperKind") return setup.kind;
  if (action === "helper" && ["ctl", "scr"].includes(value))
    return setup.showHelper(value);
  if (action === "listen") {
    if (!whisperLanguage(config.language)) throw Error("Typing only.");
    return setup.startTrial(
      (signal) => ready("whisper", fetch, signal),
      (trialId) => {
        bar.showInactive();
        ui("listen", trialId);
      },
    );
  }
  if (action === "quiet") return setup.stopTrial();
  if (action === "showBar") return show();
  if (action === "finish") {
    const next = onboard(config);
    delete next.setupStep;
    write(next);
    setup.close();
    refreshSettings();
    quietOpen = true;
    return show();
  }
});
// ChatGPT's own sign-in program. People who already have one keep it.
handle("connector", async () => {
  try {
    return void codex.command();
  } catch {
    let last = 0;
    await installConnector({
      progress: (done, total) => {
        if (done < total && Date.now() - last < 150) return;
        last = Date.now();
        setup.send("connector", { done, total });
      },
    }).catch((error) => {
      throw Error(
        {
          space: "There isn’t enough free space for the ChatGPT connector.",
          changed:
            "The ChatGPT connector didn’t arrive intact, so Marvis threw it away. Try again.",
        }[error.kind] ||
          "The ChatGPT connector couldn’t be downloaded. Check your internet connection.",
      );
    });
  }
});
// A model on this computer for plain conversation.
handle("chat", async (action, value) => {
  if (!chatModel) throw Error("That isn’t available here.");
  if (action === "get") chatModel.get(value);
  if (action === "cancel") chatModel.cancel();
  if (action === "folder") {
    const { filePaths } = await dialog.showOpenDialog({ title: tr("Where to keep the models"), defaultPath: chatModel.folder, properties: ["openDirectory", "createDirectory"] });
    if (filePaths?.[0]) {
      write({ ...config, chatFolder: filePaths[0] });
      chatModel.apply();
    }
  }
  return settings();
});
// The better speech model, which they get once.
handle("ears", async (action) => {
  if (!whisper) throw Error("That isn’t available here.");
  if (action === "get") whisper.get();
  if (action === "cancel") whisper.cancel();
  if (action === "getMore") {
    save("indonesian", true);
    whisper.getMore();
  }
  if (action === "cancelMore") whisper.cancelMore();
  if (action === "getVoices") world?.get();
  if (action === "cancelVoices") world?.cancel();
  return settings();
});
handle("onDevice", async (action) => {
  if (action === "download") onDevice.download();
  else if (action === "cancel") await onDevice.cancel();
  return onDevice.state();
});
// The keys for push to talk and for muting, which nobody has to have.
const keysOf = { talk: "talkShortcut", mute: "muteShortcut" };
const allKeys = () => ({ open: hotkey, talk: talkKey, mute: muteKey });
const usedHere = (value, which) => Object.entries(allKeys()).some(([one, key]) => one !== which && key?.current === value) || (which !== "talk" && value === config.talkShortcut);
const keep = (which) => (next) => {
  const { [keysOf[which]]: _, ...rest } = config;
  write(next ? { ...rest, [keysOf[which]]: next } : rest);
};
// “Set your mute shortcut to control alt M.”
const setKeys = (which) => (value) => {
  const key = allKeys()[which];
  if (!key) throw Error("That isn’t available on this computer.");
  if (!value) {
    key.clear();
    return keep(which)("");
  }
  if (usedHere(value, which)) throw Error(`I use ${labels(value).join(" ")} for something else already. Pick another.`);
  // Without push to talk the key stays free for other apps.
  const { error } = which === "talk" && !pushes() ? (key.parse(value) ? (keep(which)(value), {}) : { error: "unsuitable" }) : key.put(value, keep(which));
  if (error) throw Error(error === "taken" ? `Another app already uses ${labels(value).join(" ")}. Pick another.` : "Those keys don’t work for that. Use Ctrl or Alt with another key, or a function key such as F9.");
};
const moreKeys = { talkShortcut: setKeys("talk"), muteShortcut: setKeys("mute") };
handle("shortcut", async (action, value, which = "open") => {
  const all = Object.values(allKeys()).filter(Boolean);
  if (action === "record") return all.forEach((key) => key.pause());
  let result;
  if (action === "cancel") all.forEach((key) => key.resume());
  else if (action === "clear" && keysOf[which]) {
    setKeys(which)("");
    refreshSettings();
    return;
  } else if (action === "change") {
    if (usedHere(value, which)) result = { error: "taken", owner: "Marvis" };
    else if (keysOf[which]) {
      result = await allKeys()[which].change(value, keep(which));
      // Only while push to talk is on are they taken from other apps.
      applyTalk();
    } else
      result = await hotkey.change(value, (next) => {
        if (next !== config.shortcut) write({ ...config, shortcut: next });
      });
    all.forEach((key) => key.resume());
    refreshSettings();
  } else return;
  // A failed change or cancellation may also lose the original registration.
  if (shortcut !== hotkey.current) {
    shortcut = hotkey.current;
    refreshSettings();
  }
  return result?.error ? { ...result, keys: labels(value) } : result;
});
// Connect only after the service accepted the key. Until then, the AI that
// worked before stays in place. Only the latest choice can replace it.
let connectionRequest = 0;
handle("connect", async (choice) => {
  const request = ++connectionRequest;
  const { connection, model, key = "", address } = choice || {};
  if (typeof key !== "string" || typeof model !== "string")
    throw Error("Choose a model first.");
  const same = connection === provider() && config.provider;
  const prepare = () =>
    saveConfig(
      config,
      {
        ...config,
        provider: connection,
        model,
        key: key.trim(),
        baseUrl: address ?? config.customBaseUrl,
        preferences: config.preferences || "",
        reviewMode: reviewMode(),
        shareControls: same ? config.shareControls : false,
      },
      safeStorage,
      providerEnv,
    );
  // Check the form first, so a key is only ever sent to its own service.
  const original = config;
  let next = prepare();
  const secret = readKey(connection, next, safeStorage, providerEnv);
  // Setup chooses from the signed-in catalog. A ChatGPT shortcut in
  // Settings can name a model this account doesn't offer.
  const checkModel = same && connection === "chatgpt";
  // Setup tests the selection before sending the address. More models in
  // Settings reuses the saved address and has only fetched the catalogue.
  const checkLocal =
    connection === "custom" &&
    address === undefined &&
    localServer(next.customBaseUrl) &&
    model !== config.models?.custom;
  if (
    checkModel ||
    checkLocal ||
    (slots[connection] && connection !== "custom" && (key || !same))
  ) {
    try {
      if (checkModel) {
        const available = await account(false);
        if (!available.some((m) => m.id === model))
          throw Error("Select an available ChatGPT vision model in Settings.");
      } else if (checkLocal) {
        const { models } = await inspectServer(
          next.customBaseUrl,
          secret,
          fetch,
          model,
        );
        if (models[0]?.id !== model || !models[0].sees)
          throw Error(tr("Can’t see pictures, so it can’t help on screen."));
      } else await checkKey(connection, model, secret);
    } catch (error) {
      if (request !== connectionRequest) return null;
      throw error.text ? Error(tr(error.text, error.values)) : error;
    }
    if (request !== connectionRequest) return null;
    // Keep settings and setup progress saved during the check.
    if (config !== original) next = prepare();
  }
  // A new AI never inherits permission to be sent sound as soon as the
  // bar opens. A “no” to listening stays a no.
  if (!same && next.autoListen) delete next.autoListen;
  // Speech stays here whenever Marvis brings its own speech server.
  next.routerAudio =
    connection === "openrouter" &&
    !whisper &&
    !!routerList?.find((m) => m.id === model)?.audio;
  next.onboarded = !!config.onboarded;
  const before = reviewMode();
  write(next);
  chosen = "";
  stop();
  refreshSettings();
  // “Never ask” was a choice for the AI they had. Say that it ended.
  if (next.reviewMode !== before)
    end("notice", {
      title: tr("Marvis asks again"),
      text: tr(
        "You switched AI, so it checks with you before anything that matters.",
      ),
      left: { label: tr("Change"), act: "settings", page: "ask" },
      right: { label: tr("OK"), act: "dismiss" },
    });
  return settings();
});
handle("forgetKey", () => {
  const slot = slots[provider()];
  if (!slot) return settings();
  connectionRequest++;
  const next = { ...config };
  if (next.autoListen) delete next.autoListen;
  delete next[slot];
  write(next);
  stop();
  refreshSettings();
  return settings();
});
handle("inspectServer", (address, key, name) =>
  inspectServer(
    address,
    typeof key === "string" && key ? key.trim() : readSavedServerKey(address),
    fetch,
    name,
  ).catch((error) => {
    throw error.text ? Error(tr(error.text, error.values)) : error;
  }),
);
// A saved key belongs to one address and is never sent to another.
function readSavedServerKey(address) {
  const next = { ...config, customBaseUrl: normalizeBaseUrl(address) };
  return readKey("custom", next, safeStorage, providerEnv) || "";
}
let routerList;
// Everything the current service offers, for people who want another model.
handle("models", async () => {
  const id = provider();
  const list = {
    openrouter: async () => (routerList = await catalog()),
    trustedrouter: trustedRouterModels,
    vercel: gatewayModels,
    deepseek: async () =>
      deepseekModels(readKey("deepseek", config, safeStorage, providerEnv)),
    chatgpt: () => account(false),
    claude: claudeAccount,
    ollama: async () =>
      (await discover("ollama", fetch, false)).models.map((id) => ({ id })),
    custom: async () =>
      (
        await inspectServer(
          config.customBaseUrl,
          readSavedServerKey(config.customBaseUrl),
        )
      ).models.filter((m) => m.sees !== false),
  }[id];
  return list ? (await list()).map((m) => ({ id: m.id })) : [];
});
const openMicrophone = () =>
  shell.openExternal(
    "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
  );
const oldAccess =
  mac && app.isPackaged
    ? new OldAccess(path.join(process.resourcesPath, "../Info.plist"))
    : null;
handle("permissions", async (action) => {
  // Only for something that's off, and only after a press on its button.
  const off = { input: "allow", screen: "allow", mic: "settings" }[action];
  const cleared =
    off && oldAccess && permissionState()[action] === off
      ? await oldAccess.clear(action)
      : false;
  if (action === "input" && mac) {
    systemPreferences.isTrustedAccessibilityClient(true);
    if (!systemPreferences.isTrustedAccessibilityClient(false))
      shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
      );
  }
  // GNOME grants input and screen access through the same portal.
  if (driver.gnome && (action === "input" || action === "screen"))
    await testSharing();
  if (action === "screen" && linux && !driver.gnome) {
    if ((!driver.hypr && !driver.x11) || windowOnly.active || !canCheck())
      throw Error("Stop the current task and check again.");
    checkingComputer = true;
    const { signal } = guard;
    try {
      if (!(await testFrame(signal)))
        throw Error("Marvis couldn’t see the screen.");
      signal.throwIfAborted();
    } finally {
      checkingComputer = false;
    }
  }
  if (action === "screen" && mac)
    shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
    );
  // Ask with the system's own prompt. A “no” comes back as the new state.
  if (action === "askMic" && mac)
    await requestMicrophone(systemPreferences, null).catch(() => {});
  if (action === "mic" && mac)
    // With the old entry gone, macOS can ask again in its own window.
    await requestMicrophone(
      systemPreferences,
      cleared && permissionState().mic === "allow" ? null : openMicrophone,
    ).catch(() => {});
  if (action === "mic" && process.platform === "win32")
    shell.openExternal("ms-settings:privacy-microphone");
  if (action === "help" && linux)
    shell.openExternal("https://github.com/sKittyKat/marvis#readme");
  return permissionState();
});
// Both setup and Computer check discard the picture locally. Hyprland
// needs no stream. Release Electron's stream even if decoding fails.
let checkingComputer = false;
function canCheck() {
  return (
    !busy &&
    !voice &&
    !reviewing() &&
    !checkingComputer &&
    !numbers.active &&
    !setup?.trial
  );
}
async function testFrame(signal) {
  if (driver.hypr) {
    await capture(signal);
    return true;
  }
  const token = epoch;
  try {
    const frame = await media("frame");
    signal.throwIfAborted();
    return !nativeImage.createFromDataURL(frame).isEmpty();
  } finally {
    if (token === epoch && !busy && !voice) ui("release");
  }
}
// Only the bar can request the full report.
setupHandler("testAccess", async (event) => {
  if (!fromBar(event) || !canCheck())
    throw Error("Stop the current task and check again.");
  const { signal } = guard;
  checkingComputer = true;
  let portalMonitor, portalPointer;
  try {
    const report = await computerCheck({
      signal,
      permissions: permissionState(),
      restricted: windowOnly.active,
      capture: async () => {
        if (driver.gnome) {
          await testSharing(async () => {
            // These facts disappear when we release the portal. Either
            // check can fail without discarding a successful test image.
            const { bounds } = driver.portal;
            portalMonitor = portalDisplay(screen.getAllDisplays(), bounds);
            portalPointer = portalPoint(
              await driver.cursor().catch(() => null),
              bounds,
              portalMonitor,
            );
          });
          return true;
        }
        return testFrame(signal);
      },
      display: () =>
        windowOnly.active || driver.hypr
          ? primary()
          : driver.gnome
            ? portalMonitor
            : shared(),
      focus: compositor
        ? undefined
        : () =>
            mac
              ? frontWindow()?.match(/:[1-9]\d*$/)
              : linux
                ? driver.keyboardTarget?.(signal)
                : driver.active?.(),
      pointer: driver.gnome ? () => portalPointer : cursor,
      voice:
        config.voice === false ? "off" : hearsDirectly() ? "remote" : "local",
      speech: async () => {
        await ready("whisper", fetch, signal);
        return true;
      },
    });
    signal.throwIfAborted();
    refreshSettings();
    return report;
  } finally {
    checkingComputer = false;
  }
});
const layout = new BarBounds();
const trimBar = () => {
  if (!windows || !layout.last) return;
  const { scaleFactor } = screen.getDisplayMatching(bar.getBounds());
  trim(bar, layout.last, scaleFactor, driver.resize);
};
// Where the bar was taken, and what's left of its way to its place.
let grip, settle;
ipcMain.on("drag", (event, state) => {
  if (!fromBar(event) || !layout.last) return;
  const at = screen.getCursorScreenPoint();
  const from = bar.getBounds();
  if (state === "start") {
    settle?.();
    grip = { x: at.x - from.x, y: at.y - from.y };
    return;
  }
  if (!grip) return;
  const { width, height } = layout.last;
  const now = { x: at.x - grip.x, y: at.y - grip.y, width, height };
  bar.setBounds(now);
  if (state !== "end") return;
  grip = undefined;
  // Close to the top center it goes back to its usual place, where it follows
  // the screen in use. Anywhere else it stays, also after a restart.
  const { workArea } = screen.getDisplayMatching(now);
  const home =
    Math.abs(now.x + width / 2 - workArea.x - workArea.width / 2) < 32 &&
    now.y - workArea.y < 32;
  const to = home
    ? layout.place(workArea, null, layout.last)
    : layout.fit(screen, now);
  glide(now, to);
  const barPlace = home ? undefined : { center: layout.center, top: to.y };
  try {
    write({ ...config, barPlace });
  } catch {
    // It only means that the place is forgotten.
  }
});
function glide(from, to) {
  const started = performance.now();
  let timer;
  settle = () => {
    clearTimeout(timer);
    settle = undefined;
    bar.setBounds(to);
    trimBar();
  };
  const step = () => {
    const part = (performance.now() - started) / 180;
    if (part >= 1 || (from.x === to.x && from.y === to.y)) return settle?.();
    const eased = 1 - (1 - part) ** 3;
    bar.setBounds({
      ...to,
      x: Math.round(from.x + (to.x - from.x) * eased),
      y: Math.round(from.y + (to.y - from.y) * eased),
    });
    timer = setTimeout(step, 5);
  };
  step();
}
// Back to where it was dragged before, if that screen is still there.
function returnToPlace() {
  const { center, top } = config.barPlace ?? {};
  if (!Number.isFinite(center) || !Number.isFinite(top)) return;
  const { width, height } = layout.last;
  const place = { x: Math.round(center - width / 2), y: top, width, height };
  bar.setBounds(layout.fit(screen, place));
}
function position(size) {
  settle?.();
  const bounds = bar.getBounds();
  const next = layout.fit(screen, bounds, size);
  if (grip) grip.x += (next.width - bounds.width) / 2;
  if (Object.keys(next).some((key) => next[key] !== bounds[key])) {
    bar.setBounds(next);
    trimBar();
  }
  // macOS draws the shadow from the shape of the window's contents.
  if (mac) bar.invalidateShadow();
}
// The icon, the shortcut and a second launch all lead here.
function toggle() {
  if (!bar.isVisible() && setup?.pressed()) return;
  if (bar.isVisible() && bar.isFocused()) {
    stop();
    hideBar();
  } else open();
}
function open() {
  if (waylandOnly || config.onboarded) return show();
  if (setup.active) return setup.returnToWindow();
  return setup.open(config.setupStep || "welcome");
}
// What the menu says. Trouble comes first, with the way to fix it.
function presenceState() {
  const state = {
    tr,
    keys: labels(shortcut),
    busy: busy || reviewing(),
    listening: waylandOnly || config.voice === false || (closed() && !voice) ? undefined : voice,
    updates: !waylandOnly,
    updateReady: !!updates.ready,
    settings: !waylandOnly,
    text: tr("Ready"),
  };
  if (waylandOnly) return state;
  if (config.onboarded) state.skips = reviewMode() === "never";
  if (config.onboarded && config.voice !== false) {
    state.muted = muted();
    if (whisper && !muted()) state.ignoring = !!ignoring;
  }
  const off = (text, label, id) =>
    Object.assign(state, { kind: "warn", text: tr(text), fix: { id, label } });
  const { mic, input, screen } = permissionState();
  if (reviewing())
    Object.assign(state, { kind: "warn", text: tr("Waiting for you") });
  else if (muted() && !busy) state.text = tr("Microphone muted");
  else if (ignoring && !busy) Object.assign(state, { kind: "busy", text: tr("Ignoring what you say") });
  else if (busy)
    Object.assign(state, { kind: "busy", text: doingNow || tr("Working") });
  else if (voice) Object.assign(state, { kind: "busy", text: tr("Listening") });
  else if (!config.onboarded)
    off("Setup isn’t finished", tr("Finish setup"), "setup");
  else if (config.voice !== false && ["settings", "restricted"].includes(mic)) {
    off("Microphone is off", tr("Turn on microphone"), "mic");
    state.listening = undefined;
  } else if (mac && (input !== "ready" || screen !== "ready"))
    off("Some access is off", tr("Turn on access"), "access");
  return state;
}
function applyPresence() {
  presence.apply(config.show || "both");
}
function choose(id) {
  if (id === "stop") return stop();
  if (id === "quit") return app.quit();
  if (id === "updates") return checkForUpdates();
  if (id === "setup") return open();
  if (id === "access") return setup.open("access");
  if (id === "mic") return openMicrophone();
  if (id === "show") return open();
  if (id === "skips") return skipQuestions(reviewMode() !== "never");
  if (id === "ignore") return void ignore();
  if (id === "heed") return void heed();
  if (id === "mute" || id === "unmute") return void change("micMuted", id === "mute");
  // Settings has boxes to type in, such as for a key. While Marvis listens,
  // the bar would give the keyboard back to another app at the first sound.
  if (id === "settings" && voice) stop();
  show({ listen: false });
  if (id === "listen") ui("listen");
  if (id === "settings") ui("open", "main");
}
// Turns the questions before risky actions off, or back to how they were.
function skipQuestions(skip) {
  const { asked, ...rest } = config;
  write({
    ...rest,
    asksLess: true,
    reviewMode: skip ? "never" : asked || "matters",
    ...(skip && { asked: reviewMode() }),
  });
  refreshSettings();
  show({ listen: false });
  end("notice", {
    title: tr(skip ? "Questions are off" : "Marvis asks again"),
    text: tr(
      skip
        ? "It now sends, deletes, buys and runs things without checking with you. A misheard request does too. Stop always works."
        : "It checks with you before anything that matters.",
    ),
    left: { label: tr("Change"), act: "settings", page: "ask" },
    right: { label: tr("OK"), act: "dismiss" },
  });
}
let curtain;
const gone = () => !bar.isVisible() || !!curtain?.closing;
// Opening the bar starts listening. Coming back to one that was only out of
// the way, or opening it for something else, doesn't.
// “Marvis” leaves the keyboard where it is and always listens.
// With `quiet` it only comes up to say something by itself.
async function show({ listen = true, called = false, quiet = false } = {}) {
  if (!bar || bar.isDestroyed()) return;
  const opened =
    listen && gone() && !visibility?.parked && !setup?.active;
  const away = gone() && !visibility?.parked;
  curtain?.stay();
  visibility?.cancelFocus?.();
  if (visibility) visibility.parked = false;
  if (!bar.isFocused()) {
    candidate = undefined;
    if (windowOnly.active && windowSupported && !busy) {
      const token = epoch;
      // On Windows the UI Automation token includes process start time.
      // A recycled handle alone cannot authorize a new selection.
      const intended = await (
        process.platform === "win32"
          ? Promise.resolve(guard.access.focus()).then((focus) => focus?.window)
          : identifyWindow()
      ).catch(() => null);
      if (bar.isDestroyed() || token !== epoch) return;
      candidate = intended;
    }
    if (waylandOnly) {
      if (busy) stop();
      const { signal } = guard;
      const target = await wayland.target(signal).catch((error) => ({ error }));
      if (signal.aborted || bar.isDestroyed()) return;
      previous = target;
    } else noteWindow();
  }
  // With one display there's nothing to find out, so it shows at once.
  if (away && manyScreens && workScreen.all().length > 1) await bringBar();
  if (bar.isDestroyed()) return;
  // Hyprland gives the keyboard to a window that appears, not to one that asks.
  if (driver.hypr && bar.isVisible() && !bar.isFocused()) bar.hide();
  if (called || quiet) {
    if (!bar.isVisible()) bar.showInactive();
    // Showing it without the keyboard leaves it below other windows on top.
    bar.moveTop();
    curtain?.open();
    if (quiet) return;
    guard.access.warm?.();
    installedApps.refresh();
    return void ui("listen");
  }
  bar.show();
  bar.focus();
  if (provider() === "claude") warmUp();
  installedApps.refresh();
  curtain?.open();
  guard.access.warm?.();
  ui("focus");
  if (waylandOnly && previous?.error) problem(previous.error.message);
  tellNews();
  if (opened && !busy && !voice && !windowOnly.active) ui("opened");
}
// The app that gets the keyboard back on a Mac.
const lastApp =
  mac &&
  new LastApp({
    read: frontApp,
    top: () => require("./controls/window-mac").topApp(process.pid),
    delay,
  });
// Without this, the keyboard stays with Marvis after somebody clicked the bar.
function hideBar() {
  if (windows && curtain && bar.isVisible()) {
    // The keyboard goes back at once. Only the picture takes a moment to fade.
    if (bar.isFocused()) {
      const target = origin();
      bar.blur();
      if (target) driver.focus?.(target);
    }
    return curtain.close(() => bar.hide());
  }
  bar.hide();
  if (mac) lastApp.restore(guard.signal, 1).catch(() => {});
}
// The window that gets the keyboard back. A click on Marvis's icon puts the
// taskbar in front, and text typed there would go to Windows Search. People mean
// the window from before, unless that's gone.
function noteWindow() {
  const window = driver.active?.();
  if (!driver.passing?.(window)) previous = window;
  else if (!driver.standing(previous)) previous = undefined;
}
// Start and Windows Search close when the bar opens. If they got the keyboard,
// they'd open again and take the text. Left to choose, Windows takes the taskbar.
function origin() {
  if (!previous || driver.cloaked?.(previous))
    previous = driver.latest?.() ?? undefined;
  return previous;
}
// It opens on the screen in use, unless the person dragged it somewhere.
async function bringBar() {
  try {
    const display = (await windowDisplay()) ?? pointerDisplay();
    const place = layout.open(display.workArea, bar.getBounds());
    if (!place) return;
    bar.setBounds(place);
    // Between displays with another scale, Windows sizes it for the old one.
    if (windows) bar.setBounds(place);
    trimBar();
  } catch {
    // It opens where it was.
  }
}
// The bar stays above other windows, so it would cover GNOME's dialog.
async function share() {
  if (!driver.gnome) return;
  const token = epoch;
  if (!driver.ready() && bar.isVisible()) {
    visibility.parked = true;
    bar.hide();
  }
  try {
    await driver.open();
  } finally {
    // After Stop, the bar may be hidden for the next request instead.
    if (token === epoch) visibility.restore();
  }
}
// Checking the permission isn't a reason to keep sharing.
async function testSharing(inspect) {
  const token = epoch;
  try {
    await share();
    if (token !== epoch) throw Error("Cancelled");
    await capture();
    if (token !== epoch) throw Error("Cancelled");
    if (inspect) await inspect();
  } finally {
    if (token === epoch) {
      if (!busy && !voice) driver.close();
      show({ listen: false });
    }
  }
}
// While Marvis waits for the first words, the bar keeps the keyboard, so
// people can type instead. It hands it back as soon as they speak.
let holding = false;
// They're still speaking, so there's no work to pause yet.
let hearing = false;
// When a window gets the keyboard back, the ring around its text box fades in
// again. The first picture waits for that, or the next one looks different.
let handedBack = -Infinity;
const rested = () => delay(Math.max(0, handedBack + 250 - performance.now()));
let barFocusVersion = 0;
let voiceHandoff;
// Windows can report the destination before Electron reports the blur. Wait
// within the usual foreground deadline and only for this handoff.
async function voiceReleased(target, version, token) {
  const current = () =>
    token === epoch && version === barFocusVersion && !bar.isDestroyed();
  const active = () => {
    const window = driver.active();
    // Opened from an empty desktop, the bar has no window to go back to. Then
    // it only has to let go.
    const waits = !target || window === target;
    return waits && bar.isFocused() ? null : window;
  };
  try {
    const window = await foreground(
      active,
      () => {
        if (!current()) throw Error("Cancelled");
      },
      delay,
      { expected: target, passing: driver.passing },
    );
    return (
      current() &&
      !bar.isFocused() &&
      (!target || (window === target && driver.active() === target))
    );
  } catch {
    return false;
  }
}
function handBack() {
  if (!holding || holding === "interrupted") return;
  holding = false;
  if (!bar || bar.isDestroyed()) return;
  // macOS doesn't always tell Marvis that a click brought it forward.
  if (!bar.isFocused() && !(mac && lastApp.forward)) return;
  handedBack = performance.now();
  const version = barFocusVersion;
  if (driver.hypr) voiceHandoff = hyprlandReleased(version, guard.signal);
  else if (linux || mac) voiceHandoff = barReleased(version, epoch);
  else if (letGo(bar, origin(), driver.focus) && bar.isFocused())
    voiceHandoff = voiceReleased(previous, version, epoch);
}
// A Mac, X11 and GNOME give it back the way they do for a typed request.
async function barReleased(version, token) {
  const current = () =>
    token === epoch && version === barFocusVersion && !bar.isDestroyed();
  try {
    await release();
    for (let i = 0; i < 10 && current() && bar.isFocused(); i++)
      await delay(40);
    return current() && !bar.isFocused();
  } catch {
    return false;
  }
}
// Hyprland can report success before XWayland delivers the blur. Never
// release focus for a stale turn or dispatch a key on a successful exit
// code alone. The batch still checks its own target before each key.
async function hyprlandReleased(version, signal) {
  const current = () =>
    !signal.aborted && version === barFocusVersion && !bar.isDestroyed();
  try {
    const active = await driver.activeWindow(signal);
    if (!current() || !bar.isFocused() || active?.pid !== process.pid)
      return false;
    await driver.release(signal);
    for (let i = 0; i < 10 && current() && bar.isFocused(); i++)
      await delay(40);
    if (!current() || bar.isFocused()) return false;
    const target = await driver.activeWindow(signal);
    return (
      current() && !bar.isFocused() && !!target && target.pid !== process.pid
    );
  } catch {
    return false;
  }
}
// People can click the bar between two spoken requests, or while they speak.
// Nothing is running then, so it isn't a takeover. The bar keeps the keyboard
// until they speak again, or until the request they're saying starts. If
// they typed in it, such as in Settings, it stays there. Their next letters must
// not end up in another app, so the request pauses instead.
function barFocused() {
  // Hyprland did this while the bar came back, and it's being undone.
  if (visibility?.handoff?.expected) return;
  barFocusVersion++;
  // Refocusing during work must pause it. Remember the click for the
  // *next* spoken request only, if the person hasn't started typing.
  if (voice) holding = busy && !hearing ? "interrupted" : "clicked";
}
function barTyped({ type }) {
  if (driver.hypr && voiceHandoff && type === "keyDown") barFocusVersion++;
  if (
    type === "keyDown" &&
    (holding === "clicked" || holding === "interrupted")
  )
    holding = false;
}
async function release() {
  await share();
  if (!bar || bar.isDestroyed()) return;
  const focused = bar.isFocused();
  if (mac && (focused || lastApp.forward)) {
    handedBack = performance.now();
    if (focused) bar.blur();
    await lastApp.restore(guard.signal, 3);
    // macOS can take a while, and the ring only starts to fade in after that.
    handedBack = performance.now();
    return;
  }
  if (!focused) {
    if (driver.gnome) await driver.release();
    return;
  }
  handedBack = performance.now();
  if (driver.hypr) {
    await driver.release();
    // The bar hears about it a little later. Until then, it wouldn't hide, and
    // it would be in the picture.
    for (let i = 0; i < 25 && !bar.isDestroyed() && bar.isFocused(); i++)
      await delay(10);
    return;
  }
  if (linux) {
    bar.hide();
    bar.showInactive();
    if (driver.gnome) await driver.release();
    return;
  }
  // Remember the window only if Windows agreed to give it the keyboard.
  let window;
  const forced = letGo(bar, origin(), (target) => {
    window = driver.focus?.(target) ? target : undefined;
  });
  return { forced, window };
}
function watchEscape() {
  if (!globalShortcut.isRegistered("Escape"))
    globalShortcut.register("Escape", () => {
      const now = Date.now();
      if (now - escapeTime < 1000) {
        stop();
        hideBar();
      } else {
        stop();
        watchEscape();
        clearTimeout(escapeTimer);
        escapeTimer = setTimeout(() => {
          if (!busy && !voice && !numbers.active)
            globalShortcut.unregister("Escape");
        }, 1050);
        end("note", tr("Stopped. Press Esc again to hide."));
      }
      escapeTime = now;
    });
}
function clearOverlay() {
  clearTimeout(clearMarks);
  clearTimeout(pointerTimer);
  if (overlay && !overlay.isDestroyed()) {
    marks.hide();
    if (pointing) {
      overlay.setContentProtection(false);
      glass.veil(overlay, false);
    }
    pointing = false;
    overlay.webContents.send("clear");
  }
}
const foundScreens = new Map();
const screenKey = () =>
  JSON.stringify([
    shared().id,
    screen
      .getAllDisplays()
      .map(({ id, bounds, scaleFactor }) => [id, bounds, scaleFactor]),
  ]);
const sharing = createShare(async () => {
  if (windowOnly.active) return windowOnly.source();
  if (windows) {
    const key = screenKey();
    const source = foundScreens.get(key) ?? (await findScreen());
    if (source && key === screenKey()) foundScreens.set(key, source);
    return source;
  }
  return findScreen();
});
async function findScreen() {
  const selected = driver.gnome && driver.portal.bounds;
  if (driver.gnome && !selected) return null;
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 0, height: 0 },
  });
  if (!driver.gnome)
    return workScreen.source(
      sources,
      windows
        ? (display) =>
            display.id === screen.getPrimaryDisplay().id
              ? driver.primaryScreen()
              : driver.screenNumber(monitorPixels(display))
        : undefined,
    );
  return selected === driver.portal.bounds
    ? portalSource(sources, screen.getAllDisplays(), selected)
    : null;
}
// Without a chosen screen, a request works on the one with the window the person
// is in, or with their pointer if there is none. It stays there until it ends,
// so the picture, the checks and the input are always about the same screen.
// Between requests, live video follows the window, and never the pointer alone.
let placed,
  displayVersion = 0;
const pointerDisplay = () =>
  screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
const barDisplay = () => screen.getDisplayMatching(bar.getBounds());
// Undefined without a window, and null if it's unclear which screen it's on.
async function windowDisplay(signal = guard.signal) {
  let frame;
  if (windows) {
    const window = bar.isFocused()
      ? previous
      : await inFront(() => signal.throwIfAborted());
    frame = window && driver.frameOf?.(window);
    // Only the desktop and the taskbar say nothing about a display.
    if (
      window &&
      !frame &&
      !driver.desktop?.(window) &&
      !driver.passing?.(window)
    )
      return null;
  } else if (mac) {
    frame = topFrame();
    if (frame === null) return null;
  } else {
    frame = await x11Frame();
    if (frame === null) return null;
    if (frame && coversAll(frame)) return;
  }
  if (!frame) return;
  // Compare in the window's own units, also when two screens have different
  // scales. More than half of it must be on one screen.
  const [found] = workScreen.all().filter((display) => {
    const rect = areaOf(display);
    const overlap = (start, size) =>
      Math.max(
        0,
        Math.min(frame[start] + frame[size], rect[start] + rect[size]) -
          Math.max(frame[start], rect[start]),
      );
    return (
      2 * overlap("x", "width") * overlap("y", "height") >
      frame.width * frame.height
    );
  });
  return found ?? null;
}
// A command at the pointer is about what's under it, whatever has the keyboard.
const atPointer = (steps) =>
  steps.length === 1 &&
  steps[0].x == null &&
  (steps[0].action === "scroll" || steps[0].action.includes("click"));
const idleDisplay = () => !busy && executing === undefined && !reviewing();
// Run this on the right screen, unless the request ends first.
async function inPlace(run) {
  const token = epoch;
  await followScreen();
  if (token !== epoch) throw Error("Cancelled");
  return run();
}
async function followScreen({ pointer = false, idle = false } = {}) {
  if (!multiple() || !workScreen.automatic || numbers.active) return;
  const token = epoch;
  if (!idle && placed === token) return;
  const { signal } = guard;
  if (voiceHandoff && !(await voiceHandoff)) return;
  // When it's unclear, stay where it was. The checks before each input still
  // decide.
  let display = pointer
    ? undefined
    : await windowDisplay(signal).catch(() => null);
  if (display === undefined && !idle) display = pointerDisplay();
  if (
    signal.aborted ||
    token !== epoch ||
    numbers.active ||
    reviewing() ||
    (idle && !idleDisplay())
  )
    return;
  if (display) workOn(display);
  if (!idle) placed = token;
}
// The last two pictures for an AI, and the last two of the display before. A
// live conversation can still answer one of those.
let pictures = [];
let left = { pictures };
function workOn(display) {
  const from = shared();
  if (!workScreen.follow(display.id)) return false;
  displayVersion++;
  left = { pictures, display: from };
  pictures = [];
  // An open picture, and anything read from it, is about the other screen.
  guard.moved();
  sharing.end();
  ui("release");
  clearOverlay();
  return true;
}
// An app can open on another screen, or a link can bring a window forward there.
// Marvis did that itself, so it goes on there, unless the person did something.
// It never opens or clicks anything again.
async function followedStep(action, { hand, atApp }) {
  const from = shared().id;
  const touched = () => {
    const now = guard.hands();
    return ["clicks", "strokes"].some(
      (k) => hand[k] != null && now[k] - hand[k] > (hand.own[k] ?? 0),
    );
  };
  // Linux doesn't say what the person clicked. Only an app that Marvis just
  // opened is surely its own doing.
  if (hand.clicks == null && action !== "open") return false;
  const { signal } = guard;
  // An app can take a moment to come forward.
  for (let i = 0; i < (action === "open" ? 12 : 1); i++) {
    if (i) await delay(100);
    signal.throwIfAborted();
    if (touched()) return false;
    if (atApp && !atApp()) continue;
    const display = await windowDisplay(signal);
    signal.throwIfAborted();
    if (display && display.id !== from)
      return !touched() && !bar.isFocused() && workOn(display);
    if (atApp) return false;
  }
  return false;
}
function cancel({ keepWarm = true } = {}) {
  clearThinkingBar();
  speaker?.forget();
  world?.forget();
  games?.over(live?.current?.reply);
  told = undefined;
  browser.cancel();
  // Words can interrupt before we know the whole command.
  guard.reset(numbers.active, { keepWarm });
  disarm();
  voiceHandoff = undefined;
  epoch++;
  placed = undefined;
  ui("cancel");
  if (!numbers.active) clearOverlay();
}
// With `keep`, the AI stays ready and remembers what was said.
function stop(message = "", keep = false) {
  ringing = undefined;
  over.rest();
  const blocked = message && guard.blocked && guard.reason;
  windowOnly.clear();
  candidate = undefined;
  forgetLesson();
  setup?.stopTrial();
  numbers.clear();
  shortcuts.reset();
  clearTimeout(idleTimer);
  clearTimeout(escapeTimer);
  cancel({ keepWarm: false });
  sharing.end();
  pictures = [];
  left = { pictures };
  if (keep && live) {
    // Without this the AI would go on with what it was doing.
    live.interrupt();
    live.cut = undefined;
    idleTimer = setTimeout(() => {
      live?.close();
      live = null;
    }, keepFor());
  } else {
    live?.close();
    live = null;
  }
  // Ends GNOME's screen sharing. Only a new command or voice session opens it.
  driver.close?.();
  // Release the OCR pool with the session; a new one is built on demand.
  closeLabelWorker();
  voice = busy = holding = false;
  visibility?.cancelFocus?.();
  visibility?.restore(false);
  presence?.setToolTip(games?.on ? listeningTip() : restingTip());
  globalShortcut.unregister("Escape");
  ui("reset", keep);
  if (blocked) {
    request = null;
    end("notice", unsure(tr, blocked, false));
  } else if (message) problem(message);
}
function listeningTip() {
  if (closed()) return busy ? tr("Marvis · Working") : restingTip();
  if (ignoring) return tr("Marvis · Ignoring what you say");
  if (games?.on) return tr("Marvis · Game mode");
  return liveModels[provider()] || provider() === "minicpm"
    ? tr("Marvis · Sharing screen and microphone")
    : tr("Marvis · Listening");
}
// Ran without the AI.
const ranHere = (request) =>
  !!request && (request.number !== undefined || isWorkflow(request.text));
function finish(message, kind = "done") {
  clearThinkingBar();
  games?.over();
  clearTimeout(meantime);
  let again = false;
  if (guard.unverified || guard.unverifiedClick) {
    kind = "notice";
    // It held the rest back, because the keys would have gone somewhere else.
    const here =
      lesson || request === null || (!request && voice) || ranHere(request);
    if (here) request = null;
    else if (request) request.inspect = true;
    again = guard.lost && !here && canCarryOn();
    // For a quick thing they see for themselves whether it worked.
    const small = !lesson && sortOf(request?.text) === "quick";
    if (again || small) kind = "missed";
    message = again || small ? "" : unsure(tr, guard.reason, !here);
  } else if (guard.unverifiedLaunch) {
    kind = "note";
    // Large apps take a while to show anything.
    message =
      typeof guard.unverifiedLaunch === "string"
        ? tr("Opening {name}…", { name: guard.unverifiedLaunch })
        : tr("Did that work?");
    if (guard.unverifiedLaunch === true && sortOf(request?.text) === "quick") [kind, message] = ["missed", ""];
  }
  if (lesson && !lesson.editor) {
    request = null;
    if (
      guard.unverifiedLaunch ||
      kind === "notice" ||
      kind === "paused" ||
      (kind === "missed" && message)
    )
      forgetLesson();
    else if (lesson.failed) {
      forgetLesson();
      kind = "reply";
      message += "\n" + tr("Draft discarded. Use up to eight supported steps.");
    } else showProgress();
  }
  guard.reset(numbers.active, { keepWarm: true });
  restPointer();
  visibility?.restore();
  presence?.setToolTip(voice || games?.on ? listeningTip() : restingTip());
  disarm();
  voiceHandoff = undefined;
  placed = undefined;
  busy = false;
  if (holding === "interrupted") holding = "clicked";
  end(kind, message);
  ui("busy", false);
  if (again) return carryOn();
  const { timed } = request || {};
  if (timed && ["reply", "done"].includes(kind) && idleFor() > 120)
    untold.push({ ...timed, kind: "watch", text: message, do: undefined, at: Date.now() });
  // After a short pause they may go on, and that is the next request. Otherwise
  // the answer is said, and then they can follow up on it.
  const token = epoch;
  const after = told?.token === token ? told : undefined;
  told = undefined;
  // They hear only that they are ignored now. The rest waits for them.
  const asked = ignoring?.fresh;
  if (ignoring && !asked && ["reply", "done"].includes(kind) && message) ignoring.kept = message;
  if (ignoring) ignoring.fresh = false;
  const words =
    request?.quiet || (ignoring && !asked) || (asked && theirCall)
      ? ""
      : kind === "reply" || (after && kind === "done") ? message : kind === "done" ? inPerson(message) : "";
  const pause = (voice && live?.speech?.pausing) || 0;
  if (pause && words && !after && config.voice !== false) {
    const { words: sound, own } = aloud(words);
    const by = own && sound && speakable(sound);
    if (by?.length === 1 && by[0].by === "own") speaker.prepare(sound);
    else if (by?.length === 1) world.prepare(by[0].text, by[0].lang, sidOf(chosenVoice()));
    else if (by) world.warm();
  }
  setTimeout(() => {
    if (token !== epoch || busy || hearing || reviewing() || talking()) return;
    if (words) say(words, false, { after });
    // Nobody can follow up on it with a muted microphone.
    if (voice && closed()) return void setTimeout(endMuted, 1000);
    if (!voice || !minding || kind === "missed" || lesson || numbers.active)
      return void (ignoring && voice && stop("", true));
    // In a call, what follows is hardly for Marvis.
    if (["reply", "done", "note"].includes(kind) && !ignoring && !theirCall && !theirFilm && !games?.listening && !request?.game) followUp(token);
    else stop("", true);
  }, pause);
  if (!voice) {
    if (!numbers.active) globalShortcut.unregister("Escape");
    ui("release");
    restLater();
  }
}
// Only monitor physical input while a model is deciding what to do.
const cursor = () =>
  compositor ? driver.cursor() : screen.getCursorScreenPoint();
// On a Mac and on Windows, Marvis has its own pointer, so people can keep
// using their mouse. On Linux it still drives the only one there is. It waits
// until that rests, and a hand on the mouse during a click takes over.
const ownPointer = !linux;
const pointer = new Pointer({
  driver,
  cursor: () =>
    windows ? driver.cursorPixels() : screen.getCursorScreenPoint(),
});
const tookMouse = (from, to) =>
  !ownPointer && movedDuringAction(config.pointerMode, from, to);
// When the person last moved the shared pointer, as far as we saw.
let mouseMoved = -Infinity;
let strayed;
// Where the shared pointer was right after Marvis's last click.
let parked = null;
const samePlace = (a, b) => a.x === b.x && a.y === b.y;
// On X11, whether nobody used the mouse or keyboard since then.
const unusedSince = idleSince({
  exact: x11Idle(),
  seconds: () => powerMonitor.getSystemIdleTime(),
  delay,
});
// Its next move counts from here. Marvis's own moves aren't the person's.
function watchPointer(place) {
  strayed = watchMovement(config.pointerMode);
  strayed(place);
}
function sawPointer(place) {
  // A first look can't tell a resting pointer from a moving one.
  if (strayed && !strayed(place)) return;
  mouseMoved = performance.now();
  watchPointer(place);
}
// Somebody can be dragging a file, and Linux doesn't say if a button is down.
// Marvis takes the pointer only once it rests, and gives up after 5 seconds.
async function pointerRests(check) {
  const deadline = performance.now() + 5000;
  for (;;) {
    const place = await check();
    const now = performance.now();
    if (now - mouseMoved >= 250) return place;
    if (now >= deadline) throw Error("Paused · You took control");
    await delay(40);
  }
}
let monitor, voiceStrokes;
// A whole keystroke can fit between two timer ticks. Only compare counts
// while the model is working, never across our own keys or an approval.
const typedDuringVoice = () =>
  voiceStrokes != null && driver.strokes() !== voiceStrokes;
function disarm() {
  clearInterval(monitor);
  monitor = null;
  voiceStrokes = null;
  hearing = false;
}
function arm() {
  handBack();
  disarm();
  if (voice && ownPointer) {
    countInput();
    voiceStrokes = driver.strokes?.();
  }
  let reading = false;
  const id = (monitor = setInterval(
    async () => {
      if (reading) return;
      reading = true;
      let typing, failed;
      try {
        if (voiceHandoff) failed = !(await voiceHandoff);
        if (id !== monitor) return;
        const place = !ownPointer && (await cursor());
        if (id !== monitor) return;
        if (place) sawPointer(place);
        if (visibility?.handoff) {
          const attempt = visibility.handoff;
          failed ||= !(await attempt.promise);
          if (id !== monitor) return;
          if (attempt !== visibility.handoff) return;
          if (failed) visibility.cancelFocus();
        }
        if (bar.isDestroyed()) return disarm();
        typing = driver.typing() || typedDuringVoice();
        if (typing && ownPointer && !bar.isFocused()) {
          // Keep following the request, but reserve the keyboard for the
          // person until the turn ends, including gaps between keystrokes.
          const separate =
            guard.concurrent ||
            (voice
              ? (await guard.focused())?.frame
              : multiple() && (await guard.otherScreen()) === true);
          if (separate) {
            if (id !== monitor) return;
            guard.concurrent = true;
            typing = false;
          }
        }
      } catch (e) {
        if (id === monitor) stop(e.message);
        return;
      } finally {
        reading = false;
      }
      if (id !== monitor) return;
      if (bar.isDestroyed()) return disarm();
      if (failed || typing || bar.isFocused()) {
        // A local lookup can still be waiting before a client exists.
        if (live) live.interrupt();
        else cancel();
        if (typing && !bar.isFocused() && driver.keyStuck?.())
          finish(
            paused(
              tr(
                "A key is still held down. Press Ctrl, Shift and Alt once, then choose Carry on.",
              ),
            ),
            "notice",
          );
        else finish(tr("Paused. You took over."), "paused");
      }
    },
    driver.hypr ? 140 : 45,
  ));
}
// GNOME's latest picture can still show the bar after it's gone.
function barLeaves(seen) {
  let area = null;
  try {
    area = coverage(bar.getBounds(), shared());
    if (!area) return; // It's on another display.
  } catch {
    // Without its place, the next picture only waits for a moment.
  }
  driver.leaving(seen ? area : null);
}
let requestId = 0;
const requests = new Map();
ipcMain.on("result", (event, id, value, error) => {
  if (fromBar(event)) requests.get(id)?.(value, error);
});
async function capture(signal) {
  const output = await driver.monitor(signal);
  signal?.throwIfAborted();
  const shot = await driver.screenshot(output.name, signal);
  signal?.throwIfAborted();
  const img = driver.gnome
    ? nativeImage.createFromBitmap(shot.image, {
        width: shot.width,
        height: shot.height,
      })
    : nativeImage.createFromBuffer(shot);
  if (img.isEmpty()) throw Error("No screen image from the desktop.");
  return img;
}
// Every picture of the screen, without Marvis's own pointer in it.
const media = (kind, arg) =>
  unseen && kind !== "record"
    ? unseen.read(() => takeMedia(kind, arg))
    : takeMedia(kind, arg);
async function takeMedia(kind, arg) {
  if (!windowOnly.active) return captureMedia(kind, arg);
  if (kind !== "frame" && kind !== "zoom") throw Error(unsupported);
  return windowOnly.read(() => captureMedia(kind, arg));
}
async function captureMedia(kind, arg) {
  if (driver.gnome && kind === "record") shared();
  if (compositor && kind !== "record") {
    const img = await capture();
    if (kind === "zoom") return compositorDetail(img, arg);
    const { width, height } = img.getSize();
    if (kind === "crop") {
      const x = Math.floor((width * arg.x) / 1000),
        y = Math.floor((height * arg.y) / 1000);
      return img
        .crop({
          x,
          y,
          width: Math.max(1, Math.floor((width * arg.w) / 1000)),
          height: Math.max(1, Math.floor((height * arg.h) / 1000)),
        })
        .toDataURL();
    }
    return jpeg(img);
  }
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    const timer = setTimeout(
      () => requests.get(id)?.(null, "Screen capture timed out."),
      25000,
    );
    requests.set(id, (value, error) => {
      clearTimeout(timer);
      requests.delete(id);
      if (error) foundScreens.clear();
      if (error) reject(Error(error));
      else resolve(value);
    });
    ui("media", {
      id,
      kind,
      arg,
      windowOnly: windowOnly.active,
      fresh: driver.gnome && kind === "record",
    });
  });
}
// The overlay needs only the offset on its own screen. Keep the native
// desktop origin and any accessibility data in the main process.
function sendMark(step, point, bounds) {
  if (!point) return overlay.webContents.send("mark", step);
  const x = point.x - bounds.x,
    y = point.y - bounds.y;
  if (!(x >= 0 && y >= 0 && x < bounds.width && y < bounds.height))
    throw Error("Display changed. Ask again.");
  overlay.webContents.send("mark", step, { x, y });
}
// Marks from an earlier request can still be up on another screen.
function coverScreen() {
  const { bounds } = shared();
  const now = overlay.isVisible() && overlay.getBounds?.();
  if (now && ["x", "y"].every((k) => now[k] === bounds[k])) return;
  overlay.setBounds(bounds);
  // Between displays with another scale, Windows sizes a window for the old one.
  if (windows && multiple()) overlay.setBounds(bounds);
}
function mark(s, center) {
  if (!overlay || overlay.isDestroyed()) return;
  coverScreen();
  marks.show();
  if (windows && s.action === "label") {
    const bounds = monitorPixels(shared());
    sendMark(s, center ?? gridPoint(bounds, s), bounds);
  } else sendMark(s);
  clearTimeout(clearMarks);
  clearTimeout(pointerTimer);
  if (s.action !== "numbers") clearMarks = setTimeout(clearOverlay, 7000);
}
// Marvis's own pointer glides to where it's about to act. It's kept out of
// screenshots, or the check that nothing changed there would see it.
let pointing = false,
  pointerTimer,
  unseen;
async function showPointer({ x, y }, point, bounds) {
  if (!overlay || overlay.isDestroyed()) return;
  clearTimeout(pointerTimer);
  clearTimeout(clearMarks);
  coverScreen();
  pointing = true;
  overlay.setContentProtection(true);
  glass.veil(overlay);
  marks.show();
  const slow = !!config.slow;
  sendMark({ action: "pointer", x, y, slow }, windows && point, bounds);
  await delay(slow ? 720 : 220);
}
function tapPointer() {
  if (pointing) overlay.webContents.send("mark", { action: "tap" });
}
// It stays between steps and leaves soon after the work ends.
function restPointer() {
  if (!pointing) return;
  clearTimeout(pointerTimer);
  pointerTimer = setTimeout(clearOverlay, 900);
}
async function openProgram(name) {
  if (folders.includes(name)) {
    return openFile(app.getPath(name)).catch(() => {
      throw Error("Could not open the " + name + " folder.");
    });
  }
  if (linux) {
    await driver.launch(name);
    return;
  }
  if (process.platform === "win32" && windowsApps.includes(name))
    return openWindowsApp(name, { desktop: fromDesktop });
  if (windows && !Object.hasOwn(programs, name))
    return installedApps.launch(name, fromDesktop);
  const target = programs[name][mac ? 0 : 1];
  if (mac) {
    await promisify(execFile)("/usr/bin/open", ["-a", target]);
    return target + ".app";
  }
  if (target.endsWith(".exe")) {
    if (!(await fromDesktop(target)))
      await new Promise((resolve, reject) => {
        const child = require("node:child_process").spawn(target, [], {
          detached: true,
          stdio: "ignore",
        });
        child.once("error", reject);
        child.once("spawn", () => {
          child.unref();
          resolve();
        });
      });
    // calc.exe hands off to a packaged app with a different executable.
    if (target !== "calc.exe") return target;
  } else await openLink(target);
}
function programInFront(expected) {
  const app = frontApp();
  return mac
    ? app?.file === expected
    : app?.id.toLowerCase() === expected.toLowerCase();
}
// A browser link, folder or Store app can be handed off without identifying
// the receiving app. Don't take a screenshot to confirm a local command.
async function openLocal(name, signal) {
  const front = () => (frontApp()?.id || "").toLowerCase();
  const from = front();
  const expected = await openProgram(name);
  signal.throwIfAborted();
  // It goes by another file name. Another app in front is the answer, or the
  // same one if that's what was asked for.
  const other = !expected && windows && installedApps.find(name);
  if (other) {
    if (from.replace(/\W|exe$/g, "").includes(other.short.replace(/\W/g, "")))
      return;
    for (let i = 0; i < 20; i++) {
      await delay(200);
      signal.throwIfAborted();
      if (front() && front() !== from && !bar.isFocused()) return;
    }
    guard.unverifiedLaunch = other.name;
    return;
  }
  // Give a cold start a moment. Only re-read the app in front, never launch
  // again or send input to find out whether the handoff worked.
  for (let i = 0; expected && i < 6; i++) {
    await delay(200);
    signal.throwIfAborted();
    if (programInFront(expected)) return;
  }
  guard.unverifiedLaunch = true;
}
// Whether opening this app brings back a window that's in front already. On
// Windows, most apps open another one, and text has to wait for that.
function alreadyThere(name) {
  const target = programs[name]?.[mac ? 0 : 1];
  const app = target && frontApp();
  if (!app) return false;
  if (mac) return app.file === target + ".app";
  return (
    app.id.toLowerCase() === target.replace(/:$/, ".exe") && /:$/.test(target)
  );
}
// What the bar says while something happens. Never the words being typed.
function doing({ action, text }) {
  if (action === "open")
    return tr("Opening {name}", {
      name: text.replace(/^\w/, (c) => c.toUpperCase()),
    });
  return tr(
    {
      move: "Moving the mouse",
      click: "Clicking",
      double_click: "Clicking",
      right_click: "Clicking",
      type: "Typing",
      press: "Pressing keys",
      scroll: "Scrolling",
      copy_region: "Taking a screenshot",
      record: "Recording",
    }[action] || "Working",
  );
}
// Connections report these steps in English. Anything else is a reply that
// is still being written.
const steps = {
  "Transcribing locally…": "Working",
  "Looking…": "Looking at your screen",
  "Thinking…": "Thinking",
  "Thinking locally…": "Thinking",
  "Checking…": "Checking the result",
  "Connecting to ChatGPT…": "Connecting to ChatGPT",
};
function progress(text) {
  if (text === "Listening…") return ui("listening");
  if (Object.hasOwn(steps, text)) return status(tr(steps[text]));
  ui("answering", text);
  tell(text);
}
let executing;
// A foreground capture can hide Stop for the entire model round trip. Give
// quick replies a chance to finish, then restore only a bar we parked.
let thinkingTimer, beforeNextStep;
function clearThinkingBar() {
  clearTimeout(thinkingTimer);
  beforeNextStep = undefined;
}
function hideThinkingBar() {
  const hide = beforeNextStep;
  clearThinkingBar();
  return hide?.();
}
// Count the person's clicks and keys as they come, from the first picture until
// nothing is running and the microphone is off. A Mac does that itself. Windows forgets a short click that
// brought another window to the front.
let counting;
function countInput() {
  if (counting || process.platform !== "win32") return;
  counting = setInterval(() => {
    driver.clicks?.();
    driver.strokes?.();
    if (busy || voice || executing !== undefined) return;
    clearInterval(counting);
    counting = undefined;
  }, 10);
  counting.unref?.();
}
async function act(steps, localOnly = false, checkCapture) {
  validate(steps);
  if (!steps.every((s) => ["label", "line", "box", "wait"].includes(s.action)))
    acted = true;
  const current = lesson;
  if (!current || current.editor)
    return runBatch(steps, localOnly, undefined, checkCapture);
  const token = epoch;
  try {
    const result = await runBatch(steps, localOnly, undefined, checkCapture);
    if (current === lesson && token === epoch) {
      if (guard.unverified || guard.unverifiedClick || guard.skipped)
        current.failed = true;
      else current.add(steps);
    }
    return result;
  } catch (error) {
    current.failed = true;
    throw error;
  }
}
// A workflow resolves names as the desktop changes. Keep ownership of the
// desktop and the expected pointer for the entire sequence, including waits.
async function runBatch(steps, localOnly, resolveStep, checkCapture) {
  if (request?.readOnly) throw Error("Look again only checks the result.");
  if (executing === epoch || reviewing())
    throw Error("Paused · Another action is pending.");
  const token = (executing = epoch);
  countInput();
  try {
    const hiding = hideThinkingBar();
    if (hiding) await hiding;
    if (token !== epoch || reviewing()) throw Error("Cancelled");
    // A game with anti-cheat gets nothing from here.
    if (games && steps.some((s) => !["label", "line", "box", "wait"].includes(s.action))) {
      const guarded = (await games.look())?.guarded;
      if (guarded && guarded !== "unknown")
        throw Error("This game has anti-cheat or is played online against others, so Marvis doesn’t press anything in it. Don’t try another way. Tell them.");
      if (token !== epoch || reviewing()) throw Error("Cancelled");
    }
    const progress = { index: 0, result: "" };
    try {
      return await execute(
        steps,
        localOnly,
        resolveStep,
        checkCapture,
        progress,
      );
    } catch (error) {
      // Only an AI that looks at the result can decide again.
      const ai = !localOnly && !resolveStep && checkCapture;
      const again = ai && token === epoch && !reviewing();
      const ran = steps.slice(0, progress.index);
      const said = again && (await guard.lookAgain(error, ran));
      if (!said || token !== epoch) throw error;
      // What it learned about the steps before still counts.
      return [progress.result, said].filter(Boolean).join(" ");
    }
  } finally {
    if (executing === token) executing = undefined;
  }
}
const contains = ({ x, y, width, height }, point) =>
  point.x >= x && point.y >= y && point.x < x + width && point.y < y + height;
// The middle of the window in use, as a step has it. Null if that isn't clear.
async function windowMiddle(bounds) {
  const at = await guard.focused();
  const frame = at?.frame;
  if (!frame) return null;
  const middle = (from, size) =>
    (Math.max(0, from) + Math.min(1000, from + size)) / 2;
  const x = middle(frame.x, frame.w),
    y = middle(frame.y, frame.h);
  return contains(bounds, gridPoint(bounds, { x, y })) ? { x, y } : null;
}
const needsAccess = "Allow Accessibility in Settings to control apps.";
const trusted = () => systemPreferences.isTrustedAccessibilityClient(false);
// The same without waiting, or null. Only Windows can tell at once.
function frontNow() {
  const window = process.platform === "win32" && driver.active();
  return window && !driver.passing?.(window) ? window : null;
}
// The window that has the keyboard, once Windows has finished moving it.
const inFront = (check, expected) =>
  foreground(driver.active, check, delay, {
    expected,
    passing: driver.passing,
  });
async function keyboardTarget(signal, check, expected) {
  signal.throwIfAborted();
  let target;
  if (process.platform === "win32") target = await inFront(check, expected);
  else if (mac) target = await settledWindow(frontWindow, expected, delay);
  else if (driver.keyboardTarget) target = await driver.keyboardTarget(signal);
  else return null;
  signal.throwIfAborted();
  if (!target) throw Error("Paused · The target changed. Ask again.");
  return target;
}
// Choosing a screen or pausing ends the previous Windows reader. A picture
// can't wait for a cold reader, but an input must get a fresh answer. Pausing
// immediately would close the new reader on every attempt to carry on.
async function screenForInput(signal) {
  const starting = windows && guard.access.warm?.(signal);
  // The reader is needed only if Windows can't tell by itself.
  if (!starting || (await windowFrame())) return guard.otherScreen();
  const version = barFocusVersion;
  const before = guard.hands();
  const target = await inFront(() => signal.throwIfAborted());
  const ready = await starting;
  signal.throwIfAborted();
  if (!ready) throw Error(needsFocus);
  const away = await guard.otherScreen();
  signal.throwIfAborted();
  const now = guard.hands();
  if (
    bar.isFocused() ||
    version !== barFocusVersion ||
    !target ||
    target !== driver.active() ||
    now.clicks !== before.clicks ||
    driver.pressing()
  )
    throw Error("Paused · You took control");
  if (now.strokes !== before.strokes || driver.typing()) {
    if (!voice) throw Error("Paused · You took control");
    guard.concurrent = true;
  }
  return away;
}
// Something was heard, and it could be “stop” or a door. Find out before the
// next step. A clip ends by itself, and so does turning it into text.
async function soundsClear(signal) {
  while (live?.speech?.unclear) {
    await delay(25);
    signal.throwIfAborted();
  }
}
async function execute(steps, localOnly, resolveStep, checkCapture, progress) {
  checkCapture?.();
  if (windowOnly.active) scopedBatch(steps);
  if (typedDuringVoice()) guard.concurrent = true;
  disarm();
  if (!localOnly) shortcuts.reset();
  const token = epoch;
  const { signal } = guard;
  if (voiceHandoff) {
    const ready = await voiceHandoff;
    signal.throwIfAborted();
    if (!ready) throw Error("Paused · You took control");
  }
  const usePixels =
    windows &&
    (!!resolveStep ||
      steps.some(
        ({ action }) =>
          action.includes("click") || action === "move" || action === "scroll",
      ));
  let inputDisplay = usePixels && shared();
  const area = () =>
    inputDisplay ? monitorPixels(inputDisplay) : shared().bounds;
  let bounds = compositor ? await driver.monitor() : area();
  const position = inputDisplay ? pointer.cursor : cursor;
  const checkDisplay = () => {
    if (!inputDisplay) return;
    const current = shared();
    const now = monitorPixels(current);
    if (
      current.id !== inputDisplay.id ||
      current.scaleFactor !== inputDisplay.scaleFactor ||
      current.rotation !== inputDisplay.rotation ||
      ["x", "y", "width", "height"].some((k) => bounds[k] !== now[k])
    )
      throw Error("Display changed. Ask again.");
  };
  const split = multiple();
  // “Click” and “scroll down” are about what's under the pointer. No keys are
  // sent, so it doesn't matter which screen the keyboard is on.
  const pointed =
    split && localOnly && workScreen.automatic && atPointer(steps);
  const checkPoint = (point) => {
    if (!contains(bounds, point)) throw Error(needsFocus);
  };
  let background = false,
    physical = false,
    away = false,
    // On Linux, the shared pointer is Marvis's until this step is done.
    steering = false;
  let atApp,
    typedIn,
    returned,
    last = await position(),
    result = "";
  const check = async (reviewed = false) => {
    checkCapture?.();
    if (token !== epoch) throw Error("Cancelled");
    // The question just closed. Its app may not have the keyboard back yet.
    if (reviewed && process.platform === "win32") await inFront(() => check());
    if (windowOnly.active) await windowOnly.verify();
    if (split && physical && !pointed && (await guard.otherScreen()) !== away)
      throw Error(needsFocus);
    // Read the pointer after any pending release, then verify which window
    // owns the keyboard. Both compositor lookups can take time.
    const attempt = visibility?.handoff;
    if (attempt) {
      await attempt.promise;
      signal.throwIfAborted();
    }
    const current = await position();
    checkDisplay();
    if (attempt !== visibility?.handoff)
      throw Error("Paused · You took control");
    if (attempt || returned) {
      const ready = await visibility.returned(signal, returned);
      signal.throwIfAborted();
      if (!ready) {
        if (attempt && attempt === visibility.handoff) visibility.cancelFocus();
        throw Error("Paused · You took control");
      }
      if (ready !== true) returned = ready;
    }
    if (!ownPointer && (reviewed || !steering)) last = current;
    if (!ownPointer && !steering) sawPointer(current);
    checkCapture?.();
    if (token !== epoch) throw Error("Cancelled");
    if (
      (steering && tookMouse(last, current)) ||
      bar.isFocused() ||
      (driver.typing() && !background && (physical || !guard.concurrent))
    )
      throw Error("Paused · You took control");
    return current;
  };
  // The work went on to another screen. An AI hasn't seen it yet, so it looks
  // before the next step. A workflow finds its next button there by itself.
  const relocated = (index) => {
    if (inputDisplay) inputDisplay = shared();
    bounds = area();
    if (!checkCapture) return false;
    result =
      "The window is on another display now, and the next image shows that display." +
      (index + 1 < steps.length ? " Remaining actions were skipped." : "");
    return true;
  };
  for (const [index, step] of steps.entries()) {
    Object.assign(progress, { index, result });
    await soundsClear(signal);
    away = background = physical = false;
    if (steering) watchPointer(last);
    steering = false;
    let s = step;
    if (resolveStep) {
      await check();
      s = await resolveStep(step, check);
      await check();
      if (!s) continue;
      validate([s]);
      if (windowOnly.active) scopedBatch([s]);
    }
    const a = s.action;
    if (token !== epoch) throw Error("Cancelled");
    const pointerInput = a.includes("click") || a === "scroll";
    physical =
      pointerInput ||
      ["press", "type", "move"].includes(a) ||
      (a === "open" && !windows);
    if (voice && ownPointer && driver.typing()) guard.concurrent = true;
    // Without a place, it means where the person is pointing.
    if (!ownPointer && pointerInput && s.x == null) {
      await pointerRests(check);
      steering = true;
    }
    if (split && physical) {
      // Without it, a Mac can't say which window has the keyboard either.
      if (mac && a !== "open" && !trusted()) throw Error(needsAccess);
      away = !pointed && (await screenForInput(signal));
      signal.throwIfAborted();
      // On Linux there's only one pointer, and no way to press a button in a
      // window behind the one in use.
      if (away == null || (away && linux)) throw Error(needsFocus);
      if (pointerInput && s.x == null) {
        // The AI can ask to scroll while the pointer rests on another screen.
        const middle =
          !localOnly && a === "scroll" && !contains(bounds, last)
            ? await windowMiddle(bounds)
            : null;
        if (middle) s = { ...s, ...middle };
        else checkPoint(last);
      }
    }
    if (physical && (away || guard.concurrent || guard.backgroundWindow)) {
      if (windowOnly.active || localOnly || a !== "click" || s.x == null)
        throw Error(needsFocus);
      background = true;
    }
    if (
      (driver.hypr && a === "open") ||
      !["label", "line", "box", "open", "record"].includes(a)
    )
      await check();
    status(doing(s));
    // Approval may move the pointer. Preserve the original destination for
    // model clicks that omitted a position. Explicit built-in commands keep
    // their existing behavior, including the local scroll shortcut.
    if (!localOnly && a.includes("click") && s.x == null) {
      const x = ((last.x - bounds.x) * 1000) / bounds.width,
        y = ((last.y - bounds.y) * 1000) / bounds.height;
      if (!(x >= 0 && y >= 0 && x < 1000 && y < 1000))
        throw Error("Pointer outside the shared display.");
      s = { ...s, x, y };
      steering = false;
    }
    // Bind each key step before review. An earlier click may legitimately
    // select a window, but approval must never transfer to another one.
    const target =
      a === "type" || a === "press"
        ? await keyboardTarget(signal, check)
        : null;
    // An AI's text there would open Windows Search.
    if (!localOnly && a === "type" && driver.passing?.(target))
      throw Error(needsFocus);
    // A redraw or wait after typing must not hand the next key to a new
    // X11 window. A click, launch or key can intentionally change focus.
    if (typedIn && target && target !== typedIn)
      throw Error("Paused · The target changed. Ask again.");
    if (a.includes("click") || a === "open" || a === "press") typedIn = null;
    // A wait or a workflow lookup can separate the launch from the first
    // input. Check the app again once that input has its own target.
    if (physical && atApp) {
      if (!atApp()) throw Error("Paused · The target changed. Ask again.");
      atApp = null;
    }
    const checkKeys = async () => {
      const changed = "Paused · The target changed. Ask again.";
      if (
        target &&
        process.platform !== "win32" &&
        (await keyboardTarget(signal, check, target)) !== target
      )
        throw Error(changed);
      await stays?.();
      // A focus lookup can itself await a helper. Check takeover again.
      await check();
      // The window can be away for a moment. A click meanwhile still counts.
      const both = async () => {
        await check();
        await stays?.();
      };
      if (
        process.platform === "win32" &&
        (await inFront(both, target)) !== target
      )
        throw Error(changed);
      await stays?.();
      checkCapture?.();
    };
    // It arrives while the target is checked, and before any question.
    const p =
      s.x != null && (a === "move" || pointerInput) && gridPoint(bounds, s);
    const shown = ownPointer && p ? showPointer(s, p, bounds) : null;
    const before = localOnly
      ? {}
      : await guard.before(s, check, {
          requireReview: !!resolveStep,
          background,
        });
    if (token !== epoch) throw Error("Cancelled");
    if (windowOnly.active && a === "click" && !before.pressed)
      throw Error(unsupported);
    if (background && !before.pressed) throw Error(needsFocus);
    let arrived = false,
      still;
    // What the person does from here on isn't part of this step. `own` is what
    // Marvis is about to add to the counts. A Mac counts its shortcuts too.
    let hand;
    const starts = (own = {}) => {
      hand = {
        ...guard.hands(),
        scroll:
          a === "scroll"
            ? {
                x: s.x ?? ((last.x - bounds.x) * 1000) / bounds.width,
                y: s.y ?? ((last.y - bounds.y) * 1000) / bounds.height,
                // The person's own, which can be in the pictures too.
                mouse: ownPointer
                  ? () => {
                      const at = pointer.cursor();
                      return {
                        x: ((at.x - bounds.x) * 1000) / bounds.width,
                        y: ((at.y - bounds.y) * 1000) / bounds.height,
                      };
                    }
                  : undefined,
              }
            : null,
        own,
        window: frontNow(),
        there: a === "open" && alreadyThere(s.text),
        // The next keys, if any. They must not go where the person just clicked.
        keys: steps
          .slice(index + 1)
          .find(({ action }) => action === "type" || action === "press"),
      };
    };
    const clicking = async (place) => {
      if (before.confirm) await before.confirm(place);
      signal.throwIfAborted();
      checkCapture?.();
      const double = a === "double_click" ? 2 : 1;
      // Windows tells that a button went down, not how often.
      starts({ clicks: mac ? double : 1 });
      await driver.click(place, a === "right_click" ? "right" : "left", double);
      hand.at = performance.now();
      // Look once, so the next press counts by itself.
      driver.clicks?.();
    };
    starts({ strokes: mac && a === "press" ? 1 : 0 });
    const stays = !localOnly && target ? guard.stays() : null;
    const verify = async () => {
      if (localOnly) return;
      if (token !== epoch) throw Error("Cancelled");
      if (a === "move") return guard.hover(s, before);
      const feedback = await guard.after(s, steps[index + 1], {
        arrived,
        settle: true,
        hand,
        target: before.target,
        // Another window can get the keyboard while the page still moves. So it
        // can between a click and the text for it.
        checkTakeover:
          !ownPointer &&
          (a === "scroll" || (a.includes("click") && hand.keys && still))
            ? check
            : null,
        still,
      });
      if (feedback) result = [result, feedback].filter(Boolean).join(" ");
    };
    if (before.pressed) {
      returned = null;
      Object.assign(hand, before.hands);
      tapPointer();
      await delay(55);
      await verify();
      if (guard.unverified) break;
      continue;
    }
    if (["label", "box", "line"].includes(a)) {
      mark(s);
      continue;
    }
    if (a === "copy_region") {
      if (visibility.park()) await delay(55);
      await check();
      const data = await media("crop", s);
      await check();
      const prefix = "data:image/png;base64,";
      if (!data.startsWith(prefix)) throw Error("Expected a PNG screenshot");
      const image = new Blob(
        [Buffer.from(data.slice(prefix.length), "base64")],
        {
          type: "image/png",
        },
      );
      await clipboard.write([new ClipboardItem({ "image/png": image })]);
      result = localOnly ? tr("Screenshot copied") : "Screenshot copied";
      continue;
    }
    if (a === "record") {
      ui("record", s.seconds);
      const data = await media("record", s.seconds);
      if (token !== epoch) return;
      const file = path.join(
        app.getPath("videos"),
        "Marvis-" + Date.now() + ".webm",
      );
      await fs.promises.writeFile(file, Buffer.from(data));
      result = localOnly
        ? tr(mac ? "Saved to Movies" : "Saved to Videos")
        : "Saved " + path.basename(file);
      continue;
    }
    if (a === "open") {
      if (!localOnly) await check();
      signal.throwIfAborted();
      if (localOnly) {
        await openLocal(s.text, signal);
        returned = null;
        continue;
      }
      const expected = await openProgram(s.text);
      returned = null;
      if (expected) {
        atApp = () => programInFront(expected);
        hand.atApp = atApp;
      }
      await delay(220);
      if (
        split &&
        workScreen.automatic &&
        (await followedStep(a, { hand, atApp }))
      ) {
        if (relocated(index)) break;
        continue;
      }
      await verify();
      if (guard.unverified) break;
      continue;
    }
    if (a === "wait") {
      await delay(400);
      if (windowOnly.active) await check();
      continue;
    }
    if (mac && !trusted()) throw Error(needsAccess);
    if (ownPointer && (a === "move" || pointerInput)) {
      // Without a place, it means where the person is pointing.
      const at = p || (await check());
      if (p) last = p;
      await shown;
      await check();
      if (
        pointerInput &&
        visibility.park(windows ? screen.screenToDipPoint(at) : at)
      )
        await delay(35);
      if (a.includes("click") && !localOnly) await guard.recheck(before, s);
      const send = (place) => {
        checkCapture?.();
        checkDisplay();
        if (a === "scroll") return driver.scroll(s.dy);
        tapPointer();
        return clicking(place);
      };
      if (p && pointerInput) {
        await pointer.borrow(
          at,
          before.verify ?? check,
          send,
          windows && a === "scroll" ? wheelRest : undefined,
        );
        arrived = true;
      } else {
        await pointer.free(check);
        // A command at the pointer can outlive a screen check or a drag.
        // Check the click position and the pointer that receives the wheel.
        if (split && pointerInput) {
          checkPoint(at);
          checkPoint(pointer.cursor());
        }
        // Hovering only works while the real pointer stays there.
        if (pointerInput) await send(pointer.toScreen(at));
        else await driver.move(pointer.toScreen(at));
      }
    } else if (p) {
      steering = false;
      const start = await pointerRests(check);
      steering = true;
      const frames = config.slow ? 16 : 1;
      const verifyClick = a.includes("click") && !localOnly;
      if (pointerInput && visibility.park(p)) await delay(35);
      for (let i = 1; i <= frames; i++) {
        const next = {
          x: Math.round(start.x + ((p.x - start.x) * i) / frames),
          y: Math.round(start.y + ((p.y - start.y) * i) / frames),
        };
        // Finish a checked click in one move across the comparison area.
        // An intermediate hover can otherwise light up the button before
        // we compare it. Still catch replacements during the approach.
        const landing =
          verifyClick &&
          (i === frames ||
            (Math.abs(p.x - next.x) <= clickPatch.width / 2 &&
              Math.abs(p.y - next.y) <= clickPatch.height / 2));
        if (landing) await guard.recheck(before, s);
        await check();
        last = landing ? p : next;
        await driver.move(compositor ? last : screen.dipToScreenPoint(last));
        if (landing) break;
        if (frames > 1) await delay(12);
      }
      if (a.includes("click")) await delay(15);
      if (a.includes("click")) await check();
    }
    if (!ownPointer && pointerInput) {
      if (!p && visibility.park(last)) {
        await delay(35);
        await check();
      }
      if (a.includes("click")) {
        if (!p && !localOnly) {
          await guard.recheck(before, s);
          await check();
        }
        await clicking(last);
        // Without a hand on the mouse meanwhile, that's where the click went.
        // Then typing can follow into a box that was selected already.
        const clicked = performance.now();
        const there = await position();
        parked = there;
        arrived = !tookMouse(last, there);
        still = async () => {
          if (driver.x11 && (await unusedSince(clicked, signal))) return true;
          const place = await position();
          sawPointer(place);
          if (mouseMoved >= clicked) return false;
          // GNOME tells when somebody else presses a key, and that ends the
          // request. Hyprland doesn't tell. On X11, only the mouse can have moved
          // a little, or it was something else.
          if (driver.gnome) return true;
          return driver.x11 && samePlace(place, there) ? "used" : null;
        };
      }
      if (a === "scroll") {
        await check();
        await driver.scroll(s.dy);
      }
      // It arrived. Where the mouse goes now makes no difference to it.
      steering = false;
      watchPointer(last);
    }
    if (a === "press") {
      await checkKeys();
      // Otherwise our global stop shortcut intercepts Escape before it
      // reaches the active app (e.g. leaving a text box in Excalidraw).
      const sendEscape =
        s.text.trim().toLowerCase() === "escape" &&
        globalShortcut.isRegistered("Escape");
      if (sendEscape) globalShortcut.unregister("Escape");
      try {
        await driver.press(s.text, signal, target);
      } finally {
        if (sendEscape && token === epoch && (busy || voice)) watchEscape();
      }
    }
    if (a === "type" && driver.gnome && !(await driver.typable(s.text)))
      // Terminals paste from the selection, other apps from the clipboard.
      await paste(s.text, {
        places: [clipboard, clipboard.selection],
        ClipboardItem,
        signal,
        beforeSend: async () => {
          await delay(60);
          await checkKeys();
        },
        send: async () => {
          await driver.paste();
          await delay(250);
        },
      });
    else if (a === "type" && process.platform === "win32")
      await typeWindowsText(
        s.text,
        driver,
        async () => {
          await check();
          await stays?.();
          checkCapture?.();
        },
        (ms) => {
          if (!localOnly && token === epoch) live?.typingPause?.(ms);
          return delay(ms);
        },
        target,
      );
    else if (a === "type" && linux && driver.keyboardTarget) {
      // These desktops deliver each key to the current window. Never
      // queue the rest of the text while a focus change could redirect it.
      const gap = 12;
      for (const character of s.text) {
        const start = performance.now();
        await checkKeys();
        signal.throwIfAborted();
        await driver.type(character, signal, target, check);
        if (!localOnly && token === epoch)
          live?.typingPause?.(performance.now() - start + gap);
        await delay(gap);
      }
      // A switch during the last key must stop even a single-character step.
      await checkKeys();
      typedIn = target;
    } else if (a === "type") {
      for (const chunk of windowOnly.active
        ? scopedText(s.text, mac)
        : mac
          ? macText(s.text)
          : driver.gnome
            ? s.text.match(/.{1,60}/gsu)
            : [s.text]) {
        await checkKeys();
        await driver.type(chunk, signal);
        await delay(12);
      }
    }
    // A click or key can change focus. A wait, a move or a mark can't
    // authorize a different window to receive the next step.
    if (a.includes("click") || a === "press") returned = null;
    if (a === "type") {
      guard.wrote(s.text);
      // On X11, Marvis's own keys count as use too.
      hand.at = performance.now();
    }
    if (!localOnly) await delay(config.slow ? 250 : 55);
    await verify();
    if (
      split &&
      workScreen.automatic &&
      !localOnly &&
      !background &&
      !guard.concurrent &&
      (a.includes("click") || a === "press") &&
      (await followedStep(a, { hand })) &&
      relocated(index)
    )
      break;
    if (guard.unverified) break;
  }
  return result;
}
// The model ChatGPT picked when nobody chose one.
let chosen = "";
function configured() {
  return Boolean(config.provider || availableKey(config, providerEnv));
}
function connect() {
  if (waylandOnly) throw Error(tr(localOnlyMessage));
  if (!configured())
    throw Error(
      tr(
        "Choose a connection in Settings and save before sharing your screen.",
      ),
    );
  clearTimeout(idleTimer);
  if (live && !(brain.forgot > liveSince)) return live;
  live?.close();
  live = null;
  liveSince = Date.now();
  const mode = provider();
  const key = apiKey();
  if (slots[mode] && mode !== "custom" && !key)
    throw Error("Check your " + serviceName(mode) + " API key.");
  const Client = {
    chatgpt: Subscription,
    claude: ClaudePlan,
    openai: OpenAI,
    google: Google,
    api: Live,
    gemini: Gemini,
    routerlive: Gemini,
    here: LocalVision,
    ollama: LocalVision,
    studio: LocalVision,
    minicpm: MiniCPM,
    openrouter: config.routerAudio ? OpenRouter : OpenRouterText,
    trustedrouter: TrustedRouter,
    vercel: Vercel,
    deepseek: DeepSeek,
    custom: CustomGateway,
  }[mode];
  let settled;
  // Only when a request is on its way. While somebody is still talking, the
  // bar stays, with Stop in reach.
  function prepare() {
    if (!reviewing() && visibility.park()) {
      presence?.setToolTip(voice ? listeningTip() : tr("Marvis · Working"));
      // A button's name shows below it, in a window of its own. Hyprland fades
      // that out for 0.15 seconds after the bar is gone.
      const named =
        driver.hypr && contains(bar.getBounds(), screen.getCursorScreenPoint());
      settled = delay(named ? 200 : 55);
    }
  }
  // The image stays bound to its original target while the bar is visible.
  // A click on the bar, even if focus later moves away, stops this request.
  function showStop() {
    if (!visibility?.parked || reviewing()) return;
    const token = epoch;
    const version = barFocusVersion;
    visibility.restore();
    const { handoff } = visibility;
    return async () => {
      // The bar can have the keyboard for a moment until Hyprland returns it.
      const returned = !handoff || (await handoff.promise);
      const check = () => {
        if (token !== epoch || bar.isDestroyed() || reviewing())
          throw Error("Cancelled");
        if (!returned || bar.isFocused() || version !== barFocusVersion)
          throw Error("Paused · You took control");
      };
      check();
      prepare();
      await settled;
      check();
    };
  }
  // The AI can answer before its last click shows. Hide the bar as for any other
  // picture, and look again.
  async function lookLate(token) {
    await hideThinkingBar();
    if (token !== epoch || reviewing()) return;
    prepare();
    await settled;
    if (token === epoch) await guard.late();
  }
  function offerStop(token) {
    if (token !== epoch || !visibility?.parked) return;
    clearTimeout(thinkingTimer);
    thinkingTimer = setTimeout(() => {
      if (token === epoch && !reviewing() && executing !== token)
        beforeNextStep = showStop();
    }, 600);
  }
  if (mode === "claude") hands.warm();
  const mine = {};
  live = new Client(key, partable(mine, {
    prepare,
    ...(mode === "claude" && !windowOnly.active && { apps: direct }),
    ...(mode === "claude" && { brain, habits, plans, library, searches: config.web !== false, fetch: (url, options) => net.fetch(url, options) }),
    ...(mode === "claude" && !windowOnly.active && games?.engine.available && { games }),
    ...(mode === "claude" && chatModel && { chat: chatModel }),
    ...(mode === "claude" && { own, jobs, copies, projects, choices, versions, clips, undo, prices, hours, study, fast, catchUp, dayPlan, countdown: () => plans.all.some(({ kind }) => kind === "timer") }),
    ...(mode === "claude" && !windowOnly.active && boards && { boards, notes }),
    // Set when this request runs by itself.
    timed: () => request?.timed,
    // Whether they talked over the last answer.
    cutOff: () => {
      const was = cutOff;
      cutOff = false;
      return was;
    },
    signal: () => guard.signal,
    // Nothing the person does ends a request that works beside them.
    beside: () => {
      handBack();
      disarm();
    },
    tr: trace,
    provider: mode,
    model: modelSettings(config, providerEnv)[mode],
    ...(mode === "custom" ? { baseUrl: config.customBaseUrl } : {}),
    ...(mode === "here" ? { server: () => onDevice.start() } : {}),
    speed: config.speed,
    selected: (model) => {
      chosen = model;
      refreshSettings();
    },
    audioEnabled: !!config.routerAudio,
    localVoice: mode === "chatgpt" && !!config.localVoice,
    language: languageCode(config.language),
    preferences: [
      languageInstructions(config.language),
      config.preferences,
      // Claude gets what fits each request instead.
      mode !== "claude" && brain.about("", { first: true }),
      windowOnly.active &&
        "Only the selected window is shared. Use single native buttons at their centers, plain text or navigation keys. Use Page Up and Page Down to scroll. No global shortcuts, pointer gestures, app launches, clipboard or recording.",
    ]
      .filter(Boolean)
      .join("\n"),
    cancel,
    working: () => busy,
    shortcuts,
    // Only current, final local transcripts reach this hook. Consume Stop
    // before remembering a request, running a workflow or taking a picture.
    workflow: (text) => {
      if (spokenStop(text)) {
        // Nothing else was going on, so they mean what runs beside it.
        if (jobs.beside.length && Date.now() - (live?.cutAt || 0) > 8000 && Date.now() - spokeAt > 3000) {
          const [job] = jobs.stop();
          request = null;
          acted = true;
          return tr("Stopped “{title}”.", { title: job.title });
        }
        stop();
        return tr("Stopped");
      }
      if (request?.readOnly) return undefined;
      if (learningCommand(text)) {
        request = null;
        return tr("Type workflow learning commands in the bar.");
      }
      if (desktopCommand(text)) {
        request = undefined;
        return tr("Type computer commands in the bar.");
      }
      if (browserCommand(text)) {
        request = undefined;
        return tr("Type browser commands in the bar.");
      }
      letIn = 0;
      const aside = asksToBeIgnored(text);
      if (aside) {
        request = null;
        acted = true;
        return ignore(aside, true);
      }
      // “Marvis” … “jump”: said with the bar open, but meant for the game.
      if (games?.heard(afterWake(text))) {
        request = { text, quiet: true, game: true };
        acted = true;
        return tr("Done");
      }
      // “Next”, an answer, or “I want to study Japanese”. None of it needs the AI.
      const lesson = study?.instant(afterWake(text));
      if (lesson) {
        request = { text, quiet: !lesson.trim() };
        acted = true;
        return lesson.trim() || tr("Done");
      }
      rememberRequest(text);
      acted = false;
      const kept = remembers(text);
      if (kept) {
        noted(text, kept);
        acted = true;
        return kept;
      }
      acknowledge(text);
      if (!isWorkflow(text)) return undefined;
      return inPlace(() => runWorkflow(text, true));
    },
    controlRefs: config.shareControls === true,
    // Whether the last step surely worked.
    sure: () =>
      !guard.uncertain &&
      !guard.unverified &&
      !guard.unverifiedClick &&
      !guard.unfinished &&
      !guard.skipped &&
      !guard.lost,
    // Where the mouse points on the shared screen, for “this” and “here”.
    mouse: () => {
      const { bounds } = shared();
      const at = cursor();
      if (!contains(bounds, at) || contains(bar.getBounds(), at)) return;
      return {
        x: Math.round(((at.x - bounds.x) * 1000) / bounds.width),
        y: Math.round(((at.y - bounds.y) * 1000) / bounds.height),
      };
    },
    observe: (frame, share = true) =>
      guard.observe(frame, share && config.shareControls === true),
    bind: (frame) =>
      bindScreen(frame, {
        display: left.pictures.includes(frame) ? left.display : shared(),
        guard,
        act,
        shared,
        reviewing,
        reviewCount,
        media,
        patchMatches,
      }),
    zoom: async (box, _frame, bound) => {
      const token = epoch;
      const hiding = hideThinkingBar();
      if (hiding) await hiding;
      if (token !== epoch || reviewing()) throw Error("Cancelled");
      const shot = await bound.zoom(box);
      offerStop(token);
      return shot;
    },
    point: (text) => inPlace(() => guard.point(text, config.language)),
    partial: (text) => ui("partial", text),
    numbers: (text) => {
      const command = numberCommand(text, numbers.active, config.language);
      if (command !== undefined) return navigate(command);
      numbers.clear();
    },
    act: async (steps, localOnly) => {
      if (!localOnly) return act(steps);
      const token = epoch;
      await followScreen({ pointer: atPointer(steps) });
      if (token !== epoch) throw Error("Cancelled");
      if (!steps.some(needsReview)) return act(steps, true);
      // A sensitive spoken command goes straight to the desktop checks,
      // without a model frame to move the bar out of the review picture.
      prepare();
      await settled;
      if (token !== epoch) throw Error("Cancelled");
      return act(steps);
    },
    done: (message, quick, here) => {
      if (message.startsWith("Paused · ")) return stop(message);
      // It ended without a word although a step is still missing.
      if (guard.unfinished && /^done[.!]?$/i.test(message))
        return stop("Paused · The target changed. Ask again.");
      rememberDone(message, quick, here);
      // After doing something, a few words are enough. An answer stays open.
      const end = () =>
        finish(
          tr(message),
          acted && message.length <= 48 && !/[\n?]/.test(message)
            ? "done"
            : "reply",
        );
      // A workflow stopped at the step it couldn't confirm. That stays so.
      if (!guard.uncertain || lesson || ranHere(request)) return end();
      const token = epoch;
      return lookLate(token)
        .catch(() => {})
        .then(() => token === epoch && end());
    },
    // They closed what they had only wanted opened, so there's nothing to say.
    over: (said) => {
      if (request?.text && !request.readOnly && brain.forgot < request.at) brain.note({ asked: request.text, said, sort: "quick" });
      finish("", "missed");
    },
    // A door or a cough isn't a request that went wrong.
    missed: (brief) =>
      finish(brief ? "" : tr("Didn’t catch that. Try again?"), "missed"),
    preview: () => visibility?.restore(),
    // Local models already request Stop immediately.
    showStop: () => {
      // Inspecting the picture may have taken long enough to show it already.
      // Keep the original focus check, including any click since then.
      const hide = beforeNextStep;
      clearThinkingBar();
      return hide ?? showStop();
    },
    error: stop,
    status: (text) => {
      if (text === "Listening…") {
        // New speech interrupts the previous task before it can finish and
        // return the bar. Restore it without taking the keyboard back.
        handBack();
        visibility?.restore();
        hearing = true;
      }
      busy = true;
      ui("busy", true);
      watchEscape();
      progress(text);
    },
    displayVersion: () => displayVersion,
    frame: async (background = false, working = false) => {
      const token = epoch;
      // A live conversation follows the person too, but only between requests.
      if (background !== true) await followScreen();
      else if (!working && idleDisplay()) await followScreen({ idle: true });
      if (token !== epoch || reviewing()) return "";
      const version = displayVersion;
      // Keep the sharing indicator and Stop button visible between commands.
      if (background !== true) {
        const hiding = hideThinkingBar();
        if (hiding) await hiding;
        if (token !== epoch || reviewing()) return "";
        prepare();
      }
      await settled;
      if (background !== true) {
        await voiceHandoff;
        await rested();
      }
      if (token !== epoch || reviewing()) return "";
      const count = reviewCount();
      countInput();
      // Only a continuous Live session has idle samples before a request.
      let phase;
      if (
        windows &&
        background === true &&
        liveModels[mode] &&
        !windowOnly.active
      )
        phase = working ? "request" : "listening";
      // A picture from a moment ago comes with the counts from back then.
      const { frame, hands } = (!windowOnly.active &&
        background !== true &&
        guard.takeFrame()) || {
        hands: guard.hands(),
        frame: await media("frame", phase),
      };
      if (version !== displayVersion) return "";
      if (token === epoch && (background !== true || working))
        guard.saw(frame, hands);
      if (token !== epoch || count !== reviewCount() || reviewing()) return "";
      if (background !== true) offerStop(token);
      pictures = [frame, ...pictures].slice(0, 2);
      return frame;
    },
    arm,
  }));
  live.mine = mine;
  if (live.speech) {
    live.speech.aside = heardAtWork;
    live.speech.keyed = () => keyDown && pushes();
  }
  return live;
}
ipcMain.handle("settings", (event) => {
  if (ours(event)) return settings();
});
const links = {
  openai: "https://platform.openai.com/api-keys",
  google: "https://aistudio.google.com/apikey",
  openrouter: "https://openrouter.ai/settings/keys",
  vercel:
    "https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys&title=AI+Gateway+API+Keys",
  deepseek: "https://platform.deepseek.com/api_keys",
  trustedrouter: "https://trustedrouter.com/console/api-keys",
  voiceGuide: "https://github.com/sKittyKat/marvis#readme",
};
handle("getKey", (id) => {
  if (Object.hasOwn(links, id)) return openLink(links[id]);
});
ipcMain.on("resize", (event, width, height) => {
  if (
    !bar ||
    bar.isDestroyed() ||
    event.sender !== bar.webContents ||
    !Number.isFinite(width) ||
    !Number.isFinite(height)
  )
    return;
  position({ width, height });
});
ipcMain.on("stop", (event, reason) => {
  if (setup?.trial) return setup.failedTrial();
  if (event.sender === bar?.webContents && reason === "microphone")
    return stop("Voice stopped. Check your microphone and try again.");
  stop();
});
ipcMain.on("quit", (event) => {
  if (event.sender === bar?.webContents) app.quit();
});
ipcMain.on("hide", (event, reason) => {
  if (reason === "unused") {
    if (!fromBar(event) || busy || hearing || reviewing()) return;
    if (lesson || numbers.active || setup?.active) return;
    // Out of sight it must not go on listening for requests. Without an open
    // microphone there's nothing to stop, and a follow-up still works.
    // After many pictures a new conversation is quicker.
    const long = provider() === "claude" && live?.server?.seq >= 12;
    // A timer goes on ringing.
    const still = ringing;
    if (voice || long) stop("", provider() === "claude" && !long);
    ringing = still;
  } else stop();
  if (!bar.isDestroyed()) hideBar();
});
// “Marvis, ignore me.” From then on it hears only its name with “listen” or
// “stop” after it. Whatever it was doing goes on.
let ignoring, greeting;
function ignore({ lasts } = {}, fresh = false) {
  clearTimeout(ignoring?.timer);
  ignoring = { kept: ignoring?.kept, fresh, named: 0, inCall: theirCall };
  if (lasts) ignoring.timer = setTimeout(() => heed(), lasts);
  clearTimeout(meantime);
  live?.speech?.reset();
  wake.reset();
  over.rest();
  if (!fresh && saying) ui("hush");
  ui("ignoring", true);
  presence?.setToolTip(listeningTip());
  watchCall();
  if (voice && !busy && !fresh) stop("", true);
  return tr(minds() ? "Okay. Say “Marvis, listen” when you need me." : "Okay. Open me again when you need me.");
}
// Listens again, and gives back what there was to say meanwhile.
function heed() {
  if (!ignoring) return "";
  const { kept, timer } = ignoring;
  clearTimeout(timer);
  ignoring = undefined;
  wake.reset();
  ui("ignoring", false);
  presence?.setToolTip(voice || games?.on ? listeningTip() : restingTip());
  return kept || "";
}
// Words while it works. “Ignore me” isn't a new request, so the work goes on.
// `soon` is while they're still speaking, and then this only says whether to wait.
function heardAtWork(text, soon, clip) {
  if (ignoring) return true;
  // “No, don’t send it”, while the message waits.
  if (choices?.hears(text) || noise(text)) return true;
  const asks = asksToBeIgnored(text);
  // It goes on with what it does, and the new words get a request of their own.
  const goesOn = goesApart(text) && !spokenStop(text);
  if (soon) return !!asks || mayAskThat(text) || goesOn;
  if (!asks) {
    if (!goesOn || !clip) return false;
    setAside();
    connect().speech.submit(clip.audio, clip.pending);
    return true;
  }
  ignore(asks);
  if (!theirCall)
    say(tr(minds() ? "Okay, I’ll carry on. Say “Marvis, listen” when you need me." : "Okay, I’ll carry on."), true);
  return true;
}
// What the microphone hears meanwhile. Says whether that was dealt with here.
function heardAside(text) {
  if (!ignoring) return false;
  const now = Date.now();
  const named = isWake(text);
  // “Marvis” … “listen” is one call, with a breath in it.
  if (!named && now - ignoring.named > 4000) return true;
  ignoring.named = isOnlyWake(text) ? now : 0;
  const words = named ? afterWake(text) : text;
  if (spokenStop(words)) {
    if (busy) stop("", true);
  } else if (callsBack(words)) callBack();
  return true;
}
function callBack() {
  const kept = heed();
  const words = kept ? tr("I’m listening.") + " " + kept : tr("I’m listening.");
  if (busy) return void say(tr("I’m listening."), true);
  greeting = { words, at: Date.now() };
  show({ called: true }).catch(() => (greeting = undefined));
}
// Game mode: words go to the game in front as key presses, and Claude can play
// it too. In a call they need “Marvis” in front, as everything does there.
let games;
// Conversation that needs nothing but talking can stay on this computer.
let chatModel;
// Games and these apps need the graphics card for themselves.
const heavy = /^(?:afterfx|adobe premiere|adobe media encoder|photoshop|illustrator|resolve|blender|cinema 4d|maya|3dsmax|houdini|unity|unrealeditor|robloxstudio|obs64|comfyui)/i;
function startChat() {
  if (!windows) return;
  chatModel = new ChatModel({
    settings: () => {
      const theirs = provider() === "claude";
      // While Claude Sonnet does the small talk, it would only fill the graphics
      // card for nothing. Local mode still gets it.
      const talk = theirs && config.chatHere === true && config.fastTalk === false;
      const local = theirs && config.localMode === true;
      return { on: talk || local, talk, local, model: config.chatModel || "auto", folder: config.chatFolder || path.join(app.getPath("userData"), "chat") };
    },
    keep: path.join(process.resourcesPath, "hands", "marvis-keep.exe"),
    first: ({ name, picks }) => {
      const about = {
        known: brain?.on() ? brain.known("", 2400).map(({ text }) => "- " + text).join("\n") : "",
        preferences: [languageInstructions(config.language), config.preferences].filter(Boolean).join("\n"),
        language: languageCode(config.language),
        name,
        picks,
        web: config.web !== false,
      };
      if (!chatModel.local && !chatModel.asked) return { messages: conversation("Hi.", about) };
      return { messages: localMode.conversation("Hi.", about), tools: localMode.toolsFor({ ...about, settings: ownNames }) };
    },
    busy: () => !!games?.game || heavy.test(games?.front?.exe || direct.front?.exe || ""),
    changed: () => barReady && refreshSettings(),
  });
}
function startGames() {
  if (!windows) return;
  games = new Games({
    engine: new Hands({ file: path.join(process.resourcesPath, "hands", "marvis-play.exe") }),
    file: path.join(app.getPath("userData"), "brain", "games.json"),
    risk: () => config.gameRisk === true,
    byName: () => theirCall,
    remembers: () => brain?.on() !== false,
    call: (parts, text) => wake.call(parts, text),
    raise: (window) => hands.ask("window", { window, how: "front" }),
    tell: (words, begun) => {
      tellGame(words);
      if (begun && games.on) learnGame();
    },
    changed: () => presence?.setToolTip(voice || games?.on ? listeningTip() : restingTip()),
    fronted: () => glass.rest(!!games.front?.guarded),
    // Escape is Marvis's own stop key while it works. In a game it's the menu.
    escaping: () => {
      if (!globalShortcut.isRegistered("Escape")) return;
      const token = epoch;
      globalShortcut.unregister("Escape");
      return () => token === epoch && (busy || voice) && !games.playing && watchEscape();
    },
    stopped: (how) => {
      if (how === "said") return void ((busy || saying) && stop("", true));
      if (!games.playing || !busy) return;
      stop(how === "taken" ? "Paused · You took control" : "", true);
    },
  });
  games.start();
}
// Windows of its own that show how far something is, on the screen where Marvis is.
let boards, notes, pops;
const upperFirst = (text) => text.charAt(0).toUpperCase() + text.slice(1);
function startPops() {
  if (linux || waylandOnly) return;
  pops = new PopWindows({
    display: () => (bar && !bar.isDestroyed() && bar.isVisible() ? screen.getDisplayMatching(bar.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())),
    aside: () => !!visibility?.parked,
  });
  // Their notes and tasks, each in a window that stays where they put it.
  notes = new Notes(path.join(app.getPath("userData"), "brain", "notes.json"), {
    plans,
    window: ({ id, pinned }, closed) =>
      pops.make({
        page: "note",
        width: 300,
        pinned: pinned !== false,
        closed,
        saved: () => (id === "all" ? notes.corner : notes.note(id)?.place),
        moved: (at) => notes.place(id, at),
        act: (what, value) => {
          try {
            notes.did(id, what, value);
          } catch (error) {
            console.warn("Marvis couldn't change a note.", error.message);
          }
        },
      }),
  });
  boards = new Boards({
    hands,
    job: () => jobs.rows(),
    stuck: ({ key, text }) => arrived({ id: "stuck-" + key, kind: "job", text: tr(text), at: Date.now() }),
    file: path.join(app.getPath("userData"), "brain", "boards.json"),
    on: () => brain.on(),
    downloads: app.getPath("downloads"),
    windowOf: (label) => (label ? direct.handle(label) : direct.front?.window),
    timers: () => {
      const now = Date.now();
      return plans.all
        .filter(({ kind, at }) => kind !== "watch" && at > now && at - now < 86400000)
        .sort((a, b) => a.at - b.at)
        .slice(0, 12)
        .map((one) => ({ key: String(one.id), name: plans.title(one), until: one.at, note: one.kind === "timer" ? "" : upperFirst(plans.when(one)) }));
    },
    // Nobody sees them on a locked computer.
    asleep: () => locked,
    window: (id, closed) =>
      pops.make({
        page: "board",
        width: 340,
        closed,
        saved: () => config.boardPlace,
        moved: ({ right, top }) => write({ ...config, boardPlace: { right, top } }),
        act: (what, { key }) => {
          const file = what === "open" && boards.place(id, String(key));
          if (file) reveal(file);
        },
      }),
    asks: ({ text, name }) =>
      direct
        .agree({ action: "type", text }, { kind: scriptCost({ app: "powershell", text }), app: { id: "powershell", name: mac ? "this Mac" : "Windows" }, title: tr("Read this again and again for “{name}”?", { name: name || tr("a pop-up") }), details: text.slice(0, 600) }, { check() {} })
        .then(
          () => true,
          () => false,
        ),
  });
  notes.boards = boards;
  choices = new Choices({
    make: ({ width, closed, act }) => pops.make({ page: "choice", width, closed, act }),
    // Somebody may be saying “no”.
    listening: () => !!voice && !closed() && !!live?.speech?.active,
    picked: ({ number, name, path: file, copied }, { title }) => {
      // From the list of what they copied. It's on the clipboard again.
      if (copied) return void clips.put(copied).catch(() => {});
      const text = `Number ${number}, “${name}”${file ? ` (${file})` : ""}, from “${title}”. Go on with that one.`;
      if (goesApart(text)) setAside();
      show({ listen: false, quiet: true }).then(() => {
        rememberRequest(text);
        return run(text);
      }).catch((error) => stop(error.message));
    },
  });
}
// A new study window leaves room above it, for the teacher and his bubble.
const roomy = () => {
  const { height } = (bar && !bar.isDestroyed() && bar.isVisible() ? screen.getDisplayMatching(bar.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())).workArea;
  return { right: 30, top: Math.max(14, Math.min(170, height - 690)) };
};
// Lessons. What they know is kept beside everything else he remembers.
function startStudy() {
  if (!pops) return;
  study = new Study({
    folder: path.join(app.getPath("userData"), "brain", "study"),
    make: ({ closed, act }) => pops.make({ page: "study/page", width: 420, closed, act, floats: true, saved: () => config.studyPlace || roomy(), moved: ({ right, top }) => write({ ...config, studyPlace: { right, top } }) }),
    say: teach,
    ready: readyTeacher,
    hush: hushTeacher,
    rested: () => (lessonSounds.clear(), natives?.close()),
    speaks: lessonVoice,
    warm: () => (world?.warm(), natives?.open()),
    sounds: () => config.voice !== false,
    claude: () => new ClaudeCode(),
    mayAsk: () => provider() === "claude" && config.localMode !== true,
    maySearch: () => config.web !== false,
    open: (url) => shell.openExternal(url),
  });
}
function tellGame(words) {
  if (config.voice !== false && !theirCall) return void say(tr(words), true);
  show({ listen: false, quiet: true })
    .then(() => !busy && end("reply", tr(words)))
    .catch(() => {});
}
// Claude knows the usual keys of most games. It's asked once for each.
function learnGame() {
  if (provider() !== "claude" || games.guarded || games.own()?.learned) return;
  const { name } = games;
  // It may not know this one. Then once is enough until the next start.
  if (games.asked.has(name)) return;
  games.asked.add(name);
  toDo.push({
    id: randomUUID(),
    at: Date.now(),
    kind: "timed",
    do: `Game mode was just turned on for the game “${name}”. If you know its default controls on a PC, call the game tool once with keys and look set to false, and nothing else. Then say in under ten words that you know its keys. If you don’t know this game, say that you use the usual keys.`,
  });
}
// Whether another app has the microphone for a call. Nobody in a call wants
// every word of it to be a request, so then only what starts with its name is.
let theirCall = false,
  // A film fills the screen.
  theirFilm = false,
  // They opened the bar or said its name, so what follows is for Marvis.
  letIn = 0,
  callEnded = 0,
  asking = false;
const byNameOnly = () => {
  if (letIn && busy && !talking() && Date.now() - letIn > 4000) letIn = 0;
  return (theirCall || theirFilm || !!games?.listening) && !letIn;
};
function watchCall() {
  if (asking || !(voice || ignoring) || !hands.available) return;
  asking = true;
  hands
    .ask("mic", {}, { limit: 3000 })
    .then(({ by }) => {
      const now = isCall(by);
      theirCall = now && config.callName !== false;
      if (!ignoring) return;
      if (now) {
        ignoring.inCall = true;
        callEnded = 0;
      } else if (ignoring.inCall) {
        // The call they were in is over, so nobody has to remember to say it.
        callEnded ||= Date.now();
        if (Date.now() - callEnded > 20000) heed();
      }
    })
    .catch(() => {})
    .finally(() => (asking = false));
}
setInterval(watchCall, 2500);
// Players, and browsers while a page fills the whole screen.
const films = /^(?:vlc|iina|infuse|quicktime player|tv|safari|mpv|mpc-?(?:hc|be)(?:64)?|potplayer(?:mini)?(?:64)?|wmplayer|microsoft\.media\.player|video\.ui|netflix|disney\+?|primevideo|kodi|plex(?:htpc)?|applicationframehost|chrome|msedge|firefox|brave|opera|vivaldi|arc|zen)$/i;
let around = 0;
function lookAround(now) {
  if (locked || !hands.available || !hands.idle || now - around < 2000) return;
  around = now;
  clips?.look();
  if (config.filmQuiet === false) return void (theirFilm = false);
  hands.ask("screen", {}, { limit: 4000 }).then(({ full, exe }) => (theirFilm = !!full && films.test(exe || "")), () => {});
}
// While the bar waits, the page keeps the microphone and “Marvis” opens it.
// The words are looked for on this computer only. Nothing is kept.
let minding = false,
  locked = false;
const wake = new Wake({
  skip: (text) => heardAside(text) || (!!games && isWake(text) && !isOnlyWake(text) && games.heard(afterWake(text))),
  woke: () => {
    if (voice && byNameOnly()) {
      letIn = Date.now();
      for (const part of wake.take(640)) live?.audio(part);
      return;
    }
    if (!minding || voice || reviewing() || lesson) return wake.reset();
    if (busy) makeWay();
    if (busy) return wake.reset();
    show({ called: true }).catch(() => wake.reset());
  },
});
const minds = () => config.wakePhrase !== false;
function mind() {
  const on =
    !!whisper &&
    !waylandOnly &&
    !!config.onboarded &&
    config.voice !== false &&
    !config.micMuted &&
    !pushes() &&
    minds() &&
    !locked &&
    !setup?.active &&
    !windowOnly.active &&
    configured() &&
    ["ready", "test"].includes(permissionState().mic);
  if (on === minding) return;
  minding = on;
  wake.reset();
  // The first time it's called shouldn't be the slow one.
  if (on) ready("whisper", fetch).catch(() => {});
  ui("wake", on);
}
// What it brings up by itself: a reminder, a timer, a routine whose time has
// come, or something it was to watch for. It waits for a moment in which nothing
// else goes on, and it never talks into a call.
let toTell = [],
  toDo = [],
  // Told while nobody was there. They hear it once more when they come back.
  untold = [],
  // A timer or alarm that rings again until somebody does something.
  ringing,
  bringing = false,
  watched = 0,
  watching = false;
const free = (all = [], { film = theirFilm } = {}) =>
  barReady &&
  // A film goes on without a word from here. Only a timer may ring.
  (!film || (all.length > 0 && all.every(isRing))) &&
  !!config.onboarded &&
  (!locked || (all.length > 0 && all.every(isRing))) &&
  !busy &&
  !hearing &&
  !saying &&
  !speaking &&
  !lesson &&
  !reviewing() &&
  !talking() &&
  !setup?.active &&
  !numbers.active &&
  !windowOnly.active;
// A timer and an alarm ring on a locked computer too.
const isRing = ({ kind }) => ["timer", "alarm"].includes(kind);
const idleFor = () => powerMonitor.getSystemIdleTime();
// Asleep, the computer couldn't ring. So it stays awake for them, though its
// screen may go dark.
let awake;
function stayAwake(now) {
  const on = plans.all.some((one) => isRing(one) && one.at - now < 43200000);
  if (on === (awake !== undefined)) return;
  if (on) awake = powerSaveBlocker.start("prevent-app-suspension");
  else awake = void powerSaveBlocker.stop(awake);
}
function arrived(one) {
  const list = one.do ? toDo : toTell;
  const before = list.findIndex(({ id }) => id === one.id);
  if (before >= 0) list.splice(before, 1);
  list.push(one);
}
const inCall = () =>
  hands.available
    ? hands.ask("mic", {}, { limit: 3000 }).then(
        ({ used }) => !!used,
        () => false,
      )
    : false;
// Nobody can be heard for a while, so the speech model makes room. It's back a
// few seconds after the microphone is. The helper that reads windows starts anew
// once it has grown, between two requests.
let mutedSince = 0,
  weighed = 0;
function lighten(now) {
  if (busy || voice || hearing || reviewing() || jobs.running.length) return;
  if (!muted()) mutedSince = 0;
  else if (now - (mutedSince ||= now) > 300000) whisper?.rest?.();
  if (now - weighed < 300000 || !hands.child) return;
  weighed = now;
  hands
    .ask("weight", {}, { limit: 5000 })
    .then(({ mb }) => mb > 250 && !busy && !jobs.running.length && hands.close())
    .catch(() => {});
}
function keepPlans() {
  const now = Date.now();
  if (jobsWindow && boards?.all.has(jobsWindow) && !jobs.rows().length) boards.close(jobsWindow);
  if (!toTell.length && !bringing) reunite();
  lighten(now);
  glance(now).catch(() => (glancing = false));
  lookAround(now);
  try {
    hours?.tick();
  } catch (error) {
    console.warn("Marvis couldn't keep the work timer.", error.message);
  }
  try {
    plans.due(now).forEach(arrived);
    if (plans.soon(15000, now)) warmVoice();
    stayAwake(now);
  } catch (error) {
    console.warn("Marvis couldn't keep its plans.", error.message);
  }
  if (!watching && !busy && now - watched > 4000 && hands.available && plans.all.some(({ kind }) => kind === "watch")) {
    watching = true;
    plans
      .seen(now)
      .then((all) => all.forEach(arrived))
      .catch(() => {})
      .finally(() => {
        watching = false;
        watched = Date.now();
      });
  }
  if (bringing) return;
  const ring = toTell.filter(isRing);
  if ((locked || theirFilm) && ring.length && free(ring)) {
    toTell = toTell.filter((one) => !isRing(one));
    if (locked) untold.push(...ring);
    return bring(ring);
  }
  if (ringing && now >= ringing.at && free(ringing.all)) {
    const { left, all } = ringing;
    ringing = undefined;
    // Somebody at the computer has heard it.
    if (idleFor() > 15) return bring(all, "", left - 1);
  }
  if (!free()) {
    // What they asked for at this time is done, also during a film, only without a word.
    if (theirFilm && !toDo[0]?.repeat && toDo.length && !voice && free([], { film: false })) perform(toDo.shift());
    return;
  }
  if (untold.length && idleFor() < 5) {
    const all = untold.splice(0).filter((one, i, list) => list.findLastIndex(({ id }) => id === one.id) === i);
    return bring(all, "While you were away. ");
  }
  if (toTell.length) {
    const all = toTell.splice(0);
    if (idleFor() > 120) untold.push(...all);
    return bring(all);
  }
  // Something they are in the middle of saying comes first.
  if (!toDo.length || voice) return;
  const one = toDo.shift();
  const { at, repeat } = one;
  // It was off or locked. Closing something an hour later would only surprise
  // them. What runs every morning still does when they come at ten.
  if (now - at < (repeat ? 7200000 : 120000)) return perform(one);
  plans.told(one);
  if (!repeat) toTell.push({ ...one, kind: "watch", do: undefined, at: now, text: `I couldn’t do this at ${oclock(at)}, so it’s still open: ${plans.title(one)}` });
}
async function bring(all, before = "", left) {
  bringing = true;
  const token = epoch;
  try {
    const [quiet] = await Promise.all([inCall(), show({ listen: false, quiet: true })]);
    // They asked for something in the meantime.
    if (token !== epoch || !free(all)) return void toTell.unshift(...all);
    const now = Date.now();
    const late = (one) => one.kind !== "job" && left === undefined && now - one.at > 120000;
    const text = before + all.map((one) => (one.kind === "job" ? one.text : plans.says(one)) + (late(one) ? ` That was ${one.kind === "watch" ? "at" : "for"} ${oclock(one.at)}.` : "")).join("\n");
    const last = all.findLast(({ kind }) => kind !== "watch" && kind !== "job");
    if (last) plans.rung = { plan: last, at: now };
    end("reply", text);
    plans.told(...all);
    const rings = all.filter(isRing);
    const more = left ?? (rings.some(({ kind }) => kind === "alarm") ? 6 : 1);
    if (rings.length && more > 0 && !quiet) ringing = { all: rings, left: more, at: now + 20000 };
    if (quiet) return;
    ui("chime", rings.length > 0);
    await delay(750);
    if (token === epoch && free(all)) say(text);
  } catch (error) {
    console.warn("Marvis couldn't bring something up.", error.message);
  } finally {
    bringing = false;
  }
}
async function perform(one) {
  bringing = true;
  try {
    const [called] = await Promise.all([inCall(), show({ listen: false, quiet: true })]);
    const quiet = called || theirFilm;
    if (!free([], { film: false }) || voice) return void toDo.unshift(one);
    rememberRequest(one.do);
    Object.assign(request, { timed: one, quiet });
    plans.told(one);
    run(one.do).catch((error) => stop(error.message));
  } finally {
    bringing = false;
  }
}
// Marvis hears its own voice through the speakers. Nothing it says is a request.
let saying = false,
  spokeAt = 0,
  quietAgain,
  nodded,
  cutOff = false;
// But they can talk over it. Then it stops, and hears them from their first word.
const over = new Over({
  read: hear,
  soft: (on) => ui("soft", on),
  over: (parts, text) => {
    // The game goes on while Marvis speaks.
    if (games?.listening && (isWake(text) || !theirCall) && games.heard(afterWake(text))) return false;
    // Without an open microphone only its name calls it, or “stop”. So it is
    // in a call, where the others may be talking to them.
    const named = (!voice || theirCall || theirFilm) && isWake(text);
    if ((!voice || theirCall || theirFilm) && !named && !spokenStop(text)) return false;
    ringing = undefined;
    clearTimeout(quietAgain);
    clearTimeout(meantime);
    saying = false;
    cutOff = true;
    speaking?.stopped.abort();
    ui("hush");
    if (told) told.hushed = true;
    if (voice) {
      letIn = Date.now();
      for (const part of parts) live?.audio(part);
    } else if (named) wake.call(parts, text);
  },
  // An “okay” or a single word in between is no request. After the last word it can be one, and
  // “yes” often comes before a question is quite over.
  nod: (parts) => {
    if (!voice || theirCall) return;
    if (saying) nodded = { parts, at: Date.now() };
    else for (const part of parts) live?.audio(part);
  },
});
ipcMain.on("saying", (event, on, id, early) => {
  if (!fromBar(event)) return;
  // Somebody closed the answer. The rest of it isn't wanted either.
  if (!on && early && told?.ids.has(id)) told.hushed = true;
  if (!on && speaking?.id === id) speaking.stopped.abort();
  clearTimeout(quietAgain);
  if (on) {
    if (!saying) over.reset();
    saying = true;
    nodded = null;
    wake.rest();
    // The room still has the last word in it for a moment.
  } else
    quietAgain = setTimeout(() => {
      saying = false;
      spokeAt = Date.now();
      const early = nodded && Date.now() - nodded.at < 1800 && nodded;
      nodded = null;
      if (early && voice && /\?\W*$/.test(over.said.at(-1)))
        for (const part of early.parts) live?.audio(part);
    }, 300);
});
ipcMain.on("wake", (event, bytes, played) => {
  if (!fromBar(event)) return;
  // The key is held, and the bar is still opening.
  if (keyDown && wake.saved) return void wake.audio(bytes);
  if (!minding) return;
  if (ignoring) return void (saying || wake.audio(bytes));
  // The teacher in study mode finishes what he says, whatever happens in the
  // room. And nobody needs to work out what was heard meanwhile.
  if (lesson_ && !keyDown) return over.rest();
  if (saying || over.active) {
    if (!voice && !reviewing() && !lesson) over.audio(bytes, played);
    return;
  }
  if (games?.listening && !wake.saved && !voice && !reviewing() && !lesson) return games.audio(bytes);
  if (!wake.saved && (voice || busy || reviewing() || lesson)) return;
  wake.audio(bytes);
});
ipcMain.on("audio", (_, bytes, played) => {
  if (setup?.trial) return setup.audio(bytes);
  // A block can still be on its way when they mute.
  if (!voice || closed()) return;
  // Its own “Say Marvis, listen” isn't somebody who says it.
  if (ignoring) return void (saying || wake.audio(bytes));
  if (lesson_ && !keyDown) return over.rest();
  if (saying || over.active) {
    if (reviewing()) over.rest();
    else if (whisper) over.audio(bytes, played);
    return;
  }
  // While a question is open, nothing said reaches the AI. A “yes” to somebody
  // else in a call is no answer to it.
  if (reviewing()) return void (theirCall || answer?.audio(bytes));
  if (!keyDown && byNameOnly()) (games?.listening && !wake.saved ? games : wake).audio(bytes);
  else {
    // What was said while the bar opened comes first.
    for (const missed of wake.take(bytes.byteLength)) live?.audio(missed);
    live?.audio(bytes);
  }
});
ipcMain.handle("voice", async (event, automatic = false, trialId) => {
  if (event.sender !== bar?.webContents) return;
  // A delayed trial request must never open a regular voice session.
  if (trialId !== undefined && (!setup?.trial || trialId !== setup.trialId))
    return;
  // Trying the voice in setup uses the same microphone, and nothing else.
  if (setup?.trial) {
    if (mac) {
      const { trial } = setup;
      const allowed = await requestMicrophone(systemPreferences, null).then(
        () => true,
        () => false,
      );
      if (setup.trial !== trial) return;
      if (!allowed) return setup.failedTrial("microphone");
    }
    return { capture: false, rate: 16000 };
  }
  const requested = epoch;
  try {
    return await startListening(requested, automatic === true);
  } catch (error) {
    if (requested === epoch) stop(error.message);
  }
});
async function startListening(requested, automatic) {
  ringing = undefined;
  // Whoever opens it wants to be heard.
  heed();
  if (windowOnly.active) {
    if (!automatic)
      end("note", tr("Type your request while One window only is on."));
    return;
  }
  if (lesson) return;
  if (waylandOnly) throw Error(localOnlyMessage);
  if (config.voice === false || closed()) return;
  if (!configured()) {
    setup.open("ai");
    return;
  }
  if (!hearsDirectly() && !whisperLanguage(config.language))
    throw Error(
      "Marvis can’t turn this language into text on this computer yet. Type instead, or choose another language.",
    );
  if (mac)
    await requestMicrophone(systemPreferences, null).catch((error) => {
      // Opening at login shouldn't greet anyone with a problem.
      if (automatic) return Promise.reject(Error("Cancelled"));
      throw error;
    });
  if (requested !== epoch) return;
  request = undefined;
  driver.beginInput?.();
  guard.access.warm?.();
  const client = connect();
  if (requested !== epoch) return;
  if (!client.speech?.recognize) numbers.clear();
  if (client.voiceReady) {
    watchEscape();
    busy = true;
    ui("busy", true);
    // Usually it is ready at once. Then these words would only flash by.
    const late = setTimeout(() => {
      if (requested !== epoch || voice) return;
      status(
        hearsDirectly()
          ? tr("Connecting to {service}", { service: serviceName(provider()) })
          : tr("Starting voice…"),
      );
    }, 300);
    try {
      await client.voiceReady();
    } catch (error) {
      if (requested !== epoch) return;
      // The voice handler reports other failures only while this request is
      // current. Stopping here would make the failure look like a cancellation.
      if (!(error instanceof WhisperUnavailable)) throw error;
      stop();
      end("notice", {
        title: tr("Voice couldn’t start"),
        text: tr(error.text, { url: endpoint("whisper") }),
        left: { label: tr("Type instead"), act: "dismiss" },
        right: { label: tr("Try again"), act: "listen" },
      });
      return;
    } finally {
      clearTimeout(late);
    }
    busy = false;
  }
  if (requested !== epoch) return;
  const target = origin();
  holding = automatic && !linux && !hearsDirectly() && bar.isFocused();
  const version = barFocusVersion;
  let released = true;
  try {
    if (!holding && (await release())?.forced)
      released = await voiceReleased(target, version, requested);
  } catch (e) {
    // Stop closes the GNOME session that release() was waiting for.
    if (requested === epoch) throw e;
  }
  if (requested !== epoch) return;
  // Windows wouldn't let go of the bar at first. Make sure that the window
  // people came from has the keyboard. A later refocus still interrupts.
  if (!released) {
    stop("Paused · Click the window you want to use, then try again.");
    return;
  }
  voice = true;
  ui("busy", false);
  warmVoice();
  presence?.setToolTip(listeningTip());
  watchEscape();
  letIn = Date.now();
  watchCall();
  const hello = greeting;
  greeting = undefined;
  if (hello && Date.now() - hello.at < 5000)
    setTimeout(() => requested === epoch && !busy && !talking() && say(hello.words), 150);
  return { capture: !compositor, rate: client.rate || 24000 };
}
// Prepare the local CLI during typing. No microphone, frames or prompt are sent.
const keepFor = () => (provider() === "claude" ? 600000 : 90000);
ipcMain.on("warm", warmUp);
function warmUp() {
  if (lesson || waylandOnly) return;
  // Stop ended the reader that tells where keys go. Starting it reads nothing.
  guard.access.warm?.();
  if (provider() === "claude") {
    hands.warm();
    installedApps.refresh();
    chatModel?.wake();
    if (!windowOnly.active) direct.ready();
  }
  if (
    !configured() ||
    !["chatgpt", "claude"].includes(provider()) ||
    live ||
    busy ||
    voice
  )
    return;
  try {
    const candidate = connect();
    const report = candidate.error;
    candidate.error = (message) => {
      if (busy || voice) report(message);
      else if (live === candidate) {
        live = null;
      }
    };
    idleTimer = setTimeout(() => {
      if (live === candidate) {
        candidate.close();
        live = null;
      }
    }, keepFor());
  } catch {
    // Reported when they send the request.
  }
}
function runWorkflow(input, voice, failed) {
  shortcuts.reset();
  numbers.clear();
  return workflow(input, {
    directory: app.getPath("userData"),
    tr,
    voice,
    guard,
    run: (steps, resolveStep) => {
      // The bar can retain focus on Windows when no other window is open.
      // Pure labels use the same validated path as a direct overlay command.
      // Even one non-label step requires takeover checks from the start.
      if (steps.every((step) => step.action === "label")) return act(steps);
      return runBatch(steps, false, resolveStep);
    },
  }).catch((error) => {
    failed?.();
    return error.message;
  });
}
// Only direct bar submissions can run these commands. Never fall through
// to model requests, numbered controls or the normal desktop driver.
async function waylandCommand(event, input) {
  if (!bar?.isFocused() || event.sender !== bar.webContents) return;
  const step = shortcuts.match(input, config.language);
  if (!["scroll", "copy_region", "open", "label"].includes(step?.action))
    return end("note", tr(localOnlyMessage));
  cancel();
  const token = epoch;
  busy = true;
  ui("busy", true);
  try {
    validate([step]);
    if (step.action === "open" || step.action === "label") {
      bar.hide();
      if (step.action === "open") await openLocal(step.text, guard.signal);
      else mark(step);
    } else {
      if (previous?.error) throw previous.error;
      if (!previous) throw Error("Focus a window before opening Marvis.");
      await wayland.send(step, previous, guard.signal, () => {
        if (!bar.isFocused() || !previous)
          throw Error("Paused · The target changed. Ask again.");
        bar.hide();
      });
    }
    if (token !== epoch) return;
    shortcuts.completed(step);
    finish(tr(step.action === "copy_region" ? "Screenshot copied" : "Done"));
  } catch (e) {
    if (token === epoch) stop(e.message);
  }
}
// Wait until the keys that started this are up and a window has the keyboard.
// Windows can name none for a moment, or the taskbar, but another one, or
// anything else the person presses, is a takeover. `window` is the one that was
// given the keyboard. Without it, the first one that shows up has to stay.
async function waitKeys(lifted, { signal, window, releasing, ...options }) {
  const origin = screen.getCursorScreenPoint();
  // A forced Windows handoff may be acknowledged by the OS before Electron
  // reports the blur. Nothing can run until both agree. A new focus event
  // always wins, even if it comes between samples.
  let waitingForBlur = releasing !== undefined;
  const interrupted = () => {
    if (bar?.isDestroyed()) return true;
    const focused = bar?.isFocused();
    if (!focused) waitingForBlur = false;
    let now = driver.active();
    if (now && now !== window && driver.passing?.(now)) now = null;
    window ||= now;
    return (
      (focused && !waitingForBlur) ||
      (releasing !== undefined && releasing !== barFocusVersion) ||
      (!!now && now !== window) ||
      tookMouse(origin, screen.getCursorScreenPoint())
    );
  };
  await lifted({
    ...options,
    signal,
    interrupted,
    ready: () => !waitingForBlur,
  });
  const now = await inFront(() => {
    signal.throwIfAborted();
    if (interrupted() || driver.typing() || driver.pressing())
      throw Error("Paused · You took control");
  }, window);
  if (!now || (window && now !== window))
    throw Error("Paused · The target changed. Ask again.");
}
// These commands are typed directly into the bar. They never enter the
// model conversation, workflow files, or the bar's retry path.
async function runBrowser(command) {
  if (reviewing()) return;
  request = undefined;
  stop();
  const { signal } = guard;
  const token = epoch;
  busy = true;
  ui("busy", true);
  watchEscape();
  countInput();
  let hands = guard.hands();
  const check = () => {
    signal.throwIfAborted();
    const now = guard.hands();
    return (
      token === epoch &&
      hands.clicks === now.clicks &&
      hands.strokes === now.strokes
    );
  };
  try {
    if (command.action === "invalid")
      return finish(tr(browserMessage("refused")), "reply");
    if (command.action === "open") await browser.open(command.url, { signal });
    else if (command.action === "close") browser.close();
    else
      await browser.perform(command, {
        signal,
        check,
        approve: async (control) => {
          const globalKeys = driver.approvalKeys
            ? await driver.approvalKeys(signal).catch(() => false)
            : !driver.gnome;
          if (!check()) return false;
          const accepted = await approve(browserProposal(control), tr, {
            locale,
            display: primary(),
            anchor: layout.anchor(),
            globalKeys,
            onStop: () => stop(),
            onVisible: (visible) => {
              ui("review", visible);
              visibility.review(visible);
            },
          });
          // The answer belongs to this review. Any click or key after it
          // invalidates the approval before dispatch in the isolated page.
          hands = guard.hands();
          return accepted === true && !signal.aborted;
        },
      });
    if (token === epoch && !signal.aborted) finish(tr("Done"));
  } catch (error) {
    if (token !== epoch || signal.aborted) return;
    finish(
      tr(browserMessage(error?.code)),
      error?.code === "cancelled" ? "note" : "reply",
    );
  }
}
// Learning is scoped to explicit typed tasks. Stop, a failed task and
// inactivity all discard the current lesson, including its retry request.
let lesson, lessonTimer;
let editorSequence = 0;
function forgetLesson() {
  if (!lesson) return;
  clearTimeout(lessonTimer);
  lesson = undefined;
  request = null;
  ui("lesson", null);
}
function showProgress() {
  ui("lesson", { count: lesson.lines.length });
  clearTimeout(lessonTimer);
  lessonTimer = setTimeout(
    () => {
      if (busy) return;
      forgetLesson();
      end("note", tr("Workflow draft discarded."));
    },
    5 * 60 * 1000,
  );
  lessonTimer.unref?.();
}
async function saveLesson(input, current) {
  current.saving = true;
  try {
    const saved = await workflow(input, {
      directory: app.getPath("userData"),
      tr,
      draft: true,
    });
    if (current !== lesson) return;
    forgetLesson();
    end("done", saved);
  } catch (error) {
    if (current !== lesson) return;
    current.saving = false;
    end(
      "reply",
      error.message === "This workflow already exists."
        ? tr(
            "That name is taken. Change it or press Escape to discard the draft.",
          )
        : error.code
          ? tr(
              "Couldn’t save the workflow. Check that Marvis can write to its data folder.",
            )
          : tr(
              "Check the name and steps. Use {{text}} for typing. Escape discards the draft.",
            ),
    );
  }
}
function manageLearning(input, editor) {
  // An edit in flight during Stop must never become a new task or a
  // submission for another draft, even if the entire prefix was deleted.
  if (editor !== lesson?.editor || lesson?.saving) return true;
  const command = learningCommand(input);
  if (!command && !lesson) return false;
  if (command?.action === "cancel") {
    request = null;
    stop();
    end("note", tr("Workflow draft discarded."));
    return true;
  }
  if (busy || reviewing()) return true;
  if (lesson?.editor) return saveLesson(input, lesson);
  if (!command && !isWorkflow(input)) return false;
  request = null;
  if (windowOnly.active && command?.action === "learn") {
    end("note", tr("Workflow learning is unavailable in One window only."));
    return true;
  }
  if (!lesson && command?.action === "learn") {
    stop();
    lesson = new WorkflowLesson(command.name);
    showProgress();
    const help = tr(
      "Type commands, then “review workflow”. Text and clicks become placeholders. Escape discards the draft.",
    );
    end(
      "reply",
      configured()
        ? help +
            "\n" +
            tr("Other requests can share your screen with {service}.", {
              service: tr(serviceName(provider())),
            })
        : help,
    );
  } else if (lesson && command?.action === "review") {
    const draft = lesson.draft();
    if (!draft) {
      end("reply", tr("Try a command like “scroll down” first."));
      return true;
    }
    const list = lesson.lines.map((line) => "- " + line).join("\n");
    stop();
    lesson = { editor: ++editorSequence };
    end(
      "reply",
      tr("Edit the command above. Enter saves it. Escape discards it.") +
        "\n" +
        list,
    );
    ui("lesson", { draft, editor: lesson.editor });
  } else {
    end(
      "reply",
      lesson
        ? tr("Type “review workflow” or “cancel workflow” first.")
        : tr("Type “learn workflow” followed by a short name."),
    );
  }
  return true;
}
async function computerCommand(task) {
  if (reviewing()) return;
  const intended = candidate;
  stop();
  request = undefined;
  if (task === "check") return ui("open", "access");
  if (task !== "window")
    return end("note", tr("Type “use this window” or “check my computer”."));
  if (!windowOnly.active)
    return end("note", tr("Turn on One window only in Settings → More."));
  if (!intended || !windowSupported) return end("note", tr(lostWindow));
  const token = epoch;
  busy = true;
  watchEscape();
  ui("busy", true);
  try {
    await release();
    await rested();
    if (token !== epoch) return;
    await windowOnly.select(intended);
    if (token === epoch) finish(tr("Using this window only."), "note");
  } catch {
    if (token === epoch) {
      stop();
      end("note", tr(lostWindow));
    }
  }
}
ipcMain.on("command", (event, input, editor) => {
  if (!fromBar(event) || typeof input !== "string") return;
  if (!input.trim()) return;
  if (waylandOnly) return waylandCommand(event, input);
  const handled = manageLearning(input, editor);
  if (handled) return handled;
  const task = desktopCommand(input);
  if (task) return computerCommand(task);
  const command = browserCommand(input);
  if (command) {
    if (windowOnly.active && command.action !== "close") {
      request = undefined;
      return end("note", tr(unsupported));
    }
    return runBrowser(command);
  }
  // Typed while it works, this leaves the work alone.
  const aside = whisper && asksToBeIgnored(input);
  if (aside) {
    const words = ignore(aside);
    return void (busy || end("done", words));
  }
  // “Next”, an answer, or “I want to study Japanese”.
  const lesson = !busy && study?.instant(input);
  if (lesson) {
    if (!lesson.trim()) return end("done", tr("Done"));
    end("reply", tr(lesson));
    return void say(tr(lesson), true);
  }
  // Typed while it works: that goes on too.
  if (goesApart(input) && !spokenStop(input)) setAside();
  rememberRequest(input);
  return run(input, request.number);
});
// Buttons in the bar only name a step. They never carry a request or approve.
let confirmUpdate;
let updateSequence = 0;
ipcMain.on("next", (event, act, updateRequest) => {
  if (event.sender !== bar?.webContents || typeof act !== "string") return;
  if (act === "update" || act === "dismiss") {
    if (updateRequest !== updateSequence) return;
    const answer = confirmUpdate;
    confirmUpdate = null;
    return answer?.(act === "update");
  }
  if (waylandOnly) return;
  if (act === "asks:seen") return write({ ...config, asksLess: true });
  if (act === "daily:on") {
    // The message is on screen, so checks can start. Seeing an old one must
    // not undo a choice made in Settings since.
    if (typeof config.automaticUpdates !== "boolean")
      change("automaticUpdates", true);
    return;
  }
  if (act === "daily:off") return void change("automaticUpdates", false);
  if (act === "update:later") return updates.later();
  if (act === "update:page") return updates.page();
  if (act === "update:restart") return updates.restart();
  if (act === "practice" || act === "practice:last") {
    if (
      event.senderFrame === bar.webContents.mainFrame &&
      bar.isFocused() &&
      !busy &&
      !voice &&
      !reviewing()
    )
      setup.focusCoach(act === "practice:last");
    return;
  }
  if (act.startsWith("setup:")) return setup.open(act.slice(6));
  if (act === "heard") return void (ringing = undefined);
  if (act === "listen") return ui("listen");
  if (act === "retry" || act === "carry") return goOn(act);
});
function goOn(act) {
  // A stale retry for a local lesson must not reopen the microphone.
  if (lesson || request === null) return;
  // A live conversation has no words to repeat.
  if (!request) return ui("listen");
  const { text, number } = request;
  if (request.inspect) {
    // Look again is a read-only turn. Never replay a workflow or numbered
    // choice, even if the request was originally routed locally.
    if (
      number !== undefined ||
      isWorkflow(text) ||
      browserCommand(text) ||
      desktopCommand(text) ||
      shortcuts.match(text, config.language)
    )
      return;
    request.readOnly = true;
    return run(
      "Check the visible result of this request. Describe what you can verify without taking any action: " +
        text,
    );
  }
  const local =
    number !== undefined ||
    shortcuts.match(text, config.language) ||
    isWorkflow(text);
  return run(
    act === "retry" || local
      ? text
      : "Carry on with this request. Part of it may already be done, so look at the screen first: " +
          text,
    number,
  );
}
async function run(input, command) {
  if (desktopCommand(input))
    return end("note", tr("Type computer commands in the bar."));
  if (windowOnly.active && !windowOnly.pin) {
    request = undefined;
    return end("note", tr(lostWindow));
  }
  if (browserCommand(input))
    return end("note", tr("Type browser commands in the bar."));
  acted = false;
  // Its voice is ready before the answer is.
  if (command === undefined && config.voice !== false && languageOf(input) !== "en") world?.warm();
  if (command === undefined) numbers.clear();
  const simple =
    command === undefined &&
    provider() === "claude" &&
    configured() &&
    !windowOnly.active &&
    !lesson &&
    direct.simple(input).yes;
  const step = simple
    ? undefined
    : command === undefined
      ? shortcuts.match(input, config.language)
      : { action: "numbers", command };
  const target = !step && pointTarget(input, config.language);
  const saved = isWorkflow(input);
  // File operations stay local on GNOME. Replay still requests sharing.
  const localWorkflow = driver.gnome && saved && managesWorkflows(input);
  if (!saved && !step && !configured() && !target) {
    ui("draft", input);
    setup.open("ai");
    return;
  }
  if (live) live.interrupt();
  else cancel();
  ringing = undefined;
  const kept = command === undefined && !request?.readOnly && remembers(input);
  if (kept) {
    noted(input, kept);
    rememberDone(kept, true);
    return finish(kept, kept.length <= 48 ? "done" : "reply");
  }
  watchEscape();
  clearTimeout(idleTimer);
  const token = epoch;
  busy = true;
  ui("busy", true);
  warmVoice();
  try {
    // Only grant a release window to Enter already held at submission.
    // A button submit or a later keypress must use the normal input guard.
    driver.beginInput?.();
    const enterHeld = driver.enterHeld?.();
    const keys = enterHeld ? driver.heldKeys?.() : [];
    let window, forced;
    const focusVersion = barFocusVersion;
    // Wayland has no local control map. Don't open GNOME's screen-sharing
    // dialog just to report that a number command has no matching control.
    if (!localWorkflow && (command === undefined || !compositor))
      ({ window, forced } = (await release()) ?? {});
    if (token !== epoch) return;
    // Keys must reach the window people came from, however they sent this.
    if (
      enterHeld ||
      (window && (forced || ["press", "type"].includes(step?.action)))
    ) {
      await waitKeys(driver.waitForEnterRelease, {
        signal: guard.signal,
        window,
        releasing: forced && window ? focusVersion : undefined,
        keys,
      });
      if (token !== epoch) return;
    }

    await followScreen({ pointer: !!step && atPointer([step]) });
    if (token !== epoch) return;
    if (windowOnly.active) {
      await rested();
      if (token !== epoch) return;
      await windowOnly.verify();
      if (token !== epoch) return;
    }
    if (saved) {
      await delay(35);
      if (token !== epoch) return;
      const { signal } = guard;
      let kind = "done";
      const result = await runWorkflow(input, false, () => (kind = "reply"));
      if (token !== epoch || signal.aborted) return;
      // Taking over pauses a workflow like any other request.
      if (result.startsWith("Paused · ")) stop(result);
      else finish(tr(result), kind);
    } else if (step) {
      if (!["label", "open", "record"].includes(step.action)) await delay(35);
      if (token !== epoch) return;
      const result =
        step.action === "numbers"
          ? await navigate(step.command)
          : await act([step], true);
      if (token === epoch) {
        shortcuts.completed(step);
        const done = tr("Done");
        // Advice about the numbers isn't a success. It goes in the bar.
        const note = step.action === "numbers" && result && result !== done;
        finish(
          result || (step.action === "scroll" ? tr("Scroll sent") : done),
          note ? "note" : "done",
        );
      }
    } else {
      if (target) {
        arm();
        status(tr("Looking at your screen"));
      }
      if (await guard.point(input, config.language)) {
        if (token === epoch) finish(tr("Marked"));
        return;
      }
      if (token !== epoch) return;
      if (!configured()) {
        finish(tr("Couldn’t find that on your screen."), "reply");
        return;
      }
      const client = connect();
      const request = client.ask(input);
      // Realtime starts its own epoch synchronously inside ask().
      const requestEpoch = epoch;
      await request.catch((e) => {
        if (requestEpoch === epoch) client.fail(e.message);
      });
    }
  } catch (e) {
    if (token === epoch) stop(e.message);
  }
}
function windowFor(file, options) {
  const type = mac ? "panel" : driver.windowTypes?.[file];
  const win = new BrowserWindow({
    frame: false,
    transparent: true,
    resizable: false,
    hasShadow: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    ...(type && { type }),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false,
    },
    ...options,
  });
  ownShape(win);
  onTop(win);
  everywhere(win);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, file + ".html"));
  return win;
}
function cleanup() {
  clearThinkingBar();
  visibility?.cancelFocus?.();
  browser.close();
  numbers.clear();
  guard.reset();
  epoch++;
  disarm();
  stopActiveWatch?.();
  stopActiveWatch = null;
  clearTimeout(idleTimer);
  clearTimeout(escapeTimer);
  clearTimeout(clearMarks);
  updates.close();
  glass.close();
  games?.close();
  boards?.clear();
  chatModel?.close();
  driver.close?.();
  closeLabelWorker();
  live?.close();
  live = null;
  auth?.close();
  auth = null;
  whisper?.close();
  speaker?.close();
  world?.close();
  onDevice?.close();
  setup?.close();
}
if (
  !app.requestSingleInstanceLock({ waylandOnly }) ||
  process.argv.includes("--stop") ||
  process.argv.includes("--quit")
)
  app.quit();
else
  app.whenReady().then(() => {
    startedAtLogin = login.launchedAtLogin();
    if (!waylandOnly) login.repair();
    locale = language(app.getPreferredSystemLanguages()[0] || app.getLocale());
    configPath = path.join(app.getPath("userData"), "preferences.json");
    brain = new Brain(path.join(app.getPath("userData"), "brain"), {
      on: () => config.memory !== false,
    });
    habits = new Habits(path.join(app.getPath("userData"), "brain", "work.gz"), { on: () => brain.on() });
    library = new Library(path.join(app.getPath("userData"), "brain", "skills"), {
      github: new GitHub({ request: (url, options) => net.fetch(url, options) }),
      confirm: (question) => direct.confirm(question),
      tells: (words) => busy && status(tr(words)),
      changed: () => refreshSettings(),
      pick: (folder) => pickSkill(folder),
      // One list of skills at a time, and not for long.
      show: async (spec) => {
        if (!boards) return;
        if (shelf) boards.close(shelf.id);
        const { board } = await boards.open(spec);
        if (!(shelf = board)) return;
        setTimeout(() => boards.close(board.id), 5 * 60000).unref?.();
      },
      hide: () => {
        if (shelf) boards.close(shelf.id);
        shelf = undefined;
      },
    });
    setTimeout(() => library.start(), 3000);
    projects = new Projects(path.join(app.getPath("userData"), "brain", "projects.json"), { on: () => brain.on() });
    copies = direct.copies = new Copies({
      folder: () => path.join(config.chatFolder || app.getPath("userData"), "copies"),
      on: () => config.copies !== false,
    });
    versions = new Versions(path.join(app.getPath("userData"), "brain", "versions"), { copies, on: () => brain.on() });
    prices = new Prices(path.join(app.getPath("userData"), "brain", "prices.json"), { pdf: makePdf, home: () => path.join(app.getPath("documents"), "Marvis"), on: () => brain.on() });
    hours = new Hours(path.join(app.getPath("userData"), "brain", "hours.json"), { idle: () => powerMonitor.getSystemIdleTime(), names: () => projects.names(), on: () => brain.on() });
    clips = new Clips({ hands, on: () => config.clips !== false });
    undo = direct.undo = new Undo({ hands, copies });
    fast = new Fast({
      make: () => new ClaudeCode(),
      on: () => provider() === "claude" && config.fastTalk !== false && config.localMode !== true,
      extra: () => [languageInstructions(config.language), config.preferences && "What they want of you: " + config.preferences].filter(Boolean).map((one) => "\n\n" + one).join(""),
    });
    plans = new Plans(path.join(app.getPath("userData"), "brain", "plans.json"), {
      hands,
      windows: () => hands.ask("windows"),
      active: () => idleFor() < 60,
      window: async (label) => {
        const { windows } = await hands.ask("windows");
        const wanted = label ? direct.handle(label) : direct.front?.window;
        return windows.find(({ window }) => window === wanted);
      },
    });
    startGames();
    startPops();
    startStudy();
    startChat();
    plans.changed = () => {
      if (barReady) refreshSettings();
      notes?.refresh();
    };
    plans.waiting.forEach(arrived);
    if (!waylandOnly) setInterval(keepPlans, 1000).unref?.();
    if (driver.gnome) {
      const file = path.join(app.getPath("userData"), "gnome-session");
      driver.portal.token = {
        load: () => {
          try {
            return fs.readFileSync(file, "utf8");
          } catch {
            return null;
          }
        },
        save: (token) => fs.writeFileSync(file, token, { mode: 0o600 }),
        clear: () => fs.rmSync(file, { force: true }),
      };
      // GNOME has its own stop button. Stop listening too, not just sharing.
      driver.portal.ended = (message) => {
        if (busy || voice) stop(message);
      };
    }
    if (fs.existsSync(configPath)) {
      try {
        const saved = JSON.parse(fs.readFileSync(configPath, "utf8"));
        if (saved && typeof saved === "object")
          config = waylandOnly ? { language: saved.language } : askLess(saved);
      } catch {
        console.warn("Could not read preferences. Using defaults.");
      }
    }
    packagedWhisper();
    packagedSpeaker();
    worldSpeaker();
    useConnectorFolder(path.join(app.getPath("userData"), "connector"));
    // Voice works with every model here. Keep the choice of anyone who made one.
    if (whisper) config = { localVoice: true, ...config };
    session.defaultSession.setDisplayMediaRequestHandler((req, callback) => {
      if (waylandOnly || req.frame !== bar.webContents.mainFrame)
        return callback(null);
      sharing.answer(callback);
    });
    if (windows) glass.open();
    overlay = windowFor("overlay", {
      focusable: false,
      ...primary().bounds,
    });
    overlay.setIgnoreMouseEvents(true);
    if (process.platform === "win32") {
      overlay.setContentProtection(true);
      const needed = !driver.leftOut(overlay.getNativeWindowHandle());
      overlay.setContentProtection(false);
      unseen = new Unseen({ win: overlay, needed, showing: () => pointing });
    }
    bar = windowFor("bar", compact);
    if (windows) steady(bar);
    if (windows) trueFocus(bar, () => driver.active());
    toBar = mail(bar.webContents);
    curtain = new Curtain(bar, (state) => ui(state));
    visibility = new Visibility(bar, driver, driver.leaving && barLeaves);
    visibility.aside = (away) => (away ? pops?.hide() : pops?.back());
    if (waylandOnly)
      bar.on("blur", () => {
        previous = undefined;
      });
    bar.on("focus", barFocused);
    if (linux && !waylandOnly)
      bar.on("show", () => {
        position();
        layout.appeared();
      });
    // Dragged to another display, Windows sizes it again.
    if (windows) bar.on("moved", trimBar);
    bar.webContents.on("before-input-event", (_, input) => barTyped(input));
    bar.setBounds(layout.place(primary().workArea, null));
    if (windows) returnToPlace();
    installedApps.refresh();
    driver.steady?.().catch(() => {});
    if (mac)
      systemPreferences.subscribeWorkspaceNotification(
        "NSWorkspaceDidActivateApplicationNotification",
        () => lastApp.look(),
      );
    if (process.platform === "win32")
      stopActiveWatch = watchActiveWindow(bar, () => {
        if (!setup?.coach?.isFocused()) noteWindow();
      });
    if (!waylandOnly) {
      // Before the first connection, while the windows load.
      trustSystem();
      onDevice = new OnDevice({
        programs: packagedPrograms("llama"),
        folder: path.join(app.getPath("userData"), "models"),
        changed: (state) => setup?.send("onDevice", state),
      });
      setup = new Setup({
        permissions: permissionState,
        transcribe: (audio, signal) =>
          transcribe(audio, fetch, signal, languageCode(config.language), tr),
        isScroll: (text) =>
          shortcuts.match(text, config.language)?.action === "scroll",
        stopListening: () => {
          ui("reset");
          bar.hide();
        },
        showBar: show,
        guideBar: (card) =>
          ui(
            "practice",
            card && {
              title: card.title,
              text: card.text,
              button: card.done ? card.next : card.skip,
            },
          ),
        focusBar: (last) => {
          if (bar.isDestroyed() || busy || voice || reviewing()) return;
          bar.show();
          bar.focus();
          ui("focus", last ? "last" : undefined);
        },
        remember,
      });
    }
    // With push to talk the same keys are held to speak, and only touched to
    // open the bar.
    hotkey = new Hotkey(globalShortcut, () => (pushes() && !talkKey.current && !setup?.active ? talk.press(shortcut) : toggle()));
    talkKey = new Hotkey(globalShortcut, () => talk.press(talkKey.current), { free: true });
    muteKey = new Hotkey(globalShortcut, toggleMute, { free: true });
    // GNOME and the Wayland-only mode set their shortcut in the desktop.
    if (!driver.gnome && !waylandOnly)
      hotkey.start(config.shortcut).then((value) => {
        shortcut = value;
        applyTalk();
        if (config.muteShortcut) muteKey.put(config.muteShortcut);
        refreshSettings();
        presence.refresh();
      });
    for (const [name, value] of [
      ["lock-screen", true],
      ["unlock-screen", false],
    ])
      powerMonitor.on(name, () => {
        locked = value;
        if (!value) ringing = undefined;
        mind();
      });
    setInterval(mind, 1000).unref?.();
    presence = new Presence({ state: presenceState, choose, open: show, tr });
    applyPresence();
    if (!waylandOnly) updates.schedule(config.automaticUpdates);
    // macOS activates the app on its first launch. That must not reveal a
    // login start; a later Dock click still opens the bar.
    app.on("activate", (_, visible) => {
      if (setup?.active) return visible ? undefined : setup.returnToWindow();
      if (!startedAtLogin || barReady) open();
    });
    app.on("second-instance", (_, argv, _cwd, data) => {
      // Closing its windows from outside would only put the notes away.
      if (argv.includes("--quit")) app.quit();
      else if (argv.includes("--stop")) {
        stop();
        if (!bar.isDestroyed()) hideBar();
      } else if (argv.includes("--settings") && !waylandOnly)
        choose("settings");
      else if (
        !argv.includes(LOGIN_FLAG) &&
        Boolean(data?.waylandOnly) === waylandOnly
      )
        open();
    });
    const unchanged = watchDisplays(screen, mac);
    function displayChanged(_, display, metrics) {
      if (bar.isDestroyed()) return;
      if (unchanged(display, metrics)) return position();
      if (
        busy ||
        voice ||
        reviewing() ||
        numbers.active ||
        numberedEpoch === epoch ||
        windowOnly.pin
      )
        stop(tr("Display changed. Ask again."));
      if (manyScreens) refreshSettings();
      position();
    }
    screen.on("display-metrics-changed", displayChanged);
    screen.on("display-removed", (event, display) => {
      workScreen.removed(display.id);
      displayChanged(event, display);
    });
    if (manyScreens || waylandOnly) screen.on("display-added", displayChanged);
    // A login launch waits in the tray; the shortcut and tray menu still work.
    bar.once("ready-to-show", () => {
      barReady = true;
      // The notes that were on the screen before.
      setTimeout(() => notes?.start(), 800);
      if (startedAtLogin) return;
      if (!waylandOnly && !config.onboarded)
        return setup.open(config.setupStep || "welcome");
      if (process.argv.includes("--settings") && !waylandOnly)
        return choose("settings");
      visibility.showOnReady(show, voice);
    });
    bar.on("closed", () => {
      cleanup();
      app.quit();
    });
  });
// Before the windows are asked to close, as closing a note puts it away.
app.on("before-quit", () => {
  study?.save(true);
  pops?.end();
  jobs.close();
  fast?.close();
});
app.on("will-quit", () => {
  cleanup();
  globalShortcut.unregisterAll();
});
