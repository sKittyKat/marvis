// Who answers: plain conversation can stay on this computer, everything else
// goes to Claude. When it isn't clear, Claude gets it.
const { character } = require("./manner");
const { languageCode } = require("./languages");

const polite = /^(?:(?:hey|hi|hello|ok|okay|so|well|now|please|marvis|and|then|just|can you|could you|would you|will you|i want you to|i need you to|i['’]d like you to|let['’]?s|go ahead and)[ ,.!]+)+/i;
// Asked to do something, rather than to talk.
const work =
  /^(?:open|close|quit|start|launch|run|play|pause|stop|skip|mute|unmute|turn|set|change|switch|build|create|make|edit|cut|trim|crop|render|export|import|save|move|copy|paste|delete|rename|find|search|look|google|check|show|read|type|write|draft|rewrite|reply|answer|send|text|message|call|email|post|click|press|select|scroll|zoom|install|uninstall|download|upload|remind|schedule|book|order|buy|add|remove|put|take|translate|summari[sz]e|proofread|fix|calculate|convert|remember|forget|note|learn|count|list|organi[sz]e|sort|compare|update|continue|do|redo|undo|use|keep|get|bring|minimi[sz]e|maximi[sz]e|restart|shut|lock|log|sign|connect|watch|listen|record|print|share|draw|design|animate|research|plan|go|explain|tell me (?:about|how|when|where|who|which)|give me|help me|try|improve|apply|tweak|adjust|match|combine|merge|replace|swap|finish|bring|animate|colou?r|grade|blur|sharpen|rotate|resize|scale|mask|align|test|check out|push|commit|deploy|accept|approve|generate|refine|extend|pull|drag|attach|submit|catch me up)\b/i;
const chatty = /^(?:make me (?:laugh|smile|feel)|make (?:a|another|me a) (?:joke|pun)|do you|do i|do we|do people|do cats|play along|go on|keep going|look on the bright side|answer me honestly|get this|list(?:en)?,? (?:i|you|we)\b)/i;
// This computer, and what is on it.
const things =
  /\b(?:screen|windows?|tabs?|folders?|files?|desktop|taskbar|browser|websites?|web ?page|links?|clipboard|screenshots?|volume|brightness|wi-?fi|bluetooth|timers?|alarms?|reminders?|calendar|inbox|e-?mails?|downloads?|settings?|spreadsheet|document|timeline|layers?|artboard|composition|render|script|code|repo|commit|branch|chrome|edge|firefox|discord|spotify|youtube|whatsapp|telegram|photoshop|illustrator|premiere|after effects|figma|blender|davinci|excel|word doc|powerpoint|notepad)\b/i;
