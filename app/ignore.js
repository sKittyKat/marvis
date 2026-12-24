const { afterWake, isOnlyWake } = require("./wake");
const { length } = require("./when");
const { spokenStop } = require("./languages");

// “Ignore me”: they talk to somebody else, for example in a call. Marvis goes on
// with its work and reacts to nothing they say until they call it back. This only
// looks at words. The main process does what they mean.
const tidy = (text) =>
  String(text ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim();
const said = (text) => tidy(afterWake(String(text ?? "")));

const kindly = "(?:(?:hey|ok|okay|please|just|now|so|alright|all right|can you|could you|would you|will you|you can|you should|i want you to|i need you to|go ahead and) )*";
const them = "(?:me|us|my voice|our voices|what (?:i|we)(?: say|'m saying|'re saying| am saying| are saying)|(?:everything|anything|whatever) (?:i|we) say|me and my friends?|this (?:call|conversation|chat))";
const talk = "(?:call|meeting|voice call|video call|voice chat|voice channel|discord(?: call| voice| voice chat)?|conversation)";
const incall = `(?:i'm|im|i am|we're|we are) (?:in|on|joining|going (?:in|into|on|to)) (?:(?:a|an|the|another|my) )?${talk}`;
const ignoring = [
  `(?:ignor(?:e|ed|es|ing)|disregard|tune out) ${them}`,

  "tune me out",
  `(?:stop|quit) (?:listening|reacting|responding|paying attention) to ${them}`,
  `(?:don't|do not|dont|never mind|stop) (?:listen|react|respond|reply|answer|pay attention) to ${them}`,
  "(?:abaikan|jangan (?:dengar|dengarkan)) (?:saya|aku)",
].join("|");
// What people add to it. Anything else after it could be a request of its own.
const added =
  "(?: (?:for (?:now|a (?:bit|while|moment|minute|sec|second)|the moment)|right now|please|okay|ok|thanks|thank you|marvis|dulu|(?:while|until|till|because|cause|cuz|since|as|when|whenever|if|during) .*|(?:i'm|im|i am|we're|we are|i'll be|i will be|i've got|i have) .*|(?:but|and) (?:just )?(?:keep|continue|carry|go on|stay|finish|don't stop)\\b.*))*";
const asked = new RegExp(`^${kindly}(?:${incall} (?:so )?(?:just |please )?)?(?:${ignoring})(?: for (.+?))??${added}$`, "u");
// The way the small speech model can write “ignore me” after its name.
const misheard = /^(?:ign[aeiouwy][a-z]*(?: (?:me|my|mi|m|n|may|knee))?|ignite (?:me|my)|e ?money|imani|in ?or me)$/;
const alone = new RegExp(`^${incall}(?: (?:right )?now)?$`, "u");
// Whether these words ask for it, and for how many milliseconds, if they say so.
function asksToBeIgnored(text) {
  const words = said(text);
  if (!words || words.split(" ").length > 24) return;
  if (alone.test(words) || (afterWake(text) !== text && misheard.test(words))) return {};
  const hit = asked.exec(words);
  if (!hit) return;
  const lasts = hit[1] === undefined ? undefined : length(hit[1].replace(/^(?:about|the next|at least) /, ""));
  if (hit[1] !== undefined && !lasts) return;
  return { lasts };
}
// Whether these words can still turn into it while they are being said. Half a
// word reads as another one, such as “Marvis, ignite” for “ignore”, so anything
// short waits until they have finished. What sounds like an end to the work
// never waits.
const ends = /^(?:stop|wait|cancel|no|hold|pause|quit|enough|never)\b/;
function mayAskThat(text) {
  if (isOnlyWake(text)) return true;
  const words = said(text);
  return !!words && words.split(" ").length < 5 && !spokenStop(words) && !ends.test(words);
}

// “Marvis, listen.” Only together with its name, which the caller looks for.
const back = new RegExp(
  `^${kindly}(?:(?:start |keep )?listen(?:ing)?(?: (?:to (?:me|us)|again|now|up|please))*|stop ignoring(?: (?:me|us))?(?: now| please)*|(?:don't|do not) ignore me(?: any ?more| now)*|un ?ignore(?: me)?|(?:i'm|im|i am|on|we're|we are) (?:back|done|finished|off(?: the call| discord)?|here|all yours)(?: (?:now|again|with (?:the|my) call))*|come back|(?:call|meeting)(?:'s| is) over|wake up|pay attention(?: to me)?|are you (?:there|listening)|dengar(?: saya)?)$`,
  "u",
);
const callsBack = (text) => back.test(said(text));

// Programs people talk to each other in. Others, such as a noise filter, hold
// the microphone all day.
const talks =
  /discord|slack|teams|zoom|webex|skype|whatsapp|telegram|signal|viber|messenger|teamspeak|ts3client|mumble|guilded|element|ringcentral|gotomeeting|facetime|wechat|kakaotalk|\bline\b|steam|roblox|valorant|^(?:chrome|msedge|firefox|opera|brave|vivaldi|arc)$/i;
const isCall = (names) => (names || []).some((name) => talks.test(name));

module.exports = { asksToBeIgnored, mayAskThat, callsBack, isCall };
