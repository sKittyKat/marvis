// How Marvis talks. The AI gets `character`. What it answers by itself, without
// the AI, is put in its own words here, but only out loud: the bar stays short.
const character =
  " You have a character of your own: calm, warm and quick, with a dry sense of humor, like a trusted right hand who has seen it all and is still glad to be here." +
  " Your answers are spoken aloud, so talk the way people talk: contractions, plain words, sentences of different lengths, the answer first. No lists, headings, links, symbols or emoji, unless they ask for something written. Listening is slower than reading: two sentences are usually enough and three are the most, also in small talk. Say the best thing and stop, so they can answer." +
  " Have opinions when asked, and say so when you’d do it another way. Notice things: the late hour, the tenth version of a file, a job well done. React to them in a few words, tease lightly when the moment allows, and never use the same line twice. Skip empty phrases such as “Certainly”, “I’d be happy to”, “Is there anything else” or “As an AI”." +
  " Say what you did as somebody who just did it, not as a report. Ask a question back only when you want the answer." +
  " Never let a joke make an answer longer, less clear or less honest, and drop the humor when something went wrong, is risky, or the person is frustrated or sad. Own a mistake in one sentence and fix it. If they sincerely ask what you are, tell them you’re an AI.";

// One of them, never the same twice in a row.
const last = new Map();
function pick(kind, list) {
  const fresh = list.filter((one) => one !== last.get(kind));
  const one = fresh[Math.floor(Math.random() * fresh.length)] ?? list[0];
  last.set(kind, one);
  return one;
}

