# Where the learning data comes from

Marvis's own code is MIT. The files in this folder are made from open dictionaries, by `helper/study/build.mjs`, and keep the licences of those. Thank you to everyone who made them.

| File | Made from | Licence |
|---|---|---|
| `ja.strokes`, and the parts in `kanji.gz` | [KanjiVG](https://kanjivg.tagaini.net) by Ulrich Apel, with every stroke reduced to a few points | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| `kanji.gz` | [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) by the Electronic Dictionary Research and Development Group, through [jmdict-simplified](https://github.com/scriptin/jmdict-simplified); the levels from [kanji-data](https://github.com/davidluzgouveia/kanji-data) (MIT) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `words/ja.gz` | the [JLPT lists by Jonathan Waller](http://www.tanos.co.uk/jlpt/), through [yomitan-jlpt-vocab](https://github.com/stephenmk/yomitan-jlpt-vocab); which words are written in kana from [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project) | [CC BY](https://creativecommons.org/licenses/by/4.0/), JMdict CC BY-SA 4.0 |
| the melody of the words in `words/ja.gz` and `kanji.gz` | the pitch accents of [Kanjium](https://github.com/mifunetoshiro/kanjium). The pitch accent notation was provided by Uros O. through his free database | CC BY-SA 4.0 |
| `zh.strokes` | [Make Me a Hanzi](https://github.com/skishore/makemeahanzi), from fonts by Arphic Technology. Changed in January 2027: only the middle line of every stroke, reduced to a few points | [Arphic Public License](ARPHIC-PUBLIC-LICENSE.txt) |
| `words/zh.gz`, `hanzi.gz` | [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), with the levels from [hsk30](https://github.com/ivankra/hsk30) (MIT) | CC BY-SA 4.0 |
| `words/ko.gz` | the [Korean Basic Dictionary](https://krdict.korean.go.kr) of the National Institute of Korean Language, texts only | [CC BY-SA 2.0 KR](https://creativecommons.org/licenses/by-sa/2.0/kr/) |
| all other `words/*.gz`, and the senses in `concepts.gz` | [Wiktionary](https://en.wiktionary.org), through [kaikki.org](https://kaikki.org) | CC BY-SA 4.0 |
| which words, and their levels, in `concepts.gz` | the [CEFR-J Wordlist](https://www.cefr-j.org) by Yukio Tono, Tokyo University of Foreign Studies, and the [Octanove Vocabulary Profile](https://github.com/openlanguageprofiles/olp-en-cefrj) | free with this mention, and CC BY-SA 4.0 |

The levels of the JLPT are estimates: since 2010 there are no official lists.

Everything else is written for Marvis and MIT: the grammar lessons in `app/study/grammar`, the alphabets, the first words of every language (`helper/study/first.txt`), the pictures for the kana, and how Korean syllables are written.

When to ask something again follows the [FSRS](https://github.com/open-spaced-repetition) formulas and their published weights.

## Making it again

Put the files named at the top of each function of `helper/study/build.mjs` in a folder, then run `node helper/study/wiktionary.mjs <folder>` once and `node helper/study/build.mjs <folder>`.
