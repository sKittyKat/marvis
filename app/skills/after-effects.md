name: After Effects
apps: afterfx
tool: yes
words: after effects, comp, composition, precomp, expression, expressions, wiggle, shape layer, null, adjustment layer, mograph, mogrt, track matte, render queue
---
Work through script (app aftereffects). It’s old JavaScript: var, no arrow functions, no template strings, no let or const, no JSON in old versions. Layers and items count from 1, selections from 0.
Wrap every change: app.beginUndoGroup("Marvis"); try { … } finally { app.endUndoGroup(); } Return a short text with what changed as the last value.
Start: var c = app.project.activeItem; if (!(c instanceof CompItem)) return a sentence saying so. Use c.selectedLayers when they say “this”.
Names of properties change with the language, so use match names: "ADBE Transform Group" with "ADBE Anchor Point", "ADBE Position", "ADBE Scale", "ADBE Rotate Z", "ADBE Opacity"; text is layer.property("ADBE Text Properties").property("ADBE Text Document"); effects are layer.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2"). Others: "ADBE Fill", "ADBE Drop Shadow", "ADBE Glo2", "ADBE Slider Control", "ADBE Color Control".
Keys: p.setValueAtTime(t, v). Then ease every one: var e = new KeyframeEase(0, 80); p.setTemporalEaseAtKey(k, [e], [e]). Scale takes one ease for each dimension (three in new versions), position one, opacity one. A property with separated dimensions needs X and Y by themselves.
Text: var d = p.value; d.text = "…"; d.fontSize = 90; d.applyFill = true; d.fillColor = [1, 1, 1]; p.setValue(d). Fonts by PostScript name.
Shapes: c.layers.addShape(), then contents ("ADBE Root Vectors Group") → addProperty("ADBE Vector Group") → its "ADBE Vectors Group" → "ADBE Vector Shape - Rect", then "ADBE Vector Graphic - Fill". Get each property again after adding, old references break.
Anchor point in the middle without a jump: sourceRectAtTime(t, false), move the anchor and add the same difference × scale to the position.
Expressions, as text in p.expression: wiggle(2, 20) · loopOut("cycle") or ("pingpong") · linear(time, a, b, v1, v2), ease(…) · thisComp.layer("Control").effect("Slider Control")("Slider") · lag behind another layer: thisComp.layer(index - 1).transform.position.valueAtTime(time - 0.1).
Settling overshoot on two keys: n = 0; if (numKeys > 0) { n = nearestKey(time).index; if (key(n).time > time) n--; } if (n > 0) { t = time - key(n).time; v = velocityAtTime(key(n).time - 0.001); value + v * Math.sin(3 * t * 2 * Math.PI) / Math.exp(5 * t) / (3 * 2 * Math.PI) } else value. Afterwards read p.expressionError.
Build tidy: names for layers and comps, a null or slider for what they may want to change, precomps for repeated parts, motion blur on for layers that move.
Keys: p s r t a show properties, u all animated ones, ctrl+alt+k comp settings, ctrl+shift+c precompose, f9 easy ease, ctrl+m render queue, b and n work area, ctrl+shift+d split.
Export: H.264 through Media Encoder (ctrl+alt+m), or the render queue with a lossless or ProRes template, with alpha if it goes over video. Never overwrite a file or start a long render they didn’t ask for.
