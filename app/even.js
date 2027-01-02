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
module.exports = { finished };
