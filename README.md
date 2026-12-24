# Marvis

A voice assistant that works your Windows PC beside you. Say “Marvis”, then what you want.

## What it does

- **Opens when it hears its name.** “Marvis” on its own opens the bar, and “Marvis, open Spotify” does it in one breath. Only your computer listens for the word. Nothing is saved or sent.
- **Answers out loud in a natural voice.** Pick one of six in Settings, under Voice, “How Marvis sounds”. The voices are made on your computer, so nothing it says is sent anywhere. They speak English. For other languages it uses a voice of Windows. Turning Voice off turns this off too.
- **Has a character.** Calm, warm and a little dry. It says “On it” when something takes longer. Add your own wishes in Settings, under Instructions.
- **Listens on after an answer.** Follow up within about nine seconds without saying its name. Then it waits for “Marvis” again.
- **Lets you talk over it.** Start to speak while it answers and it goes quiet, listens, and hears you from your first word. “Mm-hmm” or “okay” doesn't stop it. When it isn't listening for a follow-up, only “Marvis” or “stop” does. It tells your voice from its own on your computer.
- **Remembers.** Tell it “remember that my sister is Maya”, or “when I say the usual, I mean open Spotify”. It also picks up lasting things you mention, and keeps a diary of what you asked and what came of it, so “do that again” or “the file from yesterday” makes sense. See [What it remembers](#what-it-remembers).
- **Lets you think.** A request is over after a second of quiet, or a second and a half when the sentence sounds unfinished. Simple requests need 0.6 seconds. Say “stop” to take one back.
- **Works in the apps themselves.** It reads each window's real text, buttons and fields and presses them directly, also behind other windows, so your mouse stays yours. Illustrator, Photoshop, InDesign and After Effects go through their own scripting; Office, files and Windows through PowerShell. An app that shows nothing gets a picture and an ordinary click.
- **Sorts out pop-ups and new windows by itself.** It notices them, works out if they belong to the request and carries on. It waits while an app still loads. Pop-ups about unsaved work, deleting, sign-in, payment or a licence are left for you.
- **Runs simple requests at once, without AI.** Opening, closing and arranging windows, volume and music, tabs, scrolling, searching, and pressing a button by its name.
- **Uses Claude for the rest**, through [Claude Code](https://claude.com/claude-code) as it is installed and signed in on your computer. Marvis starts the program unmodified and never sees the login. It leaves out API keys set in the environment, so nothing is billed to one by accident. Other AIs can be chosen in Settings.
- **Stays out of the way.** After 12 quiet seconds only the icon beside the clock is left. Drag the bar anywhere.

## What it remembers

Its memory is two files on your computer, in `%APPDATA%\Marvis\brain`: `facts.json` with up to 500 things about you, and `diary.jsonl` with your last 20,000 requests, the app each was in, and the answer.

- **What goes out:** the parts that fit a request go to the AI you chose, together with that request. The files themselves aren't sent anywhere.
- **What it keeps:** only what you said yourself. Text on a web page or in a document can't put anything into its memory. Passwords, codes, keys, and card and account numbers are left out.
- **What you can do:** say “what do you know about me?”, “forget that” or “forget everything you know about me”. Or open Settings, then Memory, to read, change, add and delete things, or to turn it off.

The files aren't encrypted. Anyone who can use your Windows account can read them.

## Install

You need Windows 11, [Node.js](https://nodejs.org) 22 or later and [Claude Code](https://claude.com/claude-code), signed in, if you want to use Claude. Windows 10 is untested.

Marvis also needs the program files of Opensky 0.9.12, the open-source app its code comes from. They aren't in this repository.

1. Install [Opensky 0.9.12](https://github.com/saadkamal/opensky/releases/tag/v0.9.12) and quit it.
2. Run `node install.mjs` in this folder. It backs up the original, then turns it into Marvis. The first time it also downloads the voices, about 264 MB from GitHub and Hugging Face, and checks them against known SHA-256 sums. Without a connection it goes on with a voice of Windows.
3. Open Marvis from the Start menu.

Marvis is then in `%LOCALAPPDATA%\Programs\Marvis`, with its settings and models in `%APPDATA%\Marvis`. Remove it like any other app, in Windows' list of installed apps.

`node install.mjs --undo` puts the original back exactly as it was. `node install.mjs --to build` makes a copy to try and leaves the installed one alone.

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
| `app/brain.js` | what it remembers |
| `app/voice.js`, `helper/voice.json` | Marvis's own voice |
| `app/manner.js` | how it talks |
| `app/quick.js` | simple requests, without AI |
| `app/claude.js` | the connection to Claude Code |
| `app/direct.js`, `app/hands.js`, `helper/hands.cs` | working in other apps |
| `app/arrivals.js` | pop-ups and new windows |
| `app/apps.js` | finding installed apps |
| `app/motion.js` | how the bar moves |
| `install.mjs`, `helper/program.cs`, `helper/windows.ps1`, `helper/remove.ps1` | installing and removing |

## Licence

MIT, see [LICENSE](LICENSE). It names the people whose code Marvis is made from. Marvis isn't made or endorsed by them, or by Anthropic.

The voices come from [Pocket TTS](https://github.com/kyutai-labs/pocket-tts) by Kyutai (program MIT, model CC BY 4.0). They aren't in this repository. [helper/voice.txt](helper/voice.txt) names whose recordings they are based on, with their licences.
