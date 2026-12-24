name: InDesign and long documents
apps: indesign, affinity publisher 2
tool: yes
words: indesign, book, booklet, master page, parent page, paragraph style, paragraph styles, report, catalogue, catalog, brochure, table of contents, typesetting, pdf export
---
Work through script (app indesign, ExtendScript: var only): app.activeDocument, .pages, .textFrames, .paragraphStyles, .stories. app.doScript(main, ScriptLanguage.JAVASCRIPT, [], UndoModes.ENTIRE_SCRIPT, "Marvis") makes one undo step. geometricBounds is [top, left, bottom, right]. Set the measurement units in app.scriptPreferences and put them back.
Styles for everything: based on one body style, headings from it, characters for bold and italic, objects for frames. Never format by hand twice.
Setup: parent pages with folios, a baseline grid equal to the body’s leading, columns, 3 mm bleed. Spreads: inner margin smaller than outer, bottom the largest.
Text: 9 to 11 pt, leading 120 to 145 %, 55 to 75 characters. Justified only with good hyphenation, else left. No single line at the top or bottom of a column (keep options), no rivers, no headline at the end of a page. Find and replace with GREP for double spaces, quotes and dashes.
Pictures: linked, 300 dpi effective, fitted to frames, anchored if they move with the text.
Long books: a Book file, sections, contents made from styles, cross-references instead of typed page numbers.
Before giving it away: Preflight without errors, no missing fonts or links, overset text none. Print: PDF/X-4 with bleed and the printer’s profile. Screen: interactive PDF, with tags and links. Package it for passing on.
