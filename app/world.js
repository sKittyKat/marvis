// Marvis's voices for other languages: Supertonic 3, which speaks 31 of them the
// way people there do. It runs on this computer, in a program of its own that is
// only open while it's needed. English stays with the voice they chose, unless
// that is one of these.
const fs = require("node:fs");
const { cpus } = require("node:os");
const path = require("node:path");
const { download } = require("./download");

const from = "https://huggingface.co/csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11/resolve/cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4/";
const model = [
  { name: "LICENSE", size: 1070, digest: "0dfe0d0ba84416fe3879d9a34f4909d8d0137c78d1e95834177b0414ac096fa2" },
  { name: "duration_predictor.int8.onnx", size: 3700147, digest: "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db" },
  { name: "text_encoder.int8.onnx", size: 36416150, digest: "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff" },
  { name: "tts.json", size: 8253, digest: "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09" },
  { name: "unicode_indexer.bin", size: 262144, digest: "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30" },
  { name: "vector_estimator.int8.onnx", size: 78400833, digest: "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd" },
  { name: "vocoder.int8.onnx", size: 25991073, digest: "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152" },
  { name: "voice.bin", size: 517168, digest: "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8" },
];
const size = model.reduce((sum, one) => sum + one.size, 0);

// The voices in it that can be chosen for everything, English too. Then nothing
// changes from one language to the next.
const worldVoices = {
  leo: { name: "Leo", detail: "Warm and clear, 31 languages", sid: 5 },
  max: { name: "Max", detail: "Low and calm, 31 languages", sid: 6 },
  noah: { name: "Noah", detail: "Friendly, 31 languages", sid: 8 },
  otto: { name: "Otto", detail: "Deep, 31 languages", sid: 9 },
  mia: { name: "Mia", detail: "Bright and clear, 31 languages", sid: 3 },
  lena: { name: "Lena", detail: "Soft, 31 languages", sid: 4 },
  ruby: { name: "Ruby", detail: "Light and quick, 31 languages", sid: 1 },
};
// Which of them sounds most like each of Marvis's English voices.
const pairs = { george: 5, peter: 6, charles: 9, alba: 4, eve: 3, anna: 1 };
const sidOf = (speaker) => worldVoices[speaker]?.sid ?? pairs[speaker] ?? 5;

// ---- Which language it is

