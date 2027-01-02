const $ = (id) => document.getElementById(id);
const input = $("prompt");
const panel = $("bar");
const closeReply = $("close-reply");
let practice = "";
const lastBarButton = () => ["go", "mute", "gear"].map($).find((one) => !one.hidden);
const wave = new Wave($("wave"));
closeReply.append(draw("close"));
$("go").append(draw("mic"));
$("stop").append(draw("stop"));
$("mute").append(draw("muted"));

let prefs,
  lesson,
  // What the bar is doing. Only the main process changes it, except for a
  // voice session that is starting here.
  mode = "idle",
  said = "",
  hint = "",
  over = false,
  voice = false,
  audioReady = false,
  busy = false,
  stream,
  context,
  audioTimer,
  doneTimer,
  recordTimer,
  recorder,
  display,
  opening,
  displayVersion = 0,
  version = 0;
const video = document.createElement("video");
video.muted = true;

// The window is transparent, so it must never be larger than what is drawn.
// Grow it before the bar grows and shrink it after, or the edges are cut off.
let size = { width: 264, height: 42 },
  shrink;
const measure = document.createElement("canvas").getContext("2d");
function wantedWidth() {
  if (!$("sheet").hidden || !$("settings").hidden) return 360;
  // Pointing at the bar shows Settings in the field's room. Growing from the
  // center would move the microphone out from under the pointer.
  if (mode === "idle" && (!hint || input.value)) return input.value ? 320 : 264;
  // Its button and the gap beside it.
  const mute = mode === "idle" || $("mute").hidden ? 0 : 39;
  if (mode === "listening" && !said) return 190 + mute;
  const style = getComputedStyle(input);
  measure.font = style.font || style.fontSize + " sans-serif";
  const extra = { listening: 184, paused: 92 + $("carry").offsetWidth };
  return Math.min(
    400,
    Math.max(
      220,
      Math.ceil(measure.measureText(said || hint).width) + (extra[mode] || 122) + mute,
    ),
  );
}
function resize(width, height) {
  if (width === size.width && height === size.height) return;
  size = { width, height };
  marvis.send("resize", width, height);
}
function fit() {
  setRoom();
  // An even width keeps the center, and so every edge, on a whole pixel.
  const width = 2 * Math.ceil(wantedWidth() / 2);
  // What is inside has its final width at once, so no line wraps on the way.
  panel.style.setProperty("--wide", width + "px");
  panel.style.width = width + "px";
  const row = $("command").offsetHeight;
  const card = $("sheet").offsetHeight + $("settings").offsetHeight;
  // Between them you see what is behind.
  const height = row + card + (row && card ? 8 : 0);
  if (!height) return;
  panel.style.height = height + "px";
  resize(Math.max(width, size.width), Math.max(height, size.height));
  clearTimeout(shrink);
  shrink = setTimeout(() => resize(width, height), 480);
}
// The bar itself is on its way to its size. Its parts already have theirs.
const grows = new ResizeObserver(fit);
for (const part of ["command", "sheet", "settings"]) grows.observe($(part));

const calm = matchMedia("(prefers-reduced-motion: reduce)");
// Results grow out of a blur, as in Search on the Mac. Pages slide.
function comeIn(part, slide) {
  if (calm.matches) return;
  part.animate(
    slide
      ? [{ opacity: 0, transform: slide }, { opacity: 1, transform: "none" }]
      : [{ opacity: 0, filter: "blur(8px)" }, { opacity: 1, filter: "none" }],
    { duration: slide ? 280 : 200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  );
}
// What closes stays for a moment as a picture of itself, while the bar closes
// around it.
function fadeAway(part) {
  if (part.hidden || !part.firstChild || calm.matches) return;
  const { offsetTop, offsetWidth, offsetHeight, scrollTop } = part;
  const ghost = document.createElement("section");
  ghost.className = "gone";
  ghost.inert = true;
  ghost.ariaHidden = "true";
  ghost.style.cssText = `top:${offsetTop}px;width:${offsetWidth}px;height:${offsetHeight}px;padding:${getComputedStyle(part).padding}`;
  ghost.append(...part.childNodes);
  part.parentNode.append(ghost);
  ghost.scrollTop = scrollTop;
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 180,
    easing: "ease-out",
    fill: "forwards",
  }).onfinish = () => ghost.remove();
}
// Moving to a shorter display can leave the panel itself unchanged. Fit
// open pages on a screen change and read the work area when opening one.
function setRoom() {
  const room = Math.max(160, (screen.availHeight || 800) - 24);
  panel.style.setProperty("--room", room + "px");
}
setRoom();
screen.addEventListener?.("change", fit);

