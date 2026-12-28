// Loupe's liquid glass. One pass over a window: the picture behind it is bent by every piece of
// glass on the way through, split into its colours where it bends, and lit at the rims.
#define MAXP 64
struct Piece {
    float4 box;                       // x, y, w, h in window pixels
    float radius, depth, bend, split; // corner, width of the bevel, how far it bends, how far colours part
    float frost, cap, lift, light;    // blur in px, brightest allowed under words, own light, rim strength
    float show, body, sink, pad;      // 0..1 fade, 1 when words sit on it, 1 when it is a dent, not a bump
    // By day the glass is the Mac's: `cap` is how much of what is behind comes through, `lift` the white added to it.
    // `sink` 2 is a plain patch in the picking colour, 3 a thin dark line (as dark as `lift`), 4 a bubble whose tail
    // points down at `body` of its width, 5 a dot: dark on light glass, light on dark glass, red when `body` is 1.
    // On paper (a first sheet by day that lets nothing through, `cap` 0): 6 is a flat patch of the grey `lift`, as strong
    // as `cap`; 7 a white capsule with a hairline and a soft shadow, `depth` wide and as strong as `light`; 8 one of a
    // window's three buttons: `body` 0 red, 1 yellow, 2 green, 3 grey, `light` 1 with its sign (2: the way back down).
};
cbuffer Glass : register(b0) {
    float2 size, origin, backSize, lightDir;
    float scale, night, count, bases;     // the first `bases` pieces are sheets of glass of their own
    float4 menu;                          // where the menu's own picture lies in the back picture, how blurred, how much of it shows (0: no menu)
    float4 menuBox, row;                  // the menu and its picked row, in window pixels
    float limit; float3 pick;             // how far down the back picture is really what is behind; the picking colour
    Piece P[MAXP];
};
Texture2D back : register(t0);
SamplerState smp : register(s0);

float4 vs(uint i : SV_VertexID) : SV_Position { float2 u = float2((i << 1) & 2, i & 2); return float4(u * float2(2, -2) + float2(-1, 1), 0, 1); }

// Distance to a rounded box with soft, continuous corners, and which way is out.
float corner(float2 a, float r, float k, out float2 n) {
    float2 m = max(a, 0);
    float l = pow(pow(m.x, k) + pow(m.y, k), 1 / k);
    n = l > 1e-3 ? pow(m / l, k - 1) : (a.x > a.y ? float2(1, 0) : float2(0, 1));
    return l + min(max(a.x, a.y), 0) - r;
}
float sd(float2 p, Piece q, out float2 n) {
    float tail = q.sink == 4 ? 7 * scale : 0;
    float2 h = float2(q.box.z, q.box.w - tail) * .5, v = p - q.box.xy - h, s = float2(v.x < 0 ? -1 : 1, v.y < 0 ? -1 : 1);
    float r = min(q.radius, min(h.x, h.y)), d = corner(abs(v) - h + r, r, q.sink == .25 && r >= min(h.x, h.y) ? 2 : 2.35, n);  // round controls are true circles
    n = normalize(n + 1e-6) * s;
    if (tail > 0) {
        float x = v.x + h.x - q.body * q.box.z, y = v.y - h.y, t = saturate((y + 2 * scale) / (tail + 2 * scale));
        float w = 9.5 * scale * pow(1 - t, 1.55), e = max((abs(x) - w) * .78, max(y - tail + .6 * scale, -y - 4 * scale)), k = 2.5 * scale;
        float m = saturate(.5 + .5 * (d - e) / k);
        if (m > .5) n = normalize(float2(x < 0 ? -1 : 1, .9));
        d = lerp(d, e, m) - k * m * (1 - m) * .5;
    }
    return d;
}
// How far a ray is pushed: the bevel folds the picture over, and the whole piece is a gentle lens.
float2 lens(float2 p, Piece q, out float t, out float2 o) {
    if (q.sink == 4) q.box.w -= 7 * scale;
    float2 h = q.box.zw * .5, v = p - q.box.xy - h, s = float2(v.x < 0 ? -1 : 1, v.y < 0 ? -1 : 1), n;
    float R = min(max(q.radius, q.depth * 1.5), min(h.x, h.y)), d = -corner(abs(v) - h + R, R, q.sink == .25 && R >= min(h.x, h.y) ? 2 : 2.35, n);
    t = saturate(d / q.depth);
    o = normalize(n + 1e-6) * s;
    float2 far = saturate(1 - (h - abs(v)) / min(h, q.depth * 5));
    return -s * (normalize(n + 1e-6) * pow(1 - t, 1.5) * q.bend + far * far * q.bend * .22);
}
float3 toLin(float3 c) { return c <= .04045 ? c / 12.92 : pow(abs(c + .055) / 1.055, 2.4); }
float3 toS(float3 c) { c = saturate(c); return c <= .0031308 ? c * 12.92 : 1.055 * pow(abs(c), 1 / 2.4) - .055; }
float3 grab(float2 p, float lod) { float2 q = origin + p; q.y = limit - abs(limit - q.y); return back.SampleLevel(smp, q / backSize, lod).rgb; }