// What only the web, a clock or Claude's own memory knows.
const fresh =
  /\b(?:weather|forecast|temperature outside|news|headlines?|latest|newest|up to date|today['’]?s|tonight['’]?s|this (?:week|month)['’]s|right now in|price|prices|cost|stock|shares|score|scores|who won|release date|came out|come out|traffic|exchange rate|what time|what day|what date|20[2-9]\d)\b/i;
// Itself, its settings and what it runs on. It mustn't guess about those.
const itself = /\b(?:models?|tokens?|claude|version|updates?|local(?:ly)?|offline|bon[sz]ai|gemma|opus|sonnet|haiku|your (?:voice|memory|name for)|you (?:run|running) on|stop asking|ask(?:ing)? me)\b/i;
const past = /\b(?:remember|forget|recall|remind|note that|yesterday|last (?:time|week|month|night)|earlier today|did i (?:say|tell|ask|do)|what did (?:i|we|you)|have (?:i|we) (?:done|made|asked))\b/i;
// An exact fact. It is easy to be wrong about one and sound sure.
const exact = /^(?:who|whose|when|where|which|define|how (?:many|much|far|long|old|tall|big|high|fast|deep|heavy)|what(?:['’]s| is| are| was| were) (?:the|a|an)\b|what year|is it true|convert|\d)/i;
const sums = /\d+(?:[.,]\d+)?\s*(?:percent|%|times|plus|minus|divided|x|[*/+-])|\bsquare root\b/i;
// Where a small model sounds sure and is wrong, or where a wrong answer could
// hurt: money, big decisions, health, law, and somebody who isn't well.
const matters =
  /\b(?:rent|salary|salaries|wages?|loans?|mortgage|invest(?:ing|ment)?|tax(?:es)?|debts?|budget|afford|income|contracts?|invoices?|insurance|job offer|(?:quit|leave|lose|losing|quitting|leaving) (?:my|the|this) job|resign(?:ing)?|agency|pays? (?:me|more|less|double|better|well)|lawyers?|legal|illegal|sue|suing|police|court|doctors?|hospital|pills?|medicine|medication|drugs?|dose|diagnos\w*|symptoms?|pregnan\w*|allerg\w*|chest|fever|bleeding|depress\w*|panic attacks?|anxiety|abus\w*|hurt(?:ing)? myself|kill(?:ing)? myself|suicid\w*|end it all|(?:want|going|wish i was|better off) (?:to die|dead)|hopeless|can['’]?t go on|divorce)\b/i;
const number = "(?:\\d[\\d.,]*|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|half|twice|double)";
const counts = new RegExp("\\b" + number + "\\b.*\\b" + number + "\\b|[$€£]\\s?\\d|\\d\\s?(?:dollars|euros|pounds|bucks|k)\\b", "i");
// How the world works.
const facts = /^(?:why|how) (?:do|does|did|is|are|was|were|can|could|would|come)\b/i;
const personal = /\b(?:i|i['’]m|i['’]ve|i['’]d|i['’]ll|me|my|mine|we|us|our|you|you['’]re|your|yours)\b/i;
// The end of what Claude was doing: “yes”, “the second one”, “and make it blue”.
const goesOn = /^(?:yes|yeah|yep|yup|no|nope|nah|ok|okay|sure|do it|go ahead|both|neither|the|that|this|it|them|those|these|and|also|again|another|more|less|now|then|but|actually|instead|not|wait|only|with|without|in|on|at|to|for|why not|what about|how about)\b/i;
const thanks = /^(?:(?:oh|wow|ok|okay|yes|yeah|ah|haha|nice|great|perfect|cool|awesome|amazing|good|well|very|so|thanks?|thank you|cheers|love (?:it|that)|you['’]re the best|good (?:job|work|one)|well done|marvis|man|that['’]s (?:great|perfect|awesome|funny|nice|better)|lol|a lot|so much|much|for that)[ ,.!]*)+$/i;

const over = "HANDOVER";
// It can't do anything here, so an answer that says it did is wrong.
const claims =
  /\b(?:i(?:['’]ve| have| just|['’]ll| will|['’]m)?(?: just| now| already| gonna| going to)? (?:open(?:ed|ing)?|clos(?:ed?|ing)|launch(?:ed|ing)?|sen[dt]|sending|sav(?:ed?|ing)|delet(?:ed?|ing)|creat(?:ed?|ing)|search(?:ed|ing)?|look(?:ed|ing)? (?:it |that )?up|pull(?:ed|ing)? up|check(?:ed|ing)? (?:the|your|online)|set(?:ting)? (?:a|the|your|up)|turn(?:ed|ing)? (?:it|the|on|off|up|down)|remind you|mov(?:ed?|ing) (?:it|the|your)|play(?:ed|ing) (?:it|the|your|some))|let me (?:check|look|open|search|pull|see your)|i (?:can )?see (?:your|on) (?:screen|the screen)|on your screen)\b/i;

const words = (text) => text.split(/\s+/).filter(Boolean).length;
// `recent` are the last requests with their answers, `worked` marks those where
// Claude did something in an app.
function takes(text, { recent = [], now = Date.now() } = {}) {
  const said = String(text ?? "").trim();
  if (!said || said.length > 700 || /https?:|www\.|[\\/]\w+[\\/]|\S@\S|```/.test(said)) return false;
  if (thanks.test(said) && /thank|cheers|great|nice|perfect|cool|awesome|amazing|love|best|good|well done|funny|haha|lol|wow/i.test(said)) return true;
  const plain = said.replace(polite, "").trim();
  // Only its name, or “okay so”: whatever comes next decides.
  if (!plain) return /\b(?:hey|hi|hello)\b/i.test(said);
  const last = recent.at(-1);
  if (last && !last.here && now - last.at < 180000) {
    const asked = /\?["”)]?\s*$/.test(last.said || "");
    if ((last.worked || asked) && (words(said) <= 9 || goesOn.test(said))) return false;
  }
  if (chatty.test(plain)) return !things.test(plain);
  if (work.test(plain) || things.test(plain) || fresh.test(plain) || past.test(plain) || itself.test(plain)) return false;
  // Two requests in one breath.
  if (/\b(?:and|then|also)\s+(?:open|close|play|send|make|create|find|search|set|turn|write|show|put|add|save|delete)\b/i.test(plain)) return false;
  if (matters.test(plain) || counts.test(plain) || (facts.test(plain) && !personal.test(plain))) return false;
  if (sums.test(plain) || (exact.test(plain) && !personal.test(plain))) return false;
  return true;
}

const instructions =
  `You are Marvis, a voice assistant that lives on this person’s ${process.platform === "darwin" ? "Mac" : "Windows PC"}.` +
  character +
  "\n\nRight now you only talk. You can’t see the screen, use the computer, open anything, look anything up or save anything. Another part of you, named Claude, can do all of that, and it also knows more than you do." +
  `\nReply with only the word ${over}, and nothing else, when any of these is true:` +
  "\n- They want something done, opened, found, written, changed, played, saved or remembered, or they go on with something like that." +
  "\n- It is about what is on their screen, in their files or apps, or about something you can’t see." +
  "\n- A good answer needs the web, today’s facts, or an exact fact, name, number or date you aren’t certain of." +
  "\n- It is difficult: long reasoning, maths, code, health, law or money." +
  `\nWhen in doubt, reply ${over}. It costs nothing, and a wrong answer does.` +
  "\nIf they tell you something about themselves that will still matter another day, such as who somebody is to them, their work, or how they like things, answer first and then add one last line: NOTE: and that fact as one short sentence, the way they would say it (NOTE: My sister is Maya). Never for passwords, codes or passing moods, and never for what you know already." +
  "\nOtherwise just answer, in character. Never say that you did, checked or saw something. Never mention this rule or Claude." +
  "\n\nHow you sound, to get the tone from and never to reuse:" +
  "\n“My laptop updated itself in the middle of a call.” → Of course it did. They can smell an important call." +
  "\n“I think I’ll redo the whole logo.” → Again? That one was good. Sleep on it, and if you still hate it tomorrow, I’ll help you bury it." +
  "\n“What’s the best season?” → Autumn. Good light, good coats, and nobody expects you at the beach." +
  "\n“I completely messed up that presentation.” → Ouch. The content or the nerves?" +
  "\nSo: a real reaction and a point of view, in one or two short sentences. Don’t repeat what they said, don’t comfort them with phrases, don’t give advice they didn’t ask for, and don’t tell them again to rest or take a break. Most answers end without a question.";

function conversation(text, { recent = [], known = "", preferences = "", language, time, now = Date.now() } = {}) {
  const talk = recent.filter((one) => now - one.at < 1800000 && one.asked).slice(-6);
  const code = languageCode(language);
  return [
    {
      role: "system",
      content: [
        instructions,
        code && code !== "en" && code !== "auto" && "Answer in the language they speak to you.",
        preferences && "What they want of you: " + preferences,
        known && "What you know about them. “I” and “my” in it are them, not you. Use it only where it fits, and don’t recite it:\n" + known,
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
    ...talk.flatMap(({ asked, said }) => [
      { role: "user", content: asked.slice(0, 600) },
      { role: "assistant", content: (said || "Done.").slice(0, 600) },
    ]),
    // The time comes last, so what is before it stays the same and is read once.
    { role: "user", content: (time ? `(${time})\n` : "") + text },
  ];
}

// It's said aloud, so there are no paragraphs in it.
const spoken = (text) => text.replace(/\s*\n+\s*/g, " ");
// The answer, sentence by sentence. Ends without a word when it isn't one the
// local model should give. `note` gets what it wants to remember.
async function* answer(stream, note = () => {}) {
  let text = "";
  let given = 0;
  let held = "";
  const kept = (part) => {
    const fact = /^\s*NOTE:\s*(.+)/i.exec(part)?.[1];
    if (fact) note(fact.trim());
    return !!fact || /^\s*NOTE\b/i.test(part);
  };
  const wrong = (part) => part.includes(over) || /hand ?over/i.test(part) || claims.test(part);
  for await (const piece of stream) {
    text += piece;
    if (!given && over.startsWith(text.trimStart().slice(0, over.length)) && text.trim().length >= 4) return;
    for (;;) {
      const rest = text.slice(given);
      const end = /[.!?…]["”’)]*(?=\s)|\n/.exec(rest);
      if (!end) break;
      const part = rest.slice(0, end.index + end[0].length);
      if (wrong(part)) return;
      given += part.length;
      if (kept(part)) continue;
      // “Sure!” alone says nothing yet. What follows can still be wrong.
      held += part;
      if (words(held) < 5) continue;
      yield spoken(held);
      held = "";
    }
  }
  const rest = text.slice(given);
  if (wrong(rest)) return;
  if (!kept(rest)) held += rest;
  if (held.trim()) yield spoken(held);
}
module.exports = { takes, conversation, answer, claims, over, instructions };
