// Settings, one page at a time inside the bar. Changes apply at once. If one
// can't be saved, the control goes back and the page says why.
let page = "";
const followsWindow = () =>
  prefs.screens?.some((s) => s.id === "auto" && s.selected);
const here = () =>
  tr(
    prefs.platform === "darwin"
      ? "this Mac"
      : prefs.platform === "win32"
        ? "this PC"
        : "this computer",
  );
const set = async (name, value) =>
  applyPrefs(await marvis.invoke("set", name, value));
// Run something from a page and show its problem there, not over it.
const attempt = (fn) => async (value) => {
  $("settings").querySelector(".problem")?.remove();
  try {
    await fn(value);
  } catch (error) {
    const text = tr(reason(error));
    $("settings").append(h("p.problem", { role: "alert" }, text));
    throw error;
  }
};
const quietly = (fn) => (value) => attempt(fn)(value).catch(() => {});
const languageName = (id) => {
  const entry = prefs.languages.find((l) => l.id === id);
  return entry?.native || entry?.label || tr("Automatic");
};
const askNames = {
  matters: "Moving, sending, buying, deleting",
  all: "Every click and keystroke",
  never: "Never asks",
};
function accessRows() {
  const { input, screen, mic } = prefs.permissions;
  const fix = (action) => () =>
    prefs.platform === "darwin" && action !== "mic"
      ? marvis.invoke("openSetup", "access").catch(fail)
      : marvis.invoke("permissions", action).then(watchAccess, fail);
  const rows = [];
  const add = (title, detail, state, action) => {
    const off = ["allow", "settings", "help", "restricted"].includes(state);
    rows.push({
      off,
      node: off
        ? h(
            "button.ln",
            { onclick: fix(action), disabled: state === "restricted" },
            h("span.st.no"),
            words(
              title,
              state === "restricted"
                ? tr("Turned off by whoever manages this computer")
                : detail,
            ),
            h(
              "span.r",
              null,
              h(
                "span.btn.sec.sm",
                null,
                tr(state === "help" ? "Help" : "Turn on"),
              ),
            ),
          )
        : row(title, detail, tr("On"), "ok"),
    });
  };
  if (prefs.voice) add(tr("Microphone"), tr("To hear you"), mic, "mic");
  if (prefs.platform === "win32") return rows;
  const action = prefs.platform === "linux" ? "help" : "input";
  add(
    tr("Click and type"),
    tr("Only when you ask for something"),
    input,
    action,
  );
  add(
    tr("See your screen"),
    tr("To find the right button"),
    screen,
    prefs.platform === "linux" ? "help" : "screen",
  );
  return rows;
}
// Access changes in System Settings. Notice when people come back.
async function watchAccess() {
  applyPrefs(await marvis.invoke("settings"));
}
window.addEventListener("focus", () => {
  if (page === "access" || page === "main") watchAccess().catch(() => {});
});

function aiLine() {
  if (!prefs.configured) return tr("Not set up yet");
  const name = modelName(prefs.model);
  return tr(serviceName(prefs.provider)) + (name ? ", " + name : "");
}
const chatDetails = {
  bonsai: "The sharper of the two, though not as sharp as Claude. Needs an NVIDIA card with 10 GB.",
  gemma: "Lighter and quicker, and simpler. Needs 6 GB.",
};
const chatState = ({ state, model, models }) =>
  tr(
    {
      ready: "{name} is ready",
      loading: "{name} is loading. Claude answers until then.",
      busy: "Resting while you play or work. Claude answers.",
      full: "The graphics card has no room for it now. Claude answers.",
      failed: "It couldn’t start. Claude answers.",
      missing: "Get a model first. Claude answers until then.",
    }[state] || "Resting. It loads when you talk to Marvis.",
    { name: models.find((one) => one.id === model)?.name || "" },
  );
const chatLine = () => (prefs.localMode ? tr("Does everything") : prefs.chat.on ? chatState(prefs.chat) : tr("Claude answers"));
function aiStatus() {
  const id = prefs.provider;
  if (id === "chatgpt" || id === "claude") return tr("Signed in");
  if (["here", "ollama", "studio", "minicpm"].includes(id))
    return tr("On {computer}", { computer: here() });
  const saved = prefs.credentials[id];
  if (id === "custom") return prefs.customBaseUrl;
  return saved?.env
    ? tr("Key from {variable}", { variable: saved.env })
    : tr("Key saved on {computer}", { computer: here() });
}
// Where the sound goes. Only ChatGPT works both ways without a live
// conversation, so only there it's a choice.
function ears() {
  const { here: got, on, loading, size, problem } = prefs.ears;
  const say = attempt((name) => marvis.invoke("ears", name).then(applyPrefs));
  if (got) return toggles(tr("Hear me better"), tr("A stronger speech model on this PC. It takes about 250 MB more memory than the small one."), on, attempt((next) => set("betterEars", next)));
  return opens(
    loading === undefined ? tr("Hear me better") : tr("Getting it, {part} %", { part: Math.round(loading * 100) }),
    loading !== undefined ? tr("Press to stop. It goes on later where it stopped.") : problem ? tr(problem === "space" ? "There isn’t enough room on that disk." : "The download didn’t finish. Press to go on.") : tr("Gets a stronger speech model once, {size} MB. It runs on this PC, and nothing you say is sent.", { size: Math.round(size / 1e6) }),
    () => say(loading === undefined ? "get" : "cancel"),
  );
}
// Speaking other languages the way people there do.
function voicesMore() {
  const { here: got, on, loading, size, problem } = prefs.nativeVoices;
  const say = attempt((name) => marvis.invoke("ears", name).then(applyPrefs));
  if (got) return toggles(tr("Speak other languages natively"), tr("31 languages, such as Indonesian, Japanese, Spanish and Arabic. Off, Windows speaks them."), on, attempt((next) => set("nativeVoices", next)));
  return opens(
    loading === undefined ? tr("Speak other languages natively") : tr("Getting it, {part} %", { part: Math.round(loading * 100) }),
    loading !== undefined ? tr("Press to stop. It goes on later where it stopped.") : problem ? tr(problem === "space" ? "There isn’t enough room on that disk." : "The download didn’t finish. Press to go on.") : tr("Gets a voice for 31 languages once, {size} MB. It runs on this PC, and nothing Marvis says is sent.", { size: Math.round(size / 1e6) }),
    () => say(loading === undefined ? "getVoices" : "cancelVoices"),
  );
}
// Indonesian too, also in the middle of an English sentence.
function earsMore() {
  const { here: got, on, loading, size, problem } = prefs.ears.more;
  const say = attempt((name) => marvis.invoke("ears", name).then(applyPrefs));
  if (got) return toggles(tr("Understand other languages"), tr("Indonesian, Japanese and 28 more, also mixed with English. English stays as fast, the others take a second longer and about 1.4 GB of memory while you speak them."), on, attempt((next) => set("indonesian", next)));
  return opens(
    loading === undefined ? tr("Understand other languages") : tr("Getting it, {part} %", { part: Math.round(loading * 100) }),
    loading !== undefined ? tr("Press to stop. It goes on later where it stopped.") : problem ? tr(problem === "space" ? "There isn’t enough room on that disk." : "The download didn’t finish. Press to go on.") : tr("Gets a second speech model once, {size} MB. It runs on this PC, and nothing you say is sent.", { size: Math.round(size / 1e6) }),
    () => say(loading === undefined ? "getMore" : "cancelMore"),
  );
}
function hearing() {
  const computer = { computer: here() };
  if (prefs.provider !== "chatgpt")
    return tip(
      prefs.hears === "ai"
        ? tr("{service} hears you directly while you talk.", {
            service: tr(serviceName(prefs.provider)),
          })
        : tr(
            "Speech is turned into text on {computer}. The sound is never saved or sent.",
            computer,
          ),
    );
  return (
    prefs.voice &&
    toggles(
      tr("Turn speech into text on {computer}", computer),
      tr(
        prefs.hears === "here"
          ? "The sound is never saved or sent"
          : "Off. ChatGPT hears you directly.",
      ),
      prefs.hears === "here",
      attempt((on) => set("localVoice", on)),
    )
  );
}
const connect = async (connection, model) => {
  const saved = await marvis.invoke("connect", { connection, model });
  if (saved) applyPrefs(saved);
  return saved;
};

