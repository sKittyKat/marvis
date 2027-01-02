// What he does. An act is a few beats: at which moment which look, which small
// movement, what he takes in his hands, when he jumps. The body carries every
// one of them over into the next.
(function (root) {
  const { drawn, look } = typeof module === "object" ? require("./rig") : root.MarvisRig;
  // ---- Looks. The fourteen drawn ones, and more from the same parts.
  const looks = {
    ...drawn,
    // Turned to the lesson, one arm free to point. Where to is worked out while he does.
    point: look({ like: "tablet", left: [100, "front", 1, -6, -6], right: [18, "cheer", 1, -8, 6] }),
    pointGlad: look({ like: "tablet", eyes: "phones", left: [100, "front", 1, -6, -6], right: [18, "cheer", 1, -8, 6] }),
    scratch: look({ like: "think", left: [84, "front", 1, -18, 4], right: [-98, "cheer", 1, 20, -34] }),
    happy: look({ eyes: "phones" }),
    open: look({ left: [152, "front", 1], right: [26, "front", 1] }),
    openGlad: look({ eyes: "phones", left: [152, "front", 1], right: [26, "front", 1] }),
    worried: look({ eyes: "annoyed", tilt: 20, wide: 1.16, left: [58, "front", 1, 10, 2], right: [122, "front", 1, -10, 2] }),
    cheerOn: look({ eyes: "hug", left: [128, "front", 1, 0, -4], right: [-48, "cheer", 1, -2, -4] }),
    clap: look({ eyes: "hug", left: [24, "front", 1, 6, -2], right: [156, "front", 1, -6, -2] }),
    shrug: look({ like: "think", eyes: "think", left: [188, "front", 1, -2, -2], right: [-8, "front", 1, 4, -2] }),
    surprised: look({ wide: 1.2, left: [214, "front", 1, 0, -4], right: [-34, "front", 1, 0, -4] }),
    idea: look({ like: "tablet", wide: 1.12, left: [96, "front", 1, -6, -6], right: [-72, "cheer", 1, 0, -4] }),
    wink: look({ like: "tablet", eyes: "run", left: [130, "front", 1, -4, -4], right: [-26, "cheer", 1, -6, 2] }),
    drowsy: look({ eyes: "sleep", wide: 1.15, left: [98, "front", 1], right: [82, "front", 1] }),
    handsUp: look({ like: "party", eyes: "cheer" }),
    writes: look({ like: "tablet", left: [20, "front", 1, 4, -6], right: [62, "cheer", 1, -14, 2] }),
  };
  // Eyes that are closed or a line already don't blink.
  const shut = new Set(["hero", "cheer", "hug", "phones", "party", "sleep", "happy", "pointGlad", "openGlad", "cheerOn", "clap", "handsUp"]);
  // [when, look, { set: small movements, with: what is there, jump, push, pace, aim,
  // spot: where to, behind: behind the window }]
  // for: how long it takes before he may come to rest. loop: from which beat it
  // goes round. rest: what he comes to rest in.
  const acts = {
    rest: { beats: [[0, "front"]] },
    attend: { beats: [[0, "front", { set: { lean: 2.5, faceX: 3 } }]] },
    // ---- Coming and going
    // Over the edge of the window, a look round, and out into the open.
    enter: { beats: [[0, "peek", { spot: "under", behind: true, pace: 1.3 }], [0.1, "peek", { spot: "edge", behind: true }], [0.6, "peek", { spot: "edge", set: { gazeX: -8, faceX: -7, lean: -3 }, behind: true }], [0.95, "peek", { spot: "edge", set: { gazeX: 8, faceX: 7, lean: 3 }, with: ["peekMarks"], behind: true }], [1.28, "peek", { spot: "edge", set: { squash: 0.12 }, behind: true }], [1.4, "handsUp", { spot: "over", set: { squash: -0.08 }, pace: 1.3 }], [1.78, "openGlad", { spot: "home" }]], for: 2.25, must: true },
    // There is no room above the window, so he leans out from behind its side.
    enterSide: { beats: [[0, "peek", { spot: "beneath", behind: true, pace: 1.3 }], [0.1, "surprised", { spot: "corner", set: { lean: -15 }, behind: true }], [0.65, "surprised", { spot: "corner", set: { lean: -12, gazeX: -8, faceX: -6 }, with: ["tabletMarks"], behind: true }], [1.1, "happy", { spot: "corner", set: { lean: -17, squash: 0.06 }, behind: true }], [1.35, "openGlad", { spot: "home", set: { lean: -6 } }]], for: 2, must: true },
    leave: { beats: [[0, "hero", { set: { wave: 1 }, with: ["heroMarks"], pace: 1.3 }], [0.58, "handsUp", { spot: "over", set: { squash: -0.06 }, pace: 1.3 }], [0.9, "peek", { spot: "under", behind: true, pace: 1.3 }]], for: 1.6, stays: true },
    leaveSide: { beats: [[0, "hero", { set: { wave: 1 }, with: ["heroMarks"], pace: 1.3 }], [0.7, "happy", { spot: "beneath", set: { lean: 12 }, behind: true }]], for: 1.6, stays: true },
    across: { beats: [[0, "happy", { spot: "beneath", set: { lean: 10 }, behind: true }], [1.05, "surprised", { spot: "corner", set: { lean: -12 }, with: ["tabletMarks"], behind: true }], [1.55, "openGlad", { spot: "home" }]], for: 2.1, must: true },
    carried: { beats: [[0, "surprised", { set: { tremble: 0.5, lean: -4 }, with: ["tabletMarks"] }], [0.7, "happy", { set: { lean: -7 } }]], for: 1, stays: true },
    hello: { beats: [[0, "front", { set: { squash: 0.09 } }], [0.1, "hero", { set: { wave: 1, lean: -3 }, with: ["heroMarks"], jump: 34 }], [1.5, "openGlad", { set: { lean: 1 } }]], for: 1.9 },
    go: { beats: [[0, "front", { set: { squash: 0.1, lean: -6 } }], [0.14, "run", { set: { run: 1, lean: 5, x: 5 }, with: ["speed"] }], [1.2, "happy", { set: { lean: -3 } }]], for: 1.5 },
    // ---- Teaching
    talk: { beats: [[0, "open", { set: { lean: 1 } }]], for: 0.6 },
    tell: { beats: [[0, "openGlad", { set: { lean: 1 } }]], for: 0.6 },
    point: { beats: [[0, "point", { set: { squash: 0.04, lean: -3 } }], [0.1, "point", { set: { lean: 5, poke: 1, reachR: 1.1 }, aim: true }]], for: 1.3 },
    pointGlad: { beats: [[0, "pointGlad", { set: { lean: 5, poke: 1, reachR: 1.1 }, aim: true }]], for: 1.1 },
    fresh: { beats: [[0, "surprised", { set: { squash: 0.08 }, pace: 1.2 }], [0.12, "surprised", { set: { lean: -2 }, with: ["tabletMarks"], jump: 30 }], [0.62, "point", { set: { lean: 5, poke: 1, reachR: 1.1 }, aim: true }]], for: 1.9 },
    explain: { beats: [[0, "tablet", { set: { lean: 2, nod: 0.25 }, with: ["tablet", "hand", "tabletMarks"] }]], for: 1.6 },
    idea: { beats: [[0, "think", { set: { gazeY: -3 } }], [0.32, "idea", { set: { lean: -2, reachR: 1.06 }, with: ["tabletMarks"], jump: 20, pace: 1.25 }]], for: 1.8 },
    wonder: { beats: [[0, "think", { set: { lean: 2 }, with: ["question"] }], [1.3, "scratch", { set: { lean: 4, scratch: 1 }, with: ["question"] }], [2.7, "think", { set: { lean: 1 }, with: ["question"] }]], for: 2.4, loop: 0, every: 4.2 },
    hear: { beats: [[0, "phones", { set: { nod: 0.5, sway: 0.8 }, with: ["phonesBack", "phonesFront", "phonesMarks", "notes"] }]], for: 1.4, stays: true },
    watch: { beats: [[0, "writes", { set: { lean: 6, faceY: 4 } }]], for: 0.8 },
    shows: { beats: [[0, "point", { set: { lean: 6, poke: 0.6, reachR: 1.14 }, aim: true }]], for: 1.2 },
    // ---- It was right
    nods: { beats: [[0, "happy", { set: { nod: 1 } }]], for: 1 },
    cheer: { beats: [[0, "front", { set: { squash: 0.13 } }], [0.09, "cheer", { with: ["cheerMarks"], jump: 62, pace: 1.3, set: { lean: 2 } }], [0.95, "happy", { set: { nod: 0.5 } }]], for: 1.35 },
    clap: { beats: [[0, "clap", { set: { clap: 1, lean: -1 }, pace: 1.2 }], [1.1, "happy"]], for: 1.3 },
    hooray: { beats: [[0, "happy", { set: { squash: 0.1 } }], [0.09, "handsUp", { jump: 46, pace: 1.25, set: { wave: 0.6 }, with: ["cheerMarks"] }], [0.52, "handsUp", { jump: 34, set: { lean: -5, wave: 0.6 }, with: ["cheerMarks"] }], [0.98, "happy", { set: { lean: 1 } }]], for: 1.4 },
    wink: { beats: [[0, "wink", { set: { lean: 5, squash: 0.03 }, with: ["tabletMarks"], pace: 1.15 }], [1.1, "happy"]], for: 1.3 },
    spin: { beats: [[0, "happy", { set: { squash: 0.14 } }], [0.1, "side", { jump: 74, pace: 1.9 }], [0.22, "back", { pace: 2.1 }], [0.38, "hero", { pace: 1.9, with: ["heroMarks"] }], [0.62, "party", { set: { wave: 0.8 }, with: ["confetti"], pace: 1.1 }], [1.5, "happy", { with: ["confetti"] }]], for: 1.9 },
    party: { beats: [[0, "front", { set: { squash: 0.15 } }], [0.1, "party", { set: { wave: 1 }, with: ["confetti"], jump: 84, pace: 1.25 }], [0.75, "party", { jump: 52, set: { wave: 1, lean: 5 }, with: ["confetti"] }], [1.28, "party", { jump: 52, set: { wave: 1, lean: -5 }, with: ["confetti"] }], [1.85, "happy", { with: ["confetti"] }]], for: 2.4 },
    hug: { beats: [[0, "surprised", { set: { squash: 0.06 } }], [0.16, "hug", { set: { sway: 1.1, lean: -2 }, with: ["star", "hugMarks"], jump: 26 }]], for: 2.6, stays: true },
    // ---- It wasn't
    almost: { beats: [[0, "surprised", { set: { lean: -3 }, pace: 1.1 }], [0.55, "cheerOn", { set: { pump: 0.8 } }]], for: 1.9 },
    aw: { beats: [[0, "worried", { set: { lean: -3, squash: 0.05, shake: 0.5, faceY: 3 } }], [1, "openGlad", { set: { lean: 3 } }]], for: 1.5 },
    solace: { beats: [[0, "worried", { set: { squash: 0.05, faceY: 3, lean: -2 } }], [0.8, "point", { set: { lean: 5, poke: 0.8, reachR: 1.1 }, aim: true }]], for: 1.9 },
    cheerOn: { beats: [[0, "cheerOn", { set: { pump: 1, squash: 0.03 }, jump: 18 }]], for: 1.5 },
    shrug: { beats: [[0, "shrug", { set: { lean: 3, squash: -0.03 } }], [1, "openGlad", { set: { lean: 2 } }]], for: 1.5 },
    // ---- Moods
    surprised: { beats: [[0, "surprised", { set: { squash: -0.06 }, with: ["tabletMarks"], jump: 34, pace: 1.3 }], [0.7, "front"]], for: 1 },
    annoyed: { beats: [[0, "annoyed", { set: { lean: -3, tap: 1 }, with: ["swirl"] }], [1.6, "wink", { set: { lean: 4 } }]], for: 2.3 },
    drowsy: { beats: [[0, "drowsy", { set: { breath: 1.7, lean: -3, faceY: 5, squash: 0.04 } }], [1.8, "drowsy", { set: { breath: 1.8, lean: 4, faceY: 8, squash: 0.06 } }], [2.6, "surprised", { set: {}, pace: 1.2 }], [3.2, "drowsy", { set: { breath: 1.8, lean: -4, faceY: 7, squash: 0.06 } }]], for: 4, stays: true },
    sleep: { beats: [[0, "drowsy", { set: { breath: 1.8, squash: 0.08, faceY: 7 } }], [0.7, "sleep", { set: { breath: 2.4, wag: 0.3, x: -12 }, pace: 0.62 }], [1.5, "sleep", { set: { breath: 2.4, wag: 0.3, x: -12 }, with: ["z"] }]], for: 2, stays: true },
    wake: { beats: [[0, "surprised", { set: { squash: 0.12 }, pace: 1.1 }], [0.16, "surprised", { set: { tremble: 0.5 }, with: ["tabletMarks"], jump: 58, pace: 1.25 }], [0.95, "happy", { set: { shake: 0.4 } }]], for: 1.6 },
    // ---- Little things while he waits
    glance: { beats: [[0, "front", { set: { faceX: 7, gazeX: 7, gazeY: 4, lean: 3 } }], [1.3, "front", { set: { faceX: -2 } }]], for: 1.8, idle: true },
    lookRound: { beats: [[0, "front", { set: { faceX: -9, gazeX: -8, lean: -2 } }], [0.9, "front", { set: { faceX: 9, gazeX: 8, lean: 2 } }], [1.8, "front"]], for: 2.1, idle: true },
    stretch: { beats: [[0, "happy", { set: { squash: 0.08 } }], [0.25, "party", { set: { squash: -0.09, reachL: 1.06, reachR: 1.06 }, pace: 0.7 }], [1.15, "front", { set: { squash: 0.03 } }]], for: 1.7, idle: true },
    flick: { beats: [[0, "front", { push: { tailTurn: 420 }, set: { faceX: 3 } }], [0.5, "front", { push: { tailTurn: -260 } }]], for: 1.2, idle: true },
    shift: { beats: [[0, "front", { set: { lean: 5, x: 4 } }], [1.6, "front", { set: { lean: -3, x: -2 } }]], for: 2.6, idle: true },
    hum: { beats: [[0, "happy", { set: { sway: 1.6, tap: 0.8 } }]], for: 2.6, idle: true },
    step: { beats: [[0, "side", { set: { faceX: 2 } }], [1.7, "front"]], for: 2.2, idle: true },
    bounce: { beats: [[0, "happy", { set: { squash: 0.07 } }], [0.1, "happy", { jump: 18 }], [0.5, "happy", { jump: 12 }], [0.9, "front"]], for: 1.2, idle: true },
  };
  // What his hands do while he speaks, at the start of a sentence or after a pause.
  const gestures = [{ armR: -26, lean: 3 }, { armL: 26, lean: -2 }, { armL: 18, armR: -18, squash: -0.02 }, { armR: -14, faceY: 3, lean: 4 }, { armL: 30, armR: 8, lean: -3 }, { armR: -34, reachR: 1.06, lean: 2 }];
  const all = { looks, acts, gestures, shut };
  if (typeof module === "object") module.exports = all;
  else root.MarvisActs = all;
})(typeof self === "object" ? self : this);
