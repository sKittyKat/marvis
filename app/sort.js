// What somebody wants: to talk, to know something, a quick thing such as opening
// a page, or real work. Only real work is a job. It's shown while it goes on,
// its end is told, and only it can be unfinished.
const { afterWake } = require("./wake");

// What comes before the request itself when people speak.
const lead = new RegExp(
  "^(?:(?:hey|hi|hello|ok|okay|alright|yeah|yes|yep|no|so|now|well|and|but|then|also|um+|uh+|hmm+|oh|ah|like|just|maybe|probably|basically|actually|please|marvis|good thing|thank you|thanks|first(?: of all)?|next|again|at least|you know|i mean|i think|i guess" +
    "|(?:can|could|would|will|should) (?:you|we|i)|i(?:['’]d)? (?:want|need|like|would like|wanna)(?: you| us)?(?: to)?|i(?:['’]m| am) (?:asking|telling) you to|you (?:can|could|should|need to|have to)|we (?:should|could|can|need to|have to)|let(?:['’]s| us| me)|(?:we |i |you )?(?:try|trying|want|need|have|go ahead)(?: and)? to|(?:we |i )?try(?: and)?(?= (?:open|search|play|make|close|go|find)\\w*)|go ahead and|help me(?: to)?)\\b[\\s,.!…-]*)+",
  "i",
);
const strip = (text) => text.replace(lead, "").trim();

// Looking at things, moving windows, playing something: done in a moment, and
// gone again just as fast.
const view =
  /^(?:(?:re)?open(?:ing)?|launch|start(?: up)?(?! (?:working|over|again|with|from|the (?:render|export|project)|claude code|making|building|editing))|run(?= (?:spotify|chrome|discord|steam|the app))|go(?: back| forward)?(?: to)?|switch(?:ing)?|close|quit|exit|hide|show(?: me)?(?! how)|bring (?:up|back|it|the|that)|pull up|put (?:it|that|this|the (?:window|video|tab|browser|app))|move (?:it|that|this|the (?:window|video|tab|browser|app))|minimi[sz]e|maximi[sz]e|full ?-?screen|play(?:ing)?(?! with)|pause|resume|unpause|skip|next|previous|mute|unmute|turn (?:it |that |the (?:volume|music|sound|video|brightness|screen|lights?) )?(?:up|down|off|on)|louder|quieter|volume|set the (?:volume|brightness)|scroll|zoom|click|press|tap|select|search(?:ing)?|look (?:for|up)|google|refresh|reload|lock|watch|listen to|view|preview|focus|snap|drag|screenshot|take a screenshot|shut ?down|restart|log ?(?:off|out)|change (?:the )?(?:song|track|video|volume|channel|tab)|(?:make|turn|get|put) (?:it|that|this|the \w+|youtube|\w+) (?:(?:in|on|into|to) )?(?:full ?-?screen|bigger|smaller|larger|louder|quieter|fit|maximized|minimized|dark mode|light mode|on top|in front))\b/i;
// Something is made, changed, sent or sorted out.
const work =
  /^(?:make|create|build|design|re-?design|draw|sketch|edit|retouch|fix|repair|improve|enhance|polish|refine|re-?work|re-?do|re-?make|re-?build|re-?create|re-?place|write|re-?write|draft|compose|translate|summari[sz]e|convert|export|render|re-?render|animate|colou?r(?:[- ]?(?:grade|grading|correct|match))?|grade|match|blend|remove|erase|clean|cut|mask|crop|resize|re-?size|rename|organi[sz]e|sort|arrange|rearrange|combine|merge|code|program|implement|develop|refactor|debug|test|deploy|publish|push|commit|research|analy[sz]e|investigate|compare|generate|produce|apply|adjust|tweak|align|change|update|upgrade|add|insert|delete|install|uninstall|set ?up|prepare|finish|complete|continue|keep (?:going|working)|carry on|upload|download|send|reply|respond|forward|e-?mail|message|text|post|share|transcribe|extract|calculate|plan|collect|gather|fill|swap|turn (?:it|this|that|the \w+) into|put (?:together|all|them|these|those)|save|back ?up|move (?:all|them|these|those|the files?)|copy|print|order|book|buy|pay|start (?:working|over|again|with|from|the (?:render|export|project)|claude code|making|building|editing)|work on|do (?:the|this|that|it|all|them|another|one more)|use (?:claude|illustrator|photoshop|blender|flux|after effects)|(?:let|have|get|ask|tell) claude|start claude code|extend|generate|duplicate|rotate|sharpen|blur|brighten|darken|lighten)\b/i;