const names = { en: "English", id: "Indonesian", ko: "Korean", ja: "Japanese", ar: "Arabic", bg: "Bulgarian", cs: "Czech", da: "Danish", de: "German", el: "Greek", es: "Spanish", et: "Estonian", fi: "Finnish", fr: "French", hi: "Hindi", hr: "Croatian", hu: "Hungarian", it: "Italian", lt: "Lithuanian", lv: "Latvian", nl: "Dutch", pl: "Polish", pt: "Portuguese", ro: "Romanian", ru: "Russian", sk: "Slovak", sl: "Slovenian", sv: "Swedish", tr: "Turkish", uk: "Ukrainian", vi: "Vietnamese", zh: "Chinese", th: "Thai", he: "Hebrew", ta: "Tamil", bn: "Bengali" };
const speaks = new Set(Object.keys(names).filter((code) => !["zh", "th", "he", "ta", "bn"].includes(code)));
// The little words that every sentence has.
const little = {
  en: "the is are was were and of to in on it that this you your i i'm it's i've for with have has done be not at as but what will can do from or so there they we my me all just now here up out by an if no yes which when how would should could one more than then also into its been had did get got open opened",
  id: "yang dan di ke dari ini itu sudah belum tidak nggak gak bukan untuk buat saya aku kamu anda dengan akan bisa ada jadi juga lagi sama karena kalau atau apa mau siap selesai terus semua satu dua baru tolong oke sekarang nanti udah aja dong ya nya kita mereka dia pada adalah lebih sangat seperti masih hanya silakan terima kasih sebentar baik benar maaf tentu siapkan bagaimana berapa kapan dimana mana siapa kenapa selamat pagi siang malam besok kemarin hari",
  es: "el la los las de que y en un una es no se por con para su está están lo como más pero sus le ya o este sí porque esta entre cuando muy sin sobre también me hasta hay donde quien desde todo nos ese eso había ante ellos e esto mí antes algunos qué unos yo otro otras he ha aquí tu usted gracias hola listo ahora",
  fr: "le la les de des du et est un une que qui dans pour pas sur au aux avec ce cette ces il elle je tu vous nous on ne se sont plus par mais ou où si leur y être fait comme tout bien c'est j'ai votre mon ton son ma ta sa mes vos bonjour merci voici maintenant était très aussi",
  de: "der die das und ist nicht ein eine einen einem einer ich du sie er es wir ihr zu in den dem des mit auf für von sich auch im an als bei aus noch nach wie nur oder aber hat habe haben sind war wird kann über wenn mir mich dir ja nein schon jetzt alles danke bitte guten fertig ihre dein mein",
  it: "il lo la gli le di che e è un una per non con del della dei delle nel nella sono da si al alla come più ma anche io tu lui lei noi voi loro ho hai ha questo questa quello se cosa ci mi ti vi dove quando perché già ora adesso grazie ciao tutto fatto pronto",
  pt: "o a os as de que e é em um uma para com não do da dos das no na nos nas por mais se como mas foi ao ele ela eu você nós está estão seu sua ou quando muito já também só pelo pela até isso isto entre depois sem mesmo aos ter meu minha obrigado olá agora pronto tudo bem",
  nl: "de het een en van ik te dat die in is niet je zijn op aan met voor er maar om hem dan zou of wat mijn men dit zo door over ze zich bij ook tot jij wij hij u nog al naar heb hebt heeft geen kan klaar nu alles dank bedankt goedemorgen jouw deze",
  pl: "i w nie na się z do to że jest o jak co ale po za od tak przez dla już być czy tylko jego jej są mnie ci mi ty ja on ona my wy oni ten ta tego może jeszcze teraz gotowe dzień dobry dziękuję proszę był była ma mam masz wszystko plik gotowy gotowa gotów",
  cs: "a je se v na to že s z do o ale jak by za co jsem si tak po pro už jen nebo ve jsou ne má být ten ta který kde když teď ještě také děkuji dobrý den prosím hotovo soubor ze k u byl byla mám máte všechno",
  sk: "a je sa v na to že s z do o ale ako by za čo som si tak po pre už len alebo vo sú nie má byť ten tá ktorý kde keď teraz ešte tiež ďakujem dobrý deň prosím hotovo súbor zo k u bol bola mám máte všetko",
  sl: "in je se v na da so za ki ne pa z s ali kot tudi bi po od iz sem si še že to ta kaj kje ko lahko zdaj hvala dober dan prosim končano datoteka imam imate vse bil bila smo ste",
  hr: "i je se u na da su za koji ne a s od ili kao još bi po iz sam si već to ta što gdje kad može sada hvala dobar dan molim gotovo datoteka imam imate sve bio bila smo ste nije",
  ro: "și în de a la cu nu este o un pe că să se din mai ce pentru care sunt am ai are au fi dar sau dacă când unde acum deja foarte bună ziua mulțumesc vă rog gata fișierul tot dumneavoastră eu tu el ea noi",
  hu: "a az és hogy nem is egy ez meg van volt de ha csak már még mint ki mi el le fel be minden vagy itt ott most nagyon jó köszönöm kérem kész vagyok vannak nincs után szia napot fájl",
  fi: "ja on ei se että hän oli en mutta niin kuin olen olet ovat tämä mitä joka kun nyt jo vain myös sitten minä sinä me te he ole voi kiitos hyvää päivää valmis tiedosto kaikki missä mukaan vielä",
  et: "ja on ei see et ta oli aga nii kui olen oled nad mis kes siis nüüd juba ainult ka mina sina meie teie ma sa me te ole võib aitäh tere valmis fail kõik kus veel palun päevast",
  lv: "un ir ne tas ka uz ar no par bet kā es tu viņš viņa mēs jūs bija var tagad jau tikai arī paldies labdien lūdzu gatavs fails viss kur vēl kas šis šī pie man jums",
  lt: "ir yra ne tai kad į su iš apie bet kaip aš tu jis ji mes jūs buvo gali dabar jau tik taip pat ačiū laba diena prašau baigta failas viskas kur dar kas šis ši prie man jums",
  sv: "och är att det i en som på den för med av inte till har jag du han hon vi ni de ett om men var sig så från nu kan ska eller när också klar tack hej god dag allt filen mitt ditt här där vad",
  da: "og er at det i en som på den for med af ikke til har jeg du han hun vi i de et om men var sig så fra nu kan skal eller når også færdig tak hej god dag alt filen mit dit her der hvad",
  tr: "ve bir bu da de için ile çok ne o ben sen biz siz onlar var yok değil ama gibi daha en mi mı mu mü olarak kadar sonra şimdi hazır dosya teşekkürler merhaba günaydın lütfen tamam her şey nasıl nerede olan oldu",
  vi: "và là của có không được trong cho các một những người này đã với khi đó tôi bạn anh chị em để cũng như nhưng rất xin chào cảm ơn rồi bây giờ xong tệp ở đâu gì",
};
const sets = Object.entries(little).map(([code, words]) => [code, new Set(words.split(" "))]);
const often = new Map();
for (const [, set] of sets) for (const word of set) often.set(word, (often.get(word) || 0) + 1);
// Letters that only a few have.
const marks = [
  [/[ơưđ]|[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g, ["vi"]], [/[ığş]/g, ["tr"]], [/[ãõ]/g, ["pt"]], [/ñ|[¿¡]/g, ["es"]], [/ß/g, ["de"]], [/[äöü]/g, ["de", "fi", "sv", "hu", "et", "tr"]],
  [/[łąęśźżćń]/g, ["pl"]], [/[řěů]/g, ["cs"]], [/[ľĺŕô]/g, ["sk"]], [/[őű]/g, ["hu"]], [/[ăâîșțşţ]/g, ["ro"]], [/[āēīūģķļņ]/g, ["lv"]], [/[ėįųū]/g, ["lt"]], [/[åäö]/g, ["sv", "fi"]], [/[æø]/g, ["da"]], [/[èêçœùûëïî]/g, ["fr"]], [/[èìòù]/g, ["it"]], [/õ/g, ["et", "pt"]], [/[čšž]/g, ["cs", "sk", "sl", "hr", "lt", "lv"]], [/[đć]/g, ["hr"]], [/[áéíóú]/g, ["es", "cs", "sk", "hu", "pt"]],
];
const scripts = [
  ["ja", /[\u3040-\u30ff]/], ["ko", /[\uac00-\ud7af\u1100-\u11ff]/], ["zh", /[\u4e00-\u9fff]/], ["ar", /[\u0600-\u06ff]/], ["hi", /[\u0900-\u097f]/], ["el", /[\u0370-\u03ff]/], ["th", /[\u0e00-\u0e7f]/], ["he", /[\u0590-\u05ff]/], ["ta", /[\u0b80-\u0bff]/], ["bn", /[\u0980-\u09ff]/],
];
// `usual` is what it is when nothing tells. Chinese signs alone can be Japanese too.
function languageOf(text, usual = "en") {
  const said = String(text ?? "").normalize("NFC");
  if (usual === "ja" && scripts[2][1].test(said)) return "ja";
  for (const [code, script] of scripts) if (script.test(said)) return code;
  if (/[\u0400-\u04ff]/.test(said)) return /[іїєґ]/i.test(said) ? "uk" : /[ыэё]/i.test(said) ? "ru" : /ъ[^еёюя]|\b(?:съм|това|не е|са|ще|със)\b/i.test(said) ? "bg" : "ru";
  const words = said.toLowerCase().match(/[\p{L}\p{M}]+(?:['’][\p{L}]+)?/gu) || [];
  if (!words.length) return usual;
  const scores = new Map();
  for (const word of new Set(words)) {
    const bare = word.replace("’", "'");
    const share = often.get(bare);
    if (share) for (const [code, set] of sets) if (set.has(bare)) scores.set(code, (scores.get(code) || 0) + 1 / Math.sqrt(share));
  }
  for (const [letters, codes] of marks) {
    const found = said.toLowerCase().match(letters)?.length;
    if (found) for (const code of codes) scores.set(code, (scores.get(code) || 0) + Math.min(2, found) * (codes.length > 1 ? 0.5 : 1.1));
  }
  const [best, second] = [...scores].sort((a, b) => b[1] - a[1]);
  if (!best) return usual;
  // A word or two can be in many languages. Then it's the usual one.
  const own = scores.get(usual) || 0;
  if (best[0] !== usual && (best[1] < Math.min(1.4, 0.45 * words.length) || best[1] <= own * 1.15)) return usual;
  if (best[0] !== usual && second && second[1] === best[1] && second[0] === usual) return usual;
  return best[0];
}
// A sentence after the other, each with its language. Words of another script
// inside one, and what is quoted, are said by who can.
// `asked` is the language they asked in.
function parts(text, usual = "en", asked = usual) {
  const japanese = asked === "ja" || scripts[0][1].test(text);
  const far = /[\u0370-\u1fff\u3040-\u9fff\uac00-\ud7af]/g;
  const out = [];
  const add = (words, lang) => {
    if (!/[\p{L}\p{N}]/u.test(words)) return void (out.length && (out.at(-1).text += words));
    const last = out.at(-1);
    if (last?.lang === lang) last.text += words;
    else out.push({ lang, text: words });
  };
  for (const sentence of String(text).match(/[^.!?。！？\n]+[.!?。！？]*["”»]?\s*|\n+/g) || []) {
    // A word of another script in the middle of a sentence doesn't make it one.
    const own = sentence.replace(/[“"«][^”"»]*[”"»]/g, " ");
    const others = own.match(far)?.length || 0;
    const near = own.replace(far, " ").match(/\p{L}/gu)?.length || 0;
    let lang = languageOf(others && near > others ? own.replace(far, " ") : own, usual);
    if (lang === "zh" && japanese) lang = "ja";
    const latin = !scripts.some(([code]) => code === lang) && !["ru", "uk", "bg"].includes(lang);
    if (!latin) {
      add(sentence, lang);
      continue;
    }
    for (const piece of sentence.split(/([“"«][^”"»]{2,}[”"»])|([\u0370-\u1fff\u3040-\u9fff\uac00-\ud7af][\u0300-\u036f\u0370-\u1fff\u3000-\u9fff\uac00-\ud7af\s、。！？،؟-]*)/).filter(Boolean)) {
      const quoted = /^[“"«]/.test(piece);
      const other = /[\u0370-\u1fff\u3040-\u9fff\uac00-\ud7af]/.test(piece);
      const its = other || quoted ? languageOf(piece, lang) : lang;
      add(piece, its === "zh" && japanese ? "ja" : its);
    }
  }
  return out.map((one) => ({ ...one, text: one.text.trim() })).filter((one) => one.text);
}

// In Japanese and Korean, people say these names their own way, and the voice
// stumbles over Latin letters.
const local = {
  ja: { photoshop: "フォトショップ", illustrator: "イラストレーター", "after effects": "アフターエフェクツ", "premiere pro": "プレミアプロ", premiere: "プレミア", indesign: "インデザイン", lightroom: "ライトルーム", blender: "ブレンダー", canva: "キャンバ", figma: "フィグマ", chrome: "クローム", safari: "サファリ", edge: "エッジ", youtube: "ユーチューブ", instagram: "インスタグラム", whatsapp: "ワッツアップ", discord: "ディスコード", slack: "スラック", spotify: "スポティファイ", google: "グーグル", windows: "ウィンドウズ", mac: "マック", excel: "エクセル", word: "ワード", powerpoint: "パワーポイント", github: "ギットハブ", marvis: "マービス", claude: "クロード", finder: "ファインダー", zoom: "ズーム", netflix: "ネットフリックス", logo: "ロゴ", ok: "オーケー" },
  ko: { photoshop: "포토샵", illustrator: "일러스트레이터", "after effects": "애프터 이펙트", "premiere pro": "프리미어 프로", premiere: "프리미어", indesign: "인디자인", blender: "블렌더", canva: "캔바", figma: "피그마", chrome: "크롬", youtube: "유튜브", instagram: "인스타그램", whatsapp: "왓츠앱", discord: "디스코드", slack: "슬랙", spotify: "스포티파이", google: "구글", windows: "윈도우", excel: "엑셀", word: "워드", powerpoint: "파워포인트", marvis: "마비스", claude: "클로드", zoom: "줌", ok: "오케이" },
};
function spoken(text, lang) {
  const own = local[lang];
  if (!own) return text;
  return text.replace(/[A-Za-z]+(?: (?:Effects|Pro)\b)?/gi, (word) => own[word.toLowerCase()] ?? word);
}

class World {
  // `runtime` is the folder with the program that runs it, or nothing yet.
  constructor({ folder, runtime, getRuntime, on = () => true, fork, changed = () => {}, request = fetch, resting = 600000 } = {}) {
    Object.assign(this, { folder, runtime, getRuntime, on, fork, changed, request, resting, next: 1, waiting: new Map() });
  }
  get here() {
    return !!this.runtime() && model.every((one) => fs.statSync(path.join(this.folder(), one.name), { throwIfNoEntry: false })?.size === one.size);
  }
  get active() {
    return this.on() && !(this.failed > 2) && this.here;
  }
  speaks(lang) {
    return speaks.has(lang);
  }
  start() {
    clearTimeout(this.tired);
    this.tired = setTimeout(() => this.end(), this.resting);
    this.tired.unref?.();
    return (this.ready ??= new Promise((resolve, reject) => {
      const child = (this.child = this.fork(path.join(__dirname, "world-host.js"), [this.runtime(), this.folder(), String(Math.min(4, Math.max(2, cpus().length >> 1)))]));
      const slow = setTimeout(() => child.kill(), 20000);
      child.on("message", (message) => {
        if (message.ready) {
          clearTimeout(slow);
          return resolve(child);
        }
        this.waiting.get(message.id)?.(message);
      });
      child.once("exit", () => {
        clearTimeout(slow);
        if (this.child === child) this.child = this.ready = undefined;
        reject(Error("The voice ended."));
        for (const heard of [...this.waiting.values()]) heard({ error: "The voice ended." });
      });
    }));
  }
  warm() {
    if (this.active) this.start().catch(() => {});
  }
  end() {
    clearTimeout(this.tired);
    const { child } = this;
    this.child = this.ready = undefined;
    child?.kill();
  }
  // Makes the sound already while it's still too early to speak. If something
  // else is said instead, nobody ever hears it.
  prepare(text, lang, sid) {
    const key = [text, lang, sid].join("|");
    if (this.early?.key === key) return;
    this.forget();
    const stopped = new AbortController();
    const early = (this.early = { key, stopped, sounds: [] });
    (async () => {
      try {
        for await (const sound of this.fresh(text, lang, sid, stopped.signal)) {
          early.sounds.push(sound);
          early.next?.();
        }
      } catch (error) {
        early.error = error;
      }
      early.done = true;
      early.next?.();
    })();
  }
  forget() {
    this.early?.stopped.abort();
    this.early = undefined;
  }
  async *say(text, lang, sid, stopped, speed) {
    if (speed) return yield* this.fresh(text, lang, sid, stopped, speed);
    const { early } = this;
    if (early?.key !== [text, lang, sid].join("|") || early.error) {
      this.forget();
      return yield* this.fresh(text, lang, sid, stopped);
    }
    this.early = undefined;
    const stop = () => early.stopped.abort();
    stopped.addEventListener("abort", stop, { once: true });
    if (stopped.aborted) stop();
    try {
      for (let i = 0; ; ) {
        if (i < early.sounds.length) yield early.sounds[i++];
        else if (early.error) throw early.error;
        else if (early.done) return;
        else await new Promise((resolve) => (early.next = resolve));
      }
    } finally {
      stopped.removeEventListener("abort", stop);
      stop();
    }
  }
  // The sound of the words, piece by piece, as soon as each is made.
  async *fresh(text, lang, sid, stopped, speed) {
    const id = this.next++;
    const heard = [];
    let wake;
    const child = await this.start().catch((error) => {
      this.failed = (this.failed || 0) + 1;
      throw error;
    });
    this.waiting.set(id, (message) => {
      heard.push(message);
      wake?.();
    });
    const stop = () => {
      heard.push({ error: "Stopped" });
      wake?.();
    };
    stopped.addEventListener("abort", stop, { once: true });
    try {
      stopped.throwIfAborted();
      child.postMessage({ id, text: spoken(text, lang), lang, sid, speed });
      for (;;) {
        if (!heard.length) await new Promise((resolve) => (wake = resolve));
        const message = heard.shift();
        if (!message) continue;
        if (message.error) throw Error(message.error);
        if (message.done) break;
        this.failed = 0;
        yield message.sound;
      }
    } finally {
      stopped.removeEventListener("abort", stop);
      this.waiting.delete(id);
      if (stopped.aborted) child.postMessage({ id, stop: true });
    }
  }
  report() {
    return { here: this.here, on: this.on(), size, loading: this.loading, problem: this.problem, can: !!this.getRuntime };
  }
  async get() {
    if (this.stop || this.here) return;
    this.stop = new AbortController();
    const { signal } = this.stop;
    this.problem = undefined;
    let done = 0;
    let told = 0;
    const progress = (have) => {
      this.loading = Math.min(0.99, (done + have) / size);
      if (Date.now() - told < 500) return;
      told = Date.now();
      this.changed();
    };
    try {
      fs.mkdirSync(this.folder(), { recursive: true });
      if (!this.runtime()) await this.getRuntime(this.folder(), { signal, request: this.request });
      for (const one of model) {
        await download({ ...one, url: from + one.name }, path.join(this.folder(), one.name), { signal, progress, request: this.request });
        done += one.size;
      }
      this.failed = 0;
    } catch (error) {
      if (error.kind !== "cancelled") this.problem = error.kind || "failed";
    } finally {
      this.stop = this.loading = undefined;
      this.changed();
    }
  }
  cancel() {
    this.stop?.abort();
  }
  close() {
    this.stop?.abort();
    this.end();
  }
}
module.exports = { World, worldVoices, sidOf, languageOf, languageNames: names, languageParts: parts, spoken, worldSize: size };
