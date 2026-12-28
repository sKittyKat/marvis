const fs = require("node:fs");
const path = require("node:path");
const { Room, once } = require("./speech");
const { Practice } = require("./practice");
const { transcribe, isWake, isOnlyWake, afterWake } = require("./wake");

// Game mode. While a game is in front, spoken words such as “jump” become key
// presses here, without an AI. The words are read on this computer only.

// What the words press in most games. Each game can have its own, from Claude
// or from the person: “when I say heal, press H”.
const usual = {
  jump: "space",
  crouch: "hold ctrl",
  "stand up": "release ctrl",
  prone: "z",
  reload: "r",
  use: "e",
  inventory: "i",
  map: "m",
  shoot: "left mouse",
  "keep shooting": "hold left mouse",
  "stop shooting": "release left mouse",
  aim: "hold right mouse",
  "stop aiming": "release right mouse",
  sprint: "hold shift, hold w",
  "stop running": "release shift",
  forward: "hold w",
  back: "hold s",
  "go left": "hold a",
  "go right": "hold d",
  left: "a 350",
  right: "d 350",
  "step forward": "w 250",
  "step back": "s 250",
  "turn left": "look -450 0",
  "turn right": "look 450 0",
  "turn around": "look 1800 0",
  "look up": "look 0 -250",
  "look down": "look 0 250",
  flashlight: "f",
  melee: "v",
  grenade: "g",
  "next weapon": "wheel -1",
  "previous weapon": "wheel 1",
  menu: "escape",
  confirm: "enter",
};
// Other ways to say them.
const alike = {
  jump: "hop|jump up|leap",
  crouch: "duck|sneak|get down|crouch down",
  "stand up": "get up|stand|uncrouch|stop crouching|stop sneaking",
  prone: "lie down|go prone",
  reload: "reload now|reload the gun|reload my gun",
  use: "interact|open|open it|open the door|open door|close the door|pick up|pick it up|pick that up|grab|grab it|take it|loot|talk",
  inventory: "open inventory|open the inventory|open my inventory|close inventory|close the inventory|bag|open my bag|backpack",
  map: "open map|open the map|close the map|show the map",
  shoot: "fire|attack|hit|hit it|strike|shoot it|swing",
  "keep shooting": "keep firing|keep attacking|auto fire|spray",
  "stop shooting": "stop firing|stop attacking|cease fire|hold fire|hold your fire",
  aim: "aim down sights|zoom in|scope in|scope",
  "stop aiming": "zoom out|scope out|unscope|lower the gun",
  sprint: "run|run forward|start running|start sprinting",
  "stop running": "stop sprinting|slow down",
  forward: "go forward|move forward|walk forward|walk|go|keep going|go ahead|straight ahead|go straight",
  back: "go back|move back|backward|backwards|go backward|go backwards|walk back|back up",
  "go left": "move left|walk left|strafe left|run left",
  "go right": "move right|walk right|strafe right|run right",
  left: "step left",
  right: "step right",
  "step back": "step backward|step backwards",
  "turn left": "look left",
  "turn right": "look right",
  "turn around": "look behind|look behind me|look back|behind me",
  flashlight: "torch|light|lights|flashlight on|flashlight off",
  melee: "knife|punch",
  grenade: "throw grenade|throw a grenade",
  "next weapon": "next gun|switch weapon|switch weapons|change weapon|next item",
  "previous weapon": "last weapon|previous gun|previous item",
  menu: "pause|pause the game|pause game|unpause|open the menu",
  confirm: "enter|accept",
};
const names = new Map(Object.keys(usual).map((name) => [name, name]));
for (const [name, others] of Object.entries(alike)) for (const other of others.split("|")) names.set(other, name);

// The small speech model has one short word to go by. These are what it writes
// for them, and nobody says them to a game.
const misheard = {
  jump: "chang|chang-f|chang fu|chang-fu|zhang|zhong|jiang|ciao|chao|chump|ump|hump|bump|dump|pump|lump|thump|jang|jumped|jumps|jumping|trump|jum|junk|jom",
  crouch: "grouch|krauch|crouched|couch|crutch|crouching",
  forward: "foreword|forwards|for word|four word|forwarded|forwood",
  "go forward": "go forwards|go for word|got forward",
  heal: "heel|heels|he'll|heals|hill|here|hear|peel|heo",
  aim: "aims|ame|ames|a m|aimed|aym|aymf|ayme|i'm|same|fame",
  shoot: "shoots|shute|chute|shout|suit|xu|shu|shoe|shoo|chew",
  reload: "reloaded|re-load|relode|relo|reloade|we load|re load|reloads|reloading",
  walk: "walked|walks|wok|work|woke|book|moog|mooc|moke|smoke",
  stop: "stopped|stops|stuff|stopp|stub",
  back: "bach|bag it|backed",
  right: "write|rights|wright",
  left: "lift|laughed",
  use: "yous|ews",
  loot: "lute|luke",
};
const heardAs = new Map(Object.entries(misheard).flatMap(([word, all]) => all.split("|").map((one) => [one, word])));