function announce(text) {
  if ($("live").textContent !== text) $("live").textContent = text;
}
function refresh() {
  const typed = !!input.value.trim();
  const idle = mode === "idle";
  const running =
    voice || busy || ["listening", "working", "waiting"].includes(mode);
  const recording = mode === "recording";
  const muted = mayMute() && !!prefs.micMuted;
  // With push to talk a key opens the microphone, and not this button.
  const keyed = mayMute() && !!prefs.pushToTalk;
  panel.classList.toggle(
    "wide",
    idle && (over || typed || !$("settings").hidden),
  );
  panel.classList.toggle("listening", mode === "listening");
  panel.classList.toggle("heard", mode === "listening" && !!said);
  panel.classList.toggle("talks", talks());
  input.hidden = !idle;
  const hasReply = !$("sheet").hidden && $("sheet").dataset.kind === "reply";
  input.placeholder = lesson
    ? lesson.editor
      ? tr("Edit workflow…")
      : tr("Learning · {count}/8", { count: lesson.count })
    : hasReply
      ? tr("Ask a follow-up…")
      : hint ||
        (muted
          ? tr("Microphone muted")
          : ignored
          ? tr("Ignoring what you say")
          : prefs?.oneWindow
            ? tr("One window only")
            : keyed
            ? tr("Hold {keys} to talk", { keys: prefs.talkKeys.join(" ") })
            : tr("Ask Marvis…"));
  closeReply.hidden = !!lesson || !hasReply || !idle || running;
  closeReply.title = tr("Close");
  closeReply.setAttribute("aria-label", closeReply.title);
  $("words").hidden = idle || (mode === "listening" && !said);
  $("words").textContent = said;
  $("rec").hidden = !recording;
  $("wave").hidden = mode !== "listening" && !talks();
  $("gear").hidden = !idle || !!prefs?.wayland;
  const open = !$("settings").hidden;
  $("gear").replaceChildren(draw(open ? "close" : "gear"));
  $("gear").title = tr(open ? "Close" : "Settings");
  $("gear").setAttribute("aria-label", $("gear").title);
  $("carry").hidden = mode !== "paused";
  $("mark").hidden = !["working", "done"].includes(mode);
  $("mark").className = "st " + (mode === "done" ? "ok" : "go");
  $("stop").hidden = !(running || recording || lesson);
  // Typing works without a microphone. The button then sends what's written.
  const voiceOff =
    !!lesson || prefs?.oneWindow || prefs?.wayland || prefs?.voice === false;
  $("go").hidden =
    running || recording || ["paused", "done"].includes(mode)
      ? true
      : (voiceOff || muted || keyed) && !typed;
  $("go").classList.toggle("mic", !typed);
  $("go").classList.toggle("stop", typed);
  $("go").replaceChildren(draw(typed ? "send" : "mic"));
  $("go").title = tr(typed ? "Send" : "Start listening");
  $("go").setAttribute("aria-label", $("go").title);
  // Muted, it stays in sight. Otherwise it's there while the microphone is on,
  // and in a waiting bar only for a pointer, as Settings is.
  $("mute").hidden = !mayMute() || !(idle || muted || mode === "listening" || (voice && mode === "working"));
  $("mute").classList.toggle("on", muted);
  $("mute").classList.toggle("live", !idle);
  $("mute").title = tr(muted ? "Unmute microphone" : "Mute microphone");
  $("mute").setAttribute("aria-label", $("mute").title);
  $("mute").setAttribute("aria-pressed", String(muted));
  if (mode === "listening" || talks()) wave.start();
  else wave.stop();
  fit();
}
const mayMute = () => !!prefs?.onboarded && prefs.voice !== false && !prefs.oneWindow && !prefs.wayland && !lesson;
function show(next, text = "") {
  clearTimeout(doneTimer);
  clearInterval(recordTimer);
  mode = next;
  said = text;
  hint = "";
  if (!["idle", "listening"].includes(next)) closeSheet();
  announce(next === "listening" ? tr("Listening") : text);
  refresh();
}
let updateRequest;
function answerUpdate(action = "dismiss") {
  if (updateRequest === undefined) return;
  marvis.send("next", action, updateRequest);
  updateRequest = undefined;
}
function closeSheet() {
  if (!saying?.brief) hush();
  answerUpdate();
  fadeAway($("sheet"));
  $("sheet").hidden = true;
  $("sheet").dataset.kind = "";
  $("sheet").replaceChildren();
}
function openSheet(kind, ...nodes) {
  // A replacement can arrive without first closing the old sheet.
  answerUpdate();
  if (!$("settings").hidden) closeSettings();
  fadeAway($("sheet"));
  // A notification has its own shape, an answer the one of a page.
  $("card").dataset.pane = kind === "notice" ? "card" : "sheet";
  $("sheet").replaceChildren(...nodes.filter(Boolean));
  $("sheet").dataset.kind = kind;
  $("sheet").hidden = false;
  $("sheet").scrollTop = 0;
  comeIn($("sheet"));
  refresh();
}

