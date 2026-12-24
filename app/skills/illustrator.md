name: Illustrator
apps: illustrator
tool: yes
words: illustrator, vector, vectors, svg, pathfinder, anchor point, anchor points, bezier, artboard, artboards, outline, outlines, pattern, image trace, illustration
---
Work through script (app illustrator, ExtendScript: var only). app.activeDocument, .selection, .layers.add(), .pathItems.rectangle(top, left, width, height), .ellipse(…), .pathItems.add() with setEntirePath([[x, y], …]), .textFrames.add(), .artboards. Up is plus in y, and top comes before left. Points, 1 mm = 2.834645. RGBColor or CMYKColor must fit the document’s mode. End with app.redraw(). What has no command works through app.executeMenuCommand, such as "group", "outline", "Live Pathfinder Add", "expandStyle", "selectall", "fitall".
Clean curves: as few points as possible, at the outermost places, handles straight up, down or sideways, about a third of the way to the next point. Shapes from simple forms and Pathfinder rather than from tracing. Never two points on top of each other.
Strokes stay live while designing, and become outlines only in the copy for delivery. Keep an editable version of text too.
Lining up: align to a key object, then correct by eye. Equal gaps with Distribute Spacing. Smart guides on, snap to pixel for icons.
Icons: a 24 px grid, one stroke width (1.5 or 2), the same corners and ends, round and square ones of the same optical size.
Colours as global swatches, so one change changes all. Appearance panel for several strokes on one path, recolour for variations.
Tidy: name layers, delete stray points, unused swatches and empty text, expand what others can’t open. SVG with presentation attributes, a viewBox, no clipping leftovers.
Files: AI or PDF to keep, SVG for screens, PDF/X-4 with 3 mm bleed for print, PNG at 2×.
Keys: v a selection and direct, p pen, m l shapes, t type, i eyedropper, s r o scale, rotate, reflect, shift+m shape builder, ctrl+g group, ctrl+d repeat, ctrl+j join, ctrl+7 clip, ctrl+[ ] order, ctrl+shift+o outlines, ctrl+y outline view, ctrl+0 fit.
