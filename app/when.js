// Understands when something should happen, as people say it: “in twenty
// minutes”, “tomorrow at 3”, “every weekday at half past eight”. Whatever isn't
// clear gets nothing, and goes to the AI. This keeps no time and does nothing.
const small = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const tens = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
const week = "sunday monday tuesday wednesday thursday friday saturday".split(" ");
const second = 1000,
  minute = 60 * second,
  hour = 60 * minute,
  day = 24 * hour;
const units = { sec: second, min: minute, hou: hour, hr: hour, day, wee: 7 * day };

// None of these has a group of its own, so they can be put together.
const digits = `(?:${Object.keys(tens).join("|")})(?:[- ](?:${small.slice(1, 10).join("|")}))?|${small.slice(1).toReversed().join("|")}`;
const N = `(?:\\d+(?:\\.\\d+)?|${digits}|an?(?: couple(?: of)?| few)?)`;
const U = "(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?)";
const D = `(?:half an? (?:hour|minute|day)|(?:a |three )?quarters? of an hour|${N}(?: and a half)?[- ]?${U}(?: and an? (?:half|quarter))?(?:,? (?:and )?${N}[- ]?${U})?)`;
const half = "(?:am|pm)";
const part = "(?:morning|afternoon|evening|night)";
const names = `(?:${week.join("|")})`;
const H = `(?:[01]?\\d|2[0-3]|${small.slice(1, 13).toReversed().join("|")})`;
const M = `(?:[0-5]\\d|(?:oh |o )(?:${small.slice(1, 10).join("|")})|${digits})`;
// “3”, “3:30”, “three thirty”, “half past three”. The first two forms are only a
// time after “at”.
const bare = `(?:(?:half|(?:a )?quarter|${N}(?: minutes?)?) (?:past|to|after|before) ${H}(?: ?${half})?|${H}(?:[:.]${M}| ${M})?(?: ?${half})?)`;
const clear = `(?:${H}(?:[:.]${M}| ${M})? ?${half}|${H}:[0-5]\\d|(?:half|(?:a )?quarter) (?:past|to) ${H}|noon|midday|midnight)`;
const C = `(?:(?:at|by|around|about|for) (?:about |around )?(?:noon|midday|midnight|${bare})|${clear})`;
const list = `${names}s?(?:(?:,| and|, and) (?:on )?${names}s?)*`;
const R = `(?:(?:every|each) (?:single )?(?:day|${part}|week ?day|week ?end|hour|minute|half an? hour|half hour|${N} ${U}|${list}(?: ${part})?)|daily|hourly|on week ?(?:days|ends)|on ${names}s(?: and (?:on )?${names}s)*)`;
const Y = `(?:(?:the )?day after tomorrow|tomorrow(?: ${part})?|today|tonight|(?:in the|this|later this) ${part}|later today|at night|(?:on |next |this |this coming |on the next )?${names}(?: ${part})?)`;
const I = `(?:(?:in|after)(?: about| around)? ${D}(?: from now)?|${D} from now)`;
const block = `(?:${R}|${I}|${Y}|${C})(?:,? (?:and )?(?:${R}|${I}|${Y}|${C}))*`;
const only = new RegExp(`^${block}$`);
const atEnd = new RegExp(`^(.*?)(?:[ ,:]+|^)(${block})$`);
const atStart = new RegExp(`^(${block})(?=[ ,:]|$)[ ,:]*(.*)$`);
const inside = {
  repeat: new RegExp(R, "g"),
  wait: new RegExp(I, "g"),
  day: new RegExp(Y, "g"),
  clock: new RegExp(C, "g"),
};