// Replies are data. Only bold, lists and web addresses get any formatting.
function inline(text) {
  return text
    .split(/(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https:\/\/[^\s<>"”)]+\)|https:\/\/[^\s<>"”)\]]+[^\s<>"”)\].,;:!?])/)
    .filter(Boolean)
    .map((part) => {
      // “[The name](address)”. The address shows under the mouse.
      const [, name, address = part] = /^\[(.+)\]\((https:.+)\)$/.exec(part) || [];
      return part.startsWith("**") && part.endsWith("**") && part.length > 4
        ? h("b", null, part.slice(2, -2))
        : address.startsWith("https://")
          ? h(
              "a",
              {
                role: "link",
                tabindex: "0",
                title: address,
                onclick: () => marvis.invoke("openLink", address).catch(fail),
                onkeydown: (e) => e.key === "Enter" && e.currentTarget.click(),
              },
              name || part,
            )
          : part;
    });
}
function reply(text) {
  const node = h(".reply", { tabindex: "0", dir: "auto", lang: input.lang });
  let list;
  for (const line of text.split("\n")) {
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.+)/.exec(line);
    if (item) {
      const kind = item[1] ? "ul" : "ol";
      if (list?.localName !== kind) node.append((list = h(kind)));
      list.append(h("li", null, ...inline(item[2])));
      continue;
    }
    list = null;
    const plain = line.trim().replace(/^#{1,6}\s+/, "");
    if (plain) node.append(h("p", null, ...inline(plain)));
  }
  return node;
}
// Keep the scroll container and unchanged paragraphs while the answer grows.
// Replacing the sheet on each update drops keyboard focus and text selection.
function showReply(text) {
  const next = reply(text);
  const current = document.querySelector("#sheet .reply");
  if (!current) return openSheet("reply", next);
  const top = current.scrollTop;
  const focused = current.contains(document.activeElement);
  current.lang = next.lang;
  let index = 0;
  for (const child of [...next.children]) {
    const old = current.children[index++];
    if (!old) current.append(child);
    else if (!old.isEqualNode(child)) old.replaceWith(child);
  }
  while (current.children.length > index) current.lastChild.remove();
  if (focused && !current.contains(document.activeElement))
    current.focus({ preventScroll: true });
  current.scrollTop = top;
  refresh();
}
// A problem or a decision. The main process sends the words and names the
// action behind each button. Nothing here can approve anything.
function notice({
  title,
  text,
  left,
  right,
  progress,
  updateRequest: request,
}) {
  mode = "idle";
  said = "";
  const button = (kind, b) =>
    btn(kind, b.label, () => {
      if (request !== undefined) {
        if (request !== updateRequest) return;
        answerUpdate(b.act);
      }
      closeSheet();
      refresh();
      if (request !== undefined) return;
      if (b.act === "settings") openSettings(b.page);
      else if (b.act === "mic") marvis.invoke("permissions", "mic").catch(fail);
      else marvis.send("next", b.act);
    });
  const buttons = [left && button("sec", left), right && button("pri", right)];
  openSheet(
    "notice",
    h(
      ".note",
      null,
      h("img", { src: "../assets/icon.svg", alt: "" }),
      h("b.sh", null, title),
      h("p.sp2", { dir: "auto" }, text),
      progress !== undefined &&
        h(".prog", null, h("i", { style: `width:${progress}%` })),
    ),
    (left || right) && two(...buttons.filter(Boolean)),
  );
  updateRequest = request;
  announce(title + ". " + text);
}
// Something to say when the bar has nothing else to show. It never covers a
// reply, a problem or Settings, and never interrupts listening.
let offered,
  closing,
  settled = false;
function offer(data = offered) {
  offered = data;
  if (!data || !settled) return;
  if (lesson || voice || busy || starting !== undefined || mode !== "idle")
    return;
  if (!$("settings").hidden || !$("sheet").hidden || input.value.trim()) return;
  offered = undefined;
  notice(data);
  $("sheet").dataset.kind = "offer";
  closing = data.close;
  if (data.seen) marvis.send("next", data.seen);
}
function fail(e) {
  notice({
    title: tr("That didn’t work"),
    text: tr(reason(e)),
    right: { label: tr("OK"), act: "dismiss" },
  });
}
// Answers are also said out loud, with a voice of this computer. Meanwhile the
// main process only listens for somebody who talks over it, or an answer could
// call Marvis or ask for something.
// What Marvis says: in its own voice, which arrives as sound, or in one of the
// voices of this computer.
let saying, ear, earTimer, meter;
// They talk to somebody else, and Marvis takes no notice of it.
let ignored = false;
// What Marvis plays right now, so that its voice in the microphone isn't taken
// for somebody else's. A voice of Windows doesn't tell.
const heardNow = new Float32Array(1024);
function played() {
  if (!saying) return 0;
  if (!saying.own) return;
  if (!saying.volume) return 0;
  meter.getFloatTimeDomainData(heardNow);
  return { sound: heardNow, rate: ear.sampleRate };
}
// Somebody may be talking. It goes on, but quietly, until that is sure.
function soften(on) {
  saying?.volume?.gain.setTargetAtTime(on ? 0.2 : 1, ear.currentTime, 0.04);
}
function hush() {
  if (!saying) return;
  const { id, timer, sources, volume, done } = saying;
  saying = undefined;
  clearTimeout(timer);
  window.speechSynthesis?.cancel();
  if (sources.size) {
    // Fades, because a voice that is cut off clicks.
    volume.gain.setTargetAtTime(0, ear.currentTime, 0.015);
    for (const source of sources) source.stop(ear.currentTime + 0.08);
  }
  clearTimeout(earTimer);
  earTimer = setTimeout(() => ear?.suspend(), 5000);
  marvis.send("saying", false, id, !done || sources.size > 0);
  refresh();
}
function speak({ id, words, own, brief, teacher, language }) {
  // “On it” is said to the end, and the answer goes on from there.
  const before = saying?.brief ? saying : undefined;
  if (before) clearTimeout(before.timer);
  else hush();
  const mine = (saying = {
    id,
    brief,
    teacher,
    own,
    sources: before?.sources ?? new Set(),
    volume: before?.volume,
    at: before?.at ?? 0,
    // A voice that never reports its end must not leave Marvis deaf.
    timer: setTimeout(() => saying === mine && hush(), 12000 + words.length * 150),
  });
  marvis.send("saying", true, id);
  if (own) return;
  if (!window.speechSynthesis) return hush();
  const speech = new SpeechSynthesisUtterance(words);
  if (language) {
    speech.lang = language;
    const voice = window.speechSynthesis.getVoices().find((one) => one.lang.replace("_", "-").startsWith(language.slice(0, 2)));
    if (voice) speech.voice = voice;
  } else if (prefs?.language && prefs.language !== "auto") speech.lang = prefs.language;
  speech.rate = 1.1;
  speech.onend = speech.onerror = () => saying === mine && hush();
  window.speechSynthesis.speak(speech);
}
// The next piece of Marvis's own voice, right after the one before it.
function hearSound({ id, sound, rate: fast = 24000 }) {
  const mine = saying;
  if (mine?.id !== id) return;
  if (!sound) {
    mine.done = true;
    if (!mine.sources.size) hush();
    return;
  }
  clearTimeout(earTimer);
  ear ??= new AudioContext({ sampleRate: 24000 });
  if (ear.state !== "running") ear.resume();
  if (!mine.volume) {
    mine.volume = ear.createGain();
    mine.volume.connect(ear.destination);
    mine.volume.connect((meter = ear.createAnalyser()));
    meter.fftSize = 1024;
  }
  const buffer = ear.createBuffer(1, sound.length, fast);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < sound.length; i++) samples[i] = sound[i] / 32768;
  const source = ear.createBufferSource();
  source.buffer = buffer;
  source.connect(mine.volume);
  // A little ahead at first, and again after a gap, so the rest runs smoothly.
  const from = Math.max(mine.at, ear.currentTime + (mine.at > ear.currentTime ? 0 : 0.12));
  source.start(from);
  mine.at = from + buffer.duration;
  mine.sources.add(source);
  source.onended = () => {
    mine.sources.delete(source);
    if (saying?.sources === mine.sources && saying.done && !mine.sources.size)
      hush();
  };
  if (!mine.heard) {
    mine.heard = true;
    refresh();
  }
  // The wave follows the voice that is heard now, not the piece that came now.
  setTimeout(
    () =>
      saying === mine &&
      ["idle", "listening"].includes(mode) &&
      wave.set(loudness(sound)),
    (from - ear.currentTime) * 1000,
  );
}
// Two soft notes before it says something by itself.
let rings = false;
function chime(ring) {
  rings = ring;
  clearTimeout(earTimer);
  ear ??= new AudioContext({ sampleRate: 24000 });
  if (ear.state !== "running") ear.resume();
  for (const [note, after] of [
    [587.33, 0],
    [880, 0.17],
  ]) {
    const from = ear.currentTime + 0.06 + after;
    const tone = ear.createOscillator();
    const volume = ear.createGain();
    tone.frequency.value = note;
    volume.gain.setValueAtTime(0, from);
    volume.gain.linearRampToValueAtTime(ring ? 0.22 : 0.13, from + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.0005, from + 0.9);
    tone.connect(volume).connect(ear.destination);
    tone.start(from);
    tone.stop(from + 0.95);
  }
  earTimer = setTimeout(() => !saying && ear?.suspend(), 5000);
}
// The teacher in study mode is seen himself when he talks.
const talks = () => !!saying?.heard && !saying.teacher && mode === "idle";
function finish({ kind, text, notice: problem }) {
  if (kind === "missed") {
    used = usedBefore;
    readUntil = performance.now() + (text ? 5500 : 1500);
  }
  clearTimeout(startErrorTimer);
  if (kind === "notice") return notice(problem);
  if (kind === "paused") return show("paused", text);
  if (kind === "missed" && !text) return show(voice ? "listening" : "idle");
  if (kind === "missed" || kind === "note") {
    show("idle");
    hint = text;
    announce(text);
    doneTimer = setTimeout(() => {
      show(voice ? "listening" : "idle");
    }, 5000);
    return refresh();
  }
  if (kind === "reply") {
    show(voice ? "listening" : "idle");
    showReply(text);
    return announce(text);
  }
  show("done", text);
  doneTimer = setTimeout(() => {
    if (mode === "done") show(voice ? "listening" : "idle");
  }, 2000);
}

