name: Scripts and automation
apps: code, cursor, windsurf, devenv, notepad++
words: script, scripts, with a script, rename, rename all, all files, automate, automation, code, coding, program, powershell, python, javascript, extendscript, macro, batch, rename files, ffmpeg, convert files, tool, plugin, function, bug, debug
---
Do it by hand if it’s once and short, with a script if it repeats or touches more than about ten things.
Always: look first and count what it would change, try it on one or on a copy, then all. Say how many were changed and which were not. Never delete or overwrite in the first version: write to a new folder. A second run must do no harm.
PowerShell 5.1: -LiteralPath for names with brackets, quotes around paths, Join-Path, -WhatIf for a trial, try with -ErrorAction Stop. Rename without endless loops: collect the list first, then change. Set-Content writes no UTF-8 by itself: -Encoding utf8.
ffmpeg, if it’s installed: cut without loss -ss START -to END -i in.mp4 -c copy out.mp4 (cuts on key frames; without -c copy exactly). Small and good: -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart. For editing: -c:v prores_ks -profile:v 3. Loudness: -af loudnorm=I=-14:TP=-1.5:LRA=11. Vertical: -vf "crop=ih*9/16:ih,scale=1080:1920". Join: -f concat -safe 0 -i list.txt -c copy. Never over the source.
Photoshop, Illustrator, After Effects and InDesign: one undo step, check that a document is open, old JavaScript (var), give back a sentence with the result.
Code they work on: read it before changing it, keep its style, make the smallest change that solves it, run it or its tests, and say what you didn’t test. For a bug: make it happen again, find the first wrong value, fix the cause and not the message.
Passwords and keys never go into a script or a chat.
