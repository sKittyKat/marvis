// What the character says as a teacher, and what he does while he says it. Short,
// warm, and always about what just happened. A line is a few parts: his own
// words, or a word of the language, each with what his body does from then on.
const line = (text, length = 110) => {
  const all = String(text ?? "").replace(/\s+/g, " ").trim();
  if (all.length <= length) return all;
  return all.slice(0, all.lastIndexOf(" ", length - 1)).replace(/[,;:. ]+$/, "") + "…";
};
const say = (text, act, aim) => ({ text, ...(act && { act }), ...(aim && { aim }) });
const own = (text, spoken, act, aim) => ({ text, own: true, say: spoken || text, ...(act && { act }), ...(aim && { aim }) });
// He comes in first, and speaks once he stands there.
const enters = { text: "", act: "enter", pause: 2300 };
const first = (text) => String(text || "").split(/[,;]/)[0].trim();

// How he begins when something happens. The next of each is chosen ahead, so its
// sound can be ready before it's needed, and he never has to clear his throat.
const starts = {
  new: ["Here’s a new one: ", "Look at this one: ", "Something new: ", "Meet "],
  word: ["New word: ", "Here’s a word: ", "Listen: ", "Next word: "],
  grammar: ["A new pattern: ", "Some grammar: ", "This one is useful: "],
  wrong: ["Not quite. ", "Oh, not that one. ", "Good try. ", "That’s a tricky one. "],
  aw: ["Not this time. ", "Hm, not quite. "],
  gave: ["That’s fine. ", "No problem. ", "Good that you ask. "],
  almost: ["Almost! ", "So close! ", "Nearly! "],
  second: ["That’s it! ", "Much better! ", "Yes, like that! "],
  back: ["See? Now you’ve got it. ", "There it is! ", "I knew you’d get it. "],
  traced: ["Lovely!", "That’s it!", "Beautiful.", "Well written!"],
};

