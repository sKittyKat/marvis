# Marvis

A voice assistant that works your Windows PC beside you. Say “Marvis”, then what you want.

Marvis is built on [Opensky](https://github.com/saadkamal/opensky) 0.9.12 by Saad Kamal and contributors, an open-source app under the MIT licence. The first commit here is Opensky as it came. Everything after it is what makes it Marvis. It isn't made or endorsed by the people behind Opensky, or by Anthropic.

## What it does

- **Opens when it hears its name.** “Marvis” on its own opens the bar, and “Marvis, open Spotify” does it in one breath. Only your computer listens for the word. Nothing is saved or sent.
- **Works in the apps themselves.** It reads each window's real text, buttons and fields and presses them directly, also behind other windows, so your mouse stays yours. Illustrator, Photoshop, InDesign and After Effects go through their own scripting; Office, files and Windows through PowerShell. An app that shows nothing gets a picture and an ordinary click.
- **Sorts out pop-ups and new windows by itself.** It notices them, works out if they belong to the request and carries on. It waits while an app still loads. Pop-ups about unsaved work, deleting, sign-in, payment or a licence are left for you.
- **Runs simple requests at once, without AI.** Opening, closing and arranging windows, volume and music, tabs, scrolling, searching, and pressing a button by its name.
- **Uses Claude for the rest**, through [Claude Code](https://claude.com/claude-code) as it is installed and signed in on your computer. Marvis starts the program unmodified and never sees the login. It leaves out API keys set in the environment, so nothing is billed to one by accident. The other AIs that Opensky supports are still there in Settings.
- **Stays out of the way.** After 12 quiet seconds only the icon beside the clock is left. Drag the bar anywhere.

## Install

You need Windows 11, [Node.js](https://nodejs.org) 22 or later and [Opensky 0.9.12](https://github.com/saadkamal/opensky/releases/tag/v0.9.12). Marvis uses its program files and speech model, which aren't in this repository. Windows 10 is untested.

To use Claude, also install [Claude Code](https://claude.com/claude-code) and sign in to it.

1. Install Opensky 0.9.12 and quit it.
2. Run `node install.mjs` in this folder. It backs up the original, then turns it into Marvis.
3. Open Marvis from the Start menu.

`node install.mjs --undo` puts Opensky back exactly as it was. `node install.mjs --to build` makes a copy to try and leaves the installed one alone.

The program file gets a new name and icon, so it no longer has Opensky's signature. Settings stay in Opensky's folder, `%APPDATA%\Opensky`.

## Good to know

- With a request, the text of your open windows goes to the AI you chose, and a picture when an app can't be read.
- It asks before it sends, buys, deletes or runs something. A switch in the menu beside the clock turns those questions off. A misheard request then runs too.
- It never reads or types passwords.
- It looks for new versions only in this repository and never installs one by itself.

## What's where

| | |
|---|---|
| `app/wake.js` | hears “Marvis” |
| `app/quick.js` | simple requests, without AI |
| `app/claude.js` | the connection to Claude Code |
| `app/direct.js`, `app/hands.js`, `helper/hands.cs` | working in other apps |
| `app/arrivals.js` | pop-ups and new windows |
| `app/apps.js` | finding installed apps |
| `app/motion.js` | how the bar moves |
| `install.mjs`, `helper/program.cs`, `helper/windows.ps1` | the installer |

## Licence

MIT, see [LICENSE](LICENSE).