const letters = { ay: "a", bee: "b", be: "b", see: "c", sea: "c", dee: "d", ee: "e", he: "e", eff: "f", gee: "g", age: "h", eye: "i", jay: "j", kay: "k", okay: "k", ell: "l", em: "m", en: "n", oh: "o", pee: "p", pea: "p", queue: "q", cue: "q", are: "r", ass: "s", tea: "t", tee: "t", you: "u", "double you": "w", "double u": "w", ex: "x", why: "y", zed: "z", zee: "z" };
const digits = { zero: "0", one: "1", won: "1", two: "2", tooth: "2", to: "2", too: "2", three: "3", four: "4", for: "4", five: "5", six: "6", seven: "7", eight: "8", ate: "8", nine: "9", ten: "0" };
const keys = { spacebar: "space", "space bar": "space", space: "space", shift: "shift", control: "ctrl", ctrl: "ctrl", alt: "alt", tab: "tab", enter: "enter", return: "enter", escape: "escape", esc: "escape", backspace: "backspace", delete: "delete", insert: "insert", home: "home", end: "end", "page up": "pageup", "page down": "pagedown", "caps lock": "capslock", up: "up", down: "down", "up arrow": "up", "down arrow": "down", "left arrow": "left", "right arrow": "right", "arrow up": "up", "arrow down": "down", "arrow left": "left", "arrow right": "right", "left click": "left mouse", "right click": "right mouse", click: "left mouse", "middle click": "middle mouse", "left mouse": "left mouse", "right mouse": "right mouse", "middle mouse": "middle mouse", "left mouse button": "left mouse", "right mouse button": "right mouse", "mouse wheel": "middle mouse" };
function keyNamed(text) {
  const said = text.replace(/^(?:the|key|letter|number)\s+/g, "").replace(/\s+(?:key|button)$/, "");
  if (Object.hasOwn(keys, said)) return keys[said];
  if (/^[a-z0-9]$/.test(said)) return said;
  const f = /^f\s?-?(\d{1,2}|[a-z]+)$/.exec(said);
  const n = f && (+f[1] || +digits[f[1]]);
  if (n >= 1 && n <= 12) return "f" + n;
  if (Object.hasOwn(letters, said)) return letters[said];
  if (Object.hasOwn(digits, said)) return digits[said];
}