class Guide {
  constructor({ random = Math.random } = {}) {
    this.random = random;
    this.used = new Map();
    this.ahead = {};
    this.row = 0;
    this.tips = 0;
    this.taught = new Set();
  }
  // One way to begin, and the next one is chosen.
  start(name) {
    const text = this.ahead[name] || this.pick(name, starts[name]);
    this.ahead[name] = this.pick(name, starts[name]);
    return text;
  }
  // How he may begin next.
  soon(names) {
    return names.map((name) => say((this.ahead[name] ??= this.pick(name, starts[name]))));
  }
  // Not the same again and again.
  pick(name, all) {
    const before = this.used.get(name) || [];
    const open = all.map((_, i) => i).filter((i) => !before.includes(i));
    const i = open[Math.floor(this.random() * open.length)] ?? 0;
    this.used.set(name, [...before, i].slice(-Math.max(1, Math.floor(all.length * 0.6))));
    return all[i];
  }
  // ---- Coming in
  languages() {
    return { home: "rest", parts: [enters, say("Hi! ", "hello"), say("Which language shall we learn?", "tell")] };
  }
  welcome({ name }, back) {
    if (back) return { home: "rest", parts: [say(`Where should we start with ${name}?`, "attend")] };
    return { home: "rest", parts: [enters, say("Hi! I’m Marvis, ", "hello"), say("and I’ll be your teacher. "), say(`Where do we start with ${name}?`, "tell")] };
  }
  greet({ name }, { days = 0, due = 0, again }) {
    this.row = 0;
    if (again) return { home: "attend", parts: [say(this.pick("more", ["Another round? I like that.", "Let’s go on!", "Here we go again!", "More? Gladly."]), "go")] };
    const hello = this.pick("hello", ["Welcome back! ", "There you are! ", "Hey, good to see you! ", "Hi again! "]);
    const then = days > 1 ? `Day ${days + 1} in a row. ` : "";
    return { home: "attend", parts: [enters, say(hello, "hello"), say(then + (due > 5 ? `${due} things want to be remembered.` : this.pick("start", [`Ready for some ${name}?`, "Let’s go!", `Time for ${name}.`])), "go")] };
  }
  test() {
    return { home: "attend", parts: [say("Show me what you know. ", "attend"), say("If you don’t know one, just say so.", "nods")] };
  }
  tested(count) {
    return { home: "attend", parts: [], act: count % 3 === 2 ? "nods" : undefined };
  }
  placed(stage, letters) {
    return letters ? { home: "rest", parts: [say(`You’re at ${stage}. `, "cheer"), say("Nice. That’s where we start.", "tell")] } : { home: "rest", parts: [say("We start with the letters. ", "tell"), say("That’s the fun part.", "wink")] };
  }
  plan(looked) {
    return { home: "rest", parts: [say(looked ? "I looked up how people learn this best. " : "This is how we’ll go about it. ", "explain"), say("One step after the other.")] };
  }
  // ---- Something new
  learn(item, question) {
    const kind = item.strand;
    const fresh = !this.taught.has(kind);
    this.taught.add(kind);
    if (kind === "signs") {
      const beginner = item.stage < 0;
      const start = this.start("new");
      const sound = first(item.sound);
      const parts = [say(start, "fresh", "word"), own(item.sign, question.say, "point", "word")];
      if (beginner) parts.push(say(/^(?:silent|hard|soft|a small)/.test(sound) ? `. It’s ${sound}. ` : `. It sounds like “${sound}”. `));
      else parts.push(say(`. It means “${first(item.meaning)}”. `));
      if (question.like) parts.push(say("Picture " + line(question.like[0].toLowerCase() + question.like.slice(1), 62).replace(/[.…]?$/, ". "), "idea"));
      parts.push(say(question.signs?.[0]?.strokes ? this.pick("trace", ["Now write over it.", "Follow my strokes.", "Your turn: write over it."]) : "Draw over it once.", "shows", "ink"));
      return { home: "watch", parts };
    }
    if (kind === "words") {
      const parts = [say(this.start("word"), "fresh", "word"), own(item.word, question.say, "point", "word"), say(`. It means “${first(item.meaning)}”. `, "tell")];
      if (question.signs) parts.push(say("Write over it.", "shows", "ink"));
      else if (fresh) parts.push(say("Say it aloud once. That helps.", "nods"));
      return { home: question.signs ? "watch" : "rest", parts };
    }
    return { home: "rest", parts: [say(this.start("grammar"), "explain"), own(item.pattern, " "), say(`. It says “${line(item.meaning, 46)}”. `, "point", "word"), say("Here it is in a sentence.", "shows", "example"), own("", question.say)] };
  }
  // What he says while they write over it.
  traced(what, missed) {
    if (what === "done") return { parts: [say(this.start("traced"), this.pick("tracedAct", ["clap", "nods", "pointGlad"]))] };
    if (missed !== 1 && missed !== 3) return { parts: [], act: "shows", aim: "ink" };
    const words = { backwards: "The other way round. Start at the other end.", order: "That one comes later. Watch which is next.", shape: missed > 1 ? "Slowly. Follow the blue line." : "Nearly. Follow the blue line." }[what];
    return { parts: [say(words, "shows", "ink")] };
  }
  // ---- A question
  ask(item, question, { count, most, again }) {
    const { task } = question;
    const ears = task === "hear" || task === "dictate";
    const all = {
      mean: ["What does this mean?", "Do you remember this one?", "And this one?", "What’s this?"],
      pick: [`How do you say “${line(question.big, 40)}”?`, "Which word is it?", "Which one fits?"],
      hear: ["Listen closely. ", "What do you hear? ", "Ears open! "],
      dictate: ["Write what you hear. ", "Listen, then write it. "],
      reading: ["How is it read?", "How do you read this?"],
      read: ["How does this sound?", "What sound is this?", "Do you know this one?"],
      sound: ["How do you read it?", "How is it said?"],
      draw: [`Write “${line(first(question.big), 30)}” from memory.`, "Can you write it without help?", "Now from memory. Take your time."],
      type: ["Type it for me.", "How do you write that?"],
      spell: ["Put the letters together.", "Build the word."],
      order: ["Put it in order.", "What comes first?"],
      gap: ["What fits here?", "Which one belongs there?", "Fill the gap."],
    }[task] || ["What is it?"];
    let text = this.pick("ask " + task, all);
    // Once for every kind he says it aloud, and then it's enough to read it.
    const fresh = !this.taught.has(task);
    this.taught.add(task);
    if (again) text = this.pick("once", ["Once more, this one. ", "Remember this one? ", "Back to this one. "]);
    else if (count === Math.floor(most / 2) && most > 9) text = "Halfway there! ";
    else if (count === most - 1) text = "Last one! ";
    const home = ears ? "hear" : question.draw ? "watch" : "attend";
    const act = ears ? "hear" : question.draw ? "watch" : task === "gap" || task === "order" ? "attend" : "point";
    const parts = [say(text, act, question.sentence ? "sentence" : "word")];
    if (ears) parts.push(own("", question.listen));
    return { home, parts, silent: !fresh && !again && !ears && !/!/.test(text) };
  }
  scored(right) {
    this.row = right ? this.row + 1 : 0;
  }
  // ---- It was right
  right(item, { spoken, missed, tries, quick, note }) {
    const row = this.row + 1;
    const word = own(item.strand === "grammar" ? "" : item.word || item.sign, spoken);
    if (note) return { parts: [say("Right! ", "nods"), say(line(note, 84), "idea")] };
    if ([5, 10, 15, 20].includes(row)) return { parts: [say(`${row} in a row! `, row > 5 ? "party" : "spin"), word] };
    if (missed) return { parts: [say(this.start("back"), "cheer"), word] };
    if (tries > 1) return { parts: [say(this.start("second"), "clap"), word] };
    const [text, act] = this.pick("right", [["Yes! ", "cheer"], ["Nice! ", "hooray"], ["Exactly. ", "nods"], ["Right! ", "clap"], ["Well done! ", "cheer"], ["Perfect. ", "pointGlad"], [quick ? "That was fast! " : "You know it! ", "wink"], ["Great! ", "hooray"], ["Spot on. ", "wink"]]);
    return { parts: [say(text, act, "word"), word] };
  }
  // ---- It wasn't, and they may try again
  almost(hint) {
    return { home: undefined, parts: [say(this.start("almost"), "almost"), say(line(hint, 74) + " "), say(this.pick("retry", ["Once more!", "Try it again.", "You’ve got this."]), "cheerOn")] };
  }
  // ---- It wasn't
  wrong(item, { spoken, mixed, gaveUp, times = 1, answer }) {
    const word = own(item.word || item.sign || answer || "", spoken, "point", "answer");
    const means = item.stage < 0 ? `sounds like “${first(item.sound)}”` : `means “${first(item.meaning)}”`;
    if (item.strand === "grammar") return { parts: [say(gaveUp ? "No problem. " : this.start("aw"), gaveUp ? "shrug" : "aw"), say("It’s ", "point", "answer"), own(answer, " "), say(`: “${line(item.meaning, 44)}”. `), say("Read the sentence once more.", "shows", "sentence")] };
    const start = gaveUp ? this.start("gave") : this.start("wrong");
    const parts = [say(start, gaveUp ? "shrug" : "solace", "answer"), word, say(` ${means}. `)];
    if (mixed) parts.push(own(mixed.text, mixed.say), say(mixed.means ? ` is “${first(mixed.means)}”. ` : " is another one. "));
    else if (times > 1) parts.push(say(this.tip(item) + " ", "idea"));
    parts.push(say(this.pick("cheer", ["It’ll come.", "You’ll get it next time.", "We’ll do it again in a moment.", "That’s how it sticks."]), "cheerOn"));
    return { parts };
  }
  tip(item) {
    const all = item.strand === "signs" ? ["Write it three times in the air.", "Look at its parts, not the whole.", "Say its sound while you write it."] : ["Make a little picture of it in your head.", "Say it aloud, twice.", "Use it in a sentence about your day."];
    return this.pick("tip " + item.strand, all);
  }
  // ---- The end of a round
  done({ asked, right, fresh }, tip) {
    this.row = 0;
    if (!asked) return { home: "rest", parts: [say("Nothing to review right now. ", "shrug"), say("Want something new?", "tell")] };
    const part = right / asked;
    const score = part === 1 ? say(`All ${asked} right! `, "party") : part >= 0.75 ? say(`${right} of ${asked}. I’m proud of you. `, "hug") : part >= 0.5 ? say(`${right} of ${asked}. That’s solid. `, "clap") : say("That was a hard one. ", "aw");
    const more = part < 0.5 ? say("The hard ones are where you learn the most.", "cheerOn") : tip && this.tips++ % 2 === 0 && tip.length < 96 ? say("A tip: " + tip, "explain") : fresh ? say(`And ${fresh} new ${fresh === 1 ? "thing" : "things"}. Shall we go on?`, "tell") : say("Shall we go on?", "tell");
    return { home: "rest", parts: [score, more] };
  }
  // ---- In between
  shift(by, stage) {
    return by > 0 ? { parts: [say("Too easy, huh? ", "annoyed"), say(`Then let’s see how you like ${stage}.`, "wink")] } : { parts: [say("Okay, a bit gentler. ", "nods"), say("No rush.", "nods")] };
  }
  waits(what) {
    if (what === "woke") return { parts: [say(this.pick("woke", ["Oh! I’m awake. I’m awake.", "Hm? I was only resting my eyes.", "Back already? Good!"]))] };
    if (what === "drowsy") return { parts: [say(this.pick("drowsy", ["Still there?", "I’ll just close my eyes for a second…"]))], silent: true };
    return { parts: [say(this.pick("long", ["Take your time.", "No hurry. Think about it.", "If you don’t know it, that’s fine too."]))] };
  }
  poked() {
    const [text, act] = this.pick("poked", [["Hey, that tickles!", "surprised"], ["Hi!", "hello"], ["Boop.", "wink"], ["Eyes on the lesson!", "annoyed"], ["Wheee!", "spin"]]);
    return { parts: [say(text, act)] };
  }
  bye({ asked = 0, right = 0 } = {}) {
    return { parts: [say(asked ? this.pick("bye", ["See you tomorrow!", "Bye! That was fun.", "See you soon!"]) : "See you!", "leave")] };
  }
}
module.exports = { Guide };
