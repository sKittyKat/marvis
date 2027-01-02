// The languages with lessons built in: what people call them, what they call
// themselves, and the alphabet to learn first. `like` is the data they share.
const list = `
ja|Japanese|日本語|kana
ko|Korean|한국어|hangul
zh|Chinese|中文|hanzi|mandarin
yue|Cantonese|粵語|
es|Spanish|Español|latin
fr|French|Français|latin
de|German|Deutsch|latin
it|Italian|Italiano|latin
pt|Portuguese|Português|latin|brazilian
nl|Dutch|Nederlands|latin|flemish
en|English|English|latin
id|Indonesian|Bahasa Indonesia|latin
ms|Malay|Bahasa Melayu|latin
tl|Tagalog|Tagalog|latin|filipino
vi|Vietnamese|Tiếng Việt|latin
th|Thai|ไทย|thai
km|Khmer|ខ្មែរ|khmer|cambodian
lo|Lao|ລາວ|lao
my|Burmese|မြန်မာ|burmese|myanmar
ru|Russian|Русский|cyrillic
uk|Ukrainian|Українська|cyrillic
be|Belarusian|Беларуская|cyrillic
bg|Bulgarian|Български|cyrillic
mk|Macedonian|Македонски|cyrillic
mn|Mongolian|Монгол|cyrillic
kk|Kazakh|Қазақша|cyrillic
ky|Kyrgyz|Кыргызча|cyrillic
tg|Tajik|Тоҷикӣ|cyrillic
pl|Polish|Polski|latin
cs|Czech|Čeština|latin
sk|Slovak|Slovenčina|latin
sl|Slovenian|Slovenščina|latin|slovene
sh|Serbo-Croatian|Hrvatski / Srpski|latin|croatian,serbian,bosnian,montenegrin
hu|Hungarian|Magyar|latin
ro|Romanian|Română|latin|moldovan
sq|Albanian|Shqip|latin
el|Greek|Ελληνικά|greek
la|Latin|Latina|latin
ca|Catalan|Català|latin|valencian
gl|Galician|Galego|latin
eu|Basque|Euskara|latin
oc|Occitan|Occitan|latin
ast|Asturian|Asturianu|latin
sv|Swedish|Svenska|latin
nb|Norwegian|Norsk|latin|bokmål,bokmal
nn|Norwegian Nynorsk|Nynorsk|latin|nynorsk
da|Danish|Dansk|latin
is|Icelandic|Íslenska|latin
fo|Faroese|Føroyskt|latin
fi|Finnish|Suomi|latin
et|Estonian|Eesti|latin
lv|Latvian|Latviešu|latin
lt|Lithuanian|Lietuvių|latin
ga|Irish|Gaeilge|latin|irish gaelic
gd|Scottish Gaelic|Gàidhlig|latin|gaelic
cy|Welsh|Cymraeg|latin
af|Afrikaans|Afrikaans|latin
lb|Luxembourgish|Lëtzebuergesch|latin
yi|Yiddish|ייִדיש|hebrew
tr|Turkish|Türkçe|latin
az|Azerbaijani|Azərbaycanca|latin|azeri
uz|Uzbek|Oʻzbekcha|latin
tk|Turkmen|Türkmençe|latin
ar|Arabic|العربية|arabic
fa|Persian|فارسی|arabic|farsi
ur|Urdu|اردو|arabic
ps|Pashto|پښتو|arabic
ug|Uyghur|ئۇيغۇرچە|arabic
he|Hebrew|עברית|hebrew
hi|Hindi|हिन्दी|devanagari
mr|Marathi|मराठी|devanagari
sa|Sanskrit|संस्कृतम्|devanagari
bn|Bengali|বাংলা|bengali|bangla
ta|Tamil|தமிழ்|tamil
te|Telugu|తెలుగు|telugu
ml|Malayalam|മലയാളം|malayalam
ka|Georgian|ქართული|georgian
hy|Armenian|Հայերեն|armenian
sw|Swahili|Kiswahili|latin|kiswahili
mi|Māori|Te reo Māori|latin|maori
mt|Maltese|Malti|latin
kmr|Kurdish|Kurdî|latin|kurmanji
eo|Esperanto|Esperanto|latin
`;
const languages = new Map(
  list
    .trim()
    .split("\n")
    .map((line) => line.split("|"))
    .map(([code, name, own, script, also = ""]) => [code, { code, name, own, script, also: also ? also.split(",") : [] }]),
);
const plain = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC").trim();
const called = new Map();
for (const one of languages.values()) for (const name of [one.name, one.own, ...one.also]) called.set(plain(name), one.code);
// “Bahasa Jepang”, as Indonesians say it.
for (const [name, code] of Object.entries({ indonesia: "id", jepang: "ja", korea: "ko", mandarin: "zh", cina: "zh", tionghoa: "zh", inggris: "en", jerman: "de", perancis: "fr", prancis: "fr", spanyol: "es", italia: "it", belanda: "nl", rusia: "ru", arab: "ar", thailand: "th", vietnam: "vi", portugis: "pt", turki: "tr", melayu: "ms", yunani: "el", swedia: "sv" })) called.set(name, code);
// The language somebody names in a sentence, the longest name first.
const names = [...called.keys()].sort((a, b) => b.length - a.length);
const pattern = new RegExp(`(?<![\\p{L}])(?:${names.map((name) => name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})(?![\\p{L}])`, "iu");
function languageIn(text) {
  const found = pattern.exec(plain(text))?.[0];
  return found && languages.get(called.get(found));
}
module.exports = { languages, languageIn, plain };