// The picture behind as it comes in, with how much fine detail there is (words, mostly) kept beside its colour.
float4 fine(float4 pos : SV_Position) : SV_Target {
    int3 p = int3(pos.xy, 0); const float3 w = float3(.3, .59, .11);
    float3 c = back.Load(p).rgb;
    float o = dot(back.Load(p + int3(2, 1, 0)).rgb + back.Load(p + int3(-1, 2, 0)).rgb + back.Load(p + int3(-2, -1, 0)).rgb + back.Load(p + int3(1, -2, 0)).rgb, w) * .25;
    return float4(toLin(c), saturate(abs(dot(c, w) - o) * 3));
}

// A menu's words and icons, lifted off its plain background: the least cover that explains each pixel.
float4 lifted(float3 c, float3 from) {
    float3 d = c - from, room = d > 0 ? 1 - from : from;
    float a = max(d.r / max(room.r, .02), max(d.g / max(room.g, .02), d.b / max(room.b, .02)));
    a = max(a, -min(d.r / max(room.r, .02), min(d.g / max(room.g, .02), d.b / max(room.b, .02))));
    a = saturate((a - .014) / .986);
    return float4(saturate(from + d / max(a, .02)), a);
}
float3 menuAt(float2 p, float lod) { return toS(back.SampleLevel(smp, (menu.xy + p) / backSize, lod).rgb); }
float3 words(float2 p, float3 under) {
    float2 q = p - menuBox.xy, e = min(q, menuBox.zw - q);
    float edge = saturate(min(e.x, e.y) - 1);  // its own border line stays behind
    if (edge <= 0) return under;
    float3 a = menuAt(float2(9.5, 2.5), 0), b = menuAt(float2(menuBox.z - 9.5, 2.5), 0), d = menuAt(float2(menuBox.z * .5, menuBox.w - 2.5), 0);
    float3 plain = max(min(a, b), min(max(a, b), d)), c = menuAt(q, menu.z);
    // The picked row has a background of its own; the glass lens lies there instead.
    float2 r = q - (row.xy - menuBox.xy);
    float ink = night > .1 ? 1 : 0;
    if (row.w > 0 && r.y >= 0 && r.y < row.w) {
        if (row.z > 0) ink = 1;  // not in the blink, when the row is off for a moment
        edge *= saturate(min(r.y, row.w - r.y) - 2.2 * scale) * saturate(min(q.x, menuBox.z - q.x) - 8.5 * scale);  // nor the frame Windows draws round it once keys are used
        float3 mine = menuAt(row.xy - menuBox.xy + float2(10.5, 4.5), 0);
        if (lifted(c, mine).a < lifted(c, plain).a) plain = mine;
    }
    float4 o = lifted(c, plain);
    float show = edge * menu.w;
    // Icons keep their colours.
    float3 coloured = lerp(under, o.rgb, pow(o.a, .84) * show);
    // Words are one ink, laid on red, green and blue apart to look finer. On glass that ink is white at
    // night and black by day, whatever the program chose: many only have a light menu.
    float3 room = dot(plain, float3(.3, .59, .11)) > .5 ? plain : 1 - plain;
    float3 cover = pow(saturate((abs(c - plain) / max(room, .02) - .014) / .986), .84) * show;
    float3 inked = lerp(under, ink > .5 ? 1 : float3(.11, .10, .105), cover);
    // Those fringes look like colour from close by, but a few pixels together are grey; an icon is not.
    float3 wide = (c * 3 + (menuAt(q + float2(1, 0), menu.z) + menuAt(q - float2(1, 0), menu.z)) * 2 + menuAt(q + float2(2, 0), menu.z) + menuAt(q - float2(2, 0), menu.z)) / 9;
    float3 w = lifted(wide, plain).rgb;
    float hue = (max(w.r, max(w.g, w.b)) - min(w.r, min(w.g, w.b))) * smoothstep(.02, .10, lifted(wide, plain).a);
    return lerp(inked, coloured, smoothstep(.22, .5, hue));
}