// Small letters, plain marks and one way to write each time.
const tidy = (text) =>
  String(text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/\b([ap])\. ?m\b\.?/g, "$1m")
    .replace(/(\d)\s*([ap]m)\b/g, "$1 $2")
    .replace(/ o'? ?clock\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?,]+$/, "");

function number(text) {
  const said = text.trim();
  if (/^\d/.test(said)) return +said;
  if (/couple/.test(said)) return 2;
  if (/few/.test(said)) return 3;
  if (/^an?$/.test(said)) return 1;
  const [first, then] = said.split(/[- ]/);
  if (tens[first]) return tens[first] + (then ? small.indexOf(then) : 0);
  return small.indexOf(said);
}
// How long “an hour and a half” is.
function length(text) {
  const said = tidy(text).replace(/^(?:in|after)(?: about| around)? | from now$/g, "");
  if (!new RegExp(`^${D}$`).test(said)) return;
  let m = /^half an? (\w+)$/.exec(said);
  if (m) return units[m[1].slice(0, 3)] / 2;
  if (/quarters? of an hour$/.test(said)) return (/^three/.test(said) ? 45 : 15) * minute;
  let all = 0;
  const each = new RegExp(`(${N})( and a half)?[- ]?(${U})(?: and an? (half|quarter)(?! ?${U}))?`, "g");
  while ((m = each.exec(said))) {
    const unit = units[m[3].slice(0, 3)] ?? units[m[3].slice(0, 2)];
    all += (number(m[1]) + (m[2] ? 0.5 : 0) + (m[4] ? (m[4] === "half" ? 0.5 : 0.25) : 0)) * unit;
  }
  return all || undefined;
}
// The hour and minute, and whether it is sure which half of the day.
function clock(text) {
  const said = text.replace(/^(?:at|by|around|about|for) (?:about |around )?/, "");
  if (/^(?:noon|midday)$/.test(said)) return { h: 12, m: 0, sure: true };
  if (said === "midnight") return { h: 0, m: 0, sure: true, next: true };
  const pm = /pm$/.test(said);
  const sure = /[ap]m$/.test(said);
  const words = said.replace(/ ?[ap]m$/, "");
  let h, m;
  let got = new RegExp(`^(half|(?:a )?quarter|${N})(?: minutes?)? (past|to|after|before) (${H})$`).exec(words);
  if (got) {
    m = got[1] === "half" ? 30 : /quarter/.test(got[1]) ? 15 : number(got[1]);
    h = number(got[3]);
    if (/to|before/.test(got[2])) (m = 60 - m), (h = h === 0 ? 23 : h - 1 || (sure ? 0 : 12));
  } else {
    got = new RegExp(`^(${H})(?:[:. ](${M}))?$`).exec(words);
    if (!got) return;
    h = number(got[1]);
    m = got[2] ? number(got[2].replace(/^oh? /, "")) : 0;
  }
  if (!(h >= 0 && h < 24 && m >= 0 && m < 60)) return;
  if (sure) {
    if (h > 12) return;
    return { h: (h % 12) + (pm ? 12 : 0), m, sure };
  }
  return { h, m, sure: h > 12 || h === 0 || /^0\d/.test(words) };
}
const start = { morning: 9, afternoon: 15, evening: 19, night: 21 };
// Which half of the day “at 3” means, next to a part of the day or without one.
function hourOf({ h, m, sure }, when) {
  if (sure || !when) return { h, m, sure: sure || false };
  if (when === "morning") return { h: h % 12, m, sure: true };
  if (when === "night" && (h === 12 || h < 5)) return { h: h % 12, m, sure: true, next: true };
  return { h: h < 12 ? h + 12 : h, m, sure: true };
}
// Nobody plans something for 3 at night without saying so.
const likely = ({ h, m, sure }) => ({ h: !sure && h < 7 ? h + 12 : h, m });
function on(base, days, { h, m }) {
  const at = new Date(base);
  at.setDate(at.getDate() + days);
  at.setHours(h, m, 0, 0);
  return at.getTime();
}

// The next time of something that repeats, after `from`.
function next(repeat, from, since = from) {
  if (repeat.every) {
    const past = Math.max(0, Math.floor((from - since) / repeat.every));
    return since + (past + 1) * repeat.every;
  }
  for (let i = 0; i < 9; i++) {
    const at = on(from, i, repeat);
    if (at > from && repeat.days.includes(new Date(at).getDay())) return at;
  }
}

// What the words for a time mean, as { at } or { at, repeat }.
function resolve(words, now) {
  const said = tidy(words);
  const find = (kind, text) => text.match(inside[kind]) || [];
  let left = said;
  const take = (kind) => {
    const all = find(kind, left);
    for (const one of all) left = left.replace(one, " ");
    return all;
  };
  const repeats = take("repeat");
  const waits = take("wait");
  const days = take("day");
  const clocks = take("clock");
  if (/[a-z\d]/.test(left.replace(/\band\b/g, ""))) return;
  if (repeats.length > 1 || waits.length > 1 || days.length > 2 || clocks.length > 1) return;
  if (waits.length) {
    if (repeats.length || days.length || clocks.length) return;
    const ms = length(waits[0]);
    return ms >= second && ms <= 370 * day ? { at: now + ms, wait: ms } : undefined;
  }
  const time = clocks.length ? clock(clocks[0]) : undefined;
  if (clocks.length && !time) return;
  const about = [...repeats, ...days].join(" ");
  const when = /tonight/.test(about) ? "night" : new RegExp(part).exec(about)?.[0];

  if (repeats.length) {
    const [every] = repeats;
    if (days.some((one) => !new RegExp(`^(?:in the|at) ?${part}`).test(one))) return;
    const each = /^(?:every|each) (?:single )?(.*)$/.exec(every)?.[1] ?? every;
    const steady = each === "hourly" || each === "hour" ? hour : each === "minute" ? minute : /^half/.test(each) ? 30 * minute : length(each);
    // “Every day” has a time of day. “Every two days” would need one too.
    if (steady && !/^(?:single )?day$/.test(each)) {
      if (time || when || steady >= day) return;
      return steady >= minute ? { at: now + steady, repeat: { every: steady } } : undefined;
    }
    const named = week.flatMap((name, i) => (each.includes(name) ? [i] : []));
    const on = named.length ? named : /week ?day/.test(each) ? [1, 2, 3, 4, 5] : /week ?end/.test(each) ? [0, 6] : [0, 1, 2, 3, 4, 5, 6];
    // “Every day” without a time isn't enough to go by.
    if (!time && !when) return { ask: true, days: on };
    const { h, m } = time ? likely(hourOf(time, when)) : { h: start[when], m: 0 };
    const repeat = { days: on, h, m };
    return { at: next(repeat, now), repeat };
  }

  const today = new Date(now);
  let ahead;
  for (const one of days) {
    if (/day after tomorrow/.test(one)) ahead = 2;
    else if (/^tomorrow/.test(one)) ahead = 1;
    else if (/today|tonight|this (?:morning|afternoon|evening|night)/.test(one)) ahead = 0;
    else {
      const i = week.findIndex((name) => one.includes(name));
      if (i >= 0) ahead = (i - today.getDay() + 7) % 7 || 7;
    }
  }
  if (!time) {
    if (!days.length) return;
    // “Today” could be any time.
    if (!when && ahead === 0) return { ask: true };
    const at = { h: start[when || "morning"], m: 0 };
    let then = on(now, ahead ?? 0, at);
    if (then <= now && ahead === undefined) then = on(now, 1, at);
    // “Tonight”, said late in the evening.
    if (then <= now && when === "night") then = now + hour;
    return then > now ? { at: then } : undefined;
  }
  const at = hourOf(time, when);
  if (ahead) return { at: on(now, ahead + (time.next || at.next ? 1 : 0), at.sure ? at : likely(at)) };
  if (at.sure) {
    const then = on(now, at.next && ahead === 0 && today.getHours() >= 12 ? 1 : 0, at);
    if (then > now) return { at: then };
    return ahead === 0 ? undefined : { at: on(now, 1, at) };
  }
  // “At 3”: the next time a clock says so, but only at night if that is soon.
  for (const h of [at.h, at.h + 12, at.h + 24, at.h + 36]) {
    const then = on(now, Math.floor(h / 24), { h: h % 24, m: at.m });
    if (then <= now || (ahead === 0 && h >= 24)) continue;
    if (h % 24 >= 7 || then - now < 5 * hour) return { at: then };
  }
}

// Takes the time out of a request: { words, rest }, or nothing. It stands at the
// start or at the end, as in “tomorrow, remind me to call Maya at 3”.
function apart(text) {
  const said = String(text).replace(/\s+/g, " ").trim().replace(/[.!?,]+$/, "");
  const low = tidy(said);
  // Both have to be as long, to cut the same words out of the original.
  const same = low.length === said.length ? said : low;
  if (only.test(low)) return { words: low, rest: "" };
  const end = atEnd.exec(low);
  const front = atStart.exec(end ? end[1] : low);
  if (!end && !front) return;
  const from = front ? (end ? end[1] : low).length - front[2].length : 0;
  const to = end ? end[1].length : low.length;
  return {
    words: [front?.[1], end?.[2]].filter(Boolean).join(" "),
    rest: same.slice(from, to).replace(/^[ ,:]+|[ ,:]+$/g, ""),
    front: front?.[1],
    end: end?.[2],
  };
}

// How to say it back.
const oclock = (at) => {
  const d = new Date(at);
  if (!d.getMinutes() && d.getHours() % 12 === 0) return d.getHours() ? "noon" : "midnight";
  return d.toLocaleTimeString("en-US", { hour: "numeric", ...(d.getMinutes() && { minute: "2-digit" }) });
};
const many = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
function lasting(ms) {
  const round = ms >= 10 * minute ? Math.round(ms / minute) * minute : Math.round(ms / second) * second;
  const parts = [
    [Math.floor(round / day), "day"],
    [Math.floor(round / hour) % 24, "hour"],
    [Math.floor(round / minute) % 60, "minute"],
    [Math.floor(round / second) % 60, "second"],
  ].filter(([n]) => n);
  return parts.slice(0, 2).map(([n, word]) => many(n, word)).join(" and ") || "a moment";
}
const midnight = (at) => new Date(at).setHours(0, 0, 0, 0);
function spoken({ at, repeat, wait }, now) {
  if (repeat?.every) return "every " + (repeat.every === hour ? "hour" : repeat.every === minute ? "minute" : lasting(repeat.every));
  if (repeat) {
    const time = oclock(new Date(now).setHours(repeat.h, repeat.m, 0, 0));
    const which = repeat.days.length === 7 ? "every day" : String([...repeat.days].sort()) === "1,2,3,4,5" ? "every weekday" : String([...repeat.days].sort()) === "0,6" ? "every weekend" : "every " + repeat.days.map((i) => week[i][0].toUpperCase() + week[i].slice(1)).join(" and ");
    return `${which} at ${time}`;
  }
  if (wait && wait < 12 * hour) return "in " + lasting(wait);
  const days = Math.round((midnight(at) - midnight(now)) / day);
  const time = "at " + oclock(at);
  if (!days || time === "at midnight" && at - now < day) return time;
  if (days === 1) return "tomorrow " + time;
  const d = new Date(at);
  if (days < 7) return `${d.toLocaleDateString("en-US", { weekday: "long" })} ${time}`;
  return `${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} ${time}`;
}

module.exports = { apart, resolve, next, length, spoken, lasting, oclock, tidy, duration: D };