panel.onmouseenter = () => {
  over = true;
  refresh();
};
panel.onmouseleave = () => {
  over = false;
  refresh();
};
input.oninput = () => {
  refresh();
  if (!lesson && !prefs?.wayland && input.value.length % 8 === 1) marvis.send("warm");
  if (input.value.trim()) readyScreen();
  else notNeeded();
};
$("gear").onfocus = () => {
  over = true;
  refresh();
};
$("gear").onblur = () => {
  over = panel.matches(":hover");
  refresh();
};
let early, unneeded;
function readyScreen() {
  if (lesson || prefs?.wayland || prefs?.oneWindow || display || opening) return;
  if (prefs?.direct) return;
  early = capture();
  early.catch(() => {});
  clearTimeout(unneeded);
  unneeded = setTimeout(notNeeded, 60000);
}
function notNeeded() {
  if (!busy && !voice) releaseDisplay();
}
function releaseDisplay() {
  displayVersion++;
  lastSample = null;
  pendingFrame?.finish();
  if (recorder?.state === "recording") recorder.stop();
  const current = display;
  display = null;
  opening = null;
  video.srcObject = null;
  frameCanvas.width = 0;
  current?.getTracks().forEach((t) => t.stop());
}
function reset() {
  version++;
  releaseDisplay();
  closeMicrophone();
  voice = audioReady = busy = waiting = false;
  if (doze?.given) endDoze();
  setTimeout(startDoze, 300);
  if (!["idle", "done", "paused"].includes(mode)) show("idle");
  refresh();
}
// While the bar waits, the sound goes to the main process, which looks for
// “Marvis” on this computer. The request then goes on with this microphone,
// so nothing said right after it is lost.
const microphone = { channelCount: 1, echoCancellation: true, noiseSuppression: true };
// The one they chose, and while that isn't connected the one the system uses.
async function openMicrophone() {
  const open = (more) => navigator.mediaDevices.getUserMedia({ audio: { ...microphone, ...more } });
  if (!prefs?.microphone) return open();
  const devices = await navigator.mediaDevices.enumerateDevices();
  const found = findMicrophone(microphoneList(devices).list, prefs.microphone);
  if (!found) return open();
  return open({ deviceId: { exact: found.id } }).catch(() => open());
}
// Its sound, as loud as they set it.
const strength = () => (prefs?.micLevel ?? 100) / 100;
function amplified(context, mic) {
  const gain = context.createGain();
  gain.gain.value = strength();
  context.createMediaStreamSource(mic).connect(gain);
  return gain;
}
async function tellMicrophones() {
  const devices = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []);
  if (devices) marvis.send("microphones", microphoneList(devices));
}
let dozes = false,
  doze;