// Identify the destination even when a model or permission changes the rows.
const section = (name, title, detail, props) =>
  opens(title, detail, () => go(name), { ...props, "data-page": name });
// The same with its sign in front, for the pages that list others.
const entry = (name, title, detail, props) =>
  section(name, title, detail, { ...props, page: name });

// What Marvis remembers, read when its page opens. `fact` is the one being
// changed, or a new one.
let memory = { facts: [], requests: 0 },
  diary = [],
  fact;
const remembers = async (...how) => {
  memory = await marvis.invoke("memory", ...how);
};
let project;
const copiesLine = () => {
  const { count = 0, size = 0 } = memory.copies || {};
  return count ? tr(count === 1 ? "1 file, {size}" : "{count} files, {size}", { count, size: size >= 1e9 ? (size / 1e9).toFixed(1) + " GB" : Math.max(1, Math.round(size / 1e6)) + " MB" }) : tr("None yet");
};
const things = (count) =>
  tr(count === 1 ? "1 thing" : "{count} things", { count });
const when = (at) =>
  new Date(at).toLocaleDateString(prefs.locale || undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function editFact(one) {
  fact = one;
  go("fact");
}

// The skills they planted, and what was found on GitHub.
let shelf = { known: [] },
  skill,
  picking = false;
const shelved = async (...how) => {
  shelf = { ...shelf, said: "", added: undefined, asks: undefined, inside: undefined, ...(await marvis.invoke("skills", ...how)) };
  return shelf;
};
const stars = (count) => (count === undefined ? "" : "★ " + (count > 999 ? (count / 1000).toFixed(count > 9999 ? 0 : 1) + "k" : count));
// While it looks, the button that was pressed waits.
const looks = (fn) => {
  const run = quietly(fn);
  return async (event) => {
    const button = event?.currentTarget;
    if (button) button.disabled = true;
    await run();
    if (button) button.disabled = false;
  };
};
async function addSkills(...how) {
  picking = how[0] === "file";
  try {
    const { asks, inside } = await shelved(...how);
    go(asks?.length ? "careful" : inside && picking ? "inside" : "skills");
  } finally {
    picking = false;
  }
}

// Reminders, timers and routines, read when their page opens.
let plans = [],
  plan;
const planned = async (...how) => {
  plans = await marvis.invoke("plans", ...how);
};

let checkResults = [],
  checking = false,
  checkError = false,
  navigation = 0;
function checkButton(label) {
  const button = btn("sec", tr(checking ? "Testing…" : label), async () => {
    if (checking) return;
    const visit = navigation;
    let shown = false;
    checkError = false;
    checking = button.disabled = true;
    button.textContent = tr("Testing…");
    try {
      const result = await marvis.invoke("testAccess");
      if (visit !== navigation) return;
      checkResults = result;
      checking = false;
      go("checks");
      shown = true;
    } catch {
      if (visit === navigation) checkError = true;
    } finally {
      checking = false;
      if (!shown && ["access", "checks"].includes(page)) applyPrefs(prefs);
    }
  });
  button.disabled = checking;
  return button;
}
const pages = {
  main() {
    const off = accessRows().some((r) => r.off);
    const places =
      prefs.platform === "darwin" ? ["Menu bar", "Dock"] : ["Tray", "Taskbar"];
    return [
      entry("ai", tr("Your AI"), aiLine()),
      entry(
        "voice",
        tr("Voice"),
        !prefs.voice
          ? tr("Off")
          : prefs.hears === "ai"
            ? tr("Heard by {service}", {
                service: tr(serviceName(prefs.provider)),
              })
            : tr("Turned into text on {computer}", { computer: here() }),
      ),
      opens(
        tr("Memory"),
        prefs.memory
          ? prefs.remembers
            ? tr("Knows {things} about you", { things: things(prefs.remembers) })
            : tr("Kept on {computer}", { computer: here() })
          : tr("Off"),
        quietly(async () => {
          await remembers("known");
          go("memory");
        }),
        { "data-page": "memory", page: "memory" },
      ),
      prefs.provider === "claude" &&
        opens(
          tr("Skills"),
          prefs.planted ? tr(prefs.planted === 1 ? "1 planted" : "{count} planted", { count: prefs.planted }) : tr("Add some from GitHub or from your files"),
          quietly(async () => {
            await shelved("known");
            go("skills");
          }),
          { "data-page": "skills", page: "skills" },
        ),
      opens(
        tr("Reminders and routines"),
        prefs.plans
          ? tr("{count} set", { count: prefs.plans })
          : tr("Say “remind me at 3 to…”"),
        quietly(async () => {
          await planned("known");
          go("plans");
        }),
        { "data-page": "plans", page: "plans" },
      ),
      gap(),
      entry("ask", tr("Ask before"), tr(askNames[prefs.reviewMode])),
      entry(
        "access",
        tr("Access"),
        tr(off ? "Something is off" : "Everything is on"),
        { warn: off },
      ),
      entry(
        "shortcut",
        tr("Shortcut"),
        prefs.shortcutKeys.join(" ") || tr("Not set"),
        { warn: !prefs.shortcutKeys.length && !prefs.shortcutFixed },
      ),
      gap(),
      prefs.platform !== "linux" &&
        row(
          tr("Show Marvis in"),
          "",
          segments(
            tr("Show Marvis in"),
            [
              ["bar", tr(places[0])],
              ["dock", tr(places[1])],
              ["both", tr("Both")],
            ],
            prefs.show,
            attempt((value) => set("show", value)),
          ),
          "",
          "show",
        ),
      prefs.startAtLoginAvailable &&
        toggles(
          tr("Open at login"),
          "",
          prefs.startAtLogin,
          attempt((on) => marvis.invoke("startAtLogin", on).then(applyPrefs)),
          { page: "login" },
        ),
      gap(),
      entry("more", tr("More"), "", {
        value: tr("Version {version}", { version: prefs.version }),
      }),
    ];
  },
  ai() {
    const service = serviceFor(prefs.provider);
    const chat = prefs.provider === "chatgpt";
    const list = chat
      ? chatModels.map((m) => ({ ...m, connection: "chatgpt" }))
      : prefs.provider === "claude"
        ? claudeModels.map((m) => ({ ...m, connection: "claude" }))
        : (service?.models || []).filter(
            (m) => !m.live || m.id === prefs.model,
          );
    const current = prefs.provider + " " + prefs.model;
    const key = (m) => m.connection + " " + m.id;
    if (prefs.model && !list.some((m) => key(m) === current))
      list.push({
        connection: prefs.provider,
        id: prefs.model,
        name: modelName(prefs.model),
        detail: tr("The one you chose"),
      });
    const pair = livePair(prefs.provider);
    const live = isLive(prefs.provider);
    const name = tr(serviceName(prefs.provider));
    return [
      section(
        "switch",
        name,
        prefs.configured ? aiStatus() : tr("Not set up yet"),
        { value: tr("Switch") },
      ),
      prefs.provider === "claude" &&
        toggles(
          tr("Quick small talk"),
          tr("Claude Sonnet answers when you only talk, in about half the time. Real work stays with the model above."),
          prefs.fastTalk,
          attempt((on) => set("fastTalk", on)),
        ),
      prefs.chat && prefs.provider === "claude" && section("chat", tr("Local model"), chatLine()),
      list.length > 0 && h(".lab", null, tr("Model")),
      list.length > 0 &&
        choices(
          tr("Model"),
          list.map((m, i) => ({
            value: key(m),
            title: m.name,
            detail: tr(m.detail),
            badge: !i && list.length > 1 && !live && tr("Suggested"),
          })),
          current,
          attempt((value) => {
            const at = value.indexOf(" ");
            return connect(value.slice(0, at), value.slice(at + 1));
          }),
        ),
      (chat ||
        browsable.includes(prefs.provider) ||
        ["custom", "ollama"].includes(prefs.provider)) &&
        section("models", tr("More models"), ""),
      chat &&
        row(
          tr("Speed"),
          tr("Fast uses more of your plan"),
          segments(
            tr("Speed"),
            [
              ["", tr("Normal")],
              ["priority", tr("Fast")],
            ],
            prefs.speed === "ultrafast" ? "priority" : prefs.speed,
            attempt((value) => set("speed", value)),
          ),
        ),
      pair &&
        toggles(
          tr("Live conversation"),
          live
            ? followsWindow()
              ? tr(
                  "Your voice and the screen with the active window go to {service} until you stop.",
                  { service: name },
                )
              : tr("Your voice and screen go to {service} while you talk", {
                  service: name,
                })
            : tr("Follows along as you talk. Costs more."),
          live,
          attempt((on) => {
            const next = on ? pair.live : pair.quiet;
            return connect(next.connection, next.id);
          }),
        ),
    ];
  },
  chat() {
    const { chat } = prefs;
    const some = chat.models.some((one) => one.here);
    const getting = chat.models.find((one) => one.getting !== undefined);
    const ask = (...how) => attempt(() => marvis.invoke("chat", ...how).then(applyPrefs));
    const picks = chat.models.filter((one) => one.here);
    return [
      toggles(
        tr("Chat without Claude"),
        tr("When you only talk, a model on this computer answers and uses no Claude tokens. Everything else still goes to Claude."),
        chat.on,
        attempt((on) => set("chatHere", on)),
      ),
      toggles(
        tr("Local mode"),
        tr("The model on this computer gets every request. What it can’t do it says, and it asks before Claude gets anything. You can also say “stay local” and “use Claude”."),
        prefs.localMode,
        attempt((on) => set("localMode", on)),
        { disabled: !some && !prefs.localMode },
      ),
      (chat.on || prefs.localMode) && row(tr("Now"), chatState(chat), "", chat.state === "ready" ? "ok" : ""),
      picks.length > 0 && h(".lab", null, tr("Model")),
      picks.length > 0 &&
        choices(
          tr("Model"),
          [
            picks.length > 1 && { value: "auto", title: tr("The best that fits"), detail: tr("The larger one, or the lighter one when the graphics card is busy") },
            ...picks.map((one) => ({ value: one.id, title: one.name, detail: tr(chatDetails[one.id]) })),
          ].filter(Boolean),
          picks.length > 1 || chat.choice !== "auto" ? chat.choice : picks[0].id,
          attempt((value) => set("chatModel", value)),
        ),
      chat.models.some((one) => !one.here) && h(".lab", null, tr(some ? "More models" : "Get a model")),
      ...chat.models
        .filter((one) => !one.here)
        .map((one) =>
          row(
            one.name,
            one.getting !== undefined ? tr("Downloading, {part}%", { part: Math.floor(one.getting * 100) }) : tr(chatDetails[one.id]),
            one.getting !== undefined
              ? btn("sec.sm", tr("Stop"), ask("cancel"))
              : btn("sec.sm", tr("Get, {size} GB", { size: (one.size / 1e9 + (chat.program ? 0 : 0.6)).toFixed(1) }), ask("get", one.id), { disabled: !!getting }),
          ),
        ),
      chat.problem && tip(tr(chat.problem === "space" ? "There isn’t enough room on that disk." : "The download didn’t finish. Try again, and it goes on where it stopped."), "warn"),
      opens(tr("Kept in"), chat.folder, ask("folder")),
      tip(tr("For small talk it leaves the graphics card alone while you play or work in a heavy app, and Claude answers then. In local mode it loads whenever there’s room.")),
    ];
  },
  models() {
    const list = h("div", null, tip(tr("Looking…")));
    const find = h("input.find", {
      placeholder: tr("Search models"),
      "aria-label": tr("Search models"),
    });
    marvis.invoke("models").then(
      (models) => {
        find.oninput = () => {
          const query = find.value.trim().toLowerCase();
          const shown = models
            .filter((m) => m.id.toLowerCase().includes(query))
            .slice(0, 60);
          list.replaceChildren(
            shown.length
              ? choices(
                  tr("Model"),
                  shown.map((m) => ({
                    value: m.id,
                    title: modelName(m.id),
                    detail: modelName(m.id) === m.id ? "" : m.id,
                  })),
                  prefs.model,
                  attempt(async (id) => {
                    if (await connect(prefs.provider, id)) go("ai");
                  }),
                )
              : tip(
                  prefs.provider === "custom"
                    ? tr("Nothing found. Try another name.")
                    : tr("Nothing found. Only models that can see are listed."),
                ),
          );
        };
        find.oninput();
      },
      (error) => list.replaceChildren(tip(tr(reason(error)), "warn")),
    );
    return [find, list];
  },
  switch() {
    const setup = (step) => () => marvis.invoke("openSetup", step).catch(fail);
    const variable = prefs.credentials.openrouter?.env;
    const router =
      variable &&
      !["openrouter", "routerlive"].includes(prefs.provider) &&
      opens(
        "OpenRouter",
        tr("Key from {variable}", { variable }),
        quietly(async () => {
          router.disabled = true;
          try {
            if (
              (await connect("openrouter", prefs.models.openrouter)) &&
              page === "switch"
            )
              go("ai");
          } finally {
            router.disabled = false;
          }
        }),
      );
    return [
      opens("ChatGPT", tr("Uses the plan you already have"), setup("chatgpt")),
      opens("Claude", tr("Uses the plan you already have"), setup("claude")),
      opens(
        tr("On {computer}", { computer: here() }),
        tr("Private and free. One 1.9 GB download."),
        setup("local"),
      ),
      router,
      opens(
        tr("API key"),
        tr("OpenAI, Google, OpenRouter, Vercel and more"),
        setup("key"),
      ),
      opens(
        tr("Your own server"),
        tr("On your network or online"),
        setup("server"),
      ),
      tip(tr("Your current AI stays connected until the new one works.")),
    ];
  },
  voice() {
    return [
      toggles(
        tr("Voice"),
        tr(prefs.voice ? "Say it instead of typing" : "You can still type"),
        prefs.voice,
        attempt((on) => set("voice", on)),
      ),
      prefs.voice &&
        section(
          "microphone",
          tr("Microphone"),
          prefs.micMuted
            ? tr("Muted")
            : prefs.pushToTalk
            ? tr("Push to talk")
            : (prefs.microphone?.name ?? tr("Automatic")),
        ),
      prefs.voice &&
        prefs.speakers.length > 0 &&
        section(
          "speaker",
          "How Marvis sounds",
          prefs.speakers.find((one) => one.id === prefs.speaker)?.name ??
            "The voice of Windows",
        ),
      prefs.voice && prefs.nativeVoices?.can && voicesMore(),
      section("language", tr("Language"), languageName(prefs.language)),
      prefs.voice && prefs.ears?.can && ears(),
      prefs.voice && prefs.ears?.can && prefs.ears.here && prefs.ears.on && earsMore(),
      prefs.voice &&
        toggles(
          tr("Start listening when Marvis opens"),
          prefs.hears === "ai" &&
            (followsWindow()
              ? tr(
                  "Your voice and the screen with the active window go to {service} until you stop. This can cost money.",
                  { service: tr(serviceName(prefs.provider)) },
                )
              : tr(
                  "Your voice and screen go to {service} until you stop. This can cost money.",
                  { service: tr(serviceName(prefs.provider)) },
                )),
          prefs.autoListen,
          attempt((on) => set("autoListen", on)),
        ),
      prefs.voice &&
        prefs.packagedVoice &&
        toggles(
          "Open when I say “Marvis”",
          prefs.pushToTalk ? "Waits until push to talk is off." : "Only this computer listens for it. Nothing is saved or sent.",
          prefs.wakePhrase,
          attempt((on) => set("wakePhrase", on)),
        ),
      prefs.voice &&
        prefs.packagedVoice &&
        prefs.platform !== "linux" &&
        toggles(
          "In a call, only react to my name",
          "In Discord, Teams and others. Or say “Marvis, ignore me” at any time.",
          prefs.callName,
          attempt((on) => set("callName", on)),
        ),
      toggles(tr("Movie mode"), tr("Stays quiet while a film fills the screen and tells you afterwards. Timers still ring."), prefs.filmQuiet, attempt((on) => set("filmQuiet", on))),
      prefs.voice &&
        prefs.packagedVoice &&
        prefs.platform === "win32" &&
        toggles(
          "Spoken keys in games with anti-cheat",
          "One key for each thing you say, in game mode. The game can see that a program pressed it, so your account could be banned. Marvis never plays these games by itself.",
          prefs.gameRisk,
          attempt((on) => set("gameRisk", on)),
        ),
      hearing(),
    ];
  },
  microphone() {
    const { microphone: chosen, microphones, micMuted: muted } = prefs;
    const { list, usual } = microphones;
    const here = findMicrophone(list, chosen);
    return [
      toggles(
        tr("Mute microphone"),
        muted
          ? "It’s closed, so Marvis can’t hear you. You can still type, and work goes on."
          : "Closes it until you turn it on again. The bar has a button for it too.",
        muted,
        attempt((on) => set("micMuted", on)),
      ),
      prefs.pushes &&
        section("mute-key", tr("Shortcut to mute"), prefs.muteKeys.length ? prefs.muteKeys.join(" ") : tr("Not set")),
      prefs.pushes &&
        toggles(
          tr("Push to talk"),
          prefs.pushToTalk
            ? tr("Hold {keys} while you talk, and let go when you’re done. In between, the microphone is closed.", { keys: prefs.talkKeys.join(" ") })
            : tr("Marvis only hears you while you hold a key down. It doesn’t react to its name then."),
          prefs.pushToTalk,
          attempt((on) => set("pushToTalk", on)),
        ),
      prefs.pushes && prefs.pushToTalk && section("talk-key", tr("Key to hold"), prefs.talkKeys.join(" ")),
      !muted &&
        !prefs.pushToTalk &&
        h(
          ".ln",
          null,
          h(
            "div.whole",
            null,
            h("div", { id: "hears" }, "Say something"),
            h("div.level", { id: "level", role: "meter", "aria-label": "How loud you are", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }, h("i")),
            h("small", null, "The bar moves while Marvis hears you. Nothing is saved or sent."),
          ),
        ),
      slider(
        tr("Volume"),
        "Turn it up if Marvis often misses words, and down if you sound distorted.",
        prefs.micLevel,
        { min: 25, max: 300, step: 5, shows: (value) => value + " %", moves: levels.strength },
        quietly((value) => set("micLevel", value)),
      ),
      h("p.lab", null, "Which one Marvis uses"),
      choices(
        "Which microphone Marvis uses",
        [
          { value: "", title: tr("Automatic"), detail: usual ? "The one Windows uses: " + usual : "The one Windows uses" },
          ...list.map(({ id, name }) => ({ value: id, title: name })),
          // It stays the one they chose, and is used again once it's back.
          ...(chosen && !here
            ? [{ value: chosen.id, title: chosen.name, detail: "Not connected. Until it’s back, Marvis uses the one Windows uses." }]
            : []),
        ],
        chosen ? (here?.id ?? chosen.id) : "",
        attempt((id) => {
          const one = list.find((one) => one.id === id);
          return set("microphone", one ? { id: one.id, name: one.name } : id ? chosen : null);
        }),
      ),
      !list.length && tip("No microphone is connected.", "warn"),
    ];
  },
  speaker() {
    return [
      choices(
        "How Marvis sounds",
        [
          ...prefs.speakers.map(({ id, name, detail }) => ({
            value: id,
            title: name,
            detail,
            badge: id === "peter" && tr("Suggested"),
          })),
          {
            value: "windows",
            title: "The voice of Windows",
            detail: "Also speaks other languages, if Windows has them",
          },
        ],
        prefs.speaker,
        attempt((id) => set("speaker", id)),
      ),
      tip(
        prefs.nativeVoices?.here && prefs.nativeVoices.on
          ? tr("Choose one to hear it. Those with 31 languages sound the same in all of them. The others speak English, and another voice that sounds much like them speaks the rest. All of it is made on this computer.")
          : tr("Choose one to hear it. The voices are made on this computer, and nothing Marvis says is sent anywhere. For anything but English, Windows speaks."),
      ),
    ];
  },
  language() {
    const find = h("input.find", {
      placeholder: tr("Search {count} languages", {
        count: prefs.languages.length,
      }),
      "aria-label": tr("Search languages"),
    });
    const list = h("div");
    const all = [
      {
        value: "auto",
        title: tr("Automatic"),
        detail: tr("Switches as you do"),
        badge: tr("Suggested"),
      },
      ...prefs.languages.map((l) => ({
        value: l.id,
        title: l.native || l.label,
        detail:
          l.whisper === false && prefs.hears === "here"
            ? tr("Typing only")
            : l.native && l.native !== l.label
              ? l.label
              : "",
      })),
    ];
    find.oninput = () => {
      const query = find.value.trim().toLowerCase();
      const shown = all.filter(
        (l) =>
          // Some have no name on this computer. A search by code finds them.
          (query || l.title !== l.value) &&
          (l.value + " " + l.title + " " + l.detail)
            .toLowerCase()
            .includes(query),
      );
      list.replaceChildren(
        shown.length
          ? choices(
              tr("Language"),
              shown,
              prefs.language,
              attempt((id) => set("language", id)),
            )
          : tip(tr("No language with that name.")),
      );
    };
    find.oninput();
    return [find, list];
  },
  ask() {
    const never = prefs.reviewMode === "never";
    return [
      choices(
        tr("Ask before"),
        [
          {
            value: "matters",
            title: tr("Only when it matters"),
            detail: tr("Moving, sending, buying, deleting, recording or running."),
            badge: tr("Suggested"),
          },
          {
            value: "all",
            title: tr("Every click and keystroke"),
            detail: tr("Slower. You approve each step."),
          },
          {
            value: "never",
            title: tr("Never, skip risky-action questions"),
            detail: tr("Sends, deletes, buys and runs without checking with you."),
          },
        ],
        prefs.reviewMode,
        attempt((mode) => set("reviewMode", mode)),
      ),
      tip(
        tr(
          never
            ? "A wrong click could send, buy or delete something. Stop still works at any time."
            : "You can always say or press Stop.",
        ),
        never && "warn",
      ),
    ];
  },
  access() {
    return [
      ...accessRows().map((r) => r.node),
      tip(tr("The test stays on {computer}.", { computer: here() })),
      checkError && tip(tr("Stop the current task and check again.")),
      two(checkButton("Check my computer")),
    ];
  },
  checks() {
    return [
      ...checkResults.map(({ name, detail, ok, skipped }) =>
        row(
          tr(name),
          tr(detail),
          tr(skipped ? "Skipped" : ok ? "Ready" : "Check"),
          skipped ? "" : ok ? "ok" : "no",
        ),
      ),
      tip(
        tr("No typing, clicks or recording. Results stay on {computer}.", {
          computer: here(),
        }),
      ),
      checkError && tip(tr("Stop the current task and check again.")),
      two(checkButton("Check again")),
    ];
  },
  shortcut() {
    if (prefs.shortcutFixed)
      return [
        tip(
          tr(
            "Your desktop doesn’t let apps set this. Add a shortcut in its keyboard settings that opens Marvis.",
          ),
        ),
      ];
    return [
      caps(prefs.shortcutKeys),
      prefs.shortcutKeys.length
        ? tip(tr("Opens and hides Marvis from any app."))
        : tip(tr("Not set"), "warn"),
      two(btn("sec", tr("Change"), () => recordShortcut())),
    ];
  },
  "mute-key"() {
    return [
      caps(prefs.muteKeys),
      tip(tr("Mutes the microphone and turns it on again, from any app. What Marvis is doing goes on.")),
      two(
        prefs.muteKeys.length > 0 && btn("sec", tr("Remove"), clearShortcut("mute")),
        btn(prefs.muteKeys.length ? "sec" : "pri", tr(prefs.muteKeys.length ? "Change" : "Choose keys"), () => recordShortcut("mute")),
      ),
    ];
  },
  "talk-key"() {
    return [
      caps(prefs.talkKeys),
      tip(
        prefs.talkShortcut
          ? tr("Hold it while you talk, in any app.")
          : tr("Hold it while you talk, in any app. A short press still opens the bar. You can also choose a key of its own, such as F9."),
      ),
      two(
        prefs.talkShortcut && btn("sec", tr("Use {keys}", { keys: prefs.shortcutKeys.join(" ") }), clearShortcut("talk")),
        btn("sec", tr("Change"), () => recordShortcut("talk")),
      ),
    ];
  },
  skills() {
    const { known, said, added } = shelf;
    const find = h("input.find", { type: "search", "aria-label": tr("Search GitHub, or paste a link"), placeholder: tr("Search GitHub, or paste a link"), maxlength: 300 });
    const look = looks(async () => {
      if (!find.value.trim()) return find.focus();
      const { inside } = await shelved("find", find.value);
      go(inside ? "inside" : "found");
    });
    find.onkeydown = (event) => {
      if (event.key !== "Enter" || event.repeat) return;
      event.preventDefault();
      button.click();
    };
    const button = btn("pri", tr("Search"), look);
    return [
      find,
      two(
        btn("sec", tr("Add a file"), looks(() => addSkills("file"))),
        btn("sec", tr("Add a folder"), looks(() => addSkills("file", "folder"))),
        button,
      ),
      added?.length > 0 && tip(added.length > 3 ? tr("{count} skills are in Marvis’s brain now.", { count: added.length }) : tr("In Marvis’s brain now: {names}.", { names: added.map(({ name }) => name).join(", ") })),
      said && tip(said),
      known.length > 0 && h(".lab", null, tr("In Marvis’s brain")),
      ...known.map((one) =>
        opens(one.name, [!one.on && tr("Off"), one.from].filter(Boolean).join(" · "), () => {
          skill = one;
          go("skill");
        }, { dir: "auto" }),
      ),
      known.some(({ link }) => link) && opens(tr("Look for new versions"), "", looks(async () => { await shelved("update"); go("skills"); })),
      known.length > 0 && opens(tr("Show the files"), "", () => marvis.invoke("skills", "show").catch(fail)),
      tip(tr("A skill is a text that explains how something is done. Marvis reads the ones that fit what you ask for. You can also say “search GitHub for a skill about color grading”, “add the first one”, or give it a link. Only the words you search for go to GitHub, without an account.")),
    ];
  },
  found() {
    const { repos = [] } = shelf;
    return repos.length
      ? repos.map((one) => opens(one.name, [stars(one.stars), one.owner, one.licence, one.about].filter(Boolean).join(" · "), looks(async () => { await shelved("look", one.i); go("inside"); }), { dir: "auto" }))
      : [tip(tr("Nothing found. Try other words."))];
  },
  inside() {
    const { name, from, about, skills } = shelf.inside;
    const one = skills.length === 1;
    return [
      row(name, [from, about].filter(Boolean).join(" · ")),
      skills[0]?.guide && tip(tr("It has no skill, but a guide that Marvis can learn from.")),
      two(btn("pri", one ? tr("Add it") : tr("Add all {count}", { count: skills.length }), looks(() => addSkills("add", "all")))),
      !one && h(".lab", null, tr("Or only one of them")),
      ...(one ? [] : skills.map((x) => opens(x.name, "", looks(() => addSkills("add", [x.i])), { dir: "auto" }))),
    ];
  },
  careful() {
    const asks = shelf.asks || [];
    return [
      tip(tr(asks.length === 1 ? "This one wasn’t added, because of what it says:" : "These weren’t added, because of what they say:"), "warn"),
      ...asks.flatMap(({ name, warns }) => warns.map((warn) => h(".ln.past", { dir: "auto" }, words(`${name} ${warn.what}`, [warn.file, warn.line && `“${warn.line}”`].filter(Boolean).join(": "))))),
      two(btn("sec", tr("Leave it out"), () => go("skills")), btn("sec", tr("Add anyway"), looks(() => addSkills("anyway")))),
    ];
  },
  skill() {
    const one = shelf.known.find(({ id }) => id === skill.id) || skill;
    return [
      row(one.name, [one.from, stars(one.stars), one.licence, tr(one.files === 1 ? "1 file" : "{count} files", { count: one.files })].filter(Boolean).join(" · ")),
      one.about && tip(one.about),
      toggles(tr("Use it when it fits"), "", one.on, attempt(async (on) => { await shelved("turn", one.id, on); })),
      one.link && opens(tr("Open on GitHub"), "", () => marvis.invoke("skills", "open", one.id).catch(fail)),
      one.trusted && tip(tr("Its own scripts may run, because you allowed it once.")),
      two(btn("sec", tr("Remove"), looks(async () => { await shelved("remove", one.id); shelf.said = tr("{name} is out of Marvis’s brain. Say “undo” to bring it back.", { name: one.name }); go("skills"); }))),
    ];
  },
  more() {
    return [
      entry(
        "commands",
        tr("What you can say"),
        tr("Quick commands that skip your AI"),
      ),
      entry(
        "instructions",
        tr("Instructions"),
        tr("How Marvis should work with you"),
      ),
      prefs.screens?.length > 0 &&
        h(".lab", null, tr("Screen to share until you quit")),
      prefs.screens?.length > 0 &&
        choices(
          tr("Screen to share until you quit"),
          prefs.screens.map(({ id, main, label, width, height }, i) =>
            id === "auto"
              ? {
                  value: id,
                  title: tr("The screen I’m using"),
                  detail: tr("Follows the window you work in"),
                }
              : {
                  value: id,
                  // The first one in the list is the choice above.
                  title: main
                    ? tr("Main screen")
                    : tr("Screen {number}", { number: i }),
                  detail: [label, width + " × " + height]
                    .filter(Boolean)
                    .join(" · "),
                },
          ),
          prefs.screens.find((s) => s.selected)?.id,
          attempt((id) => set("workScreen", id)),
        ),
      // Linux shares the pointer, so movement there can pause a task.
      prefs.platform === "linux" &&
        row(
          tr("Pause when I move the mouse"),
          "",
          segments(
            tr("Pause when I move the mouse"),
            [
              ["sensitive", tr("Easily")],
              ["standard", tr("Normal")],
              ["controller", tr("Less")],
            ],
            prefs.pointerMode,
            attempt((mode) => set("pointerMode", mode)),
          ),
        ),
      (prefs.windowSupported || prefs.oneWindow) &&
        toggles(
          tr("One window only"),
          prefs.oneWindow
            ? tr(
                "Focus the window, open the bar with your shortcut and type “use this window”.",
              )
            : tr("Keep other windows out of view."),
          prefs.oneWindow,
          attempt((on) => set("oneWindow", on)),
        ),
      prefs.provider === "claude" &&
        toggles(
          tr("Look things up online"),
          tr("Weather, news and facts, without opening your browser"),
          prefs.web,
          attempt((on) => set("web", on)),
        ),
      toggles(
        tr("Slower mouse"),
        tr("So you can follow along"),
        prefs.slow,
        attempt((on) => set("slow", on)),
      ),
      prefs.controlNames &&
        prefs.provider !== "minicpm" &&
        toggles(
          tr("Share button names"),
          tr("Helps your AI find things. Names can include private text."),
          prefs.shareControls,
          attempt((on) => set("shareControls", on)),
        ),
      gap(),
      entry("updates", tr("Updates"), ""),
      opens(tr("Set up again"), "", () =>
        marvis.invoke("openSetup", "welcome").catch(fail),
        { page: "again" },
      ),
    ];
  },
  commands() {
    const own = prefs.languages.find((l) => l.id === prefs.language)?.examples;
    return [
      h(
        ".cmds",
        null,
        ...[
          ...(own && prefs.language !== "en"
            ? own.map((text) => ["“" + text + "”", ""])
            : []),
          ["“Scroll down”", "Any page"],
          ["“Open Calculator”", "Any app"],
          ["“Press Command A”", "Any keys"],
          ["“Type Hello”", "Where you’re typing"],
          ["“Show numbers”", "Then “Click 6”"],
          ["“Point to the Search button”", ""],
          ["“Take a screenshot”", "To the clipboard"],
          ["“Record 10”", "Seconds of video"],
        ].map(([say, what]) =>
          h("div", null, h("bdi", null, say), h("span", null, tr(what))),
        ),
      ),
      tip(tr("These happen right away, without your AI.")),
    ];
  },
  memory() {
    return [
      toggles(
        tr("Remember me"),
        tr("Saved in Marvis’s own files on {computer}", { computer: here() }),
        prefs.memory,
        attempt((on) => set("memory", on)),
      ),
      memory.facts.length > 0 && h(".lab", null, tr("What Marvis knows")),
      ...memory.facts.map((one) =>
        opens(one.text, when(one.at), () => editFact(one), {
          dir: "auto",
          disabled: !prefs.memory,
        }),
      ),
      prefs.memory &&
        two(btn("sec", tr("Add something"), () => editFact({ text: "" }))),
      memory.requests > 0 &&
        opens(
          tr("What you asked before"),
          tr(memory.requests === 1 ? "1 request" : "{count} requests", {
            count: memory.requests,
          }),
          quietly(async () => {
            diary = await marvis.invoke("memory", "diary", "");
            go("diary");
          }),
          { "data-page": "diary" },
        ),
      memory.skills?.ways > 0 &&
        section(
          "unlearn-work",
          tr("What it learned in your apps"),
          tr("{count} requests, {instant} of them it does without its AI", {
            count: memory.skills.ways,
            instant: memory.skills.instant,
          }),
        ),
      memory.games?.length > 0 &&
        section(
          "unlearn-games",
          tr("Games it learned"),
          memory.games.map((one) => one.name.replace(/-/g, " ")).slice(0, 4).join(", ") + (memory.games.length > 4 ? "…" : ""),
        ),
      prefs.provider === "claude" &&
        section("projects", tr("Projects"), memory.projects?.length ? memory.projects.map(({ name }) => name).slice(0, 4).join(", ") + (memory.projects.length > 4 ? "…" : "") : tr("None yet")),
      prefs.provider === "claude" && toggles(tr("Remember what you copied"), tr("Say “paste the link I copied earlier”. Only in memory, never passwords or keys."), prefs.clips, attempt((on) => set("clips", on))),
      prefs.provider === "claude" && toggles(tr("Show messages before sending"), tr("For six seconds, with a Stop button. You can also say “stop” or “send it”."), prefs.holdSend, attempt((on) => set("holdSend", on))),
      prefs.provider === "claude" && section("copies", tr("Safety copies"), prefs.copies ? copiesLine() : tr("Off")),
      opens(tr("Show the files"), "", () =>
        marvis.invoke("memory", "show").catch(fail),
      ),
      (memory.facts.length > 0 || memory.requests > 0) &&
        section("forget", tr("Forget everything"), ""),
      tip(
        tr(
          "You can also say “remember that…”, “forget that” or “what do you know about me?”. What fits a request goes to {service} with it. Passwords, codes and card numbers are never kept.",
          { service: tr(serviceName(prefs.provider)) },
        ),
      ),
    ];
  },
  projects() {
    return [
      ...(memory.projects || []).map((one) =>
        opens(one.name, [tr(one.lines.length === 1 ? "1 thing" : "{count} things", { count: one.lines.length }), when(one.at)].join(" · "), () => {
          project = one.id;
          go("project");
        }, { dir: "auto" }),
      ),
      tip(tr("Marvis keeps what matters for each project while you work: where its files are, its colors and fonts, what was decided, and the feedback. Say “remember for the shop project that…”, “what do you know about the shop project?”, or “go through your diary and set up my projects”.")),
    ];
  },
  project() {
    const one = memory.projects?.find(({ id }) => id === project);
    if (!one) return [tip(tr("It’s forgotten."))];
    let last;
    return [
      ...one.lines.flatMap((x) => {
        const title = x.title !== last && h(".lab", null, tr((last = x.title)));
        return [
          title,
          opens(x.text, tr("Press to take it out"), quietly(async () => {
            await remembers("line", one.id, x.text);
            go("project");
          }), { dir: "auto" }),
        ];
      }),
      two(
        btn("sec", tr("Forget this project"), quietly(async () => {
          await remembers("project", one.id);
          go("projects");
        })),
      ),
    ];
  },
  copies() {
    return [
      toggles(tr("Keep safety copies"), tr("Before Marvis changes, moves or deletes a file, it keeps how it was."), prefs.copies, attempt((on) => set("copies", on))),
      row(tr("Kept now"), copiesLine()),
      opens(tr("Show the folder"), "", () => marvis.invoke("memory", "copies").catch(fail)),
      tip(tr("Say “bring back the earlier version of the banner”. They stay on {computer} for two weeks, and take 6 GB at most.", { computer: here() })),
      memory.copies?.count > 0 &&
        two(btn("sec", tr("Delete them all"), quietly(async () => {
          await remembers("uncopy");
          go("copies");
        }))),
    ];
  },
  plans() {
    const one = (p) =>
      opens(p.title, p.phrase ? p.does : p.when, () => {
        plan = p;
        go("plan");
      }, { dir: "auto" });
    const spoken = plans.filter((p) => p.phrase);
    const timed = plans.filter((p) => !p.phrase);
    return [
      timed.length > 0 && h(".lab", null, tr("Coming up")),
      ...timed.map(one),
      spoken.length > 0 && h(".lab", null, tr("When you say it")),
      ...spoken.map(one),
      tip(
        tr(
          "Say “remind me at 3 to call Maya”, “set a timer for ten minutes”, “tell me when the render is done”, “when I say start work, open Figma and Spotify” or “every morning at 9, tell me the news”. Marvis has to be running for it. With a timer or alarm set, the computer doesn’t go to sleep by itself for up to 12 hours before.",
        ),
      ),
    ];
  },
  plan() {
    return [
      row(plan.title, plan.when, ""),
      plan.phrase && tip(plan.does),
      two(
        btn(
          "sec",
          tr("Delete"),
          quietly(async () => {
            await planned("drop", plan.id);
            go("plans");
          }),
        ),
        btn("pri", tr("Keep it"), () => go("plans")),
      ),
    ];
  },
  fact() {
    const area = h("textarea.area", {
      "aria-label": tr("What to remember"),
      placeholder: tr("For example: my client Harbor always wants PDF files."),
      maxlength: 300,
      dir: "auto",
    });
    area.value = fact.text;
    return [
      area,
      two(
        fact.id &&
          btn(
            "sec",
            tr("Forget it"),
            quietly(async () => {
              await remembers("forget", fact.id);
              go("memory");
            }),
          ),
        btn(
          "pri",
          tr("Save"),
          quietly(async () => {
            if (area.value.trim() !== fact.text)
              await remembers("keep", fact.id, area.value);
            go("memory");
          }),
        ),
      ),
    ];
  },
  diary() {
    const list = h("div");
    const show = (all) =>
      list.replaceChildren(
        ...(all.length
          ? all.map(({ at, asked, said }) =>
              h(
                ".ln.past",
                { dir: "auto" },
                words(asked, [when(at), said].filter(Boolean).join(" · ")),
              ),
            )
          : [tip(tr("Nothing found."))]),
      );
    show(diary);
    const find = h("input.find", {
      type: "search",
      "aria-label": tr("Search"),
      placeholder: tr("Search"),
      maxlength: 200,
      spellcheck: "false",
    });
    let latest = 0;
    find.oninput = quietly(async () => {
      const mine = ++latest;
      const found = await marvis.invoke("memory", "diary", find.value.trim());
      if (mine === latest) show(found);
    });
    return [
      find,
      list,
      two(
        btn(
          "sec",
          tr("Clear these"),
          quietly(async () => {
            await remembers("clear", "diary");
            go("memory");
          }),
        ),
      ),
    ];
  },
  "unlearn-work"() {
    return [
      row(tr("What it learned in your apps"), tr("{ways} requests and {lessons} notes", { ways: memory.skills?.ways || 0, lessons: memory.skills?.lessons || 0 }), ""),
      tip(tr("Marvis keeps which steps did what you asked, by the names of the buttons, and does them by itself when you ask for the same again. It keeps no pictures, no passwords and nothing from chats. What could cost, send or delete something always goes through its AI. If it did the wrong thing, say “no, not that” right after it.")),
      two(btn("sec", tr("Keep it"), () => go("memory")), btn("pri", tr("Delete it"), quietly(async () => {
        await remembers("unlearn", "work");
        go("memory");
      }))),
    ];
  },
  "unlearn-games"() {
    return [
      ...(memory.games || []).map((one) => row(one.name.replace(/-/g, " "), tr("{plays} rounds, {routes} it can play from memory, {lessons} notes", one), "")),
      tip(tr("After each round Marvis keeps what helps the next time: keys, notes, moves with a name, and the steps that won. A game takes 25 KB at most, and no pictures are kept.")),
      two(btn("sec", tr("Keep it"), () => go("memory")), btn("pri", tr("Delete it"), quietly(async () => {
        await remembers("unlearn", "games");
        go("memory");
      }))),
    ];
  },
  forget() {
    return [
      tip(
        tr(
          memory.skills?.ways || memory.games?.length
            ? "This deletes {things}, {requests}, and what it learned in your apps and games, for good. Marvis can’t bring them back."
            : "This deletes {things} and {requests} for good. Marvis can’t bring them back.",
          {
            things: things(memory.facts.length),
            requests: tr(
              memory.requests === 1 ? "1 request" : "{count} requests",
              { count: memory.requests },
            ),
          },
        ),
      ),
      two(
        btn("sec", tr("Keep them"), () => go("memory")),
        btn(
          "pri",
          tr("Forget everything"),
          quietly(async () => {
            await remembers("clear", "all");
            go("memory");
          }),
        ),
      ),
    ];
  },
  instructions() {
    const area = h("textarea.area", {
      "aria-label": tr("Instructions"),
      placeholder: tr("For example: use metric units, and keep emails short."),
      maxlength: 3000,
      dir: "auto",
    });
    area.value = prefs.preferences;
    return [
      area,
      tip(
        tr("Sent to {service} with your requests. Don’t put passwords here.", {
          service: tr(serviceName(prefs.provider)),
        }),
      ),
      two(
        btn(
          "pri",
          tr("Save"),
          quietly(async () => {
            await set("preferences", area.value);
            go("more");
          }),
        ),
      ),
    ];
  },
  updates() {
    return [
      row("Marvis " + prefs.version, prefs.updateProgress, ""),
      prefs.packaged &&
        toggles(
          tr(prefs.updatesItself ? "Update automatically" : "Check every day"),
          "",
          prefs.automaticUpdates,
          attempt((on) => set("automaticUpdates", on)),
        ),
      two(
        btn(
          "sec",
          tr("Check now"),
          quietly(() => marvis.invoke("checkUpdates")),
        ),
      ),
    ];
  },
};
const titles = {
  ai: ["Your AI", "main"],
  models: ["More models", "ai"],
  chat: ["Local model", "ai"],
  switch: ["Switch AI", "ai"],
  voice: ["Voice", "main"],
  microphone: ["Microphone", "voice"],
  "mute-key": ["Shortcut to mute", "microphone"],
  "talk-key": ["Key to hold", "microphone"],
  skills: ["Skills", "main"],
  found: ["On GitHub", "skills"],
  inside: ["What’s in it", "skills"],
  careful: ["Have a look first", "skills"],
  skill: ["Skill", "skills"],
  speaker: ["How Marvis sounds", "voice"],
  language: ["Language", "voice"],
  memory: ["Memory", "main"],
  fact: ["What Marvis knows", "memory"],
  projects: ["Projects", "memory"],
  project: ["Project", "projects"],
  copies: ["Safety copies", "memory"],
  diary: ["What you asked before", "memory"],
  forget: ["Forget everything", "memory"],
  "unlearn-work": ["What it learned in your apps", "memory"],
  "unlearn-games": ["Games it learned", "memory"],
  plans: ["Reminders and routines", "main"],
  plan: ["Reminder or routine", "plans"],
  ask: ["Ask before", "main"],
  access: ["Access", "main"],
  checks: ["Computer check", "access"],
  shortcut: ["Shortcut", "main"],
  more: ["More", "main"],
  commands: ["What you can say", "more"],
  instructions: ["Instructions", "more"],
  updates: ["Updates", "more"],
};

let recording,
  recorded = "open";
const keyPages = { open: "shortcut", mute: "mute-key", talk: "talk-key" };
const clearShortcut = (which) =>
  quietly(async () => {
    await marvis.invoke("shortcut", "clear", "", which);
    go(keyPages[which]);
  });
function stopRecording(action = "cancel") {
  if (!recording) return;
  recording = null;
  window.removeEventListener("keydown", onShortcutKey, true);
  // Leaving the page resumes the old shortcut. A change registers its own.
  if (action === "cancel") marvis.invoke("shortcut", "cancel").catch(fail);
}
// Electron's names for the keys. The physical key counts, so the shortcut
// stays the same on every keyboard layout.
function keyOf({ code }) {
  if (code === "Space") return "Space";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^F\d{1,2}$/.test(code)) return code;
  return {
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Enter: "Enter",
    Tab: "Tab",
  }[code];
}
function shortcutHint(retry = false) {
  if (prefs.platform !== "darwin")
    return tr("Use Ctrl or Alt with another key.");
  return retry
    ? tr("Hold Control, Option or Command and press another key with it.")
    : tr("Use Control, Option or Command with another key.");
}
async function onShortcutKey(event) {
  event.preventDefault();
  event.stopPropagation();
  if (event.code === "Escape") return go(keyPages[recorded]);
  const key = keyOf(event);
  if (!key || event.repeat) return;
  const held = [
    event.metaKey && (prefs.platform === "darwin" ? "Command" : "Super"),
    event.ctrlKey && "Control",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
  ].filter(Boolean);
  stopRecording("change");
  const result = await marvis
    .invoke("shortcut", "change", [...held, key].join("+"), recorded)
    .catch(() => ({ error: "unsaved" }));
  if (!result?.error) return go(keyPages[recorded]);
  const owner =
    result.owner === "input"
      ? tr("switching keyboards")
      : result.owner === "system" || !result.owner
        ? ""
        : result.owner;
  let warning;
  if (result.error === "unsuitable") warning = recorded === "open" ? shortcutHint(true) : tr("Use Ctrl or Alt with another key, or a function key such as F9.");
  else if (result.error === "unsaved") warning = tr("That didn’t work");
  else
    warning = owner
      ? tr("{app} already uses this one. Pick another.", { app: owner })
      : tr("Another app already uses this one. Pick another.");
  const [title] = titles[keyPages[recorded]];
  const now = { open: prefs.shortcutKeys, mute: prefs.muteKeys, talk: prefs.talkKeys }[recorded];
  draw1(
    title,
    keyPages[recorded],
    caps(result.keys || []),
    tip(warning, "warn"),
    two(
      btn(
        "sec",
        now.length
          ? tr("Keep {keys}", { keys: now.join(" ") })
          : tr("Cancel"),
        () => go(keyPages[recorded]),
      ),
      btn("pri", tr("Try again"), () => recordShortcut(recorded)),
    ),
  );
}
async function recordShortcut(which = "open") {
  if (recording) return;
  recorded = which;
  const request = (recording = marvis.invoke("shortcut", "record"));
  try {
    await request;
  } catch (error) {
    if (recording !== request) return;
    recording = null;
    return fail(error);
  }
  // Back or Close may already have cancelled this particular recording.
  if (recording !== request) return;
  const box = caps([], "rec");
  box.append(tr("Press the keys you want"));
  draw1(
    titles[keyPages[which]][0],
    keyPages[which],
    box,
    tip(which === "open" ? shortcutHint() : tr("Use Ctrl or Alt with another key, or a function key such as F9.")),
    two(btn("sec", tr("Cancel"), () => go(keyPages[which]))),
  );
  window.addEventListener("keydown", onShortcutKey, true);
}