// The Mac's glass by day: a part of what is behind plus a little white, a thin rim that is bright above and below and
// nearly gone at the sides, and a breath of light on the bevel. Measured from the video (MEASURED.md).
float3 mac(float2 p, float3 c) {
    float3 o = toS(c);
    float grey = dot(o, float3(.3, .59, .11));
    float px = max(1, scale);
    // `night` .25 is the Mac's dark mode: the same glass, only darker, and it gives way more where it is bright behind.
    bool dusk = night > .1;
    float glare = dusk ? smoothstep(.40, .90, dot(toS(grab(p, 5 + log2(scale))), float3(.3, .59, .11))) : 0;
    // How light the glass is here, for what is drawn on it.
    float on = smoothstep(.33, .40, dot(toS(grab(float2(p.x, P[0].box.y + P[0].box.w * .5), 5 + log2(scale))), float3(.3, .59, .11)) * P[0].cap + P[0].lift);
    for (int i = 0; i < (int)count; i++) {
        Piece q = P[i]; float2 m, m2;
        float d = -sd(p, q, m), in_ = saturate(d + .5) * q.show, t;
        if (in_ <= 0) continue;
        if (q.sink == 2) { o = lerp(o, pick, in_); continue; }
        if (q.sink == 3) { o = lerp(o, on > .5 && !dusk ? 0 : 1, (on > .5 || dusk ? q.lift : q.lift * .62) * in_); continue; }
        if (q.sink == 5) { o = lerp(o, q.body > .5 ? float3(1, .27, .23) : on > .5 ? float3(.03, .03, .04) : float3(.97, .97, .98), in_); continue; }
        // The control panel's white words need it darker where it is bright behind; dark places stay as they are.
        if (q.sink == .25) { float s = smoothstep(.40, .90, dot(toS(grab(p, 5 + log2(scale))), float3(.3, .59, .11))); q.cap -= .34 * s; q.lift -= .045 * s; }
        if (dusk) q.cap *= 1 - .5 * glare;
        o = lerp(o, saturate(lerp(grey, o, 1 + .35 * q.body) * q.cap + q.lift), in_);
        lens(p, q, t, m2);
        float up = abs(m.y), line_ = saturate(1 - abs(d - .8 * px) / (.8 * px)), side = lerp(.13, m.y < 0 ? 1 : .8, smoothstep(.25, .95, up));
        float te = saturate(d / min(q.depth, 13 * scale)), nz = sqrt(saturate(1 - pow(1 - te, 3))), fres = pow(saturate(1 - nz), 3.2);
        o += (1 - o) * saturate(in_ * q.light * (line_ * side * .82 + fres * .10 * (.4 + .6 * up)));
    }
    return menu.w > 0 ? words(p, saturate(o)) : saturate(o);
}