function endDoze(keep) {
  const old = doze;
  doze = null;
  old?.context?.close().catch(() => {});
  if (!keep) old?.stream?.getTracks().forEach((t) => t.stop());
}
// Closed until they turn it on again, or hold the key.
let held = false;
const shut = () => !!prefs?.micMuted || (!!prefs?.pushToTalk && !held);
async function startDoze() {
  if (!(dozes || held) || doze || voice || starting !== undefined || shut()) return;
  const mine = (doze = { at: performance.now() });
  try {
    const mic = await openMicrophone();
    if (doze !== mine) return mic.getTracks().forEach((t) => t.stop());
    mine.stream = mic;
    // It only listens, so it leaves the speakers alone.
    mine.context = new AudioContext({
      sampleRate: 16000,
      sinkId: { type: "none" },
    });
    await mine.context.audioWorklet.addModule("audio.js");
    if (doze !== mine) return;
    const node = new AudioWorkletNode(mine.context, "pcm");
    node.port.onmessage = ({ data }) => {
      if (doze !== mine) return;
      mine.at = performance.now();
      marvis.send("wake", data, played());
    };
    mine.gain = amplified(mine.context, mic);
    mine.gain.connect(node).connect(mine.context.destination);
    await mine.context.resume();
  } catch {
    // No microphone right now. The check below tries again.
    if (doze === mine) endDoze();
  }
}
// Sleep and an unplugged headset can end the sound without a word.
setInterval(() => {
  if (doze && !doze.given && performance.now() - doze.at > 6000) endDoze();
  startDoze();
}, 4000);
let plugged;
navigator.mediaDevices?.addEventListener?.("devicechange", () => {
  clearTimeout(plugged);
  plugged = setTimeout(() => {
    tellMicrophones();
    if (doze && !doze.given) endDoze();
    startDoze();
  }, 1000);
});
function borrowDoze() {
  if (doze?.stream?.getAudioTracks()[0]?.readyState !== "live") return;
  doze.given = true;
  return doze.stream;
}
async function startVoice(automatic, trialId) {
  hush();
  const v = version;
  const session = await marvis.invoke("voice", automatic, trialId);
  if (v !== version || !session) return;
  voice = true;
  rate = session.rate || 24000;
  show("listening");
  await hear(borrowDoze());
  if (v === version && session.capture) {
    try {
      await capture();
    } catch (error) {
      // Cancelling one screen request leaves the microphone running.
      if (error !== screenCancelled) throw error;
    }
  }
}
// The sound of a voice session: when it starts, with another microphone, and
// again after it was muted. Only the last one counts.
let rate = 24000,
  gain,
  turn = 0;
