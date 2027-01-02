// Simple requests, such as opening, closing or minimizing something, run at once
// without an AI. This only says what a request means. Anything that isn't
// clearly one of these gets null and goes to Claude, so it never guesses.
const { installedApps, plain, short, near } = require("./apps");
const { folders } = require("./commands");
const { named } = require("./controls/cost");
const { afterWake } = require("./wake");
const { mac, keys: keysHere, settingsPage } = require("./on-mac");

const browsers = /^(?:chrome|safari|msedge|firefox|brave|opera|vivaldi|arc|feather|zen|librewolf|chromium)$/i;
const terminals = /^(?:windowsterminal|terminal|iterm2?|ghostty|cmd|powershell|pwsh|conhost|wsl|mintty|alacritty|wezterm|tabby|warp)/i;
// Here “play”, “zoom in” and the like mean the project, not the music.
const studios = /^(?:afterfx|adobe premiere|premiere|photoshop|illustrator|indesign|audition|animate|blender|resolve|figma|ableton|reaper|fl64|obs64|robloxstudio|unity|unrealeditor|code|cursor|devenv)/i;
const calls = /^(?:zoom|teams|ms-teams|discord|slack|webex|skype)/i;
const tabbed = /^(?:explorer|finder|terminal|windowsterminal|notepad|code|cursor|figma|parallax-studio)$/i;

const sites = {
  youtube: "youtube.com", google: "google.com", gmail: "mail.google.com", "google mail": "mail.google.com",
  "google drive": "drive.google.com", "google docs": "docs.google.com", "google sheets": "sheets.google.com",
  "google slides": "slides.google.com", "google calendar": "calendar.google.com", "google maps": "maps.google.com",
  "google translate": "translate.google.com", "google photos": "photos.google.com", github: "github.com",
  figma: "figma.com", behance: "behance.net", dribbble: "dribbble.com", pinterest: "pinterest.com",
  instagram: "instagram.com", facebook: "facebook.com", twitter: "x.com", linkedin: "linkedin.com",
  reddit: "reddit.com", tiktok: "tiktok.com", netflix: "netflix.com", twitch: "twitch.tv", chatgpt: "chatgpt.com",
  canva: "canva.com", notion: "notion.so", vercel: "vercel.com", amazon: "amazon.com", wikipedia: "wikipedia.org",
  "adobe fonts": "fonts.adobe.com", "google fonts": "fonts.google.com",
};
const pages = {
  "wi-?fi|wireless|internet|network": "network-wifi", bluetooth: "bluetooth", "display|screen|monitor": "display",
  "sound|audio|volume": "sound", "battery|power": "powersleep", "windows update|update": "windowsupdate",
  "apps|installed apps": "appsfeatures", "wallpaper|background": "personalization-background",
  "personali[sz]ation|theme": "personalization", mouse: "mousetouchpad", keyboard: "typing", notifications: "notifications",
  "printers?": "printers", language: "regionlanguage", vpn: "network-vpn", storage: "storagesense", "startup apps": "startupapps",
};
// Names people say for programs that call themselves something else.
const also = {
  ae: "after effects", ps: "photoshop", premiere: "premiere pro", vscode: "visual studio code", "vs code": "visual studio code",
  "file explorer": "windows explorer", explorer: "windows explorer", files: "windows explorer", finder: "windows explorer",
  terminal: "windows terminal host", "windows terminal": "windows terminal host", edge: "microsoft edge", chrome: "google chrome",
  ppt: "powerpoint", whatsapp: "whatsapp",
};
if (mac) Object.assign(also, { "file explorer": "finder", explorer: "finder", files: "finder", finder: "finder", terminal: "terminal", "windows terminal": "terminal", settings: "system settings" });
const tens = { ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, half: 50, zero: 0 };

const before =
  /^(?:(?:hey|hi|ok|okay|alright|all right|so|now|and|then|also|please|just|quickly|go ahead and|(?:can|could|would|will) you(?: please| just| quickly)?|i (?:want|need)(?: you)? to|i would like(?: you)? to|i'd like(?: you)? to|let's|help me(?: to)?),? )+/;
const behind = /,? (?:please|for me|right now|now|real quick|quickly|thanks|thank you|tolong)$/;
// The bare words of a request, in small letters.
function bare(input) {
  let text = String(input ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?,…]+$/, "");
  text = afterWake(text).replace(before, "");
  for (let was; was !== text; ) (was = text), (text = text.replace(behind, "").replace(/[.!?,…]+$/, "").trim());
  return text;
}

