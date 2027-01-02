# Grammar lessons

One text file for each language (`es.txt`), or one for each level where there are many (`ja-5.txt`).
`# 5` starts a level. Every other line is one thing to learn:

    pattern | how it is built | meaning | sentence | translation | wrong ; wrong ; wrong

    〜てください | verb in the て form + ください | please do … | すみません、 ここに 名前[なまえ]を {書[か]いてください}。 | Excuse me, please write your name here. | 書[か]かないでください ; 書[か]きました ; 書[か]きたいです

- **pattern** short, as a learner would look it up. Never twice in one language.
- **how it is built** one plain line in simple English, 110 characters at most: what goes where, or the one thing people get wrong.
- **meaning** in English, 60 characters at most, lower case unless it has to be.
- **sentence** natural, useful and short, 90 characters at most. The part that teaches the pattern is in `{ }`, once. It uses words of that level or below.
- **translation** natural English. Together with the sentence it must leave exactly one right answer.
- **wrong** three answers with `;` between them. They fit in form (a learner could fall for them) but are clearly wrong for this sentence and its translation. Never one that a native speaker would accept as well.
- Japanese: every kanji word is followed by its reading in hiragana, `食[た]べます`, in the answers too. A space stands between phrases, `私[わたし]は 毎日[まいにち]`, for putting a sentence in order. They are not shown.
- Chinese: simplified, with a space between words. Korean and all others: written as usual.
- No `|` or `;` inside a part.

`node helper/study/check.mjs ja-5` checks a file. All of this is written for Marvis; nothing is copied from a book or a site.
