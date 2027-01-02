const { canPreviewSpeech } = require("./local-services");

// The renderer sends 20 ms mono PCM16 blocks at the provider’s native rate.
function wave(data, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF");
  h.writeUInt32LE(data.length + 36, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return "data:audio/wav;base64," + Buffer.concat([h, data]).toString("base64");
}
const audible = 380 ** 2;
function power(data, ceiling = Infinity) {
  let sum = 0;
  for (let i = 0; i < data.length; i += 2)
    sum += Math.min(data.readInt16LE(i) ** 2, ceiling);
  return sum / (data.length / 2);
}
function isLoud(data) {
  return power(data) > audible;
}
// A fan or a hissing headset can stay above the fixed limit all day, and then
// no request ever seems to end. Speech always has gaps, so the quietest moments
// of the last three seconds are the room itself.
class Room {
  levels = [];
  floor = 0;
  limit = audible;
  // A single hit on a key can carry more energy than a whole vowel. When
  // waiting for speech to begin, cap what its peak counts for. The audio itself
  // stays the same.
  loud(data, limitPeaks) {
    const level = power(data);
    this.levels.push(level);
    if (this.levels.length > 150) {
      this.levels.shift();
      this.floor = this.levels.toSorted((a, b) => a - b)[7];
      // Three times the room, but never more than clear speech, or nobody
      // could make a spoken “stop” heard. A room that is about as loud as
      // clear speech needs a little more than itself, or no request would end.
      this.limit = Math.max(
        audible,
        Math.min(
          this.floor * 3 ** 2,
          Math.max(4096 ** 2, this.floor * 1.7 ** 2),
        ),
      );
    }
    const { limit } = this;
    return (limitPeaks ? power(data, limit * 4 ** 2) : level) > limit;
  }
}
function noTranscript(client, pending) {
  // Clear any provisional words so they don't look like an accepted command.
  client.partial?.("");
  if (client.missed) return client.missed(!!pending?.brief);
  const message = "Whisper didn’t recognize a command. Try again or type it.";
  client.done(client.tr?.(message) ?? message);
}
// How long somebody can think in the middle of a sentence, in 20 ms blocks.
// Give a speaker more than a second to pick up the sentence, plus a little room
// for the beginning of the next word to register.
const thinkingBlocks = 75;
const onsetBlocks = 4;
const previewBlocks = 60;
// A sentence that sounds finished ends the request after this pause. People also
// breathe between two sentences, so it isn't over at once.
const spokenBlocks = 50;
// A whole built-in command, such as “close Chrome”, needs less of one.
const commandBlocks = 30;
// After a word that leads on to more, the speaker gets the full pause. So does
// somebody who says what to write.
const leadsOn =
  /(?:^|[\s,])(?:and|n|or|but|then|so|because|if|when|while|with|without|to|for|from|of|in|on|at|by|into|about|as|like|than|that|which|who|what|where|how|the|a|an|my|your|his|her|their|our|these|those|is|are|was|be|can|could|will|would|should|please|also|maybe|saying|called|named|um+|uh+|er+|dan|atau|yang|di|ke|untuk|dengan|kalau)$/i;
// But “what is this for” and “tell me how much it is” are whole.
const asks =
  /(?:^|\s)(?:what|what's|who|who's|where|which|how|when) .*\S (?:for|from|about|on|in|at|like|called|with|is|are|was)$/i;
const writes =
  /^(?:(?:please|can you|could you|now|and|then) )*(?:type|write|dictate|reply|answer|send|text|message|email|post|note|add (?:(?:a|an|the|this|my|another) )?(?:note|comment|text|line|word|sentence|paragraph|message|caption|reminder|event|task|to-?do|item)|say|tulis|taip|hantar|balas)\b/i;
function finished(text) {
  const words = text.trim();
  return (
    words.split(/\s+/).length > 2 &&
    /[\p{L}\p{N}]$/u.test(words) &&
    (!leadsOn.test(words) || asks.test(words)) &&
    !writes.test(words)
  );
}
// “Now I want you to change the font of the”: nobody means that as it is, so
// there's more to come. They get a good while to find the words.
const searching = 190;
const halfway =
  /(?:^|[\s,.])(?:i think|i guess|i mean|i want(?: you)?|i need(?: you)?|i(?:['’]d| would) like|i(?:['’]m| am)|kind of|sort of|let(?:['’]?s| me)|can you|could you|you know|for example|such as|change|make|put|the (?:first|second|third|last|other|next|same|new|one)|not|just|more|very|some|each|every|or something|it(?:['’]s)|that(?:['’]s)|there(?:['’]s)?|we|you|i|he|she|they)$/i;
function dangles(text) {
  const words = String(text ?? "").trim().replace(/[\s.,…-]+$/, "");
  return !!words && !/[?!]$/.test(String(text).trim()) && !asks.test(words) && ((halfway.test(words) && !/^(?:\W*(?:so|and|okay|ok|hey|marvis)\W+)*(?:who|what|where|how|when|why|which|are|is|do|does|did)\b/i.test(words)) || (leadsOn.test(words) && !/\b(?:also|please|maybe|that|these|those|this|on|in|by|about|is|are|was)$/i.test(words)) || /\b(?:of|to|with|on|in|for|from|is|are) (?:the|this|that|these|those|a|an|my|your)$/i.test(words));
}
// Whether an AI can start on these words before the pause is over.
const likely = (text) => {
  const words = text.trim();
  return (
    /[\p{L}\p{N}?!.]$/u.test(words) &&
    (!leadsOn.test(words) || asks.test(words)) &&
    !writes.test(words)
  );
};
// Less sound than this, without any words in it, wasn't somebody speaking.
const briefBlocks = 15;
// A computer that needs this many milliseconds for a clip has none to spare for
// guesses that the next word throws away.
const slow = 600;
// What belongs to the clip being spoken now.
const clipState = [
  ...["parts", "active", "loud", "quiet", "attempts", "partialBlocks", "sound"],
  "limit",
  ...["pending", "partialRequest", "held", "wordless", "late", "skipPreviews"],
];
class Speech {
  // `working` says whether an earlier request is still under way.
  constructor(start, submit, prepare, rate = 24000, working = () => false) {
    this.working = working;
    this.room = new Room();
    this.rate = rate;
    // With direct audio there are no words yet to tell if this is a whole
    // command. Only a known local shortcut can take the shorter path.
    this.pauseBlocks = thinkingBlocks;
    this.prepare = prepare;
    this.start = start;
    this.submit = submit;
    this.late = [];
    // When there was last a sound, and how long the pause before this clip was.
    this.soundAt = this.endedAt = -Infinity;
    this.gap = Infinity;
    this.reset();
  }
  // Whether a key is held down to talk. Then everything until it's let go of is
  // one request, however long somebody thinks in between.
  keyed = () => false;
  keep(data) {
    const loud = this.room.loud(data, false);
    if (!this.active) {
      this.held = !!this.recognize && (this.working() || this.late.length > 0);
      const { parts } = this;
      if (!this.held) this.start();
      this.parts = parts;
      this.active = true;
      this.partialBlocks = this.sound = 0;
      this.onset?.();
    }
    this.parts.push(data);
    if (loud) {
      this.sound++;
      this.soundAt = performance.now();
      if (++this.partialBlocks >= previewBlocks && !this.partialRequest) {
        this.partialBlocks = 0;
        this.startPartial();
      }
    }
    if (this.parts.length >= 3000) this.end();
  }
  // The key was let go of. Says whether there was anything to hear.
  release() {
    if (!this.active) return false;
    if (this.sound < 5) {
      this.clear();
      return false;
    }
    this.discardPartial();
    this.end();
    return true;
  }
  // How many milliseconds to wait with an answer after a request that ended with
  // a shorter pause. Whoever goes on after that is heard over the answer.
  get pausing() {
    return Math.max(0, spokenBlocks * 20 - (performance.now() - this.endedAt));
  }
  // `complete` says whether these words are a whole built-in command. It must
  // not act on them.
  useLocalTranscription(recognize, onPartial, complete = () => false) {
    this.pauseBlocks = 13;
    this.recognize = recognize;
    this.onPartial = onPartial;
    this.complete = complete;
  }
  discardTranscript() {
    this.pending?.controller.abort();
    this.pending = null;
  }
  discardPartial() {
    if (!this.partialRequest) return;
    // Cancelling the response doesn't guarantee the server stopped working.
    // Give the rest of this utterance to the final transcript.
    this.skipPreviews = true;
    this.partialRequest.controller.abort();
    this.partialRequest = null;
  }
  // Turn what was said so far into text, and note how long that took.
  async read(signal) {
    // Whisper can make up words for a clip that is only the room.
    if (!this.sound) return "";
    const started = performance.now();
    const audio = wave(Buffer.concat(this.parts), this.rate);
    const text = await this.recognize(audio, signal);
    this.took = performance.now() - started;
    return once(text?.trim());
  }
  // Whether there's time to transcribe words while they're still being said.
  get quick() {
    const every = previewBlocks * 20;
    return !(this.took >= every) && canPreviewSpeech(every);
  }
  startPartial() {
    if (!this.onPartial || this.parts.length < 12) return;
    // The work under way waits for this one, so it's worth the time anywhere.
    if (
      !this.undecided &&
      (this.skipPreviews || this.parts.length > 500 || !this.quick)
    )
      return;
    const controller = new AbortController();
    // Words still being said, so a quick look will do.
    controller.signal.glance = true;
    const request = { controller };
    this.partialRequest = request;
    this.read(controller.signal)
      .then((text) => {
        if (this.partialRequest !== request) return;
        this.heard(text);
        if (text) this.onPartial(text);
        // Listen on only while that can still start something.
        if (text && !this.held && this.sofar) this.skipPreviews = !this.sofar(text);
      })
      .catch(() => {})
      .finally(() => {
        if (this.partialRequest === request) this.partialRequest = null;
      });
  }
  async transcript(audio, signal, pending) {
    if (signal.aborted) {
      pending?.controller.abort(signal.reason);
      signal.throwIfAborted();
    }
    if (pending) {
      // A voice trial owns its own signal. Once end() hands off the clip,
      // reset() can no longer stop that local request.
      const caller = signal === pending.controller.signal ? null : signal;
      const cancel = () => pending.controller.abort(signal.reason);
      caller?.addEventListener("abort", cancel, { once: true });
      let text;
      try {
        text = await pending.result;
      } finally {
        caller?.removeEventListener("abort", cancel);
      }
      signal.throwIfAborted();
      const { error, last } = pending;
      // A timed-out clip already used the full Whisper budget. Other failures
      // get one more try.
      if (error && (last || error.cause?.name === "TimeoutError")) throw error;
      if (text || last) return text;
    }
    return this.recognize(audio, signal);
  }
  // Turn what was said so far into text, on this computer only.
  hear(last) {
    const controller = new AbortController();
    const pending = { controller, last };
    this.pending = pending;
    pending.result = this.read(controller.signal)
      .then(
        (text) => (pending.text = text),
        (error) => (pending.error = error),
      )
      .then(() => {
        pending.settled = true;
        if (this.pending === pending) {
          this.heard(pending.text);
          if (pending.text && !this.held) this.sofar?.(pending.text);
          this.decide();
        }
        const clip = this.late.find((late) => late.pending === pending);
        if (clip) this.arrive(clip);
        return pending.text;
      });
  }
  // A sound during a request could be a door or a new instruction. The work
  // goes on until there are words, but no new step starts before that.
  get unclear() {
    return this.undecided || this.late.some(({ wordless }) => !wordless);
  }
  get undecided() {
    return this.held && !this.wordless;
  }
  heard(text) {
    if (!this.held) return;
    // “Ignore me” is no reason to stop the work under way. While it can still
    // become that, no new step starts, but nothing is given up either. Once they
    // have finished, arrive() settles it.
    if (text && this.aside?.(text, true)) return;
    this.wordless = !text;
    if (!text) return;
    this.held = false;
    this.interject();
  }
  // The new instruction takes over. start() forgets every clip, and the person
  // may still be speaking.
  interject() {
    const { ...clip } = this;
    this.pending = this.partialRequest = null;
    this.late = [];
    this.start();
    for (const name of clipState) this[name] = clip[name];
  }
  // A clip that ended before it was turned into text. If that failed, nobody
  // knows what was said. It could have been “stop”.
  arrive(clip) {
    this.late = this.late.filter((late) => late !== clip);
    const { text, error } = clip.pending;
    if (!text && !error) return;
    if (text && this.aside?.(text, false, clip)) return;
    this.interject();
    this.submit(clip.audio, clip.pending);
  }
  // The shortest pause is over. A whole command ends the request. Anything
  // else gives the speaker time to go on.
  decide() {
    if (this.quiet < this.pauseBlocks || this.loud) return;
    const { pending } = this;
    if (!pending) return this.hear(true);
    if (!pending.settled || pending.stale) return;
    const { text, error, last } = pending;
    if (text) {
      const whole = this.complete(text, this.quiet);
      if (
        (whole && this.quiet >= commandBlocks) ||
        (this.recognize && this.quiet >= spokenBlocks && finished(text))
      )
        this.end();
      // It runs without an AI, so there is nothing to get ready.
      else if (whole) return;
      // Twice for one request at most. Somebody may be thinking aloud.
      else if (!pending.guessed && !this.held && this.guesses < 2 && likely(text)) {
        pending.guessed = true;
        this.guesses++;
        this.likely?.(text);
      }
    } else if (last || error?.cause?.name === "TimeoutError") this.end();
    else this.hear(true);
  }
  end() {
    if (this.pending?.stale) this.discardTranscript();
    const { held, wordless } = this;
    this.endedAt = this.soundAt;
    if (held && !this.pending) this.hear(true);
    // The submitted turn now owns cancellation of the local request.
    const { pending } = this;
    this.pending = null;
    const audio = wave(Buffer.concat(this.parts), this.rate);
    if (pending) {
      pending.brief = this.sound < briefBlocks;
      pending.goesOn = this.gap < thinkingBlocks * 20;
    }
    this.clear();
    if (held) {
      const clip = { audio, pending, wordless };
      this.late.push(clip);
      if (pending.settled) this.arrive(clip);
      return;
    }
    // Local transcription may still be running and may never need a picture.
    // Leave Stop in reach until the request actually asks for the screen.
    if (!this.recognize) this.prepare?.();
    this.submit(audio, pending);
  }
  reset() {
    this.clear();
    for (const { pending } of this.late) pending.controller.abort();
    this.late = [];
  }
  clear() {
    this.discardTranscript();
    this.discardPartial();
    this.held = this.wordless = false;
    this.partialBlocks = 0;
    this.sound = 0;
    this.skipPreviews = false;
    this.attempts = this.guesses = 0;
    this.parts = [];
    this.loud = 0;
    this.quiet = 0;
    this.active = false;
  }
  // The noise of a room starts a clip before anyone knows that it's the room.
  // Then keep only what stands out from it, and a moment before that. Twice the
  // level of the room is enough here, so that a soft first word stays.
  settle() {
    this.limit = this.room.limit;
    const clear = this.parts.map((data) => power(data) > this.room.floor * 4);
    const first = clear.findIndex((loud, i) => loud && clear[i + 1]);
    this.parts = this.parts.slice(first < 0 ? -14 : Math.max(0, first - 14));
    this.sound = first < 0 ? 0 : clear.filter(Boolean).length;
  }
  push(bytes) {
    const data = Buffer.from(bytes);
    if (data.length !== this.rate / 25) return;
    if (this.keyed()) return this.keep(data);
    const loud = this.room.loud(data, !this.active && !!this.recognize);
    if (loud) {
      const now = performance.now();
      if (!this.active && !this.loud) this.gap = now - this.soundAt;
      this.soundAt = now;
    }
    this.parts.push(data);
    if (!this.active) {
      if (this.parts.length > 14) this.parts.shift();
      this.loud = loud ? this.loud + 1 : 0;
      if (this.loud >= onsetBlocks) {
        const prefix = this.parts;
        // The work can end while its last interruption is still being read.
        this.held =
          !!this.recognize && (this.working() || this.late.length > 0);
        if (!this.held) this.start();
        this.parts = prefix;
        this.active = true;
        this.partialBlocks = 0;
        this.sound = onsetBlocks;
        this.onset?.();
        this.limit = this.room.limit;
      }
    } else {
      if (this.room.limit > 2 * this.limit) this.settle();
      this.loud = loud ? this.loud + 1 : 0;
      if (loud) this.sound++;
      const { pending } = this;
      const limit = !this.recognize ? this.pauseBlocks : pending?.settled && !pending.stale && dangles(pending.text) ? searching : thinkingBlocks;
      // Ignore brief noises in the middle of a pause. Near the end there
      // isn't time to distinguish a noise from the start of the next word,
      // so give the speaker the full pause again.
      const talking =
        loud &&
        (this.quiet < this.pauseBlocks ||
          this.loud >= onsetBlocks ||
          this.quiet >= limit - onsetBlocks);
      if (talking) {
        if (this.pending?.guessed) this.unlikely?.();
        this.discardTranscript();
      }
      if (!talking && loud && this.pending) this.pending.stale = true;
      if (talking && !this.partialRequest) {
        this.partialBlocks++;
        // Find out sooner whether to stop the work under way.
        const enough = this.undecided && this.quick ? 8 : previewBlocks;
        if (this.partialBlocks >= enough) {
          this.partialBlocks = 0;
          this.startPartial();
        }
      }
      this.quiet = talking ? 0 : this.quiet + 1;
      // Only Whisper can start early. Keep every action, screenshot and remote
      // request behind the end of speech. Limit repeat work on the local
      // server during longer dictation.
      if (
        this.recognize &&
        this.quiet === this.pauseBlocks - 9 &&
        this.parts.length <= (this.took < 700 ? 500 : 150) &&
        this.attempts < (this.took > slow ? 1 : 8)
      ) {
        this.attempts++;
        this.hear(false);
        this.onset?.(true);
      }
      if ((!loud && this.quiet >= limit) || this.parts.length >= 1500)
        this.end();
      else if (this.recognize) this.decide();
    }
  }
}
// On a sound that breaks off, the speech model can write the same words over and
// over until it runs out of room. They were said once.
function once(text) {
  const [all, words] = /^(.{3,60}?)\1{3,}/su.exec(text || "") || [];
  if (!all || !words.startsWith(text.slice(all.length))) return text;
  return words.replace(/[\s,;]+$/u, "").trim();
}
module.exports = {
  once,
  dangles,
  finished,
  writes,
  power,
  Room,
  Speech,
  wave,
  isLoud,
  noTranscript,
};