// The controls in what the helper read: “12 checkbox “Starred” [off]”.
function controls(outline) {
  const found = [];
  for (const line of String(outline || "").split("\n")) {
    const m = /^\s*(\d+) (button|link|field|checkbox|choice|menu item|tab|item|row|option)(?: “(.*?)”)?(?: = “.*”)?(?: \[([a-z, ]+)\])?$/.exec(line);
    if (m) found.push({ ref: +m[1], role: m[2], name: m[3] || "", flags: (m[4] || "").split(", ") });
  }
  return found;
}
const title = (w) => (w.app && !/\.exe$/i.test(w.app) ? w.app.replace(/^(?:Adobe|Microsoft|Google) (?=\p{L})/u, "").replace(/ (?:Host|\d{4})$/, "") : w.exe || w.title);
const cut = (text) => (text.length > 28 ? text.slice(0, 27).trimEnd() + "…" : text);
const isThis = /^(?:it|this|that|this one|that one|(?:this|the|that|my|the current|current)? ?(?:window|app|application|program))$/;
const noise = /^(?:the|my|this|that|our) /;

// The open windows somebody means. Only for certain: one app, by its own name.
function windowsOf(name, view, loose) {
  const said = plain(name.replace(noise, "").replace(/ (?:app|application|window|program)$/, ""));
  if (said.length < 2) return [];
  const want = plain(also[said] || said);
  const names = (w) => [
    ...new Set([short(w.app || ""), plain(w.app || ""), plain(w.exe || ""), ...(/applicationframehost/i.test(w.exe) || !w.app ? [plain(w.title)] : [])]),
  ].filter(Boolean);
  const others = view.windows.filter((w) => names(w).length);
  for (const fits of [
    (n) => n === want || n === said,
    (n) => said.length > 3 && (n.startsWith(want + " ") || n.startsWith(said + " ") || n.startsWith(said + ".")),
    (n) => said.length > 5 && near(n, said, said.length > 8 ? 2 : 1),
  ]) {
    const hits = others.filter((w) => names(w).some(fits));
    if (new Set(hits.map((w) => w.exe)).size === 1) return hits;
    if (hits.length) return [];
  }
  // “Go to Gmail”, when that is what a window shows now.
  if (loose && want.length > 3) {
    const hits = others.filter((w) => String(w.title).split(/ [-–—|·] /).some((part) => plain(part) === want));
    if (hits.length === 1) return hits;
  }
  return [];
}

const kinds = / (?:button|link|tab|menu|folder|check ?box|box|option|icon|page|section|item)$/;
// The one control with that name, if there is no doubt.
function controlOf(name, view, verb) {
  const list = view.controls.filter((c) => c.name && !c.flags.includes("disabled"));
  const said = name.replace(noise, "");
  const roles =
    verb === "toggle" ? /^(?:checkbox|option|button|menu item)$/
      : verb === "open" ? /^(?:button|link|tab|menu item|item)$/
        : /^(?:button|link|tab|menu item|item|checkbox|option)$/;
  const fit = list.filter((c) => roles.test(c.role));
  const tries = [plain(said), plain(said.replace(kinds, ""))].filter((x, i, all) => x.length > 1 && all.indexOf(x) === i);
  for (const want of tries) {
    const tail = (c) => {
      const n = plain(c.name);
      return n.startsWith(want + " ") ? n.slice(want.length + 1) : null;
    };
    for (const test of [
      (c) => plain(c.name) === want,
      // “Sent (3)”, “Save Ctrl+S”.
      (c) => /^(?:\d[\d .,+]*(?:unread|new|items?)?|(?:ctrl|alt|shift|f\d).*|keyboard shortcut .*|\w)$/.test(tail(c) ?? "-"),
      (c) => want.length > 6 && near(plain(c.name), want, want.length > 10 ? 2 : 1),
    ]) {
      const hits = fit.filter(test);
      if (hits.length > 1) return null;
      if (hits.length)
        return { ...hits[0], more: list.some((c) => c.ref !== hits[0].ref && plain(c.name).startsWith(plain(hits[0].name) + " ")) };
    }
  }
  return null;
}

