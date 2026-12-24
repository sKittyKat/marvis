// The weather of a place, from Open-Meteo (open-meteo.com). It is free and needs
// no account. Only the name of the place and then its coordinates go there. A
// web search takes ten times as long, and it can't see the weather right now.
const kinds = [
  [[0], "clear"],
  [[1], "mostly clear"],
  [[2], "partly cloudy"],
  [[3], "overcast"],
  [[45, 48], "fog"],
  [[51, 53, 55], "drizzle"],
  [[56, 57, 66, 67], "freezing rain"],
  [[61], "light rain"],
  [[63], "rain"],
  [[65], "heavy rain"],
  [[71, 73, 75, 77], "snow"],
  [[80, 81], "rain showers"],
  [[82], "heavy rain showers"],
  [[85, 86], "snow showers"],
  [[95], "thunderstorm"],
  [[96, 99], "thunderstorm with hail"],
];
const kind = (code) => kinds.find(([codes]) => codes.includes(code))?.[1] ?? "unknown";
const weatherTool = {
  name: "weather",
  description:
    "The weather in a place now and on the next seven days, at once. Always use it for weather instead of a search. If they name no place, use the one you know they live in, or else the main city of their time zone, and say which.",
  parameters: {
    type: "object",
    properties: { place: { type: "string", description: "A city or town, such as “Lisbon” or “Portland, Oregon”." } },
    required: ["place"],
  },
};
const plain = (text) => String(text ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
async function get(host, query, request, signal) {
  const limit = AbortSignal.any([AbortSignal.timeout(6000), ...(signal ? [signal] : [])]);
  const res = await request(`https://${host}?${new URLSearchParams(query)}`, { signal: limit, redirect: "error", credentials: "omit" });
  if (!res.ok) throw Error("The weather service returned " + res.status + ".");
  return res.json();
}
// Where a place is doesn't change, so it's asked for once.
const places = new Map();
// “Portland, Oregon” is one of many. What comes after the comma tells which.
function pick(found, more) {
  const wanted = more.map(plain).filter(Boolean);
  const fits = (one) => wanted.filter((x) => [one.country, one.country_code, one.admin1, one.admin2].some((name) => plain(name) === x || (x.length > 3 && plain(name).includes(x)))).length;
  return found.toSorted((a, b) => fits(b) - fits(a))[0];
}
async function weather({ place } = {}, { request = fetch, signal } = {}) {
  const [name, ...more] = String(place ?? "").slice(0, 100).split(",").map((x) => x.trim());
  if (!name) return "Give a place.";
  const known = plain([name, ...more].join(","));
  let at = places.get(known);
  if (!at) {
    const { results } = await get("geocoding-api.open-meteo.com/v1/search", { name, count: more.length ? 10 : 1, language: "en", format: "json" }, request, signal);
    if (!results?.length) return `No place called “${name}” was found. Try the nearest larger town.`;
    at = pick(results, more);
    if (places.size > 50) places.clear();
    places.set(known, at);
  }
  const { current: now, daily } = await get(
    "api.open-meteo.com/v1/forecast",
    {
      latitude: at.latitude,
      longitude: at.longitude,
      timezone: "auto",
      forecast_days: 7,
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    },
    request,
    signal,
  );
  const round = Math.round;
  const day = (i) => new Date(daily.time[i] + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
  return [
    `${[at.name, at.admin1 !== at.name && at.admin1, at.country].filter(Boolean).join(", ")}, local time ${now.time.slice(11)}. Temperatures in °C. Give them in °F if that is what people use where they live.`,
    `Now: ${kind(now.weather_code)}, ${round(now.temperature_2m)}°, feels like ${round(now.apparent_temperature)}°, wind ${round(now.wind_speed_10m)} km/h, humidity ${round(now.relative_humidity_2m)}%.`,
    ...daily.time.map(
      (_, i) =>
        `${i ? day(i) : "Today, " + day(i)}: ${kind(daily.weather_code[i])}, ${round(daily.temperature_2m_min[i])} to ${round(daily.temperature_2m_max[i])}°, chance of rain ${daily.precipitation_probability_max[i] ?? 0}%` +
        (i ? "." : `, sun from ${daily.sunrise[i].slice(11)} to ${daily.sunset[i].slice(11)}.`),
    ),
    "This is live. Answer from it now, in a sentence or two, without a search and without sources.",
  ].join("\n");
}
// Opening a connection takes longer than the answer. So it opens as soon as they
// speak of the weather. That sends no place and no words.
const hosts = ["https://geocoding-api.open-meteo.com", "https://api.open-meteo.com"];
const aboutWeather = (text) => /\b(?:weather|forecast|temperature|rain(?:ing|y)?|snow(?:ing)?|sunny|umbrella|storm|humid|degrees|how (?:hot|cold|warm))\b/i.test(text);
module.exports = { weather, weatherTool, aboutWeather, hosts };