// A window's button. The signs are strokes and corners, a seventh of the button thick.
float3 button(float2 p, Piece q, float in_, float3 o) {
    static const float3 fill[4] = {float3(1, .373, .341), float3(.988, .784, .0), float3(.188, .773, .325), float3(.815, .815, .82)};
    float r = q.box.z / 2; float2 c = (p - q.box.xy - r) / r;
    float3 k = fill[(int)(q.body + .5)] * q.lift;
    k *= 1 - .16 * smoothstep(1 - 1.6 / r, 1, length(c));
    if (q.light > .5) {
        float2 a = abs(c); float m = 0, e = 1 / r;
        if (q.body < .5) { float2 t = float2(c.x + c.y, c.x - c.y) * .7071; m = max(step(abs(t.y), .52) * saturate((.105 - abs(t.x)) / e + .5), step(abs(t.x), .52) * saturate((.105 - abs(t.y)) / e + .5)); }
        else if (q.body < 1.5) m = step(a.x, .56) * saturate((.11 - a.y) / e + .5);
        else if (q.body < 2.5) {
            // Two corners looking away from each other, or at each other once the window is as large as it gets.
            float2 t = q.light > 1.5 ? -c : c; float along = (t.x - t.y) * .7071, box = max(a.x, a.y);
            m = saturate((q.light > 1.5 ? .60 - abs(along) : .46 - box) / e + .5) * saturate((abs(t.x - t.y) - .24) / e + .5);
            if (q.light > 1.5) m = saturate((.50 - max(abs(t.x), abs(t.y))) / e + .5) * saturate((abs(t.x + t.y) - .2) / e + .5) * saturate((.5 - abs(along)) / e + .5);
        }
        k = lerp(k, k * .38, m);
    }
    return lerp(o, k, in_);
}

// A folder window by day: a white page with grey patches and white capsules on it. Nothing behind it shows.
float3 paper(float2 p) {
    float3 o = P[0].lift; float2 m;
    for (int i = (int)bases; i < (int)count; i++) {
        Piece q = P[i];
        if (q.show <= 0 || p.x < q.box.x - 40 * scale || p.y < q.box.y - 40 * scale || p.x > q.box.x + q.box.z + 40 * scale || p.y > q.box.y + q.box.w + 40 * scale) continue;
        float d = -sd(p, q, m), in_ = saturate(d + .5) * q.show;
        if (q.sink == 7) {
            float out_ = max(0, sd(p - float2(0, q.depth * .22), q, m)), t = saturate(1 - out_ / q.depth);
            float edge = saturate(1 - abs(d + .4 * scale) / max(1, scale));
            // In the dark a capsule stands out by a hairline of light on its rim, and its shadow has to be deeper to be seen.
            if (night > .1) o = lerp(o, 0, t * t * (3 - 2 * t) * .30 * q.light * q.show);
            else o *= 1 - (t * t * (3 - 2 * t) * .075 * q.light + .10 * edge) * q.show;
        }
        o = q.sink == 8 ? button(p, q, in_, o) : lerp(o, q.lift + (q.sink == 7 && night > .1 ? .10 * saturate(1.5 - abs(d - .5 * max(1, scale)) / max(1, scale)) : 0), in_ * (q.sink == 7 ? 1 : q.cap));
    }
    float d0 = -sd(p, P[0], m);
    return o * (1 - .13 * P[0].light * saturate(1.4 - d0 / max(1, scale)));
}