const amount = (words = "") =>
  /\b(\d{1,3})\b/.test(words) ? Math.min(100, +/\b(\d{1,3})\b/.exec(words)[1]) : /little|bit|slightly|tad/.test(words) ? 6 : /lot|much|way|really/.test(words) ? 30 : 12;
const howMuch = "(?: (?:a (?:little(?: bit)?|bit|tad|lot)(?: more)?|by \\d{1,3}(?: ?%| percent)?|more|slightly|much))?";
const sound = "(?:the |my )?(?:volume|sound|audio|music)";
const louder = RegExp(`^(?:(?:turn|make|put|crank) (?:it|that|${sound}) (?:up|louder)|turn up(?: (?:it|${sound}))?|(?:volume|sound) up|(?:raise|increase) ${sound}|louder|(?:it's|it is|that's|${sound} is) (?:way |much |really )?too (?:quiet|low|soft)|i can't hear (?:it|this|that|anything))${howMuch}$`);
const softer = RegExp(`^(?:(?:turn|make|put|bring) (?:it|that|${sound}) (?:down|quieter|softer|lower)|turn down(?: (?:it|${sound}))?|(?:volume|sound) down|(?:lower|decrease|reduce) ${sound}|quieter|softer|(?:it's|it is|that's|${sound} is) (?:way |much |really )?too loud)${howMuch}$`);
const exact = RegExp(`^(?:(?:set|put|turn|change|bring|make) )?(?:up |down )?(?:it|${sound})(?: up| down)?(?: to| at)? (\\d{1,3}|${Object.keys(tens).join("|")})(?: ?%| percent)?$`);
const track = "(?:the |this |that |my )?(?:music|song|track|playback|podcast|spotify)";

const step = (steps, say, more) => ({ steps: [].concat(steps), say, ...more });

