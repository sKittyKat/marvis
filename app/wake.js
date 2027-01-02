const { ready } = require("./local-services");
const { Room, wave } = require("./speech");

// Opens the bar when somebody says “Marvis”. The page sends 20 ms blocks of
// PCM16 at 16 kHz. Only the start of something spoken goes to the speech server
// on this computer. Nothing is stored, and nothing goes anywhere else.
const rate = 16000;
const bytes = rate / 25;
// All of these are counted in blocks of 20 ms.
const onset = 4;
const lead = 14;
// A gap this short already gets a look, so the bar opens without a wait.
const pause = 6;
const end = 15;
// Too little sound for the word, and the most that gets looked at.
const least = 12;
const most = 95;
const looks = 3;
// What somebody says while the bar opens. After this, nobody took it.
const held = 300;

// “Marvis” at the start, also the way the small speech model can spell it. “Hey”
// in front of it often becomes “hay”, “pay”, “tay” or “stay”.
const greeting =
  /^(?:(?:hey|hei|[hpt]ay|stay|hi|hello|ok|okay|please|yo|um|uh|so)[\s,.!]+){0,2}/;
// “Larvus”, “Morvis” and “Horvus” are no words, so nobody means anything else
// with them. Without its soft start the name comes out as “Orvis”.
const word =
  /^(?:mar[vfb][iyeua]s+|(?:l[ae]r|mor|h?or)v[iyu]s+(?:us)?)(?![\p{L}\p{N}'’])/u;
// Once the bar listens, a near miss in front of a request is the name as well.
const nearly =
  /^(?:[ml][aeo]r[vfb][iyeua]n?s+a?|ma[vb][iy]s+|h?orv[iyu]s+(?:us)?)(?![\p{L}\p{N}'’])/u;
function rest(text, word) {
  const said = String(text).replace(/^[^\p{L}\p{N}]+/u, "");
  const from = greeting.exec(said.toLowerCase())[0].length;
  const match = word.exec(said.slice(from).toLowerCase());
  return (
    match && said.slice(from + match[0].length).replace(/^[^\p{L}\p{N}]+/u, "")
  );
}
const isWake = (text) => rest(text, word) !== null;
// The word and nothing after it. With the bar open that asks for nothing.
// For a bit of noise after it, the speech model can write it many times over.
function isOnlyWake(text) {
  let more = rest(text, nearly);
  while (more) more = rest(more, nearly);
  return more === "";
}
// A request without the name in front of it.
const afterWake = (text) => rest(text, nearly) || text;

// “Marvis” can also come out as “Mavis”, “Mubis” or “Jarvis”, or as “Arvis” when
// the soft start of it is taken for noise. Something that close is worth a
// second, better look with the name as a hint. The hint is never used on
// its own, because the model repeats it for plain noise. Somebody who really
// says Jarvis or Mavis still gets that written down.
const close = (text) =>
  /^(?:[mln][aeou]r{0,2}[vfbw]|[bcdghjp]arv|mar[dt](?:[hi]|us)|h?[ao]r ?v[ieu]s)/.test(
    String(text)
      .toLowerCase()
      .replace(/^[^\p{L}\p{N}]+/u, "")
      .replace(greeting, ""),
  );
async function hear(audio, signal) {
  const text = await transcribe(audio, signal, 256);
  if (isWake(text) || !close(text)) return text;
  const again = await transcribe(audio, signal, 512, "Marvis.");
  return isWake(again) ? again : text;
}
async function transcribe(audio, signal, context, hint) {
  const url = await ready("whisper", fetch, signal);
  const form = new FormData();
  const file = Buffer.from(wave(audio, rate).split(",")[1], "base64");
  form.append("file", new Blob([file], { type: "audio/wav" }), "start.wav");
  form.append("response_format", "json");
  form.append("temperature", "0");
  form.append("temperature_inc", "0");
  form.append("language", "en");
  // Five seconds are plenty here, and take a fraction of the work of thirty.
  form.append("audio_ctx", String(context));
  if (hint) form.append("prompt", hint);
  const res = await fetch(url + "/inference", {
    method: "POST",
    body: form,
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (!res.ok) throw Error("Whisper returned " + res.status + ".");
  return (await res.json()).text || "";
}

class Wake {
  // `skip` can take the words for something else, and then this isn't a call.
  constructor({ woke, skip, read = hear, now = Date.now }) {
    Object.assign(this, { woke, skip, read, now });
    this.tired = 0;
    this.reset();
  }
  reset() {
    this.asking?.controller.abort();
    this.asking = null;
    // Blocks for the request, from the moment it was called.
    this.saved = null;
    this.room = new Room();
    this.rest();
  }
  rest() {
    this.parts = [];
    this.active = false;
    this.loud = this.quiet = this.sound = this.looks = 0;
    this.fresh = false;
  }
  audio(data) {
    const block = Buffer.from(data);
    if (block.length !== bytes) return;
    if (this.saved) {
      this.saved.push(block);
      if (this.saved.length > held) this.reset();
      return;
    }
    this.asking?.later.push(block);
    const loud = this.room.loud(block, !this.active);
    this.parts.push(block);
    if (!this.active) {
      if (this.parts.length > lead) this.parts.shift();
      this.loud = loud ? this.loud + 1 : 0;
      if (this.loud < onset) return;
      this.active = this.fresh = true;
      this.sound = onset;
      this.quiet = this.looks = 0;
      return;
    }
    if (loud) {
      this.sound++;
      this.fresh = true;
    }
    this.quiet = loud ? 0 : this.quiet + 1;
    // The words can only be at the start. The rest of a long talk is left alone.
    if (this.looks < looks && this.sound >= least && this.fresh) {
      const long = this.parts.length >= most;
      if (long || this.quiet === pause) {
        this.look();
        if (long) this.looks = looks;
      }
    }
    if (this.parts.length > most) this.parts.shift();
    if (this.quiet >= end) {
      const parts = this.parts.slice(-lead);
      this.rest();
      this.parts = parts;
    }
  }
  look() {
    if (this.now() < this.tired) return;
    this.looks++;
    this.fresh = false;
    this.asking?.controller.abort();
    const clip = this.parts.slice();
    const asking = (this.asking = {
      controller: new AbortController(),
      later: [],
    });
    this.read(Buffer.concat(clip), asking.controller.signal)
      .then((text) => {
        if (this.asking !== asking) return;
        this.asking = null;
        if (this.skip?.(text) || !isWake(text)) return;
        this.rest();
        // “Marvis, what’s this?” in one breath. The whole of it is the request.
        this.saved = [...(isOnlyWake(text) ? [] : clip), ...asking.later];
        this.woke(text);
      })
      .catch(() => {
        if (this.asking !== asking) return;
        this.asking = null;
        // A server that doesn't answer gets a minute before the next try.
        this.tired = this.now() + 60000;
      });
  }
  // Somebody called while Marvis was speaking.
  call(parts, text) {
    this.reset();
    this.saved = [...parts];
    this.woke(text);
  }
  // The request has the microphone now. It also gets what came before that.
  take(size) {
    const { saved } = this;
    if (!saved && !this.active && !this.parts.length) return [];
    this.reset();
    return saved && size === bytes ? saved : [];
  }
}
module.exports = { Wake, hear, transcribe, isWake, isOnlyWake, afterWake };
