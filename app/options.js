const { languageCode } = require("./languages");
const { pointerMode } = require("./input-guard");
const { voiceNamed } = require("./voice");
const { worldVoices } = require("./world");
const { chatModels } = require("./chat-model");

// Settings apply one at a time, as soon as someone changes them. Each has its
// own check, so a window can't store anything else.
const flag = (value) => typeof value === "boolean";
const options = {
  voice: flag,
  autoListen: flag,
  wakePhrase: flag,
  callName: flag,
  gameRisk: flag,
  chatHere: flag,
  localMode: flag,
  chatModel: (value) => value === "auto" || chatModels.some(({ id }) => id === value),
  localVoice: flag,
  micMuted: flag,
  pushToTalk: flag,
  betterEars: flag,
  indonesian: flag,
  nativeVoices: flag,
  fastTalk: flag,
  copies: flag,
  holdSend: flag,
  clips: flag,
  filmQuiet: flag,
  micLevel: (value) => Number.isInteger(value) && value >= 25 && value <= 300,
  microphone: (value) => value === null || [value?.id, value?.name].every((one) => typeof one === "string" && one && one.length <= 300),
  speaker: (value) => typeof value === "string" && (voiceNamed(value) === value || Object.hasOwn(worldVoices, value)),
  memory: flag,
  web: flag,
  slow: flag,
  shareControls: flag,
  oneWindow: flag,
  automaticUpdates: flag,
  reviewMode: (value) => ["matters", "all", "never"].includes(value),
  speed: (value) => ["", "priority", "ultrafast"].includes(value),
  pointerMode: (value) => value === pointerMode(value),
  language: (value) =>
    typeof value === "string" && languageCode(value) === value,
  preferences: (value) => typeof value === "string" && value.length <= 3000,
  show: (value) => ["bar", "dock", "both"].includes(value),
  setupStep: (value) =>
    typeof value === "string" && /^[a-z]{1,20}$/.test(value),
};
function setOption(config, name, value) {
  if (!Object.hasOwn(options, name) || !options[name](value))
    throw Error("That setting couldn’t be changed.");
  const next = { ...config, [name]: value };
  // This is their own choice now, so an update leaves it alone.
  if (name === "reviewMode") next.asksLess = true;
  return next;
}
module.exports = { setOption };
