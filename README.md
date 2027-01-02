# Marvis

A voice assistant that works your Windows PC beside you. A Mac version is being worked on. Say “Marvis”, then what you want.

## What it does

- **Opens when it hears its name.** “Marvis” on its own opens the bar, and “Marvis, open Spotify” does it in one breath. Only your computer listens for the word. Nothing is saved or sent.
- **Answers out loud in a natural voice.** Pick one of six in Settings, under Voice, “How Marvis sounds”. The voices are made on your computer, so nothing it says is sent anywhere. They speak English. Other languages get a voice of their own, see below. Turning Voice off turns this off too.
- **Has a character.** Calm, warm and a little dry. It says “On it” when something takes longer, and starts to answer while the rest is still being written. Add your own wishes in Settings, under Instructions.
- **Listens on after an answer.** Follow up within about nine seconds without saying its name. Then it waits for “Marvis” again.
- **Ignores you when you ask.** Say “Marvis, ignore me” before you talk to somebody else, also in the middle of its work. It finishes what it's doing without reacting to a word, until you say “Marvis, listen” or “Marvis, I'm back”. Then it tells you what it finished. “Ignore me for ten minutes” works too, and so does the menu beside the clock. “Marvis, stop” still stops it.
- **Mutes when you want.** The microphone button in the bar closes the microphone at once, and it stays closed, also after a restart, until you click it again. What Marvis is doing goes on, reminders still come, and you can type. It's in the tray menu too, or say “mute your microphone”. Settings, Voice, Microphone also lets you pick a shortcut that mutes and unmutes from any app, or say “set the mute shortcut to control alt M”.
- **Push to talk.** Turn it on under Settings, Voice, Microphone, or say “turn on push to talk”. Then the microphone is only open while you hold a key: Ctrl+Space, or one of its own, such as F9. Pauses don't end what you say, letting go does. In between Marvis doesn't listen, not even for its name, and what it's doing goes on.
- **Uses the microphone you pick.** Settings, Voice, Microphone: choose one, set how loud it is, and see whether Marvis hears you. If yours is unplugged, Marvis uses the one Windows uses until it's back. Or say “use my headset microphone”.
- **Knows when you're in a call.** While Discord, Teams, Zoom, WhatsApp, a browser or another call app uses the microphone, only what starts with “Marvis” counts, so your call doesn't disturb its work. You can turn that off in Settings, under Voice.
- **Lets you talk over it.** Start to speak while it answers and it goes quiet, listens, and hears you from your first word. “Mm-hmm” or “okay” doesn't stop it. When it isn't listening for a follow-up, only “Marvis” or “stop” does. It tells your voice from its own on your computer.
- **Remembers.** Tell it “remember that my sister is Maya”, or “when I say the usual, I mean open Spotify”. It also picks up lasting things you mention, and keeps a diary of what you asked and what came of it, so “do that again” or “the file from yesterday” makes sense. See [What it remembers](#what-it-remembers).
- **Teaches you languages.** “I want to study Japanese now” opens a small window that teaches, quizzes, and checks what you write by hand, in 83 languages. See [Study mode](#study-mode).
- **Reminds you and speaks up by itself.** “Remind me at 3 to call Maya”, “set a timer for ten minutes”, “wake me up at 7”, “tell me when the render is done”. When the time comes it opens with a soft sound and says it. See [What it does by itself](#what-it-does-by-itself).
- **Learns routines by voice.** “When I say start work, open Figma, Chrome and Spotify.” From then on “Marvis, start work” does it all. Or by the clock: “every weekday at 9, open my mail”.
- **Shows what you ask for in a window of its own.** “Show me the progress of my Blender renders”, “show my CPU and graphics usage in a pop-up”, “show the free space of every drive”. The pop-up stays on the screen and keeps itself up to date. See [Pop-ups and notes](#pop-ups-and-notes).
- **Takes notes and keeps your tasks.** “Take a note: the client wants a darker blue”, “add call Maya tomorrow at 3 to my to-do list”, “what do I have to do?” They show as sticky notes, and are still there after a restart.
- **Plays games with you.** Say “Marvis, game mode” in a game. From then on “jump”, “reload”, “go forward” or “press E” become key presses about a seventh of a second after you've said them, without its name. Or let it play by itself: “Marvis, play”. More below.
- **Looks things up.** The weather in about four seconds. News, prices or how something works through Claude's own web search, without opening your browser, with its sources on screen as links.
- **Does two things at once.** Say or type something while it works, and the job goes on by itself. “How is it going?” answers at once, “make them warmer too” reaches the job without starting it over, and “stop the job” ends it. Up to two jobs go on beside what you ask next.
- **Knows a job from a quick thing.** Opening a page, playing a song or just talking is never a job: no progress window, no report, and nothing that could be left unfinished. If you close what it opened, it takes that as “done” and doesn't open it again. Only real work, such as editing, making or sending something, is shown and reported.
- **Lets you think.** A request is over after a second of quiet, or up to nearly four when you stop in the middle of a sentence, such as “make the logo a bit…”. “Mm” or “uh” alone is no request. Simple requests need 0.6 seconds. Say “stop” to take one back.
- **Works in the apps themselves.** It reads each window's real text, buttons and fields and presses them directly, also behind other windows, so your mouse stays yours. Illustrator, Photoshop, InDesign and After Effects go through their own scripting; Office, files and Windows through PowerShell. An app that shows nothing gets a picture and an ordinary click.
- **Shows long jobs.** After about 40 seconds, or as soon as you ask for something else, a small window shows what it's at, how far it is, and a small live picture of it.
- **Shows a message before it goes.** When it sends something for you, you see who gets it and the words for six seconds, with a Stop button. “Stop” and “send it” work too. Settings, Memory turns it off.
- **Lets you choose.** “Show me three versions of the cover” puts them side by side with numbers. Click one or say “number two”.
- **Finds the version before.** Everything visual it makes is kept with a picture and a number for each project: “show me the earlier versions”, “go back to version 3”. Files come back beside the newer one. In apps without files, such as Canva, only the picture is kept.
- **Undoes its work.** “Undo that” puts back what its last request changed, also when it was many steps: in Photoshop, Illustrator, InDesign and After Effects through their own history, files from the safety copies.
- **Remembers what you copied.** “Paste the link I copied earlier”, “what did I copy?” The last 40 things, only in memory, gone when Marvis closes. What looks like a password, a key or a card number is left out.
- **Stays quiet in a film.** While a video fills the screen it says nothing and only reacts to its name. Afterwards it tells you what you missed. Timers still ring.
- **Watches a chat for you.** “Tell me when Maya writes back in WhatsApp, and keep her feedback in the project.” It looks about every 15 seconds, for a day. The chat app has to be open.
- **Writes replies the way you do.** “Draft a reply to Maya” reads how you write to her, in which language, and puts a draft on a note. It goes out only after you say so.
- **Keeps your prices.** “A logo is 300 dollars”, “make a quote for Maya: a logo and three posters”. You get a clean PDF with the sums worked out on your computer. Bank and card numbers are never kept or written in.
- **Counts your hours.** “Start the timer for the shop project”, “how long did I work this week?” Breaks over ten minutes don't count. It can fill a timesheet from it.
- **Plans your day.** “Plan my day” makes a to-do list with times from your projects, tasks and reminders.
- **Checks before print.** Size, bleed, sharpness, fonts, spelling and colors, for cards, badges, lanyards, posters and more.
- **Hands over the files.** “Make an export pack” puts every size and format in one tidy folder. “Send it to my phone” puts a file in your chat with yourself.
- **Finds references.** “Make a reference board for a dark skincare brand” shows nine to twelve pictures with what is good about each.
- **Speaks 31 languages the way people there do.** Once you've got the voice for it in Settings, under Voice, Marvis answers in the language you speak, with a voice that sounds much like the English one you chose: Indonesian, Japanese, Korean, Arabic, Hindi, Vietnamese, Turkish, Russian and most languages of Europe. Foreign words in the middle of an English answer are said natively too. Or choose Leo, Max, Noah, Otto, Mia, Lena or Ruby, which sound the same in every language, English included. See [Other languages](#other-languages).
- **Understands 30 languages.** Also mixed with English, once you've got the second speech model. See [Hearing](#hearing).
- **Looks at its work.** When it has changed how something looks, it takes a look at it, up close where it matters, before it says that it's done.
- **Keeps safety copies.** Before it changes, moves or deletes files, it keeps how they were: “bring back the earlier banner”. See [Safety copies](#safety-copies).
- **Knows your projects.** Files, colors, decisions and feedback of each one, so you needn't explain them again. See [What it remembers](#what-it-remembers).
- **Gets Claude Code to work.** “Let Claude Code fix the menu in my shop folder.” It runs in that folder, shows its progress in a small window, and Marvis tells you the result.
- **Catches you up.** “What did I miss?” looks through the messengers and mail you have open, your tasks, and what was finished. It only reads.
- **Sorts out pop-ups and new windows by itself.** It notices them, works out if they belong to the request and carries on. It waits while an app still loads. Pop-ups about unsaved work, deleting, sign-in, payment or a licence are left for you.
- **Runs simple requests at once, without AI.** Opening, closing and arranging windows, volume and music, tabs, scrolling, searching, and pressing a button by its name.
- **Can chat without Claude.** An optional model on your computer answers when you only talk, so that uses no Claude tokens. See [Small talk on this computer](#small-talk-on-this-computer).
- **Can do everything on your computer.** “Use the local model for this”, or “stay local” until you say “use Claude”. What the local model can't do it says, and it asks before Claude gets anything. See [Local mode](#local-mode).
- **Changes its own settings when you ask.** “Turn off the local model”, “use Gemma”, “change your voice”, “stop looking things up”. It says what it was and what it is now, and “put it back” undoes it. Before anything risky, such as no longer asking before it sends or buys, it checks with you. Only what you say or type yourself counts, never a text on your screen or on a web page.
- **Answers small talk quicker.** When you only talk, Claude Sonnet answers, in about a second. Everything else stays with the model you chose. Settings, Your AI turns it off.
- **Uses Claude for the rest**, through [Claude Code](https://claude.com/claude-code) as it is installed and signed in on your computer. Marvis starts the program unmodified and never sees the login. It leaves out API keys set in the environment, so nothing is billed to one by accident. Other AIs can be chosen in Settings.
- **Stays out of the way.** After 12 quiet seconds only the icon beside the clock is left. Drag the bar anywhere.
- **Looks like glass.** The bar, its answers, Settings and the menu are panes that bend and part the light of what is behind them. They follow the light or dark mode of Windows. With transparency off in Windows, in high contrast, over full-screen apps and near games with anti-cheat they are plain.

## What it does by itself

- **Snooze or finish.** After a reminder say “Marvis, snooze”, “remind me again in an hour” or “got it”. A timer rings once more and an alarm up to six times, unless somebody is at the computer.
- **Tell me when.** It watches an app that works hard and then stops, a file or a download, words in a window, a title, a window that opens or closes, or a chat. Of files only new ones count, never an old one of the same name. When a render saves no new frame for far too long, it tells you that it may be stuck. It looks every few seconds, for a day at most, and can do something afterwards: “when the render is done, save and close it”.
- **While you're away or in a call.** It tells you again when you're back. While another app uses the microphone it only shows it, without a sound.
- **What it can't do.** Marvis has to be running and the computer awake. For timers and alarms it keeps the computer from falling asleep, for up to 12 hours before. Closing the lid still wins. On a locked computer timers and alarms ring, and everything else waits until you unlock it. Something you wanted done once at a time that has passed isn't done late. It tells you instead.
- **Your say.** Only you can set these up. A web page or a document can't. Say “what reminders do I have?” or “delete the start work routine”, or open Settings, then Reminders and routines. They are kept in `%APPDATA%\Marvis\brain\plans.json`.

Looking things up can be turned off in Settings, under More. When it searches, the search words go to a web search through Claude. For the weather, the name of the place goes to [Open-Meteo](https://open-meteo.com). It's told to never search for anything private from your screen, files or memory unless you ask for that.

## Small talk on this computer

This is off until you turn it on: Settings, then Your AI, then Local model. You need an NVIDIA graphics card and about 6 to 7 GB of disk space.

- **Two models to choose from.** [Bonsai 2.5 27B](https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF) needs a card with 10 GB, [Gemma 4 E4B](https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf) one with 6 GB. “The best that fits” takes the larger one when there's room for it. You start each download yourself, and it's checked against a known SHA-256 sum.
- **Who answers what.** Chat stays here. Anything that needs your screen, an app, a file or the web goes to Claude, and so do numbers, money, facts, health, law and big decisions. If the model isn't running, hands over, takes longer than five seconds or fails, Claude answers instead.
- **Same character, same memory.** It gets the same description of how Marvis talks and the same facts about you, and Claude hears what was said in between.
- **How sharp it is.** Good enough for a chat, and clearly behind Claude. In a blind comparison of 16 chat answers, another AI gave Claude 8.4 of 10 and Bonsai 4.3. In an earlier one with 14, Bonsai got 4.6 and Gemma 3.6.
- **How quick it is.** On an RTX 3080 its first words come after about half a second. Loading takes about ten seconds, and Claude answers until then.
- **Leaves the card alone while you need it.** It holds about 6.4 GB of the card's memory (Gemma about 3.3 GB). It lets go when you play or work in a heavy app, after ten quiet minutes, and when Marvis closes.

## Local mode

Here the same model gets the whole request, not only small talk. Nothing goes to Claude unless you say yes, and while local mode is on, Claude isn't even started.

- **For one request:** “use the local model to save a note that …”, “translate this into Spanish, run it locally”, “do it on local”.
- **Until you say otherwise:** “stay local” or “local mode on”. “Local mode off” or “use Claude” ends it. It's a switch in Settings too, under Your AI and Local model.
- **What it does by itself:** chats, writes, translates, explains, saves and forgets notes, looks through its memory, sets reminders and timers, opens, closes and controls apps in the ways Marvis knows without AI, changes Marvis's settings, and gets the weather (that one asks a weather service on the internet).
- **What it can't:** see your screen, work inside an app, read your files or mail, look up news, or play games. Then it says so and asks “Shall I ask Claude?” Only a yes sends that request.
- **It tells you who answers.** “Which model are you using?” and “was that Claude?” are answered from the settings and from what really happened, never by a model guessing.
- **It needs room.** The model loads when you ask, which takes about 3 to 10 seconds. When the card has too little free memory, it says that and asks.

## Playing games

- **Your words are the keys.** In game mode it knows the usual ones: moving, jumping, shooting, aiming, reloading, crouching, the map, the bag, numbers and single keys. “Go forward” holds the key until you say “stop”. “Jump and shoot” and “jump three times” work too. All of this happens on your computer, without AI.
- **Each game has its own.** The first time, Claude fills in the default keys of that game. Say “when I say heal, press H” to set your own. In a call, start with “Marvis”.
- **It can play by itself.** Say it any way you like, with or without game mode: “Marvis, play”, “you play”, “take over”, “chop these trees for me”. It goes on until it's done or you stop it. Claude looks at the picture of the game, plans, and presses real keys. One look takes a second or two, so it leaves quick reactions to small rules that run on your computer within a few hundredths of a second. This suits calm and turn-based games. In a fast shooter it won't keep up with you. While it plays, pictures of the game window go to Claude.
- **You're always first.** Say “stop”, press any key, or go to another window, and it lets go of everything.
- **Games with anti-cheat are different.** In online games that are protected or played against others, such as Counter-Strike 2, Valorant or Fortnite, Marvis never plays by itself and looks at nothing. Spoken keys are off there too. You can allow them under Settings, Voice: one ordinary key press for each thing you say. Nothing is hidden from the game, so your account could be banned for it. That risk is yours.
- **How it knows them.** By a list of names and by the anti-cheat files in the game's folder. That can't find every game, so check the rules of a game you play online.

## Pop-ups and notes

- **Live pop-ups.** Renders, downloads, how busy the computer is, timers, files and logs show at once, without AI. For anything else Claude works out where to read it. Up to six at a time.
- **They only read.** When Claude writes a small script for a pop-up, it may not change anything, and Marvis asks before it runs, unless you have turned those questions off.
- **Sticky notes.** Write in them, tick things off, pick a color, keep one in front or let other windows cover it. Say “show my notes” for all of them. A deleted note can be put back for 30 days.
- **Your to-do list.** “I finished the deck”, “tick off the first one”, “remove the invoice from my list”, “undo that”. A task with a time reminds you.
- **Other lists.** “Make a shopping list: milk, eggs and bread”, “add butter to my shopping list”.
- **Drag them anywhere.** Take a pop-up by any part of it, and a note stays where you put it. Drag a task up or down to change the order.
- **Pictures to choose from and messages on their way** come in the same kind of window.
- **Where they are.** In `%APPDATA%\Marvis\brain\notes.json` on your computer, not encrypted. When a request is about your notes or tasks, the ones that fit go to the AI you chose. Marvis takes no passwords by voice, and what looks like one in a note you typed isn't sent. “Forget everything you know about me” leaves your notes alone; for those, say “delete all my notes”.

## What it remembers

Its memory is two more files on your computer, in `%APPDATA%\Marvis\brain`: `facts.json` with up to 500 things about you, and `diary.jsonl` with your last 20,000 requests, the app each was in, and the answer.

- **Projects:** a third file, `projects.json`, keeps for each project where its files are, its colors and fonts, what was decided, the feedback, and what was done lately. Say “remember for the shop project that the client wants no shadows”, “what do you know about the shop project?”, or “go through your diary and set up my projects”. Settings, Memory, Projects shows all of it.
- **Versions, prices and hours:** `versions` holds the pictures, 400 or 250 MB at most, `prices.json` your prices and whose name stands on a quote, `hours.json` the work timer.
- **What goes out:** the parts that fit a request go to the AI you chose, together with that request. The files themselves aren't sent anywhere.
- **What it keeps:** only what you said yourself. Text on a web page or in a document can't put anything into its memory. Passwords, codes, keys, and card and account numbers are left out.
- **What you can do:** say “what do you know about me?”, “forget that” or “forget everything you know about me”. Or open Settings, then Memory, to read, change, add and delete things, or to turn it off.

The files aren't encrypted. Anyone who can use your Windows account can read them.

## Safety copies

- **When:** before a script of Marvis's changes, moves or deletes files, and before Claude Code works in a folder. Each file is kept once for each request, the way it was before it. For Photoshop, Illustrator, InDesign and After Effects that is the document that is open, as it was last saved.
- **Where:** in `%APPDATA%\Marvis\copies`, or beside the local models if you moved those. For two weeks, 6 GB at most, the oldest go first. Files over 1.5 GB aren't kept, and nothing is when the disk is nearly full.
- **Back again:** “bring back the earlier version of the banner” puts it beside the one there is now. Say “replace it” to swap them. The newer one is kept then, too.
- **What it can't:** bring back what was never saved, or what you changed yourself. Settings, Memory, Safety copies shows how much there is, and turns it off.

## Hearing

- **Hear me better:** Settings, Voice, gets a stronger speech model once, about 680 MB, for PCs with Windows on an Intel or AMD processor. In my test with people who speak English with an accent it got 15 % of the words wrong, and the small model that comes with Marvis 31 %. It answers in about 0.2 seconds and takes about 250 MB more memory.
- **Names:** it writes the names Marvis knows the way you write them, so “Jon” becomes John if that is who you know.
- **Other languages:** once you have that one, the same page gets a second model, [Qwen3-ASR 0.6B](https://huggingface.co/Qwen/Qwen3-ASR-0.6B), about 990 MB. English stays as fast. What the first model isn't sure of is heard again by the second one, which takes about a second longer. In my test with the Indonesian voice of Windows the first model got 89 % of the words wrong and the second 5 %. It needs about 1.4 GB of memory, but only runs while you speak another language and for ten minutes after.
- **If it can't:** for other languages, and whenever the strong model doesn't start, the small one listens. Nothing you say is saved or sent, with either of them.

## Other languages

- **The voice:** [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) by Supertone, about 145 MB. It runs on your computer, needs about 350 MB of memory while it speaks and gives it back after ten minutes. Its first word comes after about half a second.
- **How well:** I let a speech model write down one sentence in each of 18 languages. In 13 of them, 3 % of the letters or fewer were different, Indonesian, Japanese, Spanish, French, German, Italian and Arabic among them. Hindi, Czech and Swedish were weaker, with 11 to 21 %. That says how clearly it speaks, not how natural it sounds to somebody from there.
- **Not in it:** Chinese, Thai, Malay and many others. For those, Windows speaks, if it has a voice for them.
- **Its licence:** the model may be used and passed on, also in business, but not for harm, such as pretending to be somebody else. It comes with its own [terms](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE) (OpenRAIL-M).

## Study mode

Say “I want to study Japanese now”, “quiz me on N3 kanji”, “teach me hangul” or “aku mau belajar bahasa Korea”. A small window opens within a second and starts to teach, or finds your level with a dozen questions first.

- **You write by hand.** Kana, kanji, Chinese characters and Hangul are shown stroke by stroke, and you write over them. Then you write them from memory with the mouse, a pen or a finger. Marvis looks at every stroke, its order and its direction, and says what is off: “The third stroke is missing”, “That looks like 土”. A whole word gets a square for each character.
- **Japanese from N5 to N1:** hiragana, katakana, 2,400 kanji with their readings and parts, 8,000 words and 651 grammar lessons. **Korean from TOPIK 1 to 6:** Hangul, 9,900 words and 267 lessons. **Chinese from HSK 1 to 9:** 2,900 characters, 10,900 words and 147 lessons.
- **80 more languages** with up to 7,800 words each and their alphabets, from Spanish and Arabic to Georgian and Swahili. 17 of them come with grammar lessons. For the others, and for languages that aren't there, Claude writes lessons in the background and Marvis keeps them.
- **It follows you.** What you know well comes back after weeks, what you missed after a few questions. The better it goes, the more new things come, and the harder they're asked: first picking the meaning, later listening, typing, writing and putting sentences in order. Say “too easy” or “too hard” to change the level.
- **It looks up how the language is best learned.** Once for each language, on the web, with its sources under “How you learn”. Without a connection or Claude, it uses a plan of its own.
- **It reads everything aloud**, with the voice for other languages.
- **Marvis teaches it himself:** he floats beside the window, points at the word he explains, and says and shows in a bubble what was right, what was mixed up and how to remember it. He cheers, comforts, scratches his head, nods off if you leave, and looks where you point. Carry him and the window comes along. Click him or talk while he speaks, and he finishes his sentence; the loudspeaker button makes him quiet. He's only there while you study.
- **The words sound right:** if Windows has a voice of somebody who grew up with the language, that one says them, and Marvis's own voice only says the English around it. In Japanese every word has its exact melody, so 箸 and 橋 sound as different as they are. Windows gets more voices under Settings, Time & language, Speech.
- **Your voice works too:** “next”, “I don't know”, “say it again”, “slower”, “number two”, or the answer itself. “Stop studying” closes it. “Add these words to my Japanese lessons” puts in words of yours.

All of it is built in, 5 MB in all, and works without a connection. What you learned is in `brain\study`. The sources of the words and strokes, with their licences, are in [SOURCES.md](app/study/data/SOURCES.md).

## What it learns

Marvis gets quicker at what you do often, from what it has done itself. This is a small memory of its own, not a trained model, and it stays on your computer in `%APPDATA%\Marvis\brain`.

- **In your apps:** the first time, Claude works out a request. Marvis keeps the steps that worked, by the names of the buttons. When you ask for the same again, also with another name or number in it (“save the customer Maya”, “save the customer Oskar”), it does it by itself. In my tests the first time took about five seconds and the next ones about 0.15.
- **When it hands over:** if a button isn't there, or something else comes up, it stops and Claude goes on from that point. Whatever deletes, sends, buys or could cost something always goes through Claude. If it did the wrong thing, say “no, not that” right after it, and it forgets that way.
- **In games:** it keeps keys, notes, moves with a name, and the steps of a round it has won. When a game starts from the same picture, it can play that round again without Claude. Games that are different each time still need Claude, but it starts with the notes.
- **How small:** the memory for your apps holds up to 400 requests and takes about 25 KB, and each game takes about as much at most. No videos and no screenshots are kept.
- **What it leaves out:** chats, mail, banks, password apps and private windows.
- **How to delete it:** Settings, then Memory.

## Skills you give it

Marvis can learn from skills other people have written: a folder with a `SKILL.md` that explains how something is done, as Claude Code and other assistants use them.

- **From GitHub:** say “search GitHub for a skill about logo design”, then “add the first one”. Or give it any link: a repository, a folder, a file or a gist. If there's no skill in it, Marvis takes the repository's own guide. When there are many, say which: “only the ones about lighting”.
- **From your own files:** say “add a skill from a file”, or open Settings, then Skills. A `.md`, a `.zip`, a `.skill` or a whole folder will do.
- **Where they are:** in `%APPDATA%\Marvis\brain\skills`, one folder each. A folder you put there yourself counts too. “Forget everything” leaves them alone.
- **When it uses them:** Marvis notices which one fits what you ask for and reads it first. “What skills do you have?”, “turn off the logo skill”, “remove it”, “undo” and “update your skills” work without AI.
- **What goes out:** only the words you search for and the names of the repositories, without an account. GitHub allows about ten searches a minute that way, and only public repositories.
- **How careful it is:** a skill is somebody else's text, so it can't change settings or your memory, and programs in it are left out. If one tells Marvis to hide something from you or to get at passwords, Marvis shows you the line and asks. The first time a script that came with a skill would run, it asks too, even if you've turned questions off.

## What it knows about creative work

It has twenty-four short guides, 50 KB in all: editing, Premiere Pro, DaVinci Resolve, colour, sound, short videos, film, dramaturgy, screenwriting, motion graphics, After Effects, graphic design, logos, UI and UX, Photoshop, Illustrator, InDesign, 3D and Blender, scripts, Canva, checking before print, export packs, reference boards, and replies in chats. You don't open or name them. The one or two that fit your request and the app in front go to Claude together with it, and only then. They are plain text in `app/skills`, so you can change them.

They were written for Marvis after reading these open collections. Nothing is copied from them: [screenwriting-skills](https://github.com/jtydhr88/screenwriting-skills), [story-skills](https://github.com/danjdewhurst/story-skills), [animation-principles](https://github.com/dylantarre/animation-principles), [skills by Emil Kowalski](https://github.com/emilkowalski/skills), [gsap-skills](https://github.com/greensock/gsap-skills), [awesome-agent-skills](https://github.com/fralapo/awesome-agent-skills), [screen-creative-skills](https://github.com/VanGong1999/screen-creative-skills), [ECC](https://github.com/affaan-m/ECC) and [ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (all MIT), [adobe-agent-skills](https://github.com/aedev-tools/adobe-agent-skills) and [impeccable](https://github.com/pbakaus/impeccable) (Apache 2.0).

## Install

You need Windows 11, [Node.js](https://nodejs.org) 22 or later and [Claude Code](https://claude.com/claude-code), signed in, if you want to use Claude. Windows 10 is untested.

Marvis also needs the program files of Opensky 0.9.12, the open-source app its code comes from. They aren't in this repository.

1. Install [Opensky 0.9.12](https://github.com/saadkamal/opensky/releases/tag/v0.9.12) and quit it.
2. Run `node install.mjs` in this folder. It backs up the original, then turns it into Marvis. The first time it also downloads the voices, about 264 MB from GitHub and Hugging Face, and checks them against known SHA-256 sums. Without a connection it goes on with a voice of Windows.
3. Open Marvis from the Start menu.

Marvis is then in `%LOCALAPPDATA%\Programs\Marvis`, with its settings and models in `%APPDATA%\Marvis`. Remove it like any other app, in Windows' list of installed apps.

`node install.mjs --undo` puts the original back exactly as it was. `node install.mjs --to build` makes a copy to try and leaves the installed one alone.

## Marvis on a Mac

For Macs with an Apple chip (M1 or newer) and macOS 14 or later. It's still being worked on, and tested only on GitHub's Macs. There is no ready download yet, so you build it yourself.

1. On a Mac with Xcode's command line tools and Node, run `node helper/mac/build.mjs out` in a copy of this repository, and drag Marvis from `out` onto Applications.
2. Open it. macOS says that it can't check who made it, as Marvis has no paid certificate from Apple. Press Done, open System Settings, Privacy & Security, scroll down and press **Open Anyway**. That's needed once for each new version.
3. Allow what it asks for: Accessibility, to work in your apps, Screen Recording, to look at how something looks, and the microphone. After an update macOS may want them again.
4. For Claude, install [Claude Code](https://claude.com/claude-code) and sign in.

What's different there:

- **Keys** are the Mac's own: Cmd instead of Ctrl. Control+Space opens Marvis.
- **Apps** are worked through macOS Accessibility, with the menus at the top of the screen included, and through AppleScript where an app has it. The Adobe apps go through their own scripting as on Windows, which I couldn't try on a Mac yet.
- **Not there yet:** the glass look, playing games, and the local models for small talk and local mode.
- **Updates:** it tells you about a new version, and you put it in yourself.

## Good to know

- While it answers and for about nine seconds after, anything said near the microphone can count as a request.
- With loud speakers and no headphones, a short “stop” said quietly can get lost under its own voice. Say it a bit louder, or close the bar.
- With a request, the text of your open windows goes to the AI you chose, and a picture when an app can't be read.
- It asks before it sends, buys, deletes or runs something. A switch in the menu beside the clock turns those questions off. A misheard request then runs too.
- It never reads or types passwords.
- Its program files aren't signed, so Windows may ask before it opens them.
- It looks for new versions only in this repository and never installs one by itself.

## What's where

| | |
|---|---|
| `app/wake.js` | hears “Marvis” |
| `app/speech.js` | when a request is over |
| `app/over.js` | hearing you while it speaks |
| `app/games.js`, `helper/play.cs` | game mode and playing |
| `app/practice.js` | what it learns in games |
| `app/habits.js` | what it learns in your apps |
| `app/skills.js`, `app/skills` | what it knows about creative work |
| `helper/shield.cs` | games with anti-cheat |
| `app/ignore.js` | when what you say isn't for Marvis |
| `app/weather.js` | the weather |
| `app/chat.js` | what is small talk, and how it's answered |
| `app/chat-model.js`, `helper/keep.cs` | the model on this computer |
| `app/local-mode.js` | what stays on this computer, and the small jobs the local model does there |
| `app/own.js` | changing its own settings |
| `app/mic.js` | the list of microphones, and how loud one is |
| `app/brain.js` | what it remembers |
| `app/boards.js`, `app/gauges.js`, `helper/programs.cs` | live pop-ups, and where they read |
| `app/notes.js` | notes and tasks |
| `app/pop-windows.js`, `app/pop.js`, `app/board.html`, `app/note.html` | the windows of both |
| `app/plans.js`, `app/when.js` | reminders, timers, routines and watching |
| `app/voice.js`, `helper/voice.json` | Marvis's own voice |
| `app/manner.js` | how it talks |
| `app/quick.js` | simple requests, without AI |
| `app/library.js`, `app/github.js`, `app/unzip.js` | skills from GitHub and from your files |
| `app/talk.js`, `app/hotkey.js` | push to talk, and the shortcuts |
| `app/ears.js`, `app/ears-host.js` | the stronger speech models, and names |
| `app/native-voices.js`, `helper/native.cs`, `app/study/aloud.js` | Windows' own voices for the words of a lesson, and the melody of Japanese |
| `app/world.js`, `app/world-host.js` | the voice for other languages, and which language something is |
| `app/study` | study mode: what to teach and ask (`session.js`), writing by hand (`strokes.js`, `glyphs.js`, `ink.js`), when to ask again (`memory.js`), lessons and words |
| `app/study/marvis`, `app/study/guide.js` | the teacher: his poses (`poses.js`), one body that flows from any pose into any other (`rig.js`), how he is drawn (`draw.js`), what he does (`acts.js`), his life beside the window (`marvis.js`), and what he says |
| `helper/study`, `test/study.mjs`, `test/marvis.mjs` | making the learning data, and learners who test it |
| `app/jobs.js` | what runs beside the conversation, and Claude Code jobs |
| `app/sort.js` | what is a job, a quick thing, a question or talk |
| `app/copies.js` | files as they were |
| `app/projects.js` | what it knows of each project |
| `app/fast.js` | small talk with Claude Sonnet |
| `app/choices.js`, `app/choice.html` | messages before they go, and pictures to choose from |
| `app/versions.js` | every version with its picture |
| `app/undo.js` | putting its own work back |
| `app/clips.js` | what you copied |
| `app/prices.js`, `app/hours.js` | prices, quotes and hours |
| `helper/around.cs` | full-screen films, browser tabs and the clipboard |
| `app/claude.js` | the connection to Claude Code |
| `app/direct.js`, `app/hands.js`, `helper/hands.cs` | working in other apps |
| `app/arrivals.js` | pop-ups and new windows |
| `app/apps.js` | finding installed apps |
| `app/motion.js` | how the bar moves |
| `app/tokens.css`, `app/ui.css` | how it looks, light and dark |
| `app/pane.js`, `app/glass.js`, `helper/glass` | the glass behind its windows |
| `app/on-mac.js`, `helper/mac`, `test/mac` | everything that is only for the Mac, and its tests |
| `install.mjs`, `helper/asar.mjs`, `helper/program.cs`, `helper/windows.ps1`, `helper/remove.ps1` | installing and removing |

## Licence

MIT, see [LICENSE](LICENSE). The words and strokes for studying keep their own open licences, see [SOURCES.md](app/study/data/SOURCES.md). It names the people whose code Marvis is made from. Marvis isn't made or endorsed by them, or by Anthropic.

Weather data by [Open-Meteo.com](https://open-meteo.com), CC BY 4.0, free for use that isn't commercial.

The models for small talk and local mode are [Bonsai 2.5 27B](https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF) by PrismML and [Gemma 4 E4B](https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf) by Google, both Apache 2.0. They run in [PrismML's build of llama.cpp](https://github.com/PrismML-Eng/llama.cpp) (MIT). None of them are in this repository. Marvis gets them when you ask it to.

The stronger speech model is [Parakeet Ultra](https://huggingface.co/moondream/parakeet-ultra) by Moondream, made from NVIDIA's Parakeet TDT 0.6B v3 (CC BY 4.0). It runs with [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache 2.0). Marvis gets both when you ask it to, and neither is in this repository.

The voices come from [Pocket TTS](https://github.com/kyutai-labs/pocket-tts) by Kyutai (program MIT, model CC BY 4.0). They aren't in this repository. [helper/voice.txt](helper/voice.txt) names whose recordings they are based on, with their licences.
