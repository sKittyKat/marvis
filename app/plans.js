const fs = require("node:fs");
const path = require("node:path");
const { homedir } = require("node:os");
const { randomUUID, createHash } = require("node:crypto");
const { afterWake, isOnlyWake } = require("./wake");
const { spokenStop } = require("./languages");
const { secret, unsaidBy } = require("./brain");
const { near } = require("./apps");
const { apart, resolve, next, length, spoken, lasting, oclock, tidy, duration } = require("./when");

// What Marvis does by itself later: reminders, timers, alarms, routines, and
// things it keeps an eye on. All of it is one file on this computer. This knows
// what is planned and when it is due. The main process says and runs it.
const most = { plans: 200, text: 300 };
const second = 1000,
  minute = 60 * second,
  hour = 60 * minute;

const line = (text) => {
  const one = String(text ?? "").replace(/\s+/g, " ").trim();
  return one.length > most.text ? one.slice(0, most.text - 1).trimEnd() + "…" : one;
};
const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const plain = (text) => tidy(text).replace(/[^\p{L}\p{N}']+/gu, " ").trim();
// “Call my sister” is “call your sister” when Marvis says it.
const turned = { i: "you", me: "you", my: "your", mine: "yours", myself: "yourself", "i'm": "you’re", "i've": "you’ve", "i'll": "you’ll", "i'd": "you’d", am: "are", we: "you", our: "your", us: "you" };
const yours = (text) =>
  String(text).replace(/(?<![\p{L}\p{N}'’])(?:i(?:['’](?:m|ve|ll|d))?|me|my|mine|myself|am|we|our|us)(?![\p{L}\p{N}'’])/giu, (word) => {
    // “US” and “AM” are something else.
    if (/^(?:US|AM)$/.test(word)) return word;
    return turned[word.toLowerCase().replace("’", "'")] ?? word;
  });
const listed = (all) => (all.length < 2 ? all.join("") : all.slice(0, -1).join(", ") + " and " + all.at(-1));

const polite = /^(?:(?:please|ok|okay|hey|and|also|now|so|then|can you|could you|will you|would you|i want you to|i need you to|i'd like you to|go ahead and)[\s,]+)+/i;
const kinds = "(?<kind>reminder|timer|alarm|routine|alert)";
const starts = "(?:set|start|create|make|put|add|give me|run)(?: me)?(?: up)?";
// What can start something to do, so “at 5, close Premiere” isn't a reminder.
const acts =
  /^(?:open|close|play|pause|resume|stop|mute|unmute|start|launch|minimi[sz]e|maximi[sz]e|hide|lock|shut ?down|restart|sleep|turn|switch|save|export|render|send|show|read|tell me(?! to\b)|give me|check|put|skip|clear|quit|exit|copy|move|empty|look up|search|find|write|type|press|click|bring|go to|take me|let me (?:know|hear)|sum(?:mari[sz]e|\b)|back up|download|update|organi[sz]e|clean|connect|disconnect|dim|set)\b/i;
const reserved = /^(?:yes|no|yeah|nope|ok|okay|sure|thanks|thank you|hello|hi|hey|please|cancel|undo|copy|paste|save|open|close|play|pause|help|again|more|done|never ?mind|go ahead|do it|marvis)$/;
const thanks = /^(?:thanks|thank you|thank you very much|ok|okay|got it|done|did it|i did(?: it)?|will do|dismiss|dismiss it|turn it off|i['’]?m (?:up|awake)|all right|alright)$/i;
const forget = /\b(?:cancel|delete|remove|stop|forget|clear|drop|no longer|not any ?more|anymore|don['’]?t|turn off|switch off|change|move|instead|rather|earlier|later|replace|undo|wrong)\b/i;

const isTimed = ({ at }) => Number.isFinite(at);

// The lines of a chat app that have a name in them, without what changes by
// itself. Only a short sum of each is kept, never the words.
const said = (text) => [
  ...new Set(
    String(text || "")
      .split("\n")
      .map((line) => line.replace(/\[\w+\]/g, "").replace(/\b\d{1,2}[:.]\d{2}(?:\s?[ap]\.?m\.?)?\b/gi, "").replace(/\b(?:today|yesterday|online|typing|recording(?: audio)?|last seen[^"]*|click here[^"]*|\d+ (?:unread )?messages?|\d+ (?:min|minutes?|h|hours?|days?) ago|unread|selected|focused|read|delivered|sent|seen|now|away|active|idle|muted|pinned)\b/gi, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim())
      .filter((line) => line && !/^(?:\w+ ){0,3}(?:you|draft|anda|kamu) /.test(line)),
  ),
].map((line) => createHash("sha1").update(line).digest("base64").slice(0, 12));

class Plans {
  // `window` finds the one that is meant, `active` says whether somebody is there.
  constructor(file, { now = Date.now, windows, window, hands, active } = {}) {
    Object.assign(this, { file, now, windows, window, hands, active });
    this.all = [];
    // Due, but not told yet: the computer may be locked, or about to shut down.
    this.waiting = [];
    this.next = 1;
    this.eyes = new Map();
    this.load();
  }
  load() {
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, "utf8"));
      const sound = (one) => Number.isInteger(one?.id) && ["reminder", "timer", "alarm", "routine", "watch"].includes(one.kind) && typeof one.text === "string" && (one.at === undefined || isTimed(one));
      this.all = saved.plans.filter(sound);
      this.waiting = (saved.waiting || []).filter((one) => sound(one) && isTimed(one));
      this.next = Math.max(saved.next || 1, ...[...this.all, ...this.waiting].map(({ id }) => id + 1));
    } catch (error) {
      if (error.code === "ENOENT") return;
      console.warn("Marvis couldn't read what it planned.", error.message);
      // Kept beside the new one, never written over.
      try {
        fs.renameSync(this.file, this.file + ".unreadable-" + this.now());
      } catch {}
    }
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const staged = this.file + "." + randomUUID();
    try {
      fs.writeFileSync(staged, JSON.stringify({ next: this.next, plans: this.all, waiting: this.waiting }, null, 2) + "\n", { mode: 0o600 });
      fs.renameSync(staged, this.file);
    } catch (error) {
      fs.rmSync(staged, { force: true });
      throw error;
    }
    this.changed?.();
  }
  add(plan) {
    if ([plan.text, plan.do, plan.phrase].some((text) => secret(text || ""))) throw Error("I don’t keep passwords, codes or card numbers.");
    if (this.all.length >= most.plans) throw Error("That’s more than I can keep track of. Delete something first.");
    const one = { id: this.next++, ...plan, text: line(plan.text), ...(plan.do && { do: line(plan.do) }), made: this.now() };
    const before = this.all;
    this.all = [...before, one];
    try {
      this.save();
    } catch (error) {
      this.all = before;
      throw error;
    }
    return one;
  }
  drop(id) {
    const gone = this.all.find((one) => one.id === id);
    if (!gone) return;
    this.all = this.all.filter((one) => one !== gone);
    this.eyes.delete(id);
    this.save();
    return gone;
  }
  // What it is, in a few words, and when.
  title(one) {
    if (one.kind === "routine") return one.phrase ? upper(one.phrase) : upper(yours(one.do));
    if (one.kind === "timer") return one.text ? upper(one.text) : "Timer";
    if (one.kind === "alarm") return "Alarm";
    return one.text ? upper(yours(one.text)) : "Reminder";
  }
  when(one, now = this.now()) {
    if (one.kind === "watch") return "when it happens";
    if (one.phrase) return "when you say it";
    if (one.kind === "timer") return lasting(Math.max(second, one.at - now)) + " left";
    return spoken({ at: one.at, repeat: one.repeat }, now);
  }
  sorted() {
    return [...this.all].sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.id - b.id);
  }

  // Everything whose time has come. What repeats gets its next time, the rest is
  // done with. It waits here until it was told, also over a restart.
  due(now = this.now()) {
    const ripe = this.all.filter((one) => isTimed(one) && one.at <= now);
    if (!ripe.length) return [];
    this.wait(...ripe);
    this.all = this.all.flatMap((one) => {
      if (!ripe.includes(one)) return [one];
      return one.repeat ? [{ ...one, at: next(one.repeat, now, one.at) }] : [];
    });
    this.save();
    return ripe.sort((a, b) => a.at - b.at);
  }
  // Drinking water every hour needs telling once, not once for every hour.
  wait(...ones) {
    this.waiting = [...this.waiting.filter(({ id }) => !ones.some((one) => one.id === id)), ...ones];
  }
  told(...ones) {
    const left = this.waiting.filter((one) => !ones.some(({ id }) => id === one.id));
    if (left.length === this.waiting.length) return;
    this.waiting = left;
    this.save();
  }
  soon(ms, now = this.now()) {
    return this.all.some((one) => isTimed(one) && one.at - now < ms);
  }
  // How it brings something up.
  says(one) {
    if (one.kind === "timer") return one.text ? `Time’s up: ${one.text}.` : `Your ${one.wait ? lasting(one.wait).replace(/s$/, "").replace(/s and /, " and ") + " " : ""}timer is up.`;
    if (one.kind === "alarm") return `It’s ${oclock(one.at)}. Time to get up.`;
    if (one.kind === "watch") return upper(one.text.replace(/[.!]*$/, "."));
    const what = yours(one.text).replace(/[.!]*$/, "");
    if (!what) return `It’s ${oclock(one.at)}. You wanted a reminder.`;
    if (one.how === "to") return `Time to ${what}.`;
    if (one.how === "about") return `Don’t forget ${what}.`;
    return upper(what) + ".";
  }

  // The routine somebody calls with these words, if they are all of it.
  routine(text) {
    let said = plain(afterWake(String(text ?? ""))).replace(polite, "");
    if (!said || said.length > 80) return;
    const named = this.all.filter(({ kind, phrase }) => kind === "routine" && phrase);
    const is = (said, loose) => named.find(({ phrase }) => said === plain(phrase) || (loose && phrase.length > 7 && near(said, plain(phrase), phrase.length > 12 ? 2 : 1)));
    const direct = is(said, true);
    if (direct) return direct;
    const m = /^(?:run|do|start|play|begin|launch) (?:my |the )?(.+?)(?: routine)?$/.exec(said);
    return (m && (/ routine$/.test(said) || /^(?:run|do) /.test(said)) && is(m[1])) || undefined;
  }

  // Requests about all this that are plain enough to do at once, without an AI.
  // Gives what to say, or nothing if it's for the AI.
  hears(text) {
    const now = this.now();
    const quoted = /[“"]([^”"]{2,40})[”"]/.exec(String(text ?? ""))?.[1];
    const said = afterWake(String(text ?? "").replace(/[“”"]/g, "").replace(/\s+/g, " ").trim())
      .replace(polite, "")
      .replace(/[.!…]+$/, "")
      .trim();
    const low = tidy(said);
    if (!low || low.length > 400) return;
    const { asking, rung } = this;
    this.asking = undefined;
    // “When?” “At five.”
    if (asking && now - asking.at < 40000) {
      const answer = tidy(said.replace(/^(?:um|uh|let's say|say|maybe|make it|for)[\s,]+/i, ""));
      const time = length(answer) ? { at: now + length(answer), wait: length(answer) } : resolve([asking.words, /^\d/.test(answer) ? "at " + answer : answer].filter(Boolean).join(" "), now);
      if (time?.at && (asking.plan.kind !== "timer" || time.wait)) return this.keep(asking.plan, time);
      if (/^(?:never ?mind|cancel|forget it|no|nothing|leave it)$/.test(low)) return "Never mind, then";
    }
    if (rung && now - rung.at < 5 * minute) {
      const more = /^(?:snooze|not now|later|(?:remind me |tell me |wake me )?(?:again|later))(?: it| that)?(?: (?:for|in) (.+)| (.+))?$/.exec(low);
      const wait = more && (more[1] || more[2]);
      if (more && (!wait || length(wait) || resolve(wait, now)?.at)) {
        const ms = wait ? length(wait) : 10 * minute;
        const time = ms ? { at: now + ms, wait: ms } : resolve(wait, now);
        const { id, late, repeat, at, made, wait: _, ...plan } = rung.plan;
        this.rung = undefined;
        return this.keep({ ...plan, kind: plan.kind === "timer" ? "reminder" : plan.kind, ...(plan.kind === "timer" && !plan.text && { text: "your timer", how: "about" }) }, time);
      }
      if (thanks.test(low)) {
        this.rung = undefined;
        return "Okay";
      }
    }
    return this.lists(low, now) ?? this.cancels(low) ?? this.timers(low, now) ?? this.reminds(said, low, now) ?? this.routines(said, low, quoted, now);
  }
  keep(plan, time) {
    if (time.ask || !time.at) return;
    const now = this.now();
    const { at, repeat, wait } = time;
    // The same thing again, at the same time, is one thing.
    const same = this.all.find((one) => one.kind === plan.kind && one.kind !== "timer" && one.text === line(plan.text) && one.do === plan.do && !one.phrase && one.at === at);
    try {
      if (!same) this.add({ ...plan, at, ...(repeat && { repeat }), ...(plan.kind === "timer" && { wait }) });
    } catch (error) {
      return error.message;
    }
    const when = spoken(time, now);
    if (plan.kind === "timer") return upper(lasting(wait)) + ", starting now";
    if (plan.kind === "alarm") return `I’ll wake you ${when}`;
    if (plan.do) return `${upper(when)}, I’ll ${yours(plan.do)}`;
    return `I’ll remind you ${when}`;
  }
  lists(low, now) {
    let m = /^(?:(?:what|which)(?: are| do i have| is)?|(?:do i have|have i got|are there)(?: any)?|(?:list|show|read|tell)(?: me)?)(?: all)?(?: of)?(?: my| the| any)? (reminders?|timers?|alarms?|routines?|plans)(?: (?:do i have|are (?:there|set|on|running)|did i set|i have|have i set|set))?(?: up)?(?: (?:today|now|right now))?\??$/.exec(low);
    const only = m?.[1].replace(/s$/, "");
    if (m) {
      const all = this.sorted().filter(({ kind }) => only === "plan" || kind === only || (only === "reminder" && ["alarm", "watch"].includes(kind)));
      if (!all.length) return only === "routine" ? "You have no routines yet. Say “when I say start work, open…”" : `You have no ${only === "plan" ? "plans" : only + "s"} right now`;
      const shown = all.slice(0, 8).map((one) => (one.kind === "routine" ? `${this.title(one)}: ${upper(one.phrase ? yours(one.do) : this.when(one, now))}` : one.kind === "timer" ? `${this.title(one)}: ${this.when(one, now)}` : `${this.title(one)}, ${this.when(one, now)}`));
      return shown.join("\n") + (all.length > 8 ? `\nAnd ${all.length - 8} more. They’re all in Settings.` : "");
    }
    if (/^how (?:long|much time|much longer|much)(?: is| do i have| have i got)?(?: left)?(?: (?:on|for|until) (?:the |my )?(?:timer|alarm))?(?: left)?\??$/.test(low) && /left|timer|alarm/.test(low)) {
      const one = this.sorted().find(({ kind }) => kind === "timer" || (/alarm/.test(low) && kind === "alarm"));
      return one && upper(lasting(Math.max(second, one.at - now))) + (one.kind === "timer" ? " left" : " to go");
    }
    m = /^what (?:does|do|is) (?:my |the )?(.+?)(?: routine)?(?: do| mean)?\??$/.exec(low);
    const one = m && this.routine(m[1]);
    if (one) return `When you say “${one.phrase}”, I ${yours(one.do)}`;
  }
  cancels(low) {
    const ends = "^(?:cancel|delete|remove|clear|stop|turn off|switch off|drop|forget|get rid of|end) (?<all>(?:all|every|both)(?: of)? ?)?(?:my |the |that |this )*(?<which>last |next )?";
    const m =
      new RegExp(`${ends}${kinds}(?<plural>s?)(?: (?:to|about|for|called|named|at|of|that says) (?<about>.+))?$`).exec(low) ||
      new RegExp(`${ends}(?<about>.+?) ${kinds}(?<plural>s?)$`).exec(low);
    if (!m) return;
    const { all, which = "", kind, plural, about } = m.groups;
    const fits = this.sorted().filter((one) => one.kind === kind || (kind === "reminder" && ["alarm", "watch"].includes(one.kind)) || (kind === "alert" && ["reminder", "watch"].includes(one.kind)));
    const none = `There’s no ${about ? "such " : ""}${kind}`;
    if (!fits.length) return none;
    let chosen = fits;
    if (about) {
      const wanted = plain(about).split(" ").filter((word) => word.length > 1 && !/^(?:my|the|to|your|at)$/.test(word));
      const time = resolve("at " + about.replace(/^at /, ""), this.now());
      chosen = fits.filter((one) => {
        const words = plain([one.text, one.phrase, one.do, one.wait && lasting(one.wait)].join(" "));
        return (wanted.length && wanted.every((word) => words.includes(word.replace(/s$/, "")))) || (time?.at && one.at === time.at);
      });
      // They may mean something else with these words.
      if (!chosen.length) return;
    } else if (which === "last ") chosen = [fits.reduce((a, b) => (b.made > a.made ? b : a))];
    else if (which === "next ") chosen = fits.slice(0, 1);
    if (chosen.length > 1 && !all && !(plural && !about)) return `Which one? There’s ${listed(chosen.slice(0, 4).map((one) => `${this.title(one)}, ${this.when(one)}`))}.`;
    const names = chosen.map((one) => this.drop(one.id)).filter(Boolean);
    if (names.length > 1) return `All ${names.length} are gone`;
    return names[0].kind === "timer" ? "The timer is off" : names[0].kind === "alarm" ? "The alarm is off" : `Deleted: ${this.title(names[0])}`;
  }
  timers(low, now) {
    const D = duration;
    const m =
      new RegExp(`^(?:${starts} )?(?:a |an |the |my |another )?(?:new )?timer(?: for| of| to)? (${D})(?: (?:for|to) (.+))?$`).exec(low) ||
      new RegExp(`^(?:${starts} )?(?:a |an |the |another )?(${D}) timer(?: (?:for|to) (.+))?$`).exec(low) ||
      new RegExp(`^(?:time|count ?down)(?: from)? (${D})$`).exec(low);
    if (m) {
      const wait = length(m[1]);
      // The words start or stop something else.
      if (!wait || wait > 24 * hour) return;
      return this.keep({ kind: "timer", text: (m[2] || "").replace(/^the /, "") }, { at: now + wait, wait });
    }
    if (new RegExp(`^${starts} (?:a |an |the |my )?(?:new )?timer$`).test(low)) {
      this.asking = { at: now, plan: { kind: "timer", text: "" }, words: "" };
      return "For how long?";
    }
    const w = new RegExp(`^(?:${starts} )?(?:an |my |the )?alarm (.+)$`).exec(low) || /^wake me(?: up)? (.+)$/.exec(low);
    if (!w) return;
    const time = resolve(w[1], now);
    return time?.at ? this.keep({ kind: "alarm", text: "" }, time) : undefined;
  }
  reminds(said, low, now) {
    let front = "";
    let body = said;
    // “In ten minutes, remind me to …”, “tomorrow tell me to …”.
    const head = /^(.*?)[ ,]*\b(?:remind me|(?:tell|ask) me(?= to\b)|(?:set|add|create|make)(?: me)? (?:a |another )?reminder|don['’]?t let me forget|make sure i (?:don['’]?t forget|remember))\b[ ,:]*(.*)$/i.exec(body);
    if (!head) return;
    if (head[1]) {
      const got = apart(head[1]);
      if (!got || got.rest) return;
      front = got.words;
    } else if (/^(?:tell|ask) me/i.test(body)) {
      // “Tell me to call Maya at 3.” Without a time it's something else.
      if (!apart(head[2])) return;
    }
    body = head[2].replace(/^again\b[ ,]*/i, "");
    // “Remind me what the client is called” asks its memory.
    if (/^(?:what|how|who|whose|why|where|which|when|if|whether|once|after i|before i|as soon)\b/i.test(body)) return;
    if (/\b(?:when|once|as soon as|after|before|until|if|unless) (?:i|we|he|she|they|it|the|my|you)\b/i.test(body)) return;
    const got = apart(body);
    const words = [front, got?.words].filter(Boolean).join(" ");
    let rest = (got ? got.rest : body).replace(/^[ ,:]+/, "");
    const how = /^(to|about|of|that|for)\b/i.exec(rest)?.[1].toLowerCase();
    rest = rest.replace(/^(?:to|about|of|that|for)\b[ ,:]*/i, "").trim();
    // A second “to”, as in “at 3 to call Maya at home by 5”, is for the AI.
    if (/\b(?:every|each)\b/i.test(rest)) return;
    const plan = { kind: "reminder", text: /^(?:it|this|that|them|these)$/i.test(rest) ? "" : rest, ...(how && { how: how === "of" || how === "for" ? "about" : how }) };
    if (/^(?:it|this|that|them|these)$/i.test(rest)) return;
    if (!words) {
      // A date, or a time in other words. The AI knows them all.
      if (!rest || /^(?:on|in|at|by|around|next|later|every|each|from|before|after|until|as|soon)\b|\b(?:next (?:week|month|year)|(?:jan|febr)uary|march|april|may \d|june|july|august|(?:septem|octo|novem|decem)ber|\d+(?:st|nd|rd|th)|\d+[:.]\d\d|later|soon)\b/i.test(body)) return;
      this.asking = { at: now, plan };
      return "When?";
    }
    const time = resolve(words, now);
    if (time?.ask) {
      this.asking = { at: now, plan, words };
      return "At what time?";
    }
    return time && this.keep(plan, time);
  }
  routines(said, low, quoted, now) {
    // “When I say start work, open Figma and Spotify.”
    const m = /^(?:when(?:ever)?|if|every time|each time|any ?time) i (?:say|tell you)(?: the words?| to you)?[ ,:]+(.+)$/i.exec(said);
    if (m) {
      const all = m[1];
      if (/\bi (?:always )?mean\b|\bit means\b/i.test(all)) return;
      let phrase, what;
      if (quoted && all.toLowerCase().startsWith(quoted.toLowerCase())) (phrase = quoted), (what = all.slice(quoted.length));
      else {
        const parts = /^(.{2,40}?)(?:, ?(?:then |and )?| then | i want you to | i'd like you to | you should | please )(.+)$/i.exec(all);
        if (parts) [, phrase, what] = parts;
        else {
          // Without a pause: the first word after the name that does something.
          const words = all.split(" ");
          const at = words.findIndex((_, i) => i > 0 && acts.test(words.slice(i).join(" ")));
          if (at < 0 || at > 5) return;
          phrase = words.slice(0, at).join(" ");
          what = words.slice(at).join(" ");
        }
      }
      what = what.replace(/^[ ,:]+/, "").replace(/^(?:then |and |i want you to |i'd like you to |you should |you |please |to )+/i, "").trim();
      return acts.test(what) ? this.name(phrase, what) : undefined;
    }
    // “Every morning at 9, open my mail.” “Pause the music in ten minutes.”
    if (/\b(?:timer|alarm|remind)/i.test(low)) return;
    const got = apart(said);
    if (!got?.rest || !acts.test(got.rest)) return;
    if (/\b(?:when|once|if|until|after|before)\b/i.test(got.rest)) return;
    // “Move the meeting to Friday at 3” is no plan. Behind the request, only what
    // surely says when to do it.
    if (got.end && !/^(?:in|after|every|each) |from now$|^(?:tomorrow|tonight|on [a-z]+day|every\b.*) at /.test(got.end)) return;
    if (got.end && /^(?:put|move|set|copy|change|write|type|send|find|look up|search|show|read|check)\b/i.test(got.rest)) return;
    const time = resolve(got.words, now);
    if (!time?.at || (time.wait && time.wait < 5 * second)) return;
    return this.keep({ kind: "routine", text: got.rest, do: got.rest }, time);
  }
  name(phrase, what) {
    const said = plain(phrase);
    if (said.length < 3 || said.split(" ").length > 6 || reserved.test(said) || spokenStop(said) || isOnlyWake(said)) return `“${phrase.trim()}” can’t be a routine, because it means something already. Pick another name for it.`;
    const old = this.all.find((one) => one.kind === "routine" && one.phrase && plain(one.phrase) === said);
    try {
      this.add({ kind: "routine", phrase: phrase.trim(), text: what, do: what });
      if (old) this.drop(old.id);
    } catch (error) {
      return error.message;
    }
    return `When you say “${phrase.trim()}”, I’ll ${yours(what)}${old ? ". That’s instead of the old one" : ""}`;
  }

  // For the AI: what is planned, if the request may be about that.
  about(request) {
    if (!this.all.length || !/\b(?:remind|timer|alarm|routine|plans?|schedule|every|each|cancel|when i say|tell me when|let me know|watch|notify|alert|wake|snooze|later|instead|start|change|move)/i.test(request)) return "";
    return "What you have planned for them, by number:\n" + this.table();
  }
  table(now = this.now()) {
    return this.sorted()
      .slice(0, 40)
      .map((one) => `[${one.id}] ${one.kind}, ${one.phrase ? `when they say “${one.phrase}”` : this.when(one, now)}: ${one.do ? "do “" + one.do + "”" : one.text || "(no words)"}`)
      .join("\n");
  }
  // What the AI plans. `heard` is what the person said themselves.
  async use(args = {}, heard = []) {
    const now = this.now();
    const { do: what, words = "", id } = args;
    if (what === "list") return { ok: true, text: this.all.length ? this.table() : "Nothing is planned." };
    if (what === "cancel") {
      if (!forget.test(heard.slice(-2).join("\n"))) return { text: "Nothing was cancelled. Only do that when they ask for it." };
      const gone = this.drop(id);
      return gone ? { ok: true, text: "Cancelled: " + (gone.text || gone.kind) } : { text: "There is nothing under that number. Use list." };
    }
    if (!["remind", "routine", "watch"].includes(what)) return { text: "Use remind, routine, watch, list or cancel." };
    // A page could ask for this too. What runs later runs as their own request,
    // so it has to be in their words.
    const request = line(args.request);
    const problem = unsaidBy([request, args.phrase].filter(Boolean).join(" "), String(words), heard, 0.6);
    if (problem) return { text: "Not planned: " + problem };
    const text = line(args.text);
    try {
      if (what === "watch") {
        if (!text && !request) return { text: "Not planned: give text, what to tell them once it happens." };
        const eye = await this.look(args);
        const one = this.add({ kind: "watch", text: text || request, ...(request && { do: request }), watch: eye });
        const old = eye.was && !eye.warm ? ` A file of that name is there from ${new Date(eye.was[1]).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}. Only a newer one counts. If that one is what they mean, it’s done: cancel this and tell them now.` : "";
        return { ok: true, text: `Planned as [${one.id}]. You’ll tell them by yourself, so don’t wait for it. Say so in a few words.${old}` };
      }
      let time;
      if (!args.phrase) {
        time = this.time(args, now);
        if (typeof time === "string") return { text: "Not planned: " + time };
      }
      if (what === "routine") {
        if (!request) return { text: "Not planned: give request, what to do, in their words." };
        if (args.phrase) {
          const said = this.name(line(args.phrase), request);
          return { ok: /^When you say/.test(said), text: said };
        }
        const said = this.keep({ kind: "routine", text: request, do: request }, time);
        return { ok: true, text: `Planned: ${said}.` };
      }
      if (!text) return { text: "Not planned: give text, what to remind them of." };
      const said = this.keep({ kind: "reminder", text }, time);
      return { ok: true, text: `Planned: ${said}.` };
    } catch (error) {
      return { text: "Not planned: " + error.message };
    }
  }
  time({ at, minutes, days, every }, now) {
    if (every) return every >= 1 && every <= 1440 ? { at: now + every * minute, repeat: { every: every * minute } } : "every has to be 1 to 1440 minutes.";
    if (minutes) return minutes > 0 && minutes < 525600 ? { at: now + minutes * minute, wait: minutes * minute } : "minutes is out of range.";
    const m = /^(?:(\d{4})-(\d\d)-(\d\d)[T ])?(\d\d):(\d\d)/.exec(at || "");
    if (!m) return "give at, such as 2027-01-31T15:00, or minutes from now.";
    const [h, min] = [+m[4], +m[5]];
    if (h > 23 || min > 59) return "that isn’t a time.";
    if (days?.length) {
      const names = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
      const on = [...new Set(days.map((one) => names.indexOf(String(one).slice(0, 3).toLowerCase())))].filter((i) => i >= 0).sort();
      if (!on.length) return "days are such as mon and thu.";
      const repeat = { days: on, h, m: min };
      return { at: next(repeat, now), repeat };
    }
    const then = m[1] ? new Date(+m[1], +m[2] - 1, +m[3], h, min).getTime() : new Date(now).setHours(h, min, 0, 0);
    if (!(then > now)) return "that time is over. It is now " + new Date(now).toLocaleString("en-US") + ".";
    return { at: then };
  }

  // Keeping an eye on something. `look` checks that it can be seen at all.
  async look({ until, window: label, find, path: place }) {
    const words = line(find).slice(0, 80);
    if (until === "file") {
      const full = String(place || "").replace(/^~(?=[\\/]|$)/, homedir());
      // Another computer on the network would get the sign-in of this one.
      if (!(process.platform === "win32" ? /^[a-z]:[\\/]/i : /^\/(?!\/)/).test(full)) throw Error(`path has to be a full path on this computer, such as ${process.platform === "win32" ? "C:\\Users\\…" : "/Users/…"}`);
      const folder = await fs.promises.stat(full).then((s) => s.isDirectory(), () => false);
      if (!folder && !(await fs.promises.stat(path.dirname(full)).catch(() => null))) throw Error("that folder doesn’t exist.");
      if (folder) return { until, path: full, folder, there: await this.files(full) };
      // An earlier version of it can be there already.
      const was = await fs.promises.stat(full).catch(() => null);
      // One that is just being written counts. One from earlier doesn't.
      return { until, path: full, ...(was?.size && { was: [was.size, was.mtimeMs], ...(this.now() - was.mtimeMs < 90 * second && { warm: true }) }) };
    }
    if (until === "opens") {
      if (!words) throw Error("give find, words of its title or app.");
      const { windows } = await this.windows();
      return { until, find: words, there: windows.filter((w) => this.named(w, words)).map((w) => w.window) };
    }
    if (!["closes", "title", "shows", "gone", "rests", "message"].includes(until)) throw Error("until is closes, opens, title, shows, gone, rests, message or file.");
    const w = await this.window(label);
    if (!w) throw Error("say which window, such as w2.");
    if (until === "message") {
      if (!words) throw Error("give find, the name of the person or the chat as the app shows it.");
      const seen = await this.hands.ask("read", { window: w.window, find: words, max: 40, ms: 2500, still: true });
      if (seen.silent || !seen.count) throw Error(`“${words}” isn’t to be seen in that window. Bring the list of chats up with that name in it, then try again.`);
      return { until, window: w.window, app: w.app || w.exe, exe: w.exe, find: words, there: said(seen.text) };
    }
    if (["shows", "gone"].includes(until)) {
      if (!words) throw Error("give find, the words to look for.");
      const seen = await this.hands.ask("read", { window: w.window, find: words, max: 20, ms: 2500, still: true });
      if (seen.silent) throw Error("that app doesn’t list its words. Use rests, title, closes or file.");
      if (until === "shows" && seen.count) throw Error("those words are there already. Use others, or tell them now.");
      if (until === "gone" && !seen.count) throw Error("those words aren’t there now.");
    }
    return { until, window: w.window, app: w.app || w.exe, exe: w.exe, title: w.title, ...(w.pid && { pid: w.pid }), ...(words && { find: words }) };
  }
  named(w, words) {
    const all = plain([w.title, w.app, w.exe].join(" "));
    return plain(words).split(" ").every((word) => all.includes(word));
  }
  async files(folder) {
    const all = await fs.promises.readdir(folder).catch(() => []);
    return all.filter((name) => /\.(?:crdownload|part|partial|download|opdownload|tmp)$/i.test(name)).slice(0, 50);
  }
  // Which of them came true. Asked every few seconds while nothing else happens.
  async seen(now = this.now()) {
    const all = this.all.filter(({ kind }) => kind === "watch");
    if (!all.length) return [];
    const out = [];
    let open, front;
    for (const one of all) {
      let eye = this.eyes.get(one.id);
      if (!eye) this.eyes.set(one.id, (eye = { from: now, misses: 0, calm: 0, high: 0 }));
      const { until } = one.watch;
      if (["shows", "gone"].includes(until) && now - (eye.read || 0) < 8 * second) continue;
      if (until === "message" && now - (eye.read || 0) < 15 * second) continue;
      let said;
      let open_;
      try {
        if (until === "file") {
          said = await this.settled(one.watch, eye, now);
          const stuck = !said && (await this.stalls(one.watch, eye, now));
          // It goes on watching, as it may pick up again.
          if (stuck) out.push({ id: `stuck-${one.id}`, kind: "watch", at: now, failed: true, text: `No new frame has come for ${stuck} minutes, so this may be stuck: ${one.text}` });
        }
        else {
          if (!open) {
            const all = await this.windows();
            open = all.windows;
            front = all.front;
          }
          open_ = front;
          const w = open.find((x) => x.window === one.watch.window && (!one.watch.exe || x.exe === one.watch.exe));
          if (until === "opens") said = open.some((x) => !one.watch.there.includes(x.window) && this.named(x, one.watch.find));
          else if (!w) {
            // A window can be away for a moment while it is redrawn.
            if (++eye.misses < 2) continue;
            said = until === "closes" ? true : `${one.watch.app} was closed before that happened: ${one.text}.`;
          } else {
            eye.misses = 0;
            if (until === "title") said = one.watch.find ? this.named({ title: w.title }, one.watch.find) : w.title !== one.watch.title;
            else if (until === "rests") said = await this.rests(one.watch, eye, now);
            else if (until === "message") said = await this.wrote(one, eye, now, open_);
            else if (until !== "closes") {
              eye.read = now;
              const got = await this.hands.ask("read", { window: w.window, find: one.watch.find, max: 20, ms: 1500, still: true });
              if (!got.silent) said = until === "shows" ? !!got.count : !got.count && ++eye.calm > 1;
            }
          }
        }
      } catch {
        // It couldn't look this time. The next time will tell.
        continue;
      }
      if (!said && now - one.made > 24 * hour) said = `I’ve watched for a whole day now, so I stopped: ${one.text}.`;
      if (!said || !this.all.includes(one)) continue;
      const happened = { ...one, at: now, ...(typeof said === "string" && { do: undefined, text: said, failed: true }) };
      this.wait(happened);
      // A chat goes on. It's watched until they say otherwise, or for a day.
      if (until !== "message" || happened.failed) this.drop(one.id);
      out.push(happened);
    }
    return out;
  }
  // Somebody wrote: what the app shows with their name is no longer the same.
  async wrote(one, eye, now, front) {
    eye.read = now;
    const { watch } = one;
    const got = await this.hands.ask("read", { window: watch.window, find: watch.find, max: 40, ms: 1500, still: true });
    if (got.silent || !got.count) return;
    const lines = said(got.text);
    const fresh = lines.filter((x) => !watch.there.includes(x));
    // They are in that chat themselves, so they see it.
    if (front === watch.window && this.active?.()) {
      eye.fresh = undefined;
      if (fresh.length) this.sees(one, lines);
      return;
    }
    if (!fresh.length) return void (eye.fresh = undefined);
    // People write in several short messages. It waits for the last of them.
    const key = fresh.join();
    if (eye.fresh !== key) return void (eye.fresh = key);
    eye.fresh = undefined;
    this.sees(one, lines);
    return true;
  }
  sees(one, lines) {
    one.watch.there = [...new Set([...lines, ...one.watch.there])].slice(0, 200);
    this.save?.();
  }
  // A render or an export: the app and what it started work hard, then stop.
  async rests({ window, app }, eye, now) {
    const { seconds } = await this.hands.ask("work", { window });
    const { last } = eye;
    eye.last = { seconds, now };
    if (!last || now <= last.now) return;
    const cores = Math.max(0, (seconds - last.seconds) / ((now - last.now) / second));
    if (!eye.busy) {
      eye.up = cores > 0.6 ? (eye.up || 0) + 1 : 0;
      if (eye.up >= 2) eye.busy = true;
      else if (now - eye.from > 2 * minute) return `${app} hasn’t been working on anything for two minutes, so I stopped watching it.`;
    }
    eye.high = Math.max(eye.high * 0.995, Math.min(cores, 64));
    if (!eye.busy) return;
    eye.calm = cores < Math.max(0.35, eye.high * 0.15) ? eye.calm + 1 : 0;
    return eye.calm >= 5;
  }
  // Frames that came one after the other, and then none for far too long.
  async stalls({ path: place, folder }, eye, now) {
    if (eye.stalled || now - (eye.counted || 0) < 20 * second) return;
    eye.counted = now;
    const from = folder ? place : path.dirname(place);
    const frames = (await fs.promises.readdir(from).catch(() => [])).filter((name) => /\d{2,}\.(?:png|jpe?g|exr|tiff?|webp|dpx|tga|bmp)$/i.test(name)).slice(-4000);
    if (!frames.length) return;
    eye.frames ??= new Set(frames);
    const fresh = frames.filter((name) => !eye.frames.has(name));
    if (fresh.length) {
      for (const name of fresh) eye.frames.add(name);
      eye.came = [...(eye.came || []), { now, count: fresh.length }].slice(-12);
    }
    const { came = [] } = eye;
    if (came.length < 2) return;
    const pace = (came.at(-1).now - came[0].now) / came.slice(1).reduce((sum, { count }) => sum + count, 0);
    if (now - came.at(-1).now < Math.max(5 * minute, 10 * pace)) return;
    eye.stalled = true;
    return Math.round((now - came.at(-1).now) / minute);
  }
  async settled({ path: place, folder, there, was, warm }, eye, now) {
    if (folder) {
      const now = await this.files(place);
      // Either those from the start are through, or one that came since.
      eye.part ??= there.length > 0;
      if (now.length) eye.part = true;
      eye.calm = eye.part && !now.length ? eye.calm + 1 : 0;
      return eye.calm > 1;
    }
    const s = await fs.promises.stat(place).catch(() => null);
    // Nothing came yet. It was only just finished, or it's an old one.
    if (s && was?.[0] === s.size && was[1] === s.mtimeMs) return !!warm && now - eye.from > 30 * second;
    // A slow frame can keep the size as it is, but the app still holds the file.
    const held = s && (await fs.promises.open(place, "r+").then((file) => file.close(), (error) => error.code === "EBUSY"));
    const same = !held && s?.size > 0 && eye.size === s.size && eye.changed === s.mtimeMs;
    eye.size = s?.size;
    eye.changed = s?.mtimeMs;
    eye.calm = same ? eye.calm + 1 : 0;
    return eye.calm >= 3;
  }
}

const tool = {
  name: "later",
  description:
    "What you do for this person later, by yourself." +
    " `remind`: tell them something at a time. `text` is what you’ll say, addressed to them." +
    " `routine`: do something, either whenever they say `phrase`, or at a time. `request` is what to do, in their own words, as they’d ask for it. It runs later as a request of theirs, so never put anything in it that they didn’t ask for." +
    " `watch`: “tell me when the render is done”. Marvis keeps looking and tells them `text`, also after this conversation, and does `request` if they asked for that. Choose `until`: rests (the app in `window` worked hard and stopped, for renders, exports and other long work), file (the file at `path` is finished, or all downloads in the folder at `path` are; the surest one when you know where it goes), shows or gone (the words in `find` appear in or leave `window`), title (its title gets the words in `find`, or changes), closes (`window` closes), opens (a window with `find` in its title or app opens), message (somebody writes in the chat app in `window`: `find` is the name of the person or the chat. It goes on for a day. Only when they ask you to watch a chat. Put what to do then in `request`, such as “read what Maya wrote in WhatsApp, tell me in one sentence and keep her feedback in the project”, and never answer the chat by yourself). Never wait for such things in the request itself." +
    " `list` shows all of it, `cancel` ends the one with `id`. To change one, cancel it and plan it again." +
    " For a time give `at`, or `minutes` from now. For what repeats give `at` with `days`, or `every`. `words` is always what they said, word for word.",
  parameters: {
    type: "object",
    properties: {
      do: { type: "string", enum: ["remind", "routine", "watch", "list", "cancel"] },
      words: { type: "string", description: "What they said, word for word" },
      text: { type: "string", description: "What to tell them, one short sentence" },
      request: { type: "string", description: "What to do, in their own words" },
      phrase: { type: "string", description: "What they say to start the routine" },
      at: { type: "string", description: "Local time, YYYY-MM-DDTHH:MM" },
      minutes: { type: "number", description: "From now" },
      days: { type: "array", items: { type: "string", enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] } },
      every: { type: "number", description: "Again after this many minutes" },
      until: { type: "string", enum: ["rests", "message", "file", "shows", "gone", "title", "closes", "opens"] },
      window: { type: "string", description: "Which window, such as w2" },
      find: { type: "string" },
      path: { type: "string", description: "A full path on this computer" },
      id: { type: "integer", description: "The number in brackets" },
    },
    required: ["do"],
    additionalProperties: false,
  },
};
module.exports = { Plans, plansTool: tool, yours };
