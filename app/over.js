const { Room, power } = require("./speech");

// Somebody starts to talk while Marvis is still speaking. Through the speakers
// the microphone hears both, so this tells them apart: by the rhythm and the
// colour of what Marvis plays, by how loud it is against that, and then by the
// words. Only a person's words end what Marvis is saying. All of it stays on
// this computer.
//
// All of these are counted in blocks of 20 ms.
const onset = 7;
const within = 10;
const lead = 12;
const first = 18;
const again = 22;
const pause = 9;
const end = 20;
const looks = 7;
const most = 230;
// Marvis's voice comes back from the room a moment after it was played.
const delay = 20;
const kept = 90;
// How loud a voice of Windows probably is. It doesn't say.
const usual = 3000 ** 2;
const silent = 400 ** 2;

// The colour of a sound is how strong each of its pitches is. The filter that
// takes Marvis's voice out of the microphone lets some of it through now and
// then, louder or softer, but in the same colours. 200 to 3750 Hz, in 12 parts.
const pitches = Array.from({ length: 72 }, (_, i) => 200 + i * 50);
const shades = 12;
const waves = new Map();
function wavesFor(size, rate) {
  const key = size + "/" + rate;
  if (!waves.has(key))
    waves.set(
      key,
      pitches.map((pitch) => {
        const cos = new Float32Array(size),
          sin = new Float32Array(size);
        for (let i = 0; i < size; i++) {
          const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / size);
          const turn = (2 * Math.PI * pitch * i) / rate;
          cos[i] = window * Math.cos(turn);
          sin[i] = window * Math.sin(turn);
        }
        return [cos, sin];
      }),
    );
  return waves.get(key);
}
function colour(sound, rate) {
  const found = new Float32Array(shades);
  wavesFor(sound.length, rate).forEach(([cos, sin], n) => {
    let a = 0,
      b = 0;
    for (let i = 0; i < sound.length; i++) {
      a += sound[i] * cos[i];
      b += sound[i] * sin[i];
    }
    found[Math.floor((n * shades) / pitches.length)] += a * a + b * b;
  });
  const strong = found.map((x) => Math.log10(x / sound.length + 1e3));
  // How loud it is as a whole doesn't count.
  const middle = strong.reduce((sum, x) => sum + x, 0) / shades;
  return strong.map((x) => x - middle);
}
// How alike two rows of colours are. What the speaker and the room do to each
// pitch all the time doesn't count either.
function matches(a, b) {
  const flat = (rows) => {
    const usually = new Float32Array(shades);
    for (const row of rows) row.forEach((x, i) => (usually[i] += x / rows.length));
    return rows.flatMap((row) => Array.from(row, (x, i) => x - usually[i]));
  };
  const one = flat(a),
    two = flat(b);
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < one.length; i++) {
    ab += one[i] * two[i];
    aa += one[i] ** 2;
    bb += two[i] ** 2;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

// What people say while they listen. They don't want it to stop for that.
const murmur =
  /^(?:(?:m+-?h*m*|mm+|u+h+(?:[- ]?hu+h+)?|a+h+|o+h+|h+m+|ha(?:[- ]?ha)*|yeah|yep|yes|okay|ok|right|sure|wow|nice|cool|great|good|i see|got it|thank you|thanks|you|bye|so)[\s,.!…]*)+$/i;
// Said over somebody, these are never an accident.
const calls =
  /^\W*(?:stop|wait|no|nope|hold on|hang on|marvis|never ?mind|hey|cancel|quiet|be quiet|shut up|enough|actually|sorry|excuse me|listen)\b/i;
const certain = /^\W*(?:stop|wait|marvis)\b/i;
const bare = (text) =>
  String(text ?? "")
    // “[door closes]” and “(music)” are what Whisper calls a sound.
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, " ")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[’']/g, "")
    .match(/[\p{L}\p{N}]+/gu) || [];
// Whether a word can be another one, heard through a room.
function alike(a, b) {
  if (a === b) return true;
  const long = Math.max(a.length, b.length);
  if (long < 4 || Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= (long < 7 ? 1 : 2);
}
// Who said these words: “own” for Marvis itself, “person”, “murmur” or nobody.
function whose(text, said) {
  const words = bare(text);
  if (!words.length) return "nobody";
  const own = [...new Set(said.flatMap(bare))];
  const numbers = own.some((word) => /\d/.test(word));
  let foreign = 0,
    run = 0,
    longest = 0;
  for (const word of words) {
    const mine = (numbers && /\d/.test(word)) || own.some((one) => alike(word, one));
    run = mine ? 0 : run + 1;
    foreign += mine ? 0 : 1;
    longest = Math.max(longest, run);
  }
  const theirs = longest >= 3 || (foreign / words.length >= 0.5 && (foreign > 1 || words.length < 3));
  if (!theirs) return "own";
  return murmur.test(words.join(" ")) ? "murmur" : "person";
}

class Over {
  // `read` turns sound into words. `soft` makes Marvis quieter while it isn't
  // sure yet. `over` gets what the person said so far, and says false when
  // that isn't meant for Marvis, or not yet. `nod` gets a “yeah” or a word.
  constructor({ read, soft = () => {}, over, nod = () => {}, now = Date.now }) {
    Object.assign(this, { read, soft, over, nod, now });
    this.said = [];
    // How much of its own voice comes back, and how many blocks later, once
    // that is known.
    this.echo = this.late = undefined;
    this.tired = this.alone = 0;
    this.room = new Room();
    this.reset();
  }
  // What Marvis starts to say. The words before that can still be in the room.
  says(words) {
    this.said = [...this.said.slice(-1), words];
  }
  // The next sentences of the same answer.
  adds(words) {
    this.said = [...this.said.slice(0, -1), (this.said.at(-1) ?? "") + " " + words];
  }
  reset() {
    // The last blocks of its own voice, which was silent before, and of the
    // microphone.
    this.mine = Array(delay).fill(0);
    this.heard = [];
    // Their colours, where Marvis isn't silent and where something stands out.
    this.myColours = Array(delay).fill(null);
    this.colours = [];
    this.tail = 0;
    this.blind = false;
    this.rest();
  }
  rest() {
    this.asking?.abort();
    this.asking = null;
    this.loud();
    this.active = false;
    this.parts = [];
    this.recent = [];
    this.ratios = [];
    this.sound = this.quiet = this.looks = this.seen = this.since = 0;
  }
  // It wasn't for Marvis, so it speaks up again.
  loud() {
    if (this.softly) this.soft(false);
    this.softly = false;
  }
  // `played` is what Marvis plays at this moment, { sound, rate }, nothing at
  // all while it pauses (0), or undefined when only Windows knows.
  audio(data, played) {
    const block = Buffer.from(data);
    if (block.length !== 640) return;
    this.blind = played === undefined;
    const level = power(block);
    const own = played ? own16(played.sound) : null;
    const mine = own ? own.reduce((sum, x) => sum + x * x, 0) / own.length : 0;
    this.mine.push(this.blind ? usual : mine);
    this.myColours.push(mine > silent ? colour(own, played.rate) : null);
    this.heard.push(level);
    if (this.mine.length > kept + delay) {
      this.mine.shift();
      this.myColours.shift();
    }
    if (this.heard.length > kept) {
      this.heard.shift();
      this.colours.shift();
    }
    const from = this.late === undefined ? 0 : Math.max(0, this.late - 1);
    const to = this.late === undefined ? delay : this.late + 2;
    const now = Math.max(0, ...this.mine.slice(-to, from ? -from : undefined));
    // A room rings on a little.
    const ref = (this.tail = Math.max(now, this.tail * 0.6));
    const stands = this.room.loud(block, !this.active);
    const loud = stands && level > (this.echo ?? 0) * ref * 1.8;
    this.colours.push(
      loud && !this.blind ? colour(Float32Array.from({ length: 320 }, (_, i) => block.readInt16LE(i * 2)), 16000) : null,
    );
    this.parts.push(block);
    if (!this.active) {
      if (this.parts.length > lead + within) this.parts.shift();
      // A short “stop” is over before many blocks of it stand out.
      this.recent.push(loud ? (level > (this.echo ?? 1) * ref * 6 ? 2 : 1) : 0);
      if (this.recent.length > within) this.recent.shift();
      this.learn(level, ref);
      const enough = this.echo === undefined ? onset : onset - 1;
      if (this.recent.reduce((sum, x) => sum + x, 0) < enough || this.now() < this.tired) return;
      this.active = true;
      this.sound = this.since = onset;
      // Once it knows how it sounds in this room, this is somebody else.
      if (this.echo !== undefined && this.resembles(6).like < 0.55) {
        this.softly = true;
        this.soft(true);
      }
      return;
    }
    this.since++;
    if (loud) {
      this.sound++;
      this.ratios.push(ref ? level / ref : Infinity);
    }
    this.quiet = loud ? 0 : this.quiet + 1;
    if (this.parts.length > most) this.parts.shift();
    if (this.asking) return;
    const due = this.looks ? this.sound >= this.seen + again : this.sound >= first;
    if (due || (this.quiet === pause && this.sound > this.seen)) return this.look();
    // It was the room, or only a word or two while they listen.
    if (this.quiet >= end || this.looks >= looks) this.rest();
  }
  // In between, when nobody talks, this is how much of it comes back.
  learn(level, ref) {
    if (ref < silent || this.blind) return;
    const now = level / ref;
    if (this.echo !== undefined) {
      if (now < this.echo / 4) this.echo *= 0.999;
      return;
    }
    // A second of its voice without anything that stands out is enough to know.
    this.top = Math.max(this.top ?? 0, now);
    if (++this.alone >= 50) this.echo = this.top;
  }
  // Whether the microphone rises and falls with Marvis's own voice, how much
  // later, and how loud that is. Nobody else keeps to its rhythm.
  follows() {
    const long = Math.min(60, this.since + lead, this.heard.length);
    const found = { like: 0, long };
    if (this.blind || long < 16) return found;
    const heard = this.heard.slice(-long).map(Math.sqrt);
    for (let late = 0; late <= delay; late++) {
      const until = this.mine.length - late;
      const mine = this.mine.slice(until - long, until).map(Math.sqrt);
      const like = alikeness(heard, mine);
      if (like > found.like) {
        const ratios = heard.flatMap((x, i) => (mine[i] > 400 ? [(x / mine[i]) ** 2] : [])).sort((a, b) => a - b);
        Object.assign(found, { like, late, echo: ratios[Math.floor(ratios.length * 0.7)] });
      }
    }
    return found;
  }
  // Whether what stands out has the colours of Marvis's own voice, whatever the
  // loudness.
  resembles(enough = 10) {
    const long = Math.min(60, this.since + lead, this.heard.length);
    const found = { like: 0 };
    const known = this.late !== undefined;
    const from = known ? Math.max(0, this.late - 2) : 0;
    const to = known ? Math.min(delay, this.late + 2) : delay;
    for (let late = from; late <= to; late++) {
      const a = [],
        b = [],
        ratios = [];
      for (let i = 1; i <= long; i++) {
        const heard = this.colours.at(-i),
          mine = this.myColours.at(-i - late);
        if (heard && mine) {
          a.push(heard);
          b.push(mine);
          ratios.push(this.heard.at(-i) / this.mine.at(-i - late));
        }
      }
      if (a.length < enough) continue;
      const echo = ratios.sort((x, y) => x - y)[ratios.length >> 1];
      // No speaker sends back more than it got.
      if (echo > 2) continue;
      const like = matches(a, b);
      if (like > found.like) Object.assign(found, { like, late, echo });
    }
    return found;
  }
  look() {
    this.looks++;
    this.seen = this.sound;
    const own = this.follows();
    const tint = this.resembles();
    const middle = this.ratios.toSorted((a, b) => a - b)[this.ratios.length >> 1] ?? 0;
    // A short word can fall into the rhythm by chance. Once the room is known,
    // it also has to come back when it always does, and about as loud.
    const known = this.echo !== undefined;
    const usually =
      !known ||
      (middle < this.echo * 8 && (this.late === undefined || Math.abs(own.late - this.late) < 3));
    if (own.echo && own.long >= 24 && own.like > (known ? 0.88 : 0.8) && usually) {
      this.late = own.late;
      this.echo = Math.max((this.echo ?? 0) * 0.9, own.echo * 1.2);
      return this.rest();
    }
    if (tint.like > (this.late === undefined ? 0.65 : 0.6)) {
      this.late ??= tint.late;
      this.echo = Math.max(this.echo ?? 0, tint.echo * 1.2);
      return this.rest();
    }
    // Too early to say, while it doesn't know the room.
    const unsure = this.echo === undefined;
    const asking = (this.asking = new AbortController());
    // Nothing of its own sound in it, so it can’t be Marvis, whatever the words.
    const clear = !unsure && middle > this.echo * 16 && tint.like < 0.4 && own.like < 0.6;
    // Its rhythm, just when it always comes back.
    const beat = own.like > 0.7 && this.late !== undefined && Math.abs(own.late - this.late) < 2;
    this.read(Buffer.concat(this.parts), asking.signal)
      .then((text) => {
        if (this.asking !== asking) return;
        this.asking = null;
        let who = whose(text, clear ? [] : this.said);
        const short = bare(text).length;
        const sure = calls.test(text) && (short > 1 || tint.like < 0.45 || certain.test(text));
        // A single word that Marvis just said is hardly theirs, however loud.
        if (clear && short < 3 && !sure && whose(text, this.said) === "own") return;
        // While it doesn't know the room, what comes before their “yeah, okay”
        // can be itself, misheard.
        const last = text.split(/[.?!\n]+/).filter((part) => bare(part).length).at(-1) ?? "";
        if (unsure && !sure && whose(last, []) === "murmur") who = "murmur";
        // A word or two can be a scrap of its own voice, misheard. Somebody who
        // wants something soon says more.
        const enough = beat ? 6 : unsure || tint.like > 0.5 ? 4 : 3;
        if (who === "person" && (short >= enough || sure)) {
          const { parts } = this;
          // Its own voice in front of theirs would only confuse the words.
          const from = clear || (this.echo ?? 1) < 0.002 ? 0 : lead;
          if (this.over(parts.slice(from), text) !== false) {
            this.softly = false;
            this.rest();
          } else if (this.looks > 1) this.loud();
        } else if (who === "own") {
          // Its own words without its own rhythm: somebody may be in there too.
          if (!this.blind && own.like < 0.8) return;
          // So much of its own voice does come back.
          if (middle < 2) this.echo = Math.max(this.echo ?? 0, middle * 1.3);
          this.rest();
        } else if (who !== "nobody" && this.quiet >= pause) {
          const { parts } = this;
          this.rest();
          this.nod(parts);
        }
        // A sound without words, such as a fan.
        else if (this.looks > 1) this.loud();
      })
      .catch(() => {
        if (this.asking !== asking) return;
        this.rest();
        this.tired = this.now() + 30000;
      });
  }
}
// As loud as the numbers of a microphone.
function own16(sound) {
  return Float32Array.from(sound, (x) => x * 32768);
}
function alikeness(a, b) {
  const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length;
  const ma = mean(a),
    mb = mean(b);
  let ab = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
module.exports = { Over, whose };
