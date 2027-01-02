// Makes the sound of other languages in a program of its own. It gets words and
// gives back sound, sentence by sentence, and knows nothing else.
const path = require("node:path");
const [runtime, folder, threads] = process.argv.slice(2);
const at = (name) => path.join(folder, name);
const A = require(path.join(runtime, "sherpa-onnx.node"));
const voice = A.createOfflineTts({
  model: {
    supertonic: { durationPredictor: at("duration_predictor.int8.onnx"), textEncoder: at("text_encoder.int8.onnx"), vectorEstimator: at("vector_estimator.int8.onnx"), vocoder: at("vocoder.int8.onnx"), ttsJson: at("tts.json"), unicodeIndexer: at("unicode_indexer.bin"), voiceStyle: at("voice.bin") },
    debug: 0,
    numThreads: Number(threads) || 4,
    provider: "cpu",
  },
  maxNumSentences: 1,
});
// Short pieces at first, so that it starts to speak soon. One sign of these is
// worth about three letters.
const dense = /[\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/;
function pieces(text) {
  const out = [];
  for (const sentence of text.replace(/\s+/g, " ").match(/[^.!?。！？…]+[.!?。！？…]*["”»)]*\s*/g) || [text]) {
    const last = out.at(-1);
    if (last && last.trim().length < (dense.test(last) ? 4 : 8)) out[out.length - 1] += sentence;
    else if (!out.length && sentence.length > (dense.test(sentence) ? 16 : 44)) {
      const cut = (dense.test(sentence) ? /^.{5,40}?[、，,;:]/u : /^.{6,60}?[,;:،–]\s/u).exec(sentence)?.[0].length;
      if (cut) out.push(sentence.slice(0, cut), sentence.slice(cut));
      else out.push(sentence);
    } else out.push(sentence);
  }
  return out.map((one) => one.trim()).filter((one) => /[\p{L}\p{N}]/u.test(one));
}
// Every piece equally loud, and without the silence at its ends.
function finished(samples, rate) {
  let from = 0,
    to = samples.length;
  while (from < to && Math.abs(samples[from]) < 0.006) from++;
  while (to > from && Math.abs(samples[to - 1]) < 0.006) to--;
  from = Math.max(0, from - rate * 0.01);
  to = Math.min(samples.length, to + rate * 0.16);
  let sum = 0,
    n = 0;
  for (let i = from | 0; i < to; i++) if (Math.abs(samples[i]) > 0.01) (sum += samples[i] * samples[i]), n++;
  const gain = Math.min(4, 0.1 / (Math.sqrt(sum / Math.max(1, n)) || 0.1));
  const out = new Int16Array(Math.max(0, Math.floor(to) - Math.floor(from)));
  for (let i = 0; i < out.length; i++) {
    const x = samples[Math.floor(from) + i] * gain;
    const size = Math.abs(x);
    out[i] = Math.round(Math.sign(x) * (size <= 0.8 ? size : 0.8 + 0.2 * Math.tanh((size - 0.8) / 0.2)) * 32767);
  }
  return out;
}
const rate = A.getOfflineTtsSampleRate(voice);
const stopped = new Set();
const line = [];
let busy = false;
async function work() {
  if (busy) return;
  busy = true;
  for (let one; (one = line.shift()); ) {
    try {
      let first = true;
      for (const text of pieces(one.text)) {
        // Lets a “stop” in between two sentences.
        await new Promise((resolve) => setImmediate(resolve));
        if (stopped.has(one.id)) break;
        const { samples } = A.offlineTtsGenerateWithConfig(voice, { text, enableExternalBuffer: false, generationConfig: { sid: one.sid, speed: one.speed || 1.08, numSteps: first && !one.speed ? 6 : 8, silenceScale: 0.2, extra: { lang: one.lang } } });
        first = false;
        if (samples.length) process.parentPort.postMessage({ id: one.id, sound: finished(samples, rate) });
      }
      process.parentPort.postMessage({ id: one.id, done: true });
    } catch (error) {
      process.parentPort.postMessage({ id: one.id, error: error.message });
    }
    stopped.delete(one.id);
  }
  busy = false;
}
process.parentPort.on("message", ({ data }) => {
  if (data.stop) return void stopped.add(data.id);
  line.push(data);
  work();
});
// The first time is the slow one.
A.offlineTtsGenerateWithConfig(voice, { text: "Oke.", enableExternalBuffer: false, generationConfig: { sid: 5, speed: 1, numSteps: 2, silenceScale: 0.2, extra: { lang: "id" } } });
process.parentPort.postMessage({ ready: true, rate });