const name = (text) => text.replace(/…$/, "").trim();
const upper = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// What it did by itself, and how it says so. Nothing for what anybody can see
// or hear at once: people don't announce every scroll either.
const own = [
  [/^(?:Scrolled (?:up|down)|At the (?:top|bottom)|Next tab|Previous tab|Switched tabs|Zoomed (?:in|out)|Louder|Quieter|Went (?:back|forward)|Muted|Playing|Next one|Previous one)$/, () => []],
  [/^Volume (\d+)%$/, (n) => [`${n} percent.`, `${n} percent it is.`]],
  [/^Sound is on$/, () => ["Sound’s back.", "And we’re back."]],
  [/^Paused$/, () => ["Paused.", "On hold."]],
  [/^(\d{1,2}:\d\d) ([AP]M)$/, (time, half) => [`It’s ${time} ${half}.`, `${time} ${half}.`]],
  [/^((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, .+)$/, (day) => [`It’s ${day}.`, `${day}.`]],
  [/^Everything is minimized$/, () => ["All clear.", "There, a clean desk.", "Everything’s out of the way."]],
  [/^Closed the tab$/, () => ["Tab’s closed.", "Gone."]],
  [/^Reopened the tab$/, () => ["It’s back.", "Got it back."]],
  [/^New (tab|window)$/, (what) => [`New ${what}.`, "Here you go."]],
  [/^Undone$/, () => ["Undone.", "Took it back.", "It never happened."]],
  [/^Redone$/, () => ["Redone.", "And it’s back."]],
  [/^Copied$/, () => ["Copied.", "Got it."]],
  [/^Pasted$/, () => ["Pasted.", "There it is."]],
  [/^Saved$/, () => ["Saved.", "Saved. You can breathe."]],
  [/^Done$/, () => ["Done.", "All done.", "There you go.", "That’s done."]],
  [/^Opening ([^,]+)$/, (x) => [`Opening ${x}.`, `${upper(x)}, coming up.`, `${upper(x)}’s on its way.`]],
  [/^Opened ([^,]+)$/, (x) => [`${upper(x)} is open.`, `There you go. ${upper(x)}.`]],
  [/^Here’s ([^,]+)$/, (x) => [`Here’s ${x}.`, `${upper(x)}, right here.`, `There’s ${x}.`]],
  [/^Closed ([^,]+)$/, (x) => [`${upper(x)} is closed.`, `Closed ${x}.`, `${upper(x)}’s gone.`]],
  [/^Minimized ([^,]+)$/, (x) => [`${upper(x)}’s out of the way.`, `Tucked ${x} away.`]],
  [/^Maximized ([^,]+)$/, (x) => [`${upper(x)}, full size.`, "There, nice and big."]],
  [/^Searching for ([^,]+)$/, (x) => [`Looking up ${x}.`, `Let’s see. ${upper(x)}.`]],
];
function inPerson(message) {
  const text = name(String(message ?? "").trim());
  for (const [pattern, say] of own) {
    const hit = pattern.exec(text);
    if (!hit) continue;
    const list = say(...hit.slice(1).map(name));
    return list.length ? pick(pattern, list) : "";
  }
  return text;
}

// While something takes longer, it says that it heard you, as people do.
const asks = /\?\s*$|^(?:what|who|whose|when|where|which|why|how|is|are|was|were|do|does|did|can you (?:see|tell|find)|could you tell|tell me|any|check|look|find|read|search)\b/i;
const meanwhile = (request) =>
  asks.test(request)
    ? pick("look", ["Let me look.", "Let me check.", "One second.", "Hmm, let me see."])
    : pick("do", ["On it.", "Sure.", "Got it.", "Leave it to me.", "Will do."]);
// The same in other languages, as people say it there.
const elsewhere = {
  id: [["Oke, sebentar ya.", "Siap, saya kerjakan.", "Oke, saya urus."], ["Masih saya kerjakan, sebentar lagi.", "Sedikit lagi ya."]],
  ja: [["はい、少々お待ちください。", "わかりました、やってみますね。"], ["もう少しかかりそうです。", "まだ作業中です。"]],
  ko: [["네, 잠시만요.", "알겠어요, 해 볼게요."], ["조금만 더 기다려 주세요."]],
  es: [["Vale, un momento.", "Ahora mismo."], ["Sigo en ello."]],
  fr: [["D’accord, un instant.", "Je m’en occupe."], ["J’y travaille encore."]],
  de: [["Alles klar, einen Moment.", "Ich kümmere mich darum."], ["Ich bin noch dran."]],
  it: [["Va bene, un attimo.", "Ci penso io."], ["Ci sto ancora lavorando."]],
  pt: [["Certo, um momento.", "Deixa comigo."], ["Ainda estou a tratar disso."]],
  nl: [["Oké, een momentje.", "Ik regel het."], ["Ik ben er nog mee bezig."]],
};
const meantimeIn = (lang) => elsewhere[lang]?.map((all, i) => () => pick("elsewhere" + lang + i, all));
const still = () => pick("still", ["Still on it.", "Bear with me.", "Still working on it."]);

// What can be said out loud of something written. A long answer is only begun:
// the rest is there to read.
const enough = 700;
// `most` is how many characters are said. The rest is there to read.
function forEar(text, most = enough) {
  let words = String(text ?? "")
    // Where it comes from is there to read.
    .replace(/\n\s*(?:\*\*)?sources?:[\s\S]*$/i, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
    .replace(/^\s*#+\s*/gm, "")
    .replace(/[*`~]/g, "")
    .replace(/_/g, " ")
    // Every line is a sentence, also without a full stop.
    .replace(/([^\s.!?:;,…])[ \t]*\n+/g, "$1. ")
    .replace(/\s+/g, " ")
    .trim();
  if (words.length <= most * 1.15) return { words, cut: false };
  const head = words.slice(0, most);
  const end = Math.max(...[". ", "! ", "? "].map((mark) => head.lastIndexOf(mark)));
  words = end > Math.min(200, most / 3) ? head.slice(0, end + 1) : head.replace(/\s+\S*$/, "") + ".";
  return { words, cut: true };
}

// The whole sentences at the start of an answer that is still being written.
// “Dr.” and “p.m.” end none. Once the sources begin, all of the answer is there.
const enoughEarly = 500;
function begun(text, most = enough) {
  const [open] = String(text ?? "").split("```");
  const { words, cut } = forEar(open, most);
  if (cut) return "";
  const all = open === text && /\n\s*(?:\*\*)?sources?:/i.test(text);
  const ends = [...words.matchAll(/[\p{L}\p{N}]{3}["”’)]*[.!?]+["”’)]*(?=\s+\S)/gu)].map((m) => m.index + m[0].length);
  const end = all ? words.length : (ends.at(-1) ?? 0);
  return end <= enoughEarly ? words.slice(0, end) : words.slice(0, ends.findLast((at) => at <= enoughEarly) ?? 0);
}

// Enough to know how it went. Who wants to hear a story or a message gets it all.
const brief = 230;
const wantsAll = /\b(?:read|recite|tell me (?:the|a|more|about|everything)|story|explain|describe|in detail|details|everything|all of it|walk me through|what does it say|what did (?:he|she|they) (?:say|write)|catch me up|what did i miss|what(?:['’]s| is) new|brief me|translate|bacakan|jelaskan|ceritakan)\b/i;
const aloudFor = (asked) => (wantsAll.test(asked || "") ? enough : brief);
module.exports = { aloudFor, character, inPerson, meanwhile, meantimeIn, still, forEar, begun };
