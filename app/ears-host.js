// Turns speech into text in a program of its own, so a fault there never takes
// Marvis along. It answers like the small speech server that came first, and
// only to who knows the secret path.
const { randomBytes } = require("node:crypto");
const { createServer } = require("node:http");
const path = require("node:path");

const [folder, threads, more] = process.argv.slice(2);
const at = (name) => path.join(folder, name);
const A = require(at("sherpa-onnx.node"));
const threadsNow = Number(threads) || 4;
// Names and words of their work that are easily taken for others.
const usual = "After Effects,Photoshop,Illustrator,Premiere,Blender,Canva,Figma,WhatsApp,Instagram,Marvis,background,font,bold,layout,export,render,comp,preview,file,folder,layer";
const known = more
  ? // The second model, which knows Indonesian. It is in a program of its own.
    {
      qwen3Asr: { convFrontend: path.join(more, "conv_frontend.onnx"), encoder: path.join(more, "encoder.int8.onnx"), decoder: path.join(more, "decoder.int8.onnx"), tokenizer: path.join(more, "tokenizer"), maxTotalLen: 512, maxNewTokens: 160, temperature: 1e-6, topP: 0.8, seed: 42, hotwords: usual },
      tokens: "",
    }
  : {
      transducer: { encoder: at("encoder.int8.onnx"), decoder: at("decoder.int8.onnx"), joiner: at("joiner.int8.onnx") },
      modelType: "nemo_transducer",
      tokens: at("tokens.txt"),
    };
const ears = A.createOfflineRecognizer({
  featConfig: { sampleRate: 16000, featureDim: more ? 128 : 80 },
  modelConfig: { ...known, numThreads: threadsNow, provider: "cpu", debug: 0 },
});
function hears(by, sound) {
  const stream = A.createOfflineStream(by);
  A.acceptWaveformOffline(stream, sound);
  A.decodeOfflineStream(by, stream);
  return JSON.parse(A.getOfflineStreamResultAsJson(stream));
}
// How sure it is of its words, from 0 to 1.
const sure = ({ ys_log_probs: all }) => (all?.length ? Math.exp(all.reduce((sum, one) => sum + one, 0) / all.length) : 1);

// PCM16 with one channel, as the page records it.
function sound(file) {
  const bytes = Buffer.from(file);
  if (bytes.toString("ascii", 0, 4) !== "RIFF") throw Error("That isn’t sound.");
  let from = 12;
  while (from + 8 <= bytes.length && bytes.toString("ascii", from, from + 4) !== "data") from += 8 + bytes.readUInt32LE(from + 4);
  from += 8;
  const samples = new Float32Array(Math.max(0, (bytes.length - from) >> 1));
  for (let i = 0; i < samples.length; i++) samples[i] = bytes.readInt16LE(from + i * 2) / 32768;
  return { samples, sampleRate: bytes.readUInt32LE(24) };
}
function read(file) {
  const { samples, sampleRate } = sound(file);
  // Less than a tenth of a second has no words in it.
  if (samples.length < sampleRate / 10) return { text: "" };
  const all = hears(ears, { samples, sampleRate });
  const text = all.text.trim();
  // For a quiet room it can write one lonely letter.
  return { text: /^\W*\p{L}?\W*$/u.test(text) && !/^(?:I|A)\b.*\?/.test(text) ? "" : text, sure: sure(all) };
}
const secret = "/" + randomBytes(16).toString("hex");
const server = createServer(async (request, response) => {
  const reply = (status, value) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(value));
  };
  try {
    if (request.url === secret + "/health") return reply(200, { status: "ok" });
    if (request.method !== "POST" || request.url !== secret + "/inference") return reply(404, {});
    const parts = [];
    let size = 0;
    for await (const part of request) {
      if ((size += part.length) > 40e6) return reply(413, {});
      parts.push(part);
    }
    const form = await new Response(Buffer.concat(parts), { headers: { "Content-Type": request.headers["content-type"] } }).formData();
    reply(200, read(await form.get("file").arrayBuffer()));
  } catch (error) {
    reply(500, { error: error.message });
  }
});
server.listen(0, "127.0.0.1", () => {
  // The first time is the slow one.
  const from = performance.now();
  const stream = A.createOfflineStream(ears);
  A.acceptWaveformOffline(stream, { samples: new Float32Array(16000), sampleRate: 16000 });
  A.decodeOfflineStream(ears, stream);
  process.parentPort.postMessage({ url: `http://127.0.0.1:${server.address().port}${secret}`, ms: performance.now() - from });
});
