name: Photoshop
apps: photoshop
tool: yes
words: photoshop, retouch, retouching, mask, layer mask, cut out, cutout, remove background, composite, compositing, photo, photos, smart object, healing, dodge, burn, resize, artboard
---
Work through script (app photoshop, ExtendScript: var only). app.activeDocument, .activeLayer, .layers, .artLayers.add(), .suspendHistory("Marvis", "main()") makes one undo step of it. What has no command of its own goes through executeAction with a descriptor. Units: set app.preferences.rulerUnits = Units.PIXELS and put the old value back.
Never destroy: duplicate the layer or use a smart object, masks instead of erasing, adjustment layers instead of changing pixels. Name what you add and put it in a group.
Order for a photo: crop and straighten, exposure and white balance, local light, retouch, colour, sharpen last at the final size.
Cut out: Select Subject, refine the edge (hair with the refine brush, shift the edge about -10 %, decontaminate colours), then a layer mask. Look at it on dark and on light.
Skin: healing for spots that go away in two weeks, leave what belongs to the person. Texture stays. Light and shade with dodge and burn on a 50 % grey layer in soft light at low flow. No blur over skin.
Composites are believed when these fit: light direction, height of the horizon, softness of shadows, black point, colour of the light, sharpness and grain. Match black and white with curves for each channel first. A contact shadow (small, dark, sharp) and a wide soft one below.
Text: LayerKind.TEXT, textItem.contents, .font by PostScript name, .size, .color, .position.
Save: a PSD for them, exports as a copy (saveAs with asCopy true, or exportDocument with SaveForWeb). JPEG quality 10 or 80 %, sRGB for screens. Never over the original.
Keys: v move, b brush, m l w selections, j heal, s stamp, e eraser, g fill, t type, c crop, x swap colours, d black and white, [ and ] brush size, ctrl+j duplicate, ctrl+t transform, ctrl+shift+alt+e merged copy, alt+click between layers clips, ctrl+shift+i invert selection.
