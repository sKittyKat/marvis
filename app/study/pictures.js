// A picture for every kana, to remember it by.
const text = `あ=An antenna on an apple, ah い=Two eels side by side う=Somebody lifts a heavy load: ooh え=An energetic person running お=A golf ball beside the flag: oh か=A kite with a little tail, caught き=A key with its teeth く=A cuckoo’s open beak け=A keg with its hoop beside it こ=Two coins lying down
さ=A sign on a saddle し=A fish hook: she fishes す=A swing that loops once around せ=A mouth with a tooth: say something そ=One zigzag seam, sewn in one go た=T and A standing together ち=A cheerful cheerleader, turned right つ=The top of a big wave, a tsunami て=A telephone pole that leans と=A toe with a splinter in it
な=A nun kneels before a cross に=A needle and its thread ぬ=Noodles, with a loop at the end ね=A cat with its tail curled: neko の=A “no” sign, the round with a line は=A person waves: ha! ひ=A wide, grinning mouth: hee ふ=Mount Fuji with a cloud へ=A little hill on the way to heaven ほ=Santa with two hats: ho ho
ま=A mast with two sails and a loop む=A cow’s face with its tail: moo め=An eye, with no loop at the end も=A hook with more and more worms み=The number 21: me at twenty-one や=A yak with its horns ゆ=A fish, a unique one よ=A yo-yo on a finger
ら=A rapper with his cap on り=Two reeds in a river る=A route with a loop at the end れ=A person who bends back to rest ろ=The same road, without the loop わ=A round wasp behind a pole を=Somebody steps into cold water: oh! ん=The letter n, written by hand
ア=An axe that leans on a wall イ=An easel with a picture ウ=A hat that is too wide: ooh エ=An elevator between two floors オ=An opera singer with arms out カ=The same kite, without its tail キ=The same key, without the grip ク=A cook’s hat from the side ケ=The letter K, falling over コ=A corner of a box
サ=Two saplings behind a fence シ=Three drops: she looks up, from the left ス=A skier on a slope セ=A mouth in profile that says it ソ=A needle and thread: sew from above タ=A tie, loose at the neck チ=A cheerleader with pompoms ツ=Three drops from above: a tsunami テ=A telephone pole with two wires ト=A totem pole with one arm
ナ=A knife ニ=Two needles lying down ヌ=Chopsticks that take a noodle ネ=A necktie on a hanger ノ=One long nose ハ=Two halves of a hat ヒ=A heel of a shoe フ=A hooked nose, in profile ヘ=The same little hill ホ=A holy cross that shines
マ=Mama’s arm around you ミ=Three missiles flying past ム=A cow’s muzzle メ=An X on a treasure map: me! モ=A hook with more worms, straight ヤ=A yak with one horn ユ=A U-boat on the water ヨ=Three shelves for a yo-yo
ラ=A rapper’s cap and chin リ=The same two reeds, straight ル=Two routes that part レ=A ray of light that bounces ロ=A square road around a block ワ=A wine glass ヲ=A wine glass with a line in it ン=One drop and a stroke from below: n`;
const all = new Map([...text.matchAll(/(\S)=(.*?)(?=\s\S=|$)/gm)].map(([, sign, words]) => [sign, words.trim()]));
// が is か with two small strokes.
const softer = (sign) => {
  const [base, mark] = [...sign.normalize("NFD")];
  return mark ? `${base} with ${mark === "\u3099" ? "two small strokes: a softer sound" : "a small circle: a p"}` : "";
};
const picture = (sign) => all.get(sign) || softer(sign);
module.exports = { picture };
