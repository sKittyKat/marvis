// The microphones of this computer, for the bar's page. Windows lists the one
// it uses twice more, as “default” and “communications”.
const plainName = (label) => label.replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, "").trim();
function microphoneList(devices) {
  const all = devices.filter(({ kind, deviceId, label }) => kind === "audioinput" && deviceId && label);
  const list = all
    .filter(({ deviceId }) => !["default", "communications"].includes(deviceId))
    .map(({ deviceId, label }) => ({ id: deviceId, name: plainName(label) }));
  // Its name comes after a word for “default” in the language of the system.
  const usual = plainName(all.find(({ deviceId }) => deviceId === "default")?.label.replace(/^.*? - /, "") ?? "");
  return { list, usual };
}
// The one they chose. A new port or an update can give it another id, so its
// name counts too. Nothing if it isn't connected.
const findMicrophone = (list, wanted) => wanted && (list.find(({ id }) => id === wanted.id) || list.find(({ name }) => name === wanted.name));

// How loud it is, from 0 to 1, the way ears tell it.
function levelOf(samples) {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  const loud = Math.sqrt(sum / (samples.length || 1));
  return loud ? Math.min(1, Math.max(0, (20 * Math.log10(loud) + 60) / 52)) : 0;
}
if (typeof module !== "undefined") module.exports = { microphoneList, findMicrophone, levelOf };