float4 ps(float4 pos : SV_Position) : SV_Target {
    float2 p = pos.xy, x = p, n;
    float cover = 0, line0 = 0;
    for (int b0 = 0; b0 < (int)bases; b0++) {
        float d = -sd(p, P[b0], n);
        cover = max(cover, saturate(d + .5) * P[b0].show);
        // The thin shade just outside. A window that ends where the glass does would only show it in the four corners, so there it is left out.
        float4 b = P[b0].box; float2 mid = b.xy + b.zw * .5, gap = float2(p.x < mid.x ? b.x : size.x - b.x - b.z, p.y < mid.y ? b.y : size.y - b.y - b.w);
        float room = saturate(min(gap.x, gap.y) / (3 * scale));
        line0 = max(line0, (.24 * saturate(1.1 + d / scale) + .10 * exp(min(d, 0) / (2.6 * scale))) * room * P[b0].show);
        // An older menu by day has the Mac's soft shadow as well.
        if (menuBox.z > 0 && night < .5) { float2 n2; float t = saturate(1 - max(0, sd(p - float2(0, 3 * scale), P[b0], n2)) / (11 * scale)); line0 = max(line0, 0) + .16 * t * t * (3 - 2 * t) * room * P[b0].show; }
    }
    if (cover <= 0) return night > .5 || line0 < .004 ? 0 : float4(0, 0, 0, line0);
    if (night < .5 && P[0].cap <= 0) return float4(paper(p), 1) * cover + float4(0, 0, 0, line0 * (1 - cover));

    // Through the glass, from the top piece down: each bends the ray where its surface curves.
    float2 shift = 0; float split = 0, frost = 0, cap = 0, calm = 0, dark = 0;
    for (int i = (int)count - 1; i >= 0; i--) {
        Piece q = P[i];
        if (q.sink > 1.5 && q.sink != 4) continue;
        float2 m; float d = -sd(x, q, m), t;
        float in_ = saturate(d + .5) * q.show;
        if (in_ <= 0) { if (i >= (int)bases && d > -14 * scale) dark = max(dark, exp(d / (4.5 * scale)) * .20 * q.show * (1 - q.sink)); continue; }
        float2 s = lens(x, q, t, m) * in_ * (q.sink == 1 ? -.5 : 1);
        x += s; shift += s; split += length(s) * q.split;
        frost = max(frost, q.frost * smoothstep(.2, 1, t) * in_);
        float b = q.body * (i >= (int)bases ? smoothstep(-.05, .42, t) : lerp(.70, 1, smoothstep(0, 1, saturate(d / (q.depth * 1.5))))) * in_;
        cap = max(cap, q.cap * in_); calm = 1 - (1 - calm) * (1 - b);
    }

    // Words behind words: where the picture is full of small detail the glass frosts over more.
    float busy = smoothstep(.035, .16, lerp(back.SampleLevel(smp, (origin + x) / backSize, 5 + log2(scale)).a, back.SampleLevel(smp, (origin + x) / backSize, 6.3 + log2(scale)).a, .6)) * calm;
    frost *= 1 + 2.4 * busy;

    // Colours part along the bend: red bends least, violet most.
    float2 dir = length(shift) > 1e-3 ? normalize(shift) : 0;
    // Each pixel starts its samples a little apart, so few of them still make a smooth spread.
    float ign = frac(52.9829189 * frac(dot(pos.xy, float2(.06711056, .00583715))));
    float3 c = 0, sum = 0; const int N = 14;
    for (int j = 0; j < N; j++) {
        float u = (j + ign) / N * 2 - 1, a = j * 2.39996 + ign * 6.2832, rr = sqrt((j + ign) / N) * frost;
        float2 at = x + dir * split * u + float2(cos(a), sin(a)) * rr;
        float3 wgt = saturate(float3(1 - abs(u + .62) / .72, 1 - abs(u) / .62, 1 - abs(u - .62) / .72));
        wgt = lerp(1, wgt, saturate(split / 1.5));
        c += grab(at, log2(1 + frost * .55 + split * .06)) * wgt; sum += wgt;
    }
    c /= sum;

    // Words need calm: only where it is brighter (or, by day, darker) than words can stand.
    float3 around = lerp(grab(x, 5.5 + log2(scale)), grab(x, 3), .35);
    c = lerp(c, around, .42 * busy);
    float L = dot(around, float3(.2126, .7152, .0722));
    if (night > .5) {
        // Deeper, not greyer: contrast and colour go up as the light comes down.
        // A pure red or blue has little light in it but is just as loud, so the strongest colour counts too.
        L = max(L, .62 * max(around.r, max(around.g, around.b)));
        float want = toLin(cap.xxx).x, k = 1 / pow(1 + pow(L / want, 1.8), 1 / 1.8);
        float3 e = max(around, .004) * pow(max(c, .0005) / max(around, .004), 1.12) * k;
        // Pale pictures would only turn grey, so their faint colours are brought out as they get darker.
        float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), pale = 1 - saturate((hi - lo) / max(hi, .001) * 1.6);
        float g_ = dot(e, float3(.2126, .7152, .0722)); e = max(0, lerp(g_, e, 1.12 + 1.1 * (1 - k) * pale));
        float top = want * 1.7, m = max(e.r, max(e.g, e.b));
        e *= top / pow(pow(top, 2.4) + pow(m, 2.4), 1 / 2.4);
        c = lerp(c, e, calm);
    } else return float4(mac(p, c), 1) * cover + float4(0, 0, 0, line0 * (1 - cover));
    c *= 1 - dark;

    // Light: a hairline at the rim, brightest at the corner that faces the lamp and at the one
    // opposite; a soft sheen on the bevel; and near those corners a caustic whose colours part.
    float3 add = 0; float seam = 0;
    for (int g = 0; g < (int)count; g++) {
        Piece q = P[g]; float2 m, m2; float d = -sd(p, q, m); if (d < -1.5 || q.show <= 0) continue;
        float t; lens(p, q, t, m2);
        float in_ = saturate(d + .5) * q.show, flip = q.sink > .5 ? -1 : 1, px = max(1, scale);
        float2 h = q.box.zw * .5, v = (p - q.box.xy - h) / h, reach = max(float2(.55, .55), 90 * scale / h);
        float2 far1 = (v - sign(lightDir)) / reach, far2 = (v + sign(lightDir)) / reach;
        float near1 = exp(-dot(far1, far1) * .5), near2 = exp(-dot(far2, far2) * .5) * .7;
        float f = dot(m2, lightDir) * flip, key = saturate(f) * near1 + saturate(-f) * near2;
        float line_ = saturate(1 - abs(d - 1.15 * px) / (.85 * px));
        float te = saturate(d / min(q.depth, 13 * scale)), nz = sqrt(saturate(1 - pow(1 - te, 3))), fres = .03 + .97 * pow(saturate(1 - nz), 3.2);
        float3 band = (t - float3(.27, .345, .42)) / .10, arc = exp(-band * band) * key * key * .5;
        add += in_ * q.light * (line_ * (.24 + .86 * smoothstep(0, .75, key)) + fres * (.04 + .40 * key) + arc * (g < (int)bases ? 1 : .5));
        add += in_ * q.lift * lerp(1.7, .75, saturate((p.y - q.box.y) / q.box.w)) * (1 - .4 * t);
        seam = max(seam, saturate(1 - abs(d - .1) / px) * (g < (int)bases ? .55 : .28) * q.show);
    }
    float3 o = toS(c);
    o *= 1 - seam;
    o = 1 - (1 - o) * (1 - saturate(add));
    if (menu.w > 0) o = words(p, o);
    // A trace of dither, or the soft light shows as steps on a dark desktop.
    o += (ign - .5) / 255;
    return float4(saturate(o) * cover, cover);
}

// Leaves a mark wherever the picture behind is not what it was. Drawn at half size: each mark looks at four pixels.
Texture2D<float4> before : register(t1);
// Leaves a mark wherever something stands out from what is right beside it: words on their plain ground.
float4 inked(float4 pos : SV_Position) : SV_Target {
    int3 q = int3(int2(pos.xy) * 2, 0);
    float3 c = back.Load(q).rgb, a = abs(c - back.Load(q + int3(2, 0, 0)).rgb), b = abs(c - back.Load(q + int3(0, 2, 0)).rgb);
    if (max(max(a.r, max(a.g, a.b)), max(b.r, max(b.g, b.b))) < .18) discard;
    return 1;
}
float4 differs(float4 pos : SV_Position) : SV_Target {
    int2 at = int2(pos.xy) * 2;
    float4 d = 0;
    [unroll] for (int i = 0; i < 4; i++) { int3 q = int3(at + int2(i & 1, i >> 1), 0); d = max(d, abs(back.Load(q) - before.Load(q))); }
    if (max(d.r, max(d.g, d.b)) < .002) discard;
    return 1;
}