const asks = /^(?:what|who|whose|whom|where|when|why|which|how|is|are|am|was|were|do|does|did|has|have|had|may|might|any|tell me|read|check|find out|look (?:at|into)|explain|describe|list|count|summari[sz]e for me|see (?:if|whether|what)|remind me what|give me (?:the|a|an|some|info|information|ideas?|options?))\b/i;
const question = /\?\s*["”’)]*$/;
// What only sounds like work: “forget about that”, “change your voice”.
const own = /^(?:change|switch|set|turn|use)\b.*\b(?:your|you|voice|microphone|mic|settings?|push to talk|local model|language|name)\b|^(?:remember|forget|note|remind|set (?:a |an |the )?(?:timer|alarm|reminder)|wake me)\b/i;

function part(text) {
  const said = strip(text);
  if (!said) return "unsure";
  if (own.test(said)) return "quick";
  if (view.test(said)) return "quick";
  if (work.test(said)) return "job";
  if (asks.test(said) || question.test(text)) return "ask";
  return "unsure";
}
const weight = { unsure: 0, quick: 1, ask: 2, job: 3 };
// “Open Photoshop and fix the skin” is as much as its heaviest part.
function sortOf(text) {
  const said = String(afterWake(String(text ?? "")) || text || "").trim();
  if (!said) return "unsure";
  const parts = said.split(/(?<=[.!?…])\s+|,\s+|;\s*|\s+(?:and then|and|then|so that|but)\s+/i).filter((one) => one.trim());
  const sort = [said, ...parts].map(part).reduce((a, b) => (weight[b] > weight[a] ? b : a), "unsure");
  // Nobody needs that many words for a quick thing. What it takes will show.
  return sort === "quick" && said.split(/\s+/).length > 24 ? "unsure" : sort;
}
// New words that take back or correct what was just asked.
const corrects =
  /^(?:\W*(?:ok|okay|oh|um+|uh+|sorry|marvis|hey|well)\W+)*(?:no\b|nope\b|nah\b|not (?:that|this|what|the|like)\b|i (?:mean|meant|said|say)\b|i(?:['’]m| am) saying\b|actually\b|wait\b|instead\b|never ?mind\b|forget (?:it|that|about)\b|cancel\b|don['’]?t\b|wrong\b|that['’]?s (?:not|wrong)\b)/i;
// They ask what is left of their work.
const unfinished = /\b(?:left|unfinished|not (?:done|finished)|hasn['’]?t been|haven['’]?t|pending|still open|open (?:tasks?|work|items?|jobs?)|to ?do|outstanding|remaining|incomplete)\b/i;
// A sound rather than a request. “Yeah” is one too, unless there was a question.
const sounds = /^\W*(?:(?:m+|m+[- ]?hm+|h+m+|u+h+|u+m+|e+h+|a+h+|o+h+|e+r+m*|uh huh)\b\W*){1,4}$|^\W*(?:like|do|the|a|an|and|so|but|i|you|it|to|well|you know|so like|okay so|and then|i mean)\W*$/i;
const nods = /^\W*(?:(?:yeah|yes|yep|yup|ya|iya|ok|okay|oke|right|alright|sure|mhm|got it|i see)\b\W*){1,3}$/i;
const wantsAnswer = /\?["”’)\s]*$|\b(?:want me to|should i|shall i|do you want|say (?:the word|yes|“)|let me know)\b/i;
function isNoise(text, last) {
  const said = String(text ?? "").trim();
  if (!said) return false;
  if (sounds.test(said)) return true;
  return nods.test(said) && !(last && Date.now() - last.at < 180000 && wantsAnswer.test(last.said || ""));
}
// How much of one request is in another, from 0 to 1.
function alike(a, b) {
  const words = (text) => new Set(String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((word) => word.length > 2 && !/^(?:the|and|you|want|can|okay|that|this|for|with|please)$/.test(word)));
  const [one, two] = [words(a), words(b)];
  if (one.size < 2 || two.size < 2) return 0;
  return [...one].filter((word) => two.has(word)).length / Math.min(one.size, two.size);
}
module.exports = { sortOf, corrects, unfinished, isNoise, alike };