// Draw a page under its title. The main page keeps the bar on top instead.
function draw1(title, back, ...nodes) {
  const main = !title;
  panel.classList.toggle("paged", !main);
  $("settings").replaceChildren(
    ...(main
      ? []
      : [
          h(
            ".head",
            null,
            round("", tr("Back"), "back", () => go(back)),
            h(
              "span",
              { role: "heading", "aria-level": "1", tabindex: "-1" },
              tr(title),
            ),
            round("", tr("Close"), "close", closeSettings),
          ),
        ]),
    ...nodes.flat().filter(Boolean),
  );
}
const positions = new Map();
// The level on the page Microphone. It listens only while that page is open.
const levels = {
  async follow() {
    const wanted =
      page === "microphone" && prefs.voice && !prefs.micMuted && !prefs.pushToTalk
        ? [findMicrophone(prefs.microphones.list, prefs.microphone)?.id, prefs.microphones.usual].join()
        : undefined;
    if (this.now?.wanted === wanted) return;
    this.end();
    if (wanted === undefined) return;
    const mine = (this.now = { wanted, heard: 0 });
    try {
      const mic = await openMicrophone();
      if (this.now !== mine) return mic.getTracks().forEach((track) => track.stop());
      mine.mic = mic;
      mic.getAudioTracks()[0].onended = () => this.now === mine && this.end();
      mine.context = new AudioContext();
      mine.gain = amplified(mine.context, mic);
      const meter = mine.context.createAnalyser();
      meter.fftSize = 2048;
      mine.gain.connect(meter);
      const samples = new Float32Array(meter.fftSize);
      mine.timer = setInterval(() => {
        const node = $("level");
        if (!node) return;
        meter.getFloatTimeDomainData(samples);
        const level = levelOf(samples);
        node.firstChild.style.transform = `scaleX(${level.toFixed(3)})`;
        node.setAttribute("aria-valuenow", String(Math.round(level * 100)));
        if (level > 0.45) mine.heard++;
        if (mine.heard === 4) mine.said = true;
        if (mine.said && $("hears").textContent !== "Marvis hears you") $("hears").textContent = "Marvis hears you";
      }, 60);
    } catch {
      if (this.now === mine && $("hears")) $("hears").textContent = "Marvis can’t open this microphone";
    }
  },
  strength: (value) => levels.now?.gain && (levels.now.gain.gain.value = value / 100),
  end() {
    clearInterval(this.now?.timer);
    this.now?.mic?.getTracks().forEach((track) => track.stop());
    this.now?.context?.close();
    this.now = undefined;
  },
};
function go(next) {
  navigation++;
  checkError = false;
  stopRecording();
  const settings = $("settings");
  const from = page;
  const [title, back] = titles[next] || [];
  if (back === from) positions.set(from, settings.scrollTop);
  page = next;
  draw1(title, back, pages[next]());
  if (next === "microphone") tellMicrophones();
  levels.follow();
  // Fit the page with or without the command bar before scrollTop is clamped.
  // Deeper pages come from the right, and going back comes from the left.
  if (next !== from)
    comeIn(
      settings,
      from && `translateX(${back === from ? 44 : -44}px)`,
    );
  refresh();
  const opener = settings.querySelector(`[data-page="${from}"]`);
  if (opener) {
    opener.focus({ preventScroll: true });
    // scrollIntoView can move the whole document while the native window
    // is growing. Only scroll Settings, keeping the row in the visible area.
    const view = settings.getBoundingClientRect();
    const row = opener.getBoundingClientRect();
    const first = Math.ceil(settings.scrollTop + row.bottom - view.bottom);
    const last = Math.floor(settings.scrollTop + row.top - view.top);
    const saved = positions.get(next) ?? 0;
    settings.scrollTop = Math.min(last, Math.max(first, saved));
    return;
  }
  settings.scrollTop = 0;
  // Start at the search field or the title, so Tab reaches the controls next.
  if (next !== "main")
    settings.querySelector("input.find, [role=heading]").focus();
}
function openSettings(next = "main") {
  if (prefs?.wayland) return;
  closeSheet();
  $("card").dataset.pane = "sheet";
  positions.clear();
  page = "";
  $("settings").hidden = false;
  go(Object.hasOwn(pages, next) ? next : "main");
}
function closeSettings() {
  navigation++;
  checkResults = [];
  stopRecording();
  fadeAway($("settings"));
  $("settings").hidden = true;
  $("settings").replaceChildren();
  panel.classList.remove("paged");
  page = "";
  levels.end();
  refresh();
  input.focus();
}
function settingsBack() {
  const back = titles[page]?.[1];
  if (back) go(back);
  else closeSettings();
}
// Draw the open page again when something changed, but keep the place, what
// is being typed and the focused control.
function applyPrefs(next) {
  prefs = next;
  input.lang = prefs.language === "auto" ? "" : prefs.language;
  useMicrophone();
  refresh();
  if (
    !page ||
    recording ||
    ["instructions", "models", "language", "fact", "diary", "skills", "found", "inside", "careful"].includes(page)
  )
    return;
  const top = $("settings").scrollTop;
  const list = () => [...$("settings").querySelectorAll("button, input")];
  const at = list().indexOf(document.activeElement);
  const [title, back] = titles[page] || [];
  draw1(title, back, pages[page]());
  levels.follow();
  $("settings").scrollTop = top;
  list()[at]?.focus({ preventScroll: true });
}