// One request, without “and”. `need` is set when only the buttons in the front
// window could tell, and those haven't been read.
function one(text, view, tell) {
  const { front } = view;
  const exe = front?.exe || "";
  const web = browsers.test(exe);
  const here = (how) => ({ do: "window", window: front.window, how });
  const key = (keys, times) => ({ do: "keys", window: front.window, keys: keysHere(keys), ...(times && { times }) });
  const control = (name, verb) => {
    if (!view.controls) return void (tell.need = true);
    return controlOf(name, view, verb);
  };
  let m;
  const press = (name, verb) => {
    const hit = control(name, verb);
    // What pays, sends or deletes gets a second thought from Claude.
    if (!hit || named(hit.name) || (hit.role === "item" && /^(?:explorer|finder)$/i.test(exe))) return null;
    return step({ do: "press", ref: hit.ref }, (verb === "open" ? "Opened " : "Pressed ") + cut(hit.name), { more: hit.more });
  };

  // The clock.
  if (/^(?:what(?:'s| is) the time|what time is it|tell me the time|the time)(?: now)?$/.test(text)) return step([], view.now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
  if (/^(?:what(?:'s| is) (?:the |today's )?date(?: today)?|what day is (?:it|today)(?: today)?|what(?:'s| is) today)$/.test(text))
    return step([], view.now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }));

  // Sound.
  if ((m = exact.exec(text)) && (/volume|sound|audio|music/.test(text) || /%|percent/.test(text))) {
    const level = Object.hasOwn(tens, m[1]) ? tens[m[1]] : +m[1];
    if (level <= 100) return step({ do: "volume", level }, "Volume " + level + "%");
  }
  if (/^(?:max(?:imum)?|full) volume$|^(?:volume|sound) (?:to )?max(?:imum)?$/.test(text)) return step({ do: "volume", level: 100 }, "Volume 100%");
  if (louder.test(text)) return step({ do: "volume", by: amount(text) }, "Louder", { again: true, level: true });
  if (softer.test(text)) return step({ do: "volume", by: -amount(text) }, "Quieter", { again: true, level: true });
  if ((m = /^(un)?mute(?: (?:it|this|that|everything|(?:the |my )?(?:sound|volume|audio|music|computer|pc|laptop)))?$|^(?:turn|switch) (?:off )?the sound(?: (?:off))?$|^silence$/.exec(text))) {
    // In a call, or with a mute button in front, it's about that.
    if (/^(?:un)?mute(?: it| this| that)?$/.test(text)) {
      if (calls.test(exe)) return null;
      const hit = control(text.split(" ")[0]);
      if (tell.need || hit) return null;
    }
    return step({ do: "volume", mute: !m[1] }, m[1] ? "Sound is on" : "Muted");
  }
  if (RegExp(`^(?:pause|stop|hold) ${track}$`).test(text) || (/^pause(?: (?:it|this|that|the video))?$/.test(text) && !studios.test(exe)))
    return step({ do: "volume", media: "pause" }, "Paused", { media: true });
  if (RegExp(`^(?:play|resume|continue|unpause|start) ${track.replace("|spotify", "")}$`).test(text) || (/^(?:play|resume|unpause)$/.test(text) && !studios.test(exe)))
    return step({ do: "volume", media: "play" }, "Playing", { media: true, short: text === "play" });
  if (/^(?:(?:play |go to )?(?:the )?next|skip(?: to)?(?: the)?(?: next)?)(?: this)? (?:song|track|one)$|^skip (?:this )?(?:song|track)$/.test(text)) return step({ do: "volume", media: "next" }, "Next one", { again: true });
  if (/^(?:(?:play |go (?:back )?to )?(?:the )?(?:previous|last)) (?:song|track)$|^go back (?:a|one) (?:song|track)$/.test(text)) return step({ do: "volume", media: "previous" }, "Previous one", { again: true });

  // Everything out of the way.
  if (/^(?:minimi[sz]e|hide) (?:everything|all(?: (?:of )?(?:the |my )?(?:windows?|apps?))?)$|^(?:show|go to)(?: me)? (?:the |my )?desktop$|^clear (?:the |my )screen$/.test(text)) {
    const up = view.windows.filter((w) => !w.minimized);
    return up.length ? step(up.map((w) => ({ do: "window", window: w.window, how: "minimize" })), "Everything is minimized") : step([], "Everything is minimized");
  }
  if (!front) return null;

  // Tabs and pages.
  const tabs = web || tabbed.test(exe);
  if (/^close (?:(?:this|the|that|my)(?: current)? |current )?tab$/.test(text)) return tabs ? step(key("ctrl+w"), "Closed the tab") : null;
  if (/^(?:open )?(?:a )?new tab$/.test(text)) return tabs ? step(key(/^windowsterminal$/i.test(exe) ? "ctrl+shift+t" : "ctrl+t"), "New tab") : null;
  if (/^(?:open )?(?:a )?new window$/.test(text)) return web || /^(?:explorer|finder)$/i.test(exe) ? step(key("ctrl+n"), "New window") : null;
  if (/^(?:reopen|bring back|restore)(?: the| my)?(?: last| closed)*(?: closed)? tab$/.test(text)) return web ? step(key("ctrl+shift+t"), "Reopened the tab") : null;
  if (/^(?:(?:go|switch) to )?(?:the )?next tab$/.test(text)) return tabs ? step(key("ctrl+tab"), "Next tab", { again: true }) : null;
  if (/^(?:(?:go|switch) (?:back )?to )?(?:the )?previous tab$/.test(text)) return tabs ? step(key("ctrl+shift+tab"), "Previous tab", { again: true }) : null;
  if ((m = /^(?:(?:go|switch) to )?(?:the )?(?:tab (?:number )?([1-8])|(first|second|third|fourth|fifth|last) tab)$/.exec(text)))
    return web ? step(key("ctrl+" + (m[1] || { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: 9 }[m[2]])), "Switched tabs") : null;
  if (/^(?:refresh|reload)(?: (?:it|this|(?:the|this) page|the tab|the browser))?$/.test(text)) return web ? step(key("f5"), "Refreshed") : null;
  if ((m = /^go (back|forward)(?: (?:a|one) page)?$|^(?:the )?(previous|next) page$/.exec(text)) && (web || /^(?:explorer|finder)$/i.test(exe)))
    return step(key(/back|previous/.test(text) ? "alt+left" : "alt+right"), /back|previous/.test(text) ? "Went back" : "Went forward");
  if ((m = /^zoom (in|out)(?: (?:a (?:bit|little)|more))?$/.exec(text))) return web ? step(key(m[1] === "in" ? "ctrl+=" : "ctrl+-"), "Zoomed " + m[1], { again: true }) : null;
  if (/^(?:reset (?:the )?zoom|actual size)$/.test(text)) return web ? step(key("ctrl+0"), "Zoom is back to normal") : null;

  // Scrolling.
  if ((m = /^(?:(?:scroll|go|move|page)(?: back)? (up|down)|(up|down))(?: (?:a (?:little(?: bit)?|bit|lot)|more|again|further|(?:one |a )?page))?(?: more)?$/.exec(text)) && !(m[2] && /^\S+$/.test(text))) {
    const how = m[1] || m[2];
    const far = /lot/.test(text) ? 3 : 1;
    return step(Array(far).fill({ do: "scroll", window: front.window, how, ...(/little|bit/.test(text) && { part: 35 }) }), "Scrolled " + how, { again: true });
  }
  if ((m = /^(?:(?:scroll|go|jump|move|take me)(?: back)?(?: all the way)?(?: (?:up|down))?(?: to)? )?(?:the )?(?:very )?(top|bottom|start|beginning|end)(?: of (?:the |this )?(?:page|list|document|chat|window))?$/.exec(text)) && /^(?:scroll|go|jump|move|take)/.test(text)) {
    const how = /top|start|beginning/.test(m[1]) ? "top" : "bottom";
    return step({ do: "scroll", window: front.window, how }, "At the " + how);
  }

  // What the edit menu has everywhere.
  const object = "(?: (?:it|this|that|here|the (?:selection|text|selected text)))?";
  const edits = [
    ["undo(?: (?:it|this|that|the last (?:step|change|thing)))?", "ctrl+z", "Undone", true],
    ["redo(?: (?:it|this|that))?", /^(?:photoshop|afterfx|illustrator|indesign|adobe premiere|figma)/i.test(exe) ? "ctrl+shift+z" : "ctrl+y", "Redone", true],
    ["copy" + object, "ctrl+c", "Copied"], ["cut" + object, "ctrl+x", "Cut"], ["paste" + object, "ctrl+v", "Pasted"],
    ["select (?:all|everything)(?: (?:the )?text)?", "ctrl+a", "Selected everything"],
    ["save(?: (?:it|this|that|(?:the|this|my) (?:file|project|document|work|changes)))?", "ctrl+s", "Saved"],
  ];
  for (const [words, keys, say, again] of edits)
    if (RegExp(`^${words}$`).test(text)) return terminals.test(exe) || !front ? null : step(key(keys), say, { again });

  // Windows.
  // “It” is what the last request was about, unless they have gone elsewhere.
  const meant = (name) => {
    if (!/^(?:it|that|that one)$/.test(name) || !view.touched || view.touched === front) return [front];
    return view.touched.minimized ? [view.touched] : [];
  };
  const targets = (name, loose) => (isThis.test(name) ? meant(name) : windowsOf(name, view, loose));
  const pronoun = (name) => isThis.test(name) && { pronoun: true };
  const arrange = (name, how, say, all) => {
    const list = targets(name);
    if (!list.length || (list.length > 1 && !all)) return null;
    return step(list.map((w) => ({ do: "window", window: w.window, how })), say + " " + cut(title(list[0])), { ...pronoun(name), window: list[0].window });
  };
  if ((m = /^(?:put|place|show|arrange|snap|open|move) (.+?) (?:and|next to|beside) (.+?)(?: side by side)?$/.exec(text)) && /side by side$|next to|beside/.test(text)) {
    const [a, b] = [windowsOf(m[1], view), windowsOf(m[2], view)];
    return a.length === 1 && b.length === 1 && a[0] !== b[0]
      ? step([{ do: "window", window: b[0].window, how: "right" }, { do: "window", window: b[0].window, how: "front" }, { do: "window", window: a[0].window, how: "left" }, { do: "window", window: a[0].window, how: "front" }], "Side by side")
      : null;
  }
  if ((m = /^(?:close|shut|exit out of|get rid of|tutup) (.+)$/.exec(text)) && !/^down\b/.test(m[1])) {
    // Of an app with tabs, “close this” can mean the tab.
    const bare = /^(?:it|this|that|this one|that one)$/.test(m[1]);
    if (bare && tabs && !(view.touched && view.touched !== front)) return null;
    const plan = arrange(m[1], "close", "Closed");
    return plan && bare ? { ...plan, short: true } : plan;
  }
  if ((m = /^(?:minimi[sz]e|hide|put away|tuck away|kecilkan) (.+)$/.exec(text)) || (m = /^put (.+) away$/.exec(text))) return arrange(m[1], "minimize", "Minimized", true);
  if ((m = /^(?:maximi[sz]e|enlarge) (.+)$/.exec(text)) || (m = /^make (.+?) (?:full ?-?screen|bigger|big|full size|fill the screen)$/.exec(text))) return arrange(m[1], "maximize", "Maximized");
  if ((m = /^(?:restore|un-?maximi[sz]e|unminimi[sz]e|bring back) (.+)$/.exec(text)) || (m = /^bring (.+) back$/.exec(text))) {
    const list = targets(m[1]);
    return list.length === 1 ? step([{ do: "window", window: list[0].window, how: "restore" }, ...(list[0].minimized ? [{ do: "window", window: list[0].window, how: "front" }] : [])], cut(title(list[0])) + " is back", { ...pronoun(m[1]), window: list[0].window }) : null;
  }
  if ((m = /^(?:put|move|snap|dock|place|drag|throw) (.+?) (?:(?:on|to|at|in|onto) )?(?:the |my )?(left|right|top|bottom)(?: (?:side|half|part))?(?: of (?:the |my )?(?:screen|monitor))?$/.exec(text))) return arrange(m[1], m[2], "Moved");
  if ((m = /^(?:put|move|send|throw|drag) (.+?) (?:on|to|onto) (?:the |my )?(?:other|second|next) (?:screen|monitor|display)$/.exec(text))) return arrange(m[1], "other screen", "Moved");

  // Searching and typing go on for as long as somebody talks.
  if ((m = /^(?:google|search google for|search (?:the )?(?:web|internet|online)(?: for)?|look up online|search up) (.+)$/.exec(text)) || (m = /^(?:search|search for|find|look up) (.+?) (?:on google|online|on the (?:web|internet))$/.exec(text)))
    return step({ do: "go", text: "https://www.google.com/search?q=" + encodeURIComponent(m[1]) }, "Searching for " + cut(m[1]), { open: true });
  if ((m = /^(?:search youtube for|look on youtube for) (.+)$/.exec(text)) || (m = /^(?:search|search for|find|look up) (.+) on youtube$/.exec(text)))
    return step({ do: "go", text: "https://www.youtube.com/results?search_query=" + encodeURIComponent(m[1]) }, "Searching for " + cut(m[1]), { open: true });
  if ((m = /^search(?: here| this page)?(?: for)? (.+)$/.exec(text)) && !/ (?:in|on|and) /.test(" " + m[1] + " ")) {
    if (!view.controls) return void (tell.need = true);
    const fields = view.controls.filter((c) => /field|choice/.test(c.role) && /\b(?:search|find)\b/i.test(c.name) && !/address|enter .*(?:url|name)|web address/i.test(c.name) && !c.flags.includes("disabled"));
    if (fields.length === 1) return step({ do: "type", ref: fields[0].ref, text: m[1], submit: true }, "Searching for " + cut(m[1]), { open: true });
    if (!fields.length && web) return step({ do: "go", text: "https://www.google.com/search?q=" + encodeURIComponent(m[1]) }, "Searching for " + cut(m[1]), { open: true });
    return null;
  }

  // Opening: a window that is there, then an app, a page here, a folder, a site.
  if ((m = /^(switch(?: over)? to|go (?:back )?to|bring up|pull up|show(?: me)?|focus(?: on)?|jump to|open(?: up)?|launch|start(?: up)?|run|buka|take me to|bring) (.+?)(?: (?:to the front|forward|window))?$/.exec(text))) {
    const verb = m[1];
    const name = m[2].replace(/^(?:up|the|my) /, "");
    const starts = /^(?:open|launch|start|run|buka|bring up|pull up)/.test(verb);
    if (isThis.test(name) || /^(?:a|an|another|new|some|all|every|both|each|one of)\b/.test(name)) return null;
    if ((m = /^(.+?) settings$/.exec(name))) for (const [words, page] of Object.entries(pages)) if (RegExp(`^(?:${words})$`).test(m[1])) return step({ do: "go", text: settingsPage(page) }, "Opening " + cut(m[1]) + " settings");
    const windows = windowsOf(name, view, true);
    if (windows.length) return step({ do: "window", window: windows[0].window, how: "front" }, "Here’s " + cut(title(windows[0])), { window: windows[0].window });
    const folder = name.replace(/ folder$/, "");
    if (folders.includes(folder)) return step({ do: "start", text: folder }, "Opening " + folder);
    const app = !/ (?:folder|tab|button|link|page|menu|file)$/.test(name) && installedApps.find(also[name] || name, !starts);
    const page = controlOf(name, { ...view, controls: view.controls || [] }, "open");
    if (app && !page) return starts || app.short === short(name) ? step({ do: "start", text: app.name }, "Opening " + cut(app.name)) : null;
    // Both an app and something here have that name.
    if (app && page) return null;
    const site = Object.hasOwn(sites, name) ? sites[name] : /^(?:[\w-]+\.)+(?:com|net|org|io|dev|app|co|ai|tv|me|id|my|gg|so|design|studio)(?:\/\S*)?$/.test(name.replace(/ dot /g, ".")) ? name.replace(/ dot /g, ".") : null;
    if (site) return step({ do: "go", text: "https://" + site }, "Opening " + cut(name));
    return press(name, "open");
  }

  // Things in the front window, by their own names.
  if ((m = /^(?:click|press|tap|hit|push|select|choose|pick)(?: on)? (.+)$/.exec(text))) return /^(?:it|this|that|here|there|enter|return|space|escape|esc|tab|delete|backspace|the (?:first|second|third|last|next)\b.*|f\d+|(?:ctrl|control|alt|shift|win|windows)\b.*|(?:the )?(?:up|down|left|right)(?: arrow)?)$/.test(m[1]) ? null : press(m[1]);
  if ((m = /^(?:tick|check|enable|(?:turn|switch) on) (.+)$/.exec(text)) || (m = /^(?:turn|switch) (.+) on$/.exec(text))) return toggled(m[1], "on");
  if ((m = /^(?:untick|uncheck|disable|(?:turn|switch) off) (.+)$/.exec(text)) || (m = /^(?:turn|switch) (.+) off$/.exec(text))) return toggled(m[1], "off");
  return null;

  function toggled(name, to) {
    const hit = control(name, "toggle");
    if (!hit || named(hit.name) || !(hit.flags.includes("on") || hit.flags.includes("off"))) return null;
    const say = cut(hit.name) + " is " + to;
    return hit.flags.includes(to) ? step([], say) : step({ do: "press", ref: hit.ref }, say, { more: hit.more });
  }
}

// What a request means, as steps, or null. `view` is what is open:
// { windows, front, controls?, touched?, last?, now }.
function quick(input, view) {
  const text = bare(input);
  const tell = {};
  view = { now: new Date(), windows: [], ...view };
  if (!text || text.length > 160 || /\n/.test(String(input).trim())) return { plan: null, need: false };
  if (/^(?:again|(?:do|say) (?:it|that) again|(?:a (?:little|bit) )?more|one more(?: time)?|once more|keep going)$/.test(text)) return { plan: view.last?.again ? view.last : null, need: false };
  let plan = one(text, view, tell) || null;
  // Several at once, if every one of them is clear by itself.
  if (!plan && !tell.need && / and | then |, /.test(text)) {
    const parts = text.split(/(?:,? and then |,? then |,? and |, )/).filter(Boolean);
    const plans = [];
    let verb = "";
    let moved = false;
    for (const part of parts.length <= 5 ? parts : []) {
      const words = part.replace(before, "");
      // “Close Chrome and Discord.”
      const got = one(words, view, tell) || (verb && one(verb + " " + words, view, tell));
      if (!got || got.open || got.pronoun) break;
      // After something started or went away, nobody knows yet what is in front.
      if (moved && !got.steps.every((s) => /^(?:window|start|go|volume)$/.test(s.do))) break;
      const at = got.steps.at(-1);
      if (at?.how === "front") view = { ...view, front: view.windows.find((w) => w.window === at.window), controls: undefined };
      moved = at?.how !== "front" && (moved || /^(?:start|go)$/.test(at?.do) || /^(?:close|minimize)$/.test(at?.how));
      verb = /^(?:switch to|go to|open|launch|start|close|minimi[sz]e|hide|maximi[sz]e)\b/.exec(words)?.[0] || verb;
      plans.push(got);
    }
    if (parts.length > 1 && plans.length === parts.length) plan = step(plans.flatMap((p) => p.steps), plans.map((p) => p.say).join(", ").slice(0, 48));
  }
  return { plan, need: !plan && !!tell.need };
}
// Whether the words are surely all of it, so nobody has to wait out the pause.
const whole = (plan) => !!plan && !plan.open && !plan.more && !plan.short;

module.exports = { quick, whole, controls, bare };