// “hold w, space, wait 200” as steps. Undefined if any of it makes no sense.
const plainKey = /^(?:(?:ctrl|shift|alt)\+)?(?:[a-z0-9]|f\d{1,2}|num\d|space|shift|ctrl|alt|tab|enter|escape|backspace|delete|insert|home|end|pageup|pagedown|capslock|up|down|left|right|[,./;'[\]=`\\-]|(?:left|right|middle|back|forward) mouse)$/;
function steps(control) {
  const all = String(control ?? "").toLowerCase().trim().split(/\s*,\s+/).filter(Boolean);
  const acts = [];
  for (const one of all) {
    const look = /^look (-?\d{1,5}) (-?\d{1,5})$/.exec(one);
    const wheel = /^wheel (-?\d{1,2})$/.exec(one);
    const wait = /^wait (\d{1,5})$/.exec(one);
    const press = /^(?:(hold|release) )?(.+?)(?: (\d{2,5}))?$/.exec(one);
    if (look) acts.push({ do: "look", x: +look[1], y: +look[2], ms: 130 });
    else if (wheel) acts.push({ do: "wheel", y: +wheel[1] });
    else if (wait) acts.push({ do: "wait", ms: Math.min(5000, +wait[1]) });
    else if (press && plainKey.test(press[2])) acts.push({ do: press[1] || "tap", key: press[2], ...(!press[1] && press[3] && { ms: Math.min(5000, +press[3]) }) });
    else return;
  }
  return acts.length && acts.length <= 12 ? acts : undefined;
}
// Nobody walks forward and back at once.
const against = { w: "s", s: "w", a: "d", d: "a" };
const free = (acts) => acts.flatMap((act) => (act.do === "hold" && against[act.key] ? [{ do: "release", key: against[act.key] }, act] : [act]));

const tidy = (text) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^\p{L}\p{N}'\s,-]+/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .replace(/^(?:(?:and|then|now|okay|ok|please|quick|quickly|just|can you|could you)[\s,]+)+(?=\S)/, "")
    .replace(/[\s,]+(?:please|now|quickly|quick|again)$/, "")
    .replace(/^\S{0,4} ?\S{0,6}invent[oa]?r(?:y|ies)$/, "inventory");
const stops = /^(?:stop|halt|freeze|whoa|stand still|stop moving|stop walking|stop it|stop that|let go|let go of everything|release everything|don't move)$/;
const on = /^(?:(?:turn|switch)(?:ed|es|s|ing)? on |start |enter |begin |go into )?(?:the )?(?:game|gaming|games) mode(?: on)?$/;
const off = /^(?:(?:turn|switch)(?:ed|es|s|ing)? off |stop |end |exit |leave |quit |close )(?:the )?(?:game|gaming|games) mode$|^(?:game|gaming|games) mode off$/;
// The small speech model also writes “gimmod” or “gamemode”.
const spelled = /\b(?:g[aei]+m+(?:e|ing|es)?|gain|came)[ -]?m[aou]+l?de?\b/;
function mode(text, playing = false) {
  const said = tidy(text).replace(spelled, "game mode").replace(/^(?:let's|let us) play(?: (?:a|the|this) game)?$/, "game mode");
  if (off.test(said)) return "off";
  // With a game in front, whatever sounds like “… mode” is this: it also hears “key mode”.
  if (on.test(said) || (playing && /^(?!dark|light|night|quiet|silent|sleep|focus|full|safe|story|easy|hard|photo|build|creative|survival|edit)[a-z]{2,6} mode$/.test(said))) return "on";
}

// Whether somebody could play this. Stores keep their games in folders of their
// own, which names more games than any list.
const stores = /[\\/](?:steamapps[\\/]common|epic games|gog galaxy[\\/]games|gog games|xboxgames|riot games|hoyoplay|ubisoft game launcher[\\/]games|ea games|origin games|battle\.net|world of warcraft|overwatch|itch|roblox|minecraft|\.minecraft|playnite|amazon games)[\\/]/i;
const known = /^(?:robloxplayer.*|javaw|minecraft.*|solitaire|osu!?|retroarch|dolphin|pcsx2.*|rpcs3|ryujinx|cemu|ppsspp.*|duckstation.*|scummvm|dosbox.*|love|marvis-test-game)$/i;
const notGames = /[\\/](?:wallpaper_engine|blender|asobi|steamworks shared|steamvr|obs-studio|aseprite|rpg maker[^\\/]*|soundpad|voicemod|launcher)[\\/]|[\\/](?:epicgameslauncher|steam|steamwebhelper|battle\.net|riotclient[^\\/]*|robloxstudio[^\\/]*|unitycrashhandler\d*|gog ?galaxy|hyp|crashreport[^\\/]*)\.exe$/i;
const looksLikeGame = ({ path: file = "", exe = "" }) => !notGames.test(file) && (stores.test(file) || known.test(exe));

const line = (text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
const spoken = (seconds) => {
  const n = Math.max(1, Math.round(seconds));
  return n < 90 ? `${n} ${n === 1 ? "second" : "seconds"}` : `${Math.round(n / 60)} minutes`;
};
// “Play”, “you play”, “can you take over?”: Marvis should play, in whatever words.
const plays = new RegExp(
  "^(?:(?:ok|okay|now|please|hey|and|just|so|well|alright|all right|come on)[, ]+)*" +
    "(?:(?:can|could|would|will|why don't) you (?:please |just |maybe |now )?|i(?:'d| would)? (?:want|need|like) you to |(?:go(?: ahead)?(?: and)?|start|keep(?: on)?|continue|try|carry on) )?(?:to )?(?:you )?(?:just |please )?" +
    "(?:play(?:ing)?(?: (?:it|this|that|on|along|again|a bit|(?:the|this|my|a|that) (?:whole )?(?:game|round|level|match|one|rest|mission|fight|part)))?|take (?:over|control|the controls)|(?:it's |it is )?your turn(?: to play)?)" +
    "(?: (?:for me|with me|yourself|by yourself|on your own|alone|now|please|instead|from here|again|for a (?:while|bit|minute)|(?:until|till|while|for|and|as) .{1,80}))*$",
);
const desk = /^(?:explorer|marvis|discord|applicationframehost|searchhost|windowsterminal|code|claude)$/i;
const watching = /^(?:chrome|msedge|firefox|opera|brave|vivaldi|vlc|mpv|mpc-.*|potplayer.*|spotify|microsoft\.media\.player|music\.ui|video\.ui|netflix|wmplayer|powerpnt)$/i;

const bytes = 640;
class Games {
  // `call` gets somebody who says Marvis's name, `tell` what they should hear.
  constructor({ engine, file, call, tell, risk = () => false, byName = () => false, stopped, changed, fronted, escaping, raise, remembers = () => true, read = transcribe, now = Date.now }) {
    Object.assign(this, { engine, file, call, tell, risk, byName, stopped, changed, fronted, escaping, raise, read, now });
    this.on = false;
    this.front = undefined;
    this.asked = new Set();
    this.practice = new Practice(path.join(path.dirname(file), "games"), { on: remembers, now });
    this.data = {};
    try {
      const read = JSON.parse(fs.readFileSync(file, "utf8"));
      if (read && typeof read === "object" && !Array.isArray(read)) this.data = read;
    } catch {}
    // “left” is another window, “taken” is a key or button of theirs.
    engine.event = ({ event }) => this.stopped?.(event);
    this.room = new Room();
    this.rest();
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + ".new", JSON.stringify(this.data, null, 1));
    fs.renameSync(this.file + ".new", this.file);
  }
  start() {
    if (!this.engine.available || this.timer) return;
    this.timer = setInterval(() => this.look(), 700);
    this.timer.unref?.();
    this.look();
  }
  close() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.engine.close();
  }
  // Which window is in front. This also tells the program that presses the keys
  // that Marvis is still there. Without it, it lets go of all of them.
  async look() {
    if (this.looking) return this.looking;
    return (this.looking = this.engine
      .ask("front", {}, { limit: 3000 })
      .then((front) => {
        // They write to Marvis. The game is still the one behind it.
        this.behind = /^marvis$/i.test(front.exe || "") && !!this.front?.window;
        if (this.behind) return this.front;
        const same = this.front?.window === front.window;
        this.front = front;
        if (!same) this.rest();
        if (!same) this.fronted?.();
        return front;
      })
      .catch(() => (this.front = undefined))
      .finally(() => (this.looking = undefined)));
  }
  own(front = this.front) {
    return front?.exe ? this.data[front.exe.toLowerCase()] : undefined;
  }
  get game() {
    const { front } = this;
    return front?.window && front.exe && (looksLikeGame(front) || this.own()?.game || this.lent === front.window) ? front : undefined;
  }
  get name() {
    return (this.game?.title || this.game?.exe || "").replace(/\s+/g, " ").trim().slice(0, 60);
  }
  // Every word is for the game now, and needs no name in front of it.
  get listening() {
    return this.on && !!this.game;
  }
  // A game with anti-cheat is never played by Marvis itself.
  get guarded() {
    return !!this.game?.guarded;
  }
  // Whether they want Marvis to play. A program it doesn't know counts for this
  // one request if they call it a game, or if it fills the screen.
  asksToPlay(text) {
    const said = tidy(text);
    if (!plays.test(said)) return false;
    if (this.game) return true;
    const { front } = this;
    if (!front?.window || !front.exe || desk.test(front.exe) || notGames.test(front.path || "")) return false;
    if (!/\bgame\b/.test(said) && (!front.full || watching.test(front.exe))) return false;
    this.lent = front.window;
    return true;
  }
  // Turns it on for the game in front, or says why not.
  async begin() {
    const front = await this.look();
    if (!front?.window || !front.exe) return "Open your game first, then say “game mode”.";
    if (!this.game) {
      if (notGames.test(front.path || "") || /^(?:explorer|chrome|msedge|firefox|marvis|discord|applicationframehost|searchhost|windowsterminal|code|claude)$/i.test(front.exe)) return "Go to your game first, then say “game mode”.";
      // They say it's a game, and they should know.
      this.data[front.exe.toLowerCase()] = { ...this.own(front), game: true };
      this.save();
    }
    this.on = true;
    this.rest();
    this.changed?.(true);
    if (!this.guarded) return "Game mode is on.";
    return this.risk()
      ? "Game mode is on. This game has anti-cheat, so I only press one key for each thing you say, and I won’t play it by myself."
      : "This game has anti-cheat, so I press nothing in it. You can allow spoken keys under Settings, Voice. Your account could be banned for it.";
  }
  end() {
    const was = this.on;
    this.on = false;
    this.rest();
    this.halt();
    if (was) this.changed?.(false);
    return "Game mode is off.";
  }
  // The request is over. What Claude held down goes up again.
  // `words` is what Marvis had said so far. It can have won before somebody
  // went to another window.
  over(words) {
    this.lent = this.note = undefined;
    if (!this.playing) return;
    this.playing = false;
    this.practice.finish(words);
    this.halt();
  }
  halt() {
    this.engine.child && this.engine.ask("stop", {}, { limit: 2000 }).catch(() => {});
  }

  // What the words press in this game, as steps. Undefined if they are no command.
  command(text, again = true) {
    const said = tidy(text);
    if (!said || said.length > 80) return;
    if (stops.test(said) || heardAs.get(said) === "stop") return { stop: true, acts: [] };
    if (again && this.last && /^(?:again|do it again|do that again|once more|one more time|same again|repeat|repeat that)$/.test(said)) return { acts: this.last };
    const one = this.one(said);
    if (one) return { acts: free(one) };
    // “Jump and shoot”, if every part of it is clear.
    const parts = said.split(/(?:,? and then |,? then |,? and |, )/).filter(Boolean);
    if (parts.length < 2 || parts.length > 5) return;
    const all = parts.map((part) => this.one(part.trim()));
    if (all.every(Boolean)) return { acts: free(all.flat()) };
  }
  one(said) {
    const times = /^(.+?) (once|twice|two times|three times|four times|five times|\d{1,2} times|(?:for )?(?:a|one|two|three|four|five|\d{1,2}) seconds?)$/.exec(said);
    if (times) {
      const n = { once: 1, twice: 2, a: 1, ...Object.fromEntries(Object.entries(digits).map(([word, digit]) => [word, +digit])) };
      const first = times[2].replace(/^for /, "").split(" ")[0];
      const many = n[first] ?? +first;
      const acts = this.one(times[1]);
      if (!acts || !(many >= 1) || many > 20) return;
      if (/second/.test(times[2])) return acts.length === 1 && acts[0].key ? [{ do: "tap", key: acts[0].key, ms: many * 1000 }] : undefined;
      return acts.length * many > 24 ? undefined : Array.from({ length: many }, (_, i) => [...(i ? [{ do: "wait", ms: 60 }] : []), ...acts]).flat();
    }
    const mine = this.own()?.keys || {};
    const move = !this.guarded && this.game && this.practice.move(this.game.exe, said);
    if (move && !move.rules) return move.acts;
    for (const word of [said, heardAs.get(said)]) {
      if (!word) continue;
      if (Object.hasOwn(mine, word)) return steps(mine[word]);
      const name = names.get(word);
      if (name) return steps(Object.hasOwn(mine, name) ? mine[name] : usual[name]);
    }
    const key = /^(press|hit|tap|push|hold down|hold|keep holding|release|let go of|click)\s+(.+)$/.exec(said);
    if (key) {
      const how = /hold/.test(key[1]) ? "hold" : /release|let go/.test(key[1]) ? "release" : "tap";
      const named = keyNamed(key[2]);
      if (named) return [{ do: how, key: named }];
      const acts = this.one(key[2]);
      return acts?.length === 1 && acts[0].key ? [{ do: how, key: acts[0].key }] : undefined;
    }
    // “Weapon two”, “slot 3”, or only the number.
    const slot = /^(?:(?:weapon|slot|item|number|gun|switch to|equip) )?(?:weapon |slot |item |number )?([a-z]+|\d)$/.exec(said)?.[1];
    if (slot && /^\d$/.test(digits[slot] ?? slot) && !/^(?:to|too|for|won|ate)$/.test(said)) return [{ do: "tap", key: digits[slot] ?? slot }];
    if (Object.hasOwn(keys, said) && !/^(?:up|down|home|end|return|delete|insert)$/.test(said)) return [{ do: "tap", key: keys[said] }];
  }
  // “When I say heal, press H.” Kept for this game only.
  teach(text) {
    if (!this.game) return;
    const said = tidy(text).replace(/,/g, "");
    const [, words, control] =
      /^(?:when(?:ever)?|if) i say (.+?) (?:you )?((?:press|hold|hit|tap|push|click|do) .+)$/.exec(said) ||
      /^(?:set|change|map|bind|put) (.+?) (?:to|on|onto) (?:the )?(.+)$/.exec(said) || [];
    // “Heal, press” also comes out as “he or press”.
    const word = words?.replace(/[“”"']/g, "").replace(/ (?:or|and|to|you|just)$/, "").replace(/^(?:he|hee|heel|heals|hill)$/, "heal").trim();
    if (!word || word.length > 30) return;
    const acts = this.one(control.replace(/^do /, "")) || (keyNamed(control) && [{ do: "tap", key: keyNamed(control) }]);
    if (!acts) return;
    this.learn({ [word]: acts.map((act) => (act.do === "tap" ? act.key : act.do === "look" ? `look ${act.x} ${act.y}` : act.do === "wheel" ? `wheel ${act.y}` : `${act.do} ${act.key}`)).join(", ") });
    return `Okay. In this game, “${names.get(word) || word}” is ${acts.map((act) => (act.do === "tap" ? "" : act.do + " ") + (act.key ?? "")).join(", ").trim().toUpperCase()}.`;
  }
  // The keys of this game. Only what can be pressed is kept.
  learn(all, mine = true) {
    const { game } = this;
    if (!game || !all || typeof all !== "object") return 0;
    const own = this.own() || {};
    const kept = { ...own.keys };
    let count = 0;
    for (const [word, control] of Object.entries(all).slice(0, 80)) {
      const said = tidy(word);
      const name = names.get(said) || said;
      if (!said || said.length > 30 || stops.test(said) || mode(said) || !steps(control)) continue;
      // What the person chose stays.
      if (!mine && own.mine?.includes(name)) continue;
      kept[name] = String(control).toLowerCase().trim();
      count++;
    }
    const chosen = mine ? [...new Set([...(own.mine || []), ...Object.keys(all).map((word) => names.get(tidy(word)) || tidy(word))])].slice(-80) : own.mine;
    this.data[game.exe.toLowerCase()] = { ...own, title: this.name, keys: kept, ...(chosen && { mine: chosen }), ...(!mine && count && { learned: true }) };
    this.save();
    return count;
  }

  // Words somebody said while the game was in front. Says whether they were for it.
  heard(text) {
    const wants = mode(text, !!this.game);
    if (wants) {
      if (wants === "off") this.tell?.(this.end());
      else this.begin().then((words) => this.tell?.(words, true));
      return true;
    }
    if (!this.game) return false;
    const taught = this.teach(text);
    if (taught) {
      this.tell?.(taught);
      return true;
    }
    const found = this.command(text);
    if (!found) return false;
    if (found.stop) {
      this.halt();
      this.stopped?.("said");
      return true;
    }
    if (this.guarded && !this.risk()) {
      if (this.warned !== this.front.exe) this.tell?.("This game has anti-cheat, so I press nothing in it. You can allow spoken keys under Settings, Voice.");
      this.warned = this.front.exe;
      return true;
    }
    this.last = found.acts;
    this.press(found.acts);
    return true;
  }
  press(acts) {
    const { window } = this.game;
    this.pressed = this.now();
    if (this.guarded && acts.filter((act) => act.do !== "release").length > 1) return this.tell?.("One key at a time in this game.");
    const back = acts.some(({ key }) => key === "escape") && this.escaping?.();
    return this.engine.ask("do", { window, acts, spoken: true, risk: !!this.risk() }, { limit: 40000 }).catch((error) => {
      if (!/^(?:Stopped|Cancelled|The game isn’t)/.test(error.message)) this.tell?.(error.message);
    }).finally(() => back && back());
  }

  // What Claude does in the game: presses, watches and looks. Gives back words and a picture.
  async play({ acts, rules, seconds, look = true, keys: controls, move, save, aim, learn, forget, end } = {}, signal) {
    await this.look();
    if (this.behind && this.game && !this.guarded) {
      await this.raise?.(this.game.window)?.catch(() => {});
      await this.look();
    }
    const { game } = this;
    if (!game) return { text: "No game is in front. Bring it to the front first, or tell them to." };
    const said = [];
    if (controls) said.push(`${this.learn(controls, false)} controls are kept for this game.`);
    // That level or round is over, and the next one is a route of its own.
    if (end && this.practice.run) {
      this.practice.finish("", end);
      this.practice.begin(game.exe, this.wanted);
    }
    if (aim || learn || forget) said.push(`${this.practice.learn(game.exe, { aim, learn, forget })} notes are kept for this game.`);
    if (this.guarded) {
      return { text: [...said, "This game has anti-cheat or is played online against others. Marvis doesn’t play it by itself, and there is no way around that. Nothing was pressed. Say so in one sentence, and offer what does work: spoken keys if they turned them on, and answers about the game."].join(" ") };
    }
    this.playing = true;
    // Escape opens the game’s menu now, so it can’t also stop Marvis.
    this.escaping?.();
    const ask = (op, more, limit = 5000) => this.engine.ask(op, { window: game.window, ...more }, { signal, limit });
    try {
      if (move) {
        const known = this.practice.move(game.exe, move);
        if (!known) return { text: `There is no move “${line(move)}”. ${this.practice.about(game.exe)}` };
        ({ acts, rules, seconds } = { ...known, acts: [...known.acts, ...(acts || [])] });
      }
      const pressed = Array.isArray(acts) && acts.length > 0;
      const before = pressed || rules?.length ? (await ask("print")).print : undefined;
      if (Array.isArray(rules)) {
        const { before } = await ask("watch", { rules, ms: Math.min(60, Math.max(1, +seconds || 15)) * 1000 });
        const fired = Object.entries(before || {}).map(([name, times]) => `${name}: ${times}×`);
        said.push(rules.length ? "The rules run now." + (fired.length ? ` The ones before fired: ${fired.join(", ")}.` : "") : "No rules run any more.");
      }
      if (Array.isArray(acts) && acts.length) {
        if (acts.length > 60) return { text: "Give at most 60 steps in one call." };
        await ask("do", { acts: free(acts) }, 65000);
        said.push("All of it was pressed.");
        if (save?.name && this.practice.keepMove(game.exe, save, { acts, rules, seconds })) said.push(`“${line(save.name)}” is kept as a move.`);
      }
      const { jpeg, black, w, h, fired, print } = look ? await ask("see", {}) : before ? await ask("print") : {};
      if (before) this.practice.saw(game.exe, { before, after: print, acts, rules, seconds });
      if (!look) return { text: said.join(" ") || "Nothing to do." };
      const times = Object.entries(fired || {}).map(([name, n]) => `${name}: ${n}×`);
      if (times.length) said.push("Rules so far: " + times.join(", ") + ".");
      if (black) said.push("The picture is black. The game may be in exclusive full screen. Tell them to set it to borderless or windowed.");
      return { text: [...said, `The game now (${w}×${h}). Places are 0 to 1000 across and down.`].join(" "), image: "data:image/jpeg;base64," + jpeg };
    } catch (error) {
      if (signal?.aborted) throw error;
      return { text: [...said, error.message, "Stopped." === error.message ? "They took over or told it to stop. End now." : ""].filter(Boolean).join(" ") };
    }
  }
  // Marvis has its last words for the request, which say how the game went.
  ended(words) {
    if (!this.playing) return;
    this.practice.finish(words);
  }
  // Whether it can play this without an AI, at least from the beginning.
  knows(text) {
    const { game } = this;
    if (!game || game.guarded) return false;
    return this.practice.knows(game.exe, this.wish(text));
  }
  // “Play” is always the same request. Others are known by their own words.
  wish(text) {
    return plays.test(tidy(text)) ? "" : tidy(text);
  }
  // Plays what it knows by heart, and checks after each step that the game looks
  // as it did then. Gives back what it says if that was all, or how far it came.
  async byHeart(text, { signal, alive = () => true }) {
    await this.look();
    if (this.behind && this.game && !this.guarded) {
      await this.raise?.(this.game.window)?.catch(() => {});
      await this.look();
    }
    const { game, practice } = this;
    if (!game || game.guarded) return {};
    const asked = this.wish(text);
    const ask = (op, more, limit = 5000) => this.engine.ask(op, { window: game.window, ...more }, { signal, limit });
    const print = async () => (await ask("print")).print;
    practice.begin(game.exe, asked);
    const from = this.now();
    const done = [];
    let steps = 0;
    try {
      let now = await print();
      for (let found; done.length < 20 && (found = practice.route(game.exe, now, asked, done)); ) {
        const { route } = found;
        const start = this.now();
        const tried = found.at === 0 ? practice.shorter(route) : undefined;
        this.playing = true;
        this.escaping?.();
        for (let at = found.at; at < route.steps.length; at++) {
          if (!alive()) return {};
          const step = route.steps[at];
          const acts = step.acts.map((act, j) => (tried?.i === at && tried.j === j ? { ...act, ms: tried.ms } : act));
          // A pause at the end is over as soon as it looks right.
          let rest = 0;
          while (acts.at(-1)?.do === "wait") rest += acts.pop().ms || 0;
          if (step.rules) await ask("watch", { rules: step.rules, ms: Math.min(60, Math.max(1, +step.seconds || 15)) * 1000 });
          const before = now;
          if (acts.length) await ask("do", { acts: free(acts) }, 65000);
          let landed;
          for (const end = this.now() + rest + 700; ; ) {
            now = await print();
            if ((landed = practice.landed(route, at, now)) || this.now() > end || !alive()) break;
            await new Promise((go) => setTimeout(go, 40));
          }
          if (!alive()) return {};
          steps++;
          practice.saw(game.exe, { before, after: now, acts: step.acts, rules: step.rules, seconds: step.seconds });
          if (landed) {
            practice.loosen(step, before);
            continue;
          }
          if (found.at === 0) practice.played(game.exe, route, { tried, at });
          return { steps, note: `You know this game. From memory you did ${steps} ${steps === 1 ? "step" : "steps"} of what worked before. Then it looked different than last time. Go on from the picture.` };
        }
        const seconds = Math.round((this.now() - start) / 100) / 10;
        const before = practice.played(game.exe, route, { seconds, tried });
        done.push(route);
        done.said = seconds < before - 0.4 ? `Done, in ${spoken(seconds)}. That’s ${spoken(before - seconds)} faster than before.` : `Done again, in ${spoken(seconds)}.`;
      }
      if (!done.length) return {};
      practice.run = undefined;
      return { steps, said: done.length === 1 ? done.said : `Done, in ${spoken((this.now() - from) / 1000)}.` };
    } catch (error) {
      if (signal?.aborted || !alive()) return {};
      return { steps, note: steps ? `From memory you did ${steps} steps, then this went wrong: ${error.message}` : "" };
    }
  }
  // The game right now, so that Claude sees it with the request itself.
  async picture(signal) {
    const { game } = this;
    if (!game || game.guarded || this.behind) return;
    const { jpeg, black, w, h } = await this.engine.ask("see", { window: game.window }, { signal, limit: 3000 }).catch(() => ({}));
    if (jpeg && !black) return { image: "data:image/jpeg;base64," + jpeg, text: `The game now (${w}×${h}). Places are 0 to 1000 across and down.` };
  }
  // What Claude should know about the game in front of a request.
  about(text = "") {
    const play = this.asksToPlay(text);
    const { game } = this;
    if (!game) return "";
    if (this.guarded) return `They are in a game: ${this.name}. It has anti-cheat or is played online against others, so never press or click anything in it, with any tool. Answering questions about it is fine.`;
    const own = this.own();
    const known = this.practice.about(game.exe);
    // What was played from memory a moment ago belongs to the same game.
    if (text) {
      this.wanted = this.wish(text);
      if (!this.note) this.practice.begin(game.exe, this.wanted);
    }
    return (
      `They are in a game: ${this.name} (${game.exe}). For anything in it use only the game tool, not apps or desktop.` +
      (own?.learned ? ` Its keys: ${JSON.stringify(own.keys)}.` : " Its keys aren’t known yet. If you know its default ones, give them in keys with your first call.") +
      (known ? `\nYour own notes from playing it before, which are only about how to play it:\n${known}\n` : "") +
      (text && this.note ? ` ${this.note}` : "") +
      (play ? " They want you to play it yourself now. Don’t ask what to do. Look first, work out the aim from the picture, then go on call after call until it is won, lost or they stop you. Put as much as you can into each call. If something isn’t known yet, such as how far a key goes in 100 ms, measure it once. Give what helps the next time with learn, in any call, and a round of steps that comes back again and again with save. At the end say whether it was won or lost. Never delete or overwrite a save." : "")
    );
  }

  rest() {
    this.asking?.controller.abort();
    this.asking = undefined;
    this.parts = [];
    this.active = this.fresh = this.called = this.missed = this.teaching = false;
    this.loud = this.quiet = this.sound = 0;
  }
  // 20 ms of sound at 16 kHz.
  audio(data) {
    const block = Buffer.from(data);
    if (block.length !== bytes) return;
    const loud = this.room.loud(block, !this.active);
    this.parts.push(block);
    if (!this.active) {
      if (this.parts.length > 12) this.parts.shift();
      this.loud = loud ? this.loud + 1 : 0;
      if (this.loud < 3) return;
      this.active = this.fresh = true;
      this.sound = 3;
      this.quiet = 0;
      return;
    }
    if (loud) {
      this.sound++;
      this.fresh = true;
      this.called = this.missed = this.teaching = false;
    }
    this.quiet = loud ? 0 : this.quiet + 1;
    // A tenth of a second without sound is the end of a command.
    // One reading at a time: a cancelled one can spoil the next.
    if (this.fresh && !this.asking && this.sound >= 5 && this.quiet >= 5 && this.parts.length <= 220) this.listen();
    // “Back” and “stop” end in a sound that comes late and soft. If the first
    // look found no command, there is a second one with that in it.
    if (this.missed && this.quiet >= 11 && !this.asking) this.listen();
    // “When I say heal, press H” has a pause in it. Read in pieces, the letter
    // comes out wrong, so this one waits for its end.
    if (this.teaching && this.quiet >= 20 && !this.asking) this.listen();
    // Only the name, and nothing after it: they want the bar.
    if (this.called && this.quiet >= 30) return this.wake(this.called);
    if (this.quiet >= 40 && !this.asking) this.rest();
    // Somebody talks on and on. That isn't for the game.
    if (this.parts.length > 400) this.rest();
  }
  wake(text) {
    const { parts } = this;
    this.rest();
    this.call?.(parts, text);
  }
  listen() {
    const again = this.missed;
    const whole = this.teaching;
    this.fresh = this.missed = this.teaching = false;
    const upTo = this.parts.length;
    const asking = (this.asking = { controller: new AbortController() });
    this.read(Buffer.concat(this.parts), asking.controller.signal, whole || upTo > 220 ? 512 : 256)
      .then((said) => {
        if (this.asking !== asking) return;
        this.asking = undefined;
        // “[door slams]” is what it writes for sounds.
        const text = /[[(*♪]/.test(said) ? "" : once(said.trim());
        const named = isWake(text);
        const words = named ? afterWake(text) : text;
        if (!whole && /^\W*(?:when(?:ever)?|if) i say\b/i.test(words)) {
          this.teaching = true;
          return;
        }
        if (named && isOnlyWake(text)) {
          if (this.quiet >= 30) this.wake(text);
          else this.called = text;
          return;
        }
        // In a call only what starts with its name is for Marvis.
        if ((named || !this.byName()) && this.heard(words)) {
          this.heardAt = this.now();
          // What they say next is a new command.
          this.parts = this.parts.slice(upTo);
          this.sound = this.fresh ? this.parts.length : 0;
          return;
        }
        // “You play”, said in game mode, needs no name either.
        if (named || (!this.byName() && this.asksToPlay(words))) this.wake(text);
        else this.missed = !again && !this.fresh;
      })
      .catch(() => {
        if (this.asking === asking) this.asking = undefined;
      });
  }
}

const act = {
  type: "object",
  properties: {
    do: { type: "string", enum: ["tap", "hold", "release", "click", "point", "look", "wheel", "wait"] },
    key: { type: "string" },
    ms: { type: "integer" },
    x: { type: "integer" },
    y: { type: "integer" },
  },
  required: ["do"],
};
const gameTool = {
  name: "game",
  description:
    "Plays the game in front with real keys and the mouse, and shows you its picture afterwards. Use it for anything they want done inside a game: “play”, “you play”, “take over”, “go to the shop”, “fight that one”. A look and an answer take you one or two seconds, so plan ahead: give many timed steps in one call, and leave what must be faster to rules, which run on the computer within a few hundredths of a second. Steps run one after another: tap (key, ms to hold it), hold and release (key), click (key left, right or middle, at x and y), point (move the mouse to x and y), look (turn the camera by x and y mouse counts, over ms), wheel (y up or down), wait (ms). Keys are single letters and digits, space, shift, ctrl, tab, enter, escape, up, down, left, right, f1 to f12, or “left mouse” and “right mouse”. Places go from 0 to 1000 across and down the picture. After hold, the key stays down until release or the end. A rule watches a small area (x, y, w, h) for a colour, for the colour being gone, or for a change, and then runs its steps, again at most every so many ms. Go on by yourself, call after call, until it is done or they say stop. Never buy anything, spend real money, or write in a chat.",
  parameters: {
    type: "object",
    properties: {
      acts: { type: "array", maxItems: 60, items: act },
      rules: {
        type: "array",
        maxItems: 12,
        description: "They replace the ones before. An empty list ends them.",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            see: { type: "string", enum: ["colour", "no colour", "change"] },
            colour: { type: "string", description: "#rrggbb" },
            near: { type: "integer", description: "How far each part of the colour may be off, 4 to 200. Usually 40." },
            share: { type: "number", description: "Percent of the area that has to be it. Usually 4." },
            x: { type: "number" },
            y: { type: "number" },
            w: { type: "number" },
            h: { type: "number" },
            every: { type: "integer", description: "Least ms between two times." },
            then: { type: "array", maxItems: 8, items: act },
          },
          required: ["name", "see", "x", "y", "w", "h", "then"],
        },
      },
      seconds: { type: "number", description: "How long the rules run, up to 60." },
      look: { type: "boolean", description: "False if you need no picture afterwards." },
      keys: {
        type: "object",
        additionalProperties: { type: "string" },
        description: `This game’s own controls, once, if you know them: what people say → what to press, such as {"heal":"h","crouch":"hold ctrl","dash":"shift","turn around":"look 1800 0"}. Common names: ${Object.keys(usual).join(", ")}.`,
      },
      move: { type: "string", description: "The name of a move you kept before. It runs first." },
      save: { type: "object", description: "Keeps the steps of this call as a move, for you and for them to say.", properties: { name: { type: "string" }, when: { type: "string", description: "When to use it." } }, required: ["name"] },
      aim: { type: "string", description: "What the game is about, in one sentence, once." },
      learn: { type: "array", items: { type: "string" }, description: "What you found out about this game that helps the next time, one short sentence each: speeds, places, what works, what goes wrong." },
      end: { type: "string", enum: ["won", "lost", "done"], description: "How the last level, round or task ended, in the first call after it. What won is remembered, so the next time it goes by itself." },
      forget: { type: "array", items: { type: "string" }, description: "Notes that turned out wrong, word for word." },
    },
  },
};
module.exports = { Games, gameTool, steps, mode, looksLikeGame, usual };