$("gear").onclick = () =>
  $("settings").hidden ? openSettings() : closeSettings();
// Clicking anywhere else closes Settings, in the bar or in another app. Not
// while that would lose something: text that isn't saved, keys being recorded
// or a permission people are turning on in the system's own settings.
function leaveSettings() {
  if (
    $("settings").hidden ||
    recording ||
    picking ||
    (checking && ["access", "checks"].includes(page))
  )
    return;
  const area = $("settings").querySelector("textarea");
  const saved = page === "fact" ? fact.text : prefs.preferences;
  if (area && area.value !== saved) return;
  if (page === "access" && accessRows().some((r) => r.off)) return;
  closeSettings();
}
window.addEventListener("blur", leaveSettings);
panel.addEventListener("pointerdown", ({ target }) => {
  if (!$("settings").contains(target) && !$("gear").contains(target))
    leaveSettings();
});
marvis
  .invoke("settings")
  .then(async (saved) => {
    setPlatform(saved.platform);
    setUiLanguage(saved.locale);
    applyPrefs(saved);
    // A login launch stays quiet: no microphone, screen or ChatGPT process
    // until the bar is opened and the person asks.
    if (
      !saved.wayland &&
      !saved.startedAtLogin &&
      saved.onboarded &&
      !saved.autoListen &&
      ["chatgpt", "claude"].includes(saved.provider)
    )
      marvis.send("warm");
    settled = true;
    tellMicrophones();
    offer();
    await listenOnOpen();
  })
  .catch(fail);