function closeMicrophone() {
  turn++;
  clearTimeout(audioTimer);
  context?.close().catch(() => {});
  context = gain = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
// Muted, the microphone is closed for real. What Marvis is doing goes on.
function deafen() {
  if (doze) endDoze();
  closeMicrophone();
  audioReady = false;
}
async function hear(mic) {
  const v = version;
  if (!mic) closeMicrophone();
  const mine = ++turn;
  const gone = () => v !== version || mine !== turn;
  mic ??= await openMicrophone();
  if (gone()) {
    mic.getTracks().forEach((t) => t.stop());
    return;
  }
  stream = mic;
  function audioFailed() {
    if (gone()) return;
    marvis.send("stop", "microphone");
    // Drop queued audio and release capture before the main process replies.
    reset();
  }
  const track = mic.getAudioTracks()[0];
  if (!track || track.readyState === "ended") return audioFailed();
  // Unplugged, the one the system uses goes on for it.
  track.onended = () => gone() || hear().catch(audioFailed);
  // Even complete silence produces a block every 20 ms. Start the deadline
  // after permission is granted, and avoid scheduling a timer per block.
  let lastBlock = performance.now();
  function checkAudio() {
    if (gone()) return;
    const remaining = 5000 - (performance.now() - lastBlock);
    if (remaining <= 0) return audioFailed();
    audioTimer = setTimeout(checkAudio, remaining);
  }
  checkAudio();
  const own = (context = new AudioContext({ sampleRate: rate }));
  await own.audioWorklet.addModule("audio.js").catch((error) => {
    // Closed while it was loading.
    if (!gone()) throw error;
  });
  if (gone()) return;
  const processor = new AudioWorkletNode(own, "pcm");
  processor.onprocessorerror = audioFailed;
  processor.port.onmessage = ({ data }) => {
    if (!voice || gone()) return;
    if (data?.byteLength !== rate / 25) return audioFailed();
    lastBlock = performance.now();
    if (doze) endDoze(doze.given);
    if (!audioReady) {
      audioReady = true;
      refresh();
    }
    // While it speaks the wave follows its own voice.
    if (!saying?.heard) wave.set(loudness(data));
    marvis.send("audio", data, played());
  };
  gain = amplified(own, mic);
  gain.connect(processor).connect(own.destination);
  await own.resume().catch(() => {});
}
// Muted or not, which microphone and how loud, as Settings has it now.
let micWas = {};
function useMicrophone() {
  if (!prefs) return;
  const { microphone: chosen } = prefs;
  const muted = shut();
  for (const node of [doze?.gain, gain]) if (node) node.gain.value = strength();
  const was = micWas;
  micWas = { muted, id: chosen?.id };
  if (muted) return was.muted || deafen();
  const other = was.id !== micWas.id;
  if (voice && (was.muted || (other && stream)))
    return void hear().catch(() => {
      marvis.send("stop", "microphone");
      reset();
    });
  if (other && doze && !doze.given) endDoze();
  startDoze();
}
$("command").onsubmit = async (e) => {
  e.preventDefault();
  if (input.value.trim()) {
    clearTimeout(startErrorTimer);
    hush();
    closeSheet();
    // Keep a rejected edit in place. Only the main process can end review.
    if (lesson?.editor) marvis.send("command", input.value, lesson.editor);
    else {
      marvis.send("command", input.value);
      input.value = "";
    }
    refresh();
  } else if (lesson || prefs?.wayland || prefs?.voice === false) return;
  else if (voice) marvis.send("stop");
  else await beginVoice();
};
// A second press while voice is still connecting would open another
// microphone that Stop never releases.
let starting;
// Stop clears the bar before a startup error shows. Only a new message or
// request may replace that error.
let startErrorTimer;
async function beginVoice(automatic = false, trialId) {
  if (lesson || starting === version || (shut() && trialId === undefined)) return;
  clearTimeout(startErrorTimer);
  if ($("sheet").dataset.kind === "offer") closeSheet();
  const requested = (starting = version);
  try {
    await startVoice(automatic, trialId);
  } catch (e) {
    // Stop can close the AudioContext while addModule is still loading.
    // A cancelled start must never shut down the next recording.
    if (requested !== version) return;
    marvis.send("stop");
    startErrorTimer = setTimeout(() => fail(e), 60);
  } finally {
    if (starting === requested) starting = undefined;
  }
}
// The bar was just opened. Listen, unless there's something to read first or
// the microphone isn't allowed yet. Opening the bar never asks for that.
let opened = false,
  // From opening until the first words. Typing is still possible then.
  waiting = false;
async function listenOnOpen() {
  if (!opened || !settled) return;
  opened = false;
  if (
    lesson ||
    prefs.oneWindow ||
    !prefs.onboarded ||
    !prefs.configured ||
    !prefs.autoListen ||
    shut()
  )
    return;
  if (!["ready", "test"].includes(prefs.permissions.mic)) return;
  if (voice || busy || mode !== "idle" || input.value) return;
  if (!$("settings").hidden || !$("sheet").hidden) return;
  waiting = true;
  await beginVoice(true);
}
// Typing instead of speaking goes into the bar and stops listening.
function typeInstead(e) {
  const paused = mode === "paused";
  if (!waiting && !paused && !(mode === "listening" && !said)) return;
  if (e.metaKey || e.ctrlKey || e.altKey || [...e.key].length !== 1) return;
  if (e.key === " " && e.target.closest?.("button")) return;
  e.preventDefault();
  if (paused) show("idle");
  // After a pause the microphone can still be on.
  if (!paused || voice) {
    reset();
    marvis.send("stop");
  }
  input.value += e.key;
  refresh();
  input.focus();
}
closeReply.onclick = () => {
  if (closeReply.hidden || $("sheet").dataset.kind !== "reply") return;
  hush();
  closeSheet();
  refresh();
  marvis.send("hide");
};
$("stop").onclick = () => marvis.send("stop");
$("mute").onclick = () => {
  const muted = !prefs.micMuted;
  // At once, and not only when it is saved.
  if (muted) deafen();
  set("micMuted", muted).catch(fail);
};
$("carry").onclick = () => marvis.send("next", "carry");
document.onkeydown = (e) => {
  if (e.isComposing) return;
  // Sending clears the prompt and turns Send into the microphone button.
  // A held Enter on either control must not toggle voice.
  if (
    e.key === "Enter" &&
    e.repeat &&
    (e.target === input || e.target === $("go"))
  )
    return e.preventDefault();
  // The practice buttons are in a separate window. Cross over only at
  // the ends of the idle bar, leaving the usual Tab order intact inside it.
  if (
    practice &&
    e.key === "Tab" &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.metaKey &&
    mode === "idle" &&
    !voice &&
    !busy &&
    $("settings").hidden &&
    $("sheet").hidden &&
    e.target === (e.shiftKey ? input : lastBarButton())
  ) {
    e.preventDefault();
    return marvis.send("next", e.shiftKey ? "practice:last" : "practice");
  }
  if (e.key !== "Escape") return typeInstead(e);
  if (!$("settings").hidden) settingsBack();
  else if (lesson) marvis.send("stop");
  else if (!$("sheet").hidden) {
    const { kind } = $("sheet").dataset;
    if (kind === "notice" && updateRequest === undefined)
      marvis.send("next", "dismiss");
    if (kind === "offer" && closing) marvis.send("next", closing);
    closeSheet();
    refresh();
  } else marvis.send("hide");
};
const screenCancelled = Error("Cancelled");
function capture() {
  if (opening) return opening;
  if (display) return Promise.resolve();
  const v = displayVersion;
  opening = (async function open(tries) {
    // Chromium keeps to a frame rate by dropping frames, even the last one
    // before the screen goes still. Then every picture is an old one.
    const s = await navigator.mediaDevices
      .getDisplayMedia({ video: true, audio: false })
      .catch((cause) => {
        // The source can fail even when Windows already allows sharing.
        throw Error(
          prefs?.platform === "win32" && cause?.name === "NotReadableError"
            ? "Marvis couldn’t see the screen. Check screen capture in Windows Settings."
            : "Marvis couldn’t see the screen.",
          { cause },
        );
      });
    if (v !== displayVersion) {
      s.getTracks().forEach((t) => t.stop());
      throw screenCancelled;
    }
    display = s;
    s.getVideoTracks()[0].onended = () => {
      if (s === display) marvis.send("stop");
    };
    video.srcObject = s;
    const shows = await Promise.race([
      video.play().then(() => true),
      new Promise((resolve) => setTimeout(resolve, tries < 2 ? 3000 : 9000, false)),
    ]);
    if (v !== displayVersion) throw screenCancelled;
    if (!shows) {
      if (tries === 2) throw Error("Marvis couldn’t see the screen.");
      // Not releaseDisplay(), which would cancel this request too.
      display = video.srcObject = null;
      s.getTracks().forEach((t) => t.stop());
      return open(tries + 1);
    }
    opening = null;
  })(0).catch((error) => {
    if (v !== displayVersion) throw screenCancelled;
    releaseDisplay();
    throw error;
  });
  return opening;
}
const frameCanvas = document.createElement("canvas");
let lastSample,
  pendingFrame,
  captureEpoch = 0;

// Live samples about once a second. A burst of video frames is a hint
// that the monitor may still be presenting a scroll when the user asks.
function noteSample(track, previous) {
  try {
    if (
      track.getSettings().displaySurface !== "monitor" ||
      track.readyState !== "live" ||
      track.muted
    )
      return;
    const count = video.getVideoPlaybackQuality().totalVideoFrames;
    if (!Number.isSafeInteger(count) || count < 1) return;
    const at = performance.now();
    const elapsed = previous && at - previous.at;
    const moving =
      previous?.track === track &&
      elapsed >= 800 &&
      elapsed <= 1500 &&
      count - previous.count >= 8;
    lastSample = { track, at, count, moving };
  } catch {
    // Missing playback metadata leaves ordinary sampling unchanged.
  }
}

// The first callback can still present the old page. A still desktop
// might never produce another frame, so bound the wait before drawing.
function waitForMonitor(track) {
  const { promise, resolve } = Promise.withResolvers();
  const wait = { track, promise, finish };
  pendingFrame = wait;
  let callback,
    remaining = 2;
  const timer = setTimeout(finish, 120);
  function finish() {
    if (pendingFrame !== wait) return;
    pendingFrame = null;
    clearTimeout(timer);
    try {
      if (callback != null) video.cancelVideoFrameCallback(callback);
    } catch {
      // A track can disappear before the timer fires. Ignore late callbacks.
    }
    resolve();
  }
  function next() {
    if (pendingFrame !== wait) return;
    try {
      callback = video.requestVideoFrameCallback(() =>
        --remaining ? next() : finish(),
      );
    } catch {
      finish();
    }
  }
  next();
  return wait;
}
async function media(kind, arg, fresh = false, windowOnly = false) {
  if (fresh) {
    // Bind every GNOME recording to a new verified source. Leave the voice
    // session and any newer recording alone on failure or cancellation.
    releaseDisplay();
    const current = displayVersion;
    try {
      return await media(kind, arg);
    } finally {
      if (current === displayVersion) releaseDisplay();
    }
  }
  const current = displayVersion,
    epoch = captureEpoch;
  await capture();
  if (current !== displayVersion) throw screenCancelled;
  if (
    windowOnly &&
    display.getVideoTracks()[0]?.getSettings?.().displaySurface !== "window"
  ) {
    releaseDisplay();
    throw Error(
      "Focus the window, open the bar with your shortcut and type “use this window”.",
    );
  }
  const previous = lastSample;
  lastSample = null;
  if (!windowOnly && kind === "frame" && arg === "listening")
    noteSample(display.getVideoTracks()[0], previous);
  if (!windowOnly && kind === "frame" && arg === "request") {
    if (epoch !== captureEpoch) throw screenCancelled;
    let wait = pendingFrame;
    if (
      !wait &&
      previous?.moving &&
      performance.now() - previous.at <= 1500 &&
      previous.track === display.getVideoTracks()[0] &&
      typeof video.requestVideoFrameCallback === "function" &&
      typeof video.cancelVideoFrameCallback === "function"
    )
      wait = waitForMonitor(previous.track);
    if (wait) {
      await wait.promise;
      if (
        current !== displayVersion ||
        epoch !== captureEpoch ||
        display?.getVideoTracks()[0] !== wait.track ||
        wait.track.readyState !== "live" ||
        wait.track.muted
      )
        throw screenCancelled;
    }
  }
  if (kind === "record") {
    const parts = [];
    const blob = await new Promise((resolve, reject) => {
      recorder = new MediaRecorder(display, { mimeType: "video/webm" });
      const current = recorder;
      current.ondataavailable = (e) => parts.push(e.data);
      current.onerror = () => reject(Error("Recording failed"));
      current.onstop = () => resolve(new Blob(parts));
      current.start();
      setTimeout(() => {
        if (current.state === "recording") current.stop();
      }, arg * 1000);
    });
    return blob.arrayBuffer();
  }
  const { videoWidth: w, videoHeight: h } = video;
  if (kind === "zoom") return detailSample(frameCanvas, video, arg);
  if (kind !== "crop")
    return drawScreen(frameCanvas, video, { x: 0, y: 0, width: w, height: h });
  const c = document.createElement("canvas");
  const r = arg;
  c.width = Math.max(1, Math.round((w * r.w) / 1000));
  c.height = Math.max(1, Math.round((h * r.h) / 1000));
  c.getContext("2d").drawImage(
    video,
    (w * r.x) / 1000,
    (h * r.y) / 1000,
    (w * r.w) / 1000,
    (h * r.h) / 1000,
    0,
    0,
    c.width,
    c.height,
  );
  return c.toDataURL();
}
function record(seconds) {
  const started = performance.now();
  const clock = (s) =>
    Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const tick = () => {
    said = tr("Recording, {now} of {total}", {
      now: clock(
        Math.min(seconds, Math.floor((performance.now() - started) / 1000)),
      ),
      total: clock(seconds),
    });
    refresh();
  };
  show("recording");
  tick();
  announce(said);
  recordTimer = setInterval(tick, 500);
}
// The bar can be dragged by any part of its row. A press that doesn't move is
// still a click, and written text can still be selected.
let grip;
$("command").addEventListener("pointerdown", (e) => {
  if (e.button || e.target.closest("button")) return;
  if (e.target === input && input.value) return;
  grip = { id: e.pointerId, x: e.screenX, y: e.screenY };
  marvis.send("drag", "start");
});
addEventListener("pointermove", (e) => {
  if (grip?.id !== e.pointerId) return;
  if (!grip.moving) {
    if (Math.hypot(e.screenX - grip.x, e.screenY - grip.y) < 5) return;
    grip.moving = true;
    $("command").setPointerCapture(grip.id);
    panel.classList.add("moving");
  }
  marvis.send("drag", "move");
});
function letGo(e) {
  if (grip?.id !== e.pointerId) return;
  if (grip.moving) marvis.send("drag", "end");
  panel.classList.remove("moving");
  grip = undefined;
}
for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
  addEventListener(name, letGo);
// When nobody uses the bar it goes away by itself, and the icon beside the clock
// stays. An answer that was still open is there again when it's called back.
let used = performance.now(),
  usedBefore = used,
  // “Didn’t catch that” stays readable, but noise doesn't keep the bar open.
  readUntil = 0,
  leftAt = 0,
  mouse = "";
function restsAfter() {
  if (busy || saying || held || starting !== undefined) return;
  if (lesson || practice || input.value.trim() || !$("settings").hidden) return;
  if (mode === "paused") return 30000;
  if (!["idle", "listening"].includes(mode)) return;
  const { hidden, dataset, textContent } = $("sheet");
  if (hidden) return 12000;
  // Something that asks for an answer waits longer, a reply as long as it reads.
  if (dataset.kind !== "reply") return 60000;
  return Math.min(20000 + 60 * textContent.length, 120000);
}
function rest() {
  const now = performance.now();
  if (panel.classList.contains("away")) {
    used = usedBefore = now;
    leftAt ||= now;
    if (now - leftAt > 300000 && $("sheet").dataset.kind === "reply") {
      closeSheet();
      refresh();
    }
    return;
  }
  leftAt = 0;
  const time = restsAfter();
  if (time === undefined) return void (used = now);
  usedBefore = used;
  if (now - used < time || now < readUntil) return;
  used = now;
  marvis.send("hide", "unused");
}
setInterval(rest, 500);
for (const name of ["pointermove", "pointerdown", "wheel", "keydown", "focus"])
  addEventListener(
    name,
    (e) => {
      // Chromium also reports a move when the bar changes under a still mouse.
      const place = e.screenX + " " + e.screenY;
      if (name === "pointermove" && place === mouse) return;
      if (name === "pointermove") mouse = place;
      used = performance.now();
      // They have seen it, so it needn't ring again.
      if (rings && /^(?:pointerdown|keydown)$/.test(name)) {
        rings = false;
        marvis.send("next", "heard");
      }
    },
    { capture: true, passive: true },
  );
marvis.on("ui", async (name, data) => {
  switch (name) {
    case "prefs":
      applyPrefs(data);
      break;
    case "open":
      openSettings(data);
      break;
    case "wake":
      dozes = data;
      if (dozes) startDoze();
      else if (doze && !doze.given) endDoze();
      break;
    case "enter":
      if (panel.classList.contains("away") && !calm.matches)
        panel.animate([{ transform: "scaleX(1.04)" }, { transform: "none" }], {
          duration: 200,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        });
      panel.classList.remove("away");
      break;
    case "leave":
      hush();
      notNeeded();
      panel.classList.add("away");
      break;
    case "practice":
      if (!data) {
        if ($("live").textContent === practice) announce("");
        input.removeAttribute("aria-description");
        practice = "";
        break;
      }
      practice = [
        data.title,
        data.text,
        tr("Press Shift+Tab for {button}.", { button: data.button }),
      ].join(" ");
      input.setAttribute("aria-description", practice);
      announce(practice);
      break;
    case "focus":
      if ($("settings").hidden)
        (practice && data === "last" ? lastBarButton() : input).focus();
      break;
    case "opened":
      // Opening the bar again starts something new.
      if (mode === "paused") show("idle");
      opened = true;
      listenOnOpen();
      break;
    case "draft":
      input.value = data;
      refresh();
      break;
    case "lesson":
      if (!data) {
        if (lesson?.editor) input.value = "";
        if ($("sheet").dataset.kind === "reply") closeSheet();
      }
      lesson = data;
      if (lesson?.editor) {
        input.value = lesson.draft;
        input.focus();
      }
      refresh();
      break;
    case "listen":
      if (!voice) beginVoice(false, data);
      // Carry on can arrive before the first transcript, with the mic still on.
      else if (mode === "paused") show("listening");
      break;
    case "review":
      // The question has its own window, right on top of the bar.
      if (data) show("waiting", tr("Waiting for you"));
      else if (mode === "waiting") show(voice ? "listening" : "working");
      break;
    case "status":
      clearTimeout(startErrorTimer);
      if (mode === "waiting" || mode === "recording") break;
      if (voice) waiting = false;
      show("working", data);
      break;
    case "listening":
      if (voice) {
        show("listening");
        readyScreen();
      }
      break;
    case "answering": {
      clearTimeout(startErrorTimer);
      // A reply that is still being written.
      mode = "working";
      said = tr("Answering");
      showReply(data);
      break;
    }
    case "partial":
      if (mode === "listening") {
        waiting = false;
        said = data;
        refresh();
      }
      break;
    case "record":
      record(data);
      break;
    case "end":
      finish(data);
      break;
    case "hush":
      hush();
      break;
    case "talk":
      held = data;
      useMicrophone();
      break;
    case "chime":
      chime(data);
      break;
    case "ignoring":
      ignored = data;
      refresh();
      break;
    case "soft":
      soften(data);
      break;
    case "say":
      speak(data);
      break;
    case "sound":
      hearSound(data);
      break;
    case "busy":
      busy = data;
      if (!busy && ["working", "recording", "waiting"].includes(mode))
        show(voice ? "listening" : "idle");
      refresh();
      break;
    case "offer":
      // Nothing to offer any more, for example after a rejected update.
      if (!data && $("sheet").dataset.kind === "offer") closeSheet();
      offer(data ?? null);
      break;
    case "update":
      // Progress stays where it is. Closing it doesn't stop the download.
      if ($("sheet").dataset.kind === "update")
        $("sheet").querySelector(".prog i").style.width = data.percent + "%";
      else if (!data.percent) {
        notice({ ...data, progress: 0 });
        $("sheet").dataset.kind = "update";
      }
      break;
    case "reset":
      // After a finished request the answer goes on. Stop ends that as well.
      if (!data) hush();
      reset();
      break;
    case "release":
      // A previous task can finish while the microphone is opening.
      releaseDisplay();
      break;
    case "cancel":
      captureEpoch++;
      pendingFrame?.finish();
      // Keep a ready stream for this voice session. A pending open belongs
      // to the cancelled command and must not hold up its replacement.
      if (opening && opening !== early) releaseDisplay();
      else if (recorder?.state === "recording") recorder.stop();
      break;
    case "media":
      try {
        marvis.send(
          "result",
          data.id,
          await media(data.kind, data.arg, data.fresh, data.windowOnly),
        );
      } catch (e) {
        marvis.send("result", data.id, null, e.message);
      }
  }
});
