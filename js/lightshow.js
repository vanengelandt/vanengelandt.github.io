// The light rig of the homepage: moving heads, floor beams and lasers in real haze.
//
// The room is a small 3D stage (screen pixels, z away from the viewer) drawn by one WebGL shader:
// every beam is a cone of light scattering in drifting haze, and the stage floor mirrors it.
// A cue stack runs the show like a lighting desk: slow moves, mirrored pairs, faded dimmers,
// moves in black, steady lasers. Outside the hero the rig plays a calm look per section.
(() => {
    const hero = document.getElementById('home');
    const stage = document.querySelector('.logo-symbol');   // the beams aim at the symbol
    const rigCv = document.getElementById('rig-canvas');     // fixed to the screen, behind the page: all light
    const topCv = document.getElementById('truss-canvas');   // fixed to the top, over the page: truss and fixtures
    if (!hero || !stage || !rigCv || !topCv) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tctx = topCv.getContext('2d');
    const TOP_H = 210;                                       // height of the truss canvas (also in the page CSS)
    const STILL = 28.5;                                      // show time used when motion is switched off
    let RW = 0, RH = 0, dpr = 1, F = 1000, trussY = 104, floorY = 0;
    // Where the logo sits with the page at the top. The rig stays on screen and keeps
    // playing at that spot, behind whatever content is there.
    let aim = { x: 0, y: 0, w: 1, h: 1 };
    const LOGO_Z = 150, LASER_Z = 520;
    const LENS = 15, headScale = () => RW < 700 ? 0.86 : 1;   // lens distance from the pivot of a head, and head size

    const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
    const mix = (a, b, k) => a + (b - a) * k;
    const ease = x => { x = clamp01(x); return x * x * x * (x * (x * 6 - 15) + 10); };
    // A point in the room that appears at screen position x, y when it is z deep
    const room = (x, y, z) => { const k = (F + z) / F; return [RW / 2 + (x - RW / 2) * k, RH / 2 + (y - RH / 2) * k, z]; };

    // ---------- Fixtures ----------
    // Six heads on the truss (four on phones) and two groups of floor beams beside the text.
    // Numbered left to right; effects run in mirrored pairs from the centre (pair 0 = middle).
    let heads = [], floor = [];
    function rig() {
        const phone = RW < 700, n = phone ? 4 : 6, mid = (n - 1) / 2;
        // Keep the right end of the truss free for the colour buttons; the left side mirrors it
        const m = Math.max(0.08, 64 / RW);
        heads = Array.from({ length: n }, (_, i) => {
            const pair = Math.round(Math.abs(i - mid) - 0.5);
            return { side: i < mid ? -1 : 1, fx: m + (1 - 2 * m) * i / (n - 1), pair, last: n / 2 - 1, d: Math.abs(i - mid) / mid, f: (i - mid) / mid };
        });
        const per = phone ? 2 : 4;
        floor = Array.from({ length: per * 2 }, (_, i) => {
            const side = i < per ? -1 : 1, out = side < 0 ? (per - 1 - i) / (per - 1) : (i - per) / (per - 1);   // 0 inside, 1 outside
            const reach = phone ? mix(0.465, 0.5, out) : mix(0.33, 0.48, out);
            return { side, out, pair: Math.round(out * (per - 1)), p: room((0.5 + side * reach) * RW, 0, 640) };
        });
        for (const s of floor) s.p[1] = floorY;
    }

    // ---------- Cue stack ----------
    // pos: where each head points. { u, v } is on the logo (in logo sizes from its centre),
    //      { x, y, z } is a point in the room (x -1..1 across the screen, y 0..1 down the screen).
    // dim: dimmer per head. late: seconds of extra fade delay per head, for looks that build pair by pair.
    // pf / df: position and dimmer fade. floor: level of the floor beams. fan: how far they lean out.
    // rgb: 1 = pairs in the red, green and blue of the logo, adding up to white where they meet.
    const LOOP = 46;
    const onLogo = w => h => ({ u: h.f * w, v: -0.02 });
    const wide = h => ({ x: h.f * 1.02, y: 1.02, z: -260 });
    const cross = h => ({ x: -h.f * 0.95, y: 0.95, z: -120 });
    const CUES = [
        { at: 0,    pos: onLogo(0.34), dim: () => 0, floor: 0, fan: 0.1, rgb: 1 },
        // Red, green and blue come up pair by pair and add up to white on the logo
        { at: 0.4,  pos: onLogo(0.34), dim: () => 1, df: 1.4, late: h => (h.last - h.pair) * 0.8, floor: 0, fan: 0.1, rgb: 1 },
        { at: 5,    pos: onLogo(0.3), pf: 3, dim: () => 1, floor: 0, fan: 0.1, rgb: 0, cf: 2.2, laser: 'fan', lf: 1.5 },
        // Fan bloom: tight on the logo to wide over the room
        { at: 9,    pos: wide, pf: 7, dim: () => 0.85, fx: 'pairs', rate: 4, floor: 0.6, ff: 4, fan: 0.1, laser: 'fan' },
        { at: 17,   pos: wide, dim: () => 0, df: 1.6, floor: 1, ff: 2, fan: 0.5, nf: 6, floorFx: 'wave', laser: 'sheet', lf: 2.5 },
        // Heads move back in black, then swell up on the logo
        { at: 19,   pos: onLogo(0.5), dim: () => 0, floor: 1, fan: 0.5, floorFx: 'wave', laser: 'sheet' },
        { at: 23.4, pos: onLogo(0.5), dim: () => 1, df: 0.4, fx: 'strobe', floor: 0, ff: 0.6, fan: 0.5, laser: 'ring', lf: 1.2 },
        { at: 26.2, pos: onLogo(0.4), pf: 3, dim: () => 1, df: 0.8, floor: 0.55, ff: 2, fan: -0.35, laser: 'ring' },
        { at: 31,   pos: cross, pf: 7, dim: () => 0.85, fx: 'wave', rate: 4, floor: 0.35, ff: 3, fan: 0.35, nf: 7, laser: 'open', lf: 2.5 },
        { at: 38.4, pos: onLogo(0.44), pf: 2.8, dim: () => 1, fx: 'swap', rate: 1.6, floor: 0.2, ff: 2, fan: 0.1, nf: 4, laser: 'sheet', lf: 2.5 },
        { at: 43.4, pos: onLogo(0.34), pf: 2, dim: () => 0, df: 2, floor: 0, ff: 2, fan: 0.1, laser: null, lf: 2.4 },
    ];
    // Nothing snaps: every dimmer change, effect start and effect stop has a fade time
    const MIN_FADE = 0.35, FX_FADE = 0.7;
    // Soft strobe: quick swell up, smooth fall, fully dark between
    const pulse = t => Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * t * 2.5), 1.7);
    function fxLevel(fx, rate, pair, d, since) {
        const alt = pair % 2 === 0;
        if (fx === 'pairs' || fx === 'swap') {      // odd and even pairs trade places, holding between fades
            const a = ease(0.5 + 1.1 * Math.cos(2 * Math.PI * since / rate));
            return fx === 'swap' ? (alt ? a : 1 - a) : 0.12 + 0.88 * (alt ? a : 1 - a);
        }
        if (fx === 'wave') return 0.06 + 0.94 * Math.pow(Math.max(0, Math.sin(2 * Math.PI * (since / (rate || 3.6) - d * 0.4))), 1.3);   // rolls from the centre out
        if (fx === 'strobe') return pulse(since);
        return 1;
    }
    function cueAt(t) {
        const lt = ((t % LOOP) + LOOP) % LOOP;
        let k = CUES.length - 1;
        while (k > 0 && CUES[k].at > lt) k--;
        const cue = CUES[k], prev = CUES[(k - 1 + CUES.length) % CUES.length], since = lt - cue.at;
        return { cue, prev, lt, since, before: since + ((cue.at - prev.at) + LOOP) % LOOP, fx: ease(since / FX_FADE) };
    }

    // ---------- Looks for the page below the hero ----------
    // One calm, mirrored look per section. The inner heads stay dark so the text stays easy to read.
    const drift = (t, h) => 0.05 * Math.sin(t * 0.32 + h.pair * 1.1);
    const LOOKS = {
        frame: { pos: (h, t) => ({ x: h.side * (0.80 + 0.16 * h.d + drift(t, h)), y: 1.05, z: -60 }), dim: h => h.pair === 0 ? 0 : 0.34 + 0.22 * h.d },
        cross: { pos: (h, t) => ({ x: -h.side * (0.62 + drift(t, h)), y: 1.02, z: 260 }), dim: h => h.d === 1 ? 0.5 : 0 },
        fan:   { pos: (h, t) => ({ x: h.side * (0.45 + 0.85 * h.d + drift(t, h)), y: 0.9, z: 320 }), dim: h => 0.12 + 0.42 * h.d },
        focus: { pos: (h, t) => ({ x: h.side * (0.16 + 0.3 * h.d + drift(t, h)), y: 0.62, z: 200 }), dim: () => 0.6 },
    };
    const SECTION_LOOK = { 'new-video': 'frame', services: 'cross', work: 'frame', 'virtual-production': 'fan', ai: 'cross', plugin: 'frame', blog: 'fan', approach: 'cross', about: 'frame', contact: 'fan' };
    const sections = [...document.querySelectorAll('main > section')];
    const lookFor = s => s === hero ? 'show' : s.classList.contains('cta') ? 'focus' : SECTION_LOOK[s.id] || 'frame';
    let look = 'show', nextLook = 'show', lookSince = -99, lookFade = 1, blind = 0;
    // A new look always goes through black: fade out, move in the dark, fade in
    function stepLook(t) {
        const mid = RH * 0.55;
        const s = sections.find(el => { const r = el.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
        if (s) nextLook = lookFor(s);
        if (nextLook !== look && !blind) blind = t;
        if (blind && t - blind > 0.7) { look = nextLook; lookSince = t; blind = 0; }
        lookFade = blind ? Math.min(lookFade, 1 - ease((t - blind) / 0.7)) : ease((t - lookSince) / 1.5);
    }

    // ---------- Colour ----------
    // Picked with the buttons on the truss: warm white, then the red, green, blue and magenta of the logo
    const COLOURS = [[1, 0.86, 0.62], [1, 0.16, 0.16], [0.12, 0.9, 0.42], [0.16, 0.34, 1], [0.86, 0.2, 0.78]];
    const RGB = [[0.18, 0.36, 1], [0.12, 0.92, 0.36], [1, 0.16, 0.14]];   // inner, middle, outer pair
    const GOLD = [1, 0.7, 0.26], ICE = [0.82, 0.9, 1];
    let pick = 0;
    try { pick = Math.min(COLOURS.length - 1, Math.max(0, parseInt(localStorage.getItem('lightColour'), 10) || 0)); } catch (e) {}
    let colNow = COLOURS[pick].slice(), lastT = 0;
    // Colour changes fade like a CMY mix on a real head
    function stepColour(t) {
        const k = 1 - Math.exp(-Math.min(0.2, Math.max(0, t - lastT)) * 5);
        lastT = t;
        colNow = colNow.map((v, i) => mix(v, COLOURS[pick][i], k));
    }

    // ---------- Lasers ----------
    // All looks leave one point behind the logo and are mirrored around the vertical line through it.
    // They stay on and steady. Returns beams as { a: angle from straight up, r: how far the cone opens }.
    function laserLook(name, lt, since) {
        const out = [], pairOf = (a, r, c) => out.push({ a, r, c }, { a: -a, r, c });
        if (name === 'fan') for (let i = 0; i < 6; i++) pairOf((0.09 + 0.2 * i) * (0.12 + 0.88 * ease(since / 4)) , 1, 0);
        if (name === 'open') for (let i = 0; i < 6; i++) pairOf(0.1 + (0.16 + 0.09 * Math.sin(lt * 0.35)) * i, 1.1, i % 2);
        if (name === 'ring') for (let i = 0; i < 8; i++) pairOf((i + 0.5) / 8 * Math.PI + 0.16 * Math.sin(lt * 0.3), 0.9, i % 2);
        return out;
    }

    // ---------- Shader ----------
    const MAXB = 14, MAXL = 32;
    const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
    const FRAG = `
precision highp float;
uniform vec2 uRes;            // canvas pixels
uniform vec2 uView;           // screen size in CSS pixels
uniform float uF, uT, uFloor, uFloorOn, uTextY, uSoft, uTruss;
uniform vec4 uO[${MAXB}];     // lens position, where the beam ends
uniform vec4 uD[${MAXB}];     // direction, tangent of the half angle
uniform vec3 uC[${MAXB}];     // colour x dimmer
uniform int uNB, uNL;
uniform vec3 uS;              // laser source
uniform vec3 uLD[${MAXL}];
uniform vec3 uLC[${MAXL}];
uniform vec4 uSheet;          // laser sheet: colour, level
uniform vec2 uTilt;           // laser sheet: up, half angle
uniform sampler2D uN;

float haze(vec3 p) {
    vec2 q = p.xy + p.z * vec2(.37, .21);
    float a = texture2D(uN, q / 1500. - vec2(uT * .006, uT * .0022)).r;
    float b = texture2D(uN, q / 520. + vec2(-uT * .013, uT * .004) + p.z / 2100.).r;
    return a * .62 + b * .38;
}
// Light scattered towards the eye by all beams, along the ray c + t * d
vec3 beams(vec3 c, vec3 d) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${MAXB}; i++) {
        if (i >= uNB) break;
        vec3 col = uC[i];
        if (col.r + col.g + col.b < .004) continue;
        vec3 o = uO[i].xyz, a = uD[i].xyz, w = c - o;
        float b = dot(d, a), e = dot(a, w), f = dot(d, w), den = max(1. - b * b, .02);
        float s = max((e - b * f) / den, 0.);
        float t = max(s * b - f, 0.);
        s = max(dot(c + t * d - o, a), 0.);
        float D = length(w + t * d - s * a);
        float r = 4.5 + s * uD[i].w, q = D / r;
        // Soft edge round a flat core, like a beam fixture; brighter when it points at the eye
        float body = exp(-q * q * 1.5) * (1. - smoothstep(1.5, 2.1, q));
        float I = 20. / (r * max(sqrt(den), .35)) * body;
        I *= exp(-s / 2600.) * (1. - smoothstep(uO[i].w * .98, uO[i].w * 1.9, s));
        if (I > .002) { vec3 p = c + t * d; I *= .22 + 1.5 * haze(p) * haze(p) * 1.6; }
        // Lens: hot point with a wide, faint halo
        vec3 l = w - d * f; float L = length(l);
        float g = exp(-L * L / 60.) * 1.6 + 5. / (12. + L) * .28 * exp(-L / 60.);
        sum += col * (I + g);
    }
    return sum;
}
void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * uView;
    vec3 c = vec3(uView * .5, -uF), d = normalize(vec3(px - c.xy, uF));
    // Beams run softer behind the text column, so it stays easy to read
    float below = smoothstep(uTextY - 90., uTextY + 60., px.y);
    float text = below * (1. - smoothstep(300., 560., abs(px.x - c.x)));
    vec3 sum = beams(c, d) * (1. - .55 * text);

    // Stage floor: pools of light and a soft mirror image of the beams
    if (uFloorOn > .01 && d.y > .02) {
        float t = (uFloor - c.y) / d.y;
        vec3 p = c + t * d;
        float far = exp(-max(p.z, 0.) / 1500.) * uFloorOn;
        if (far > .01) {
            float n = haze(vec3(p.x, p.z * 1.6, 0.) * 3.);
            vec3 pool = vec3(0.);
            for (int i = 0; i < ${MAXB}; i++) {
                if (i >= uNB) break;
                vec3 w = p - uO[i].xyz; float s = dot(w, uD[i].xyz);
                if (s < 30.) continue;
                float q = length(w - s * uD[i].xyz) / (4.5 + s * uD[i].w);
                pool += uC[i] * exp(-q * q * 1.6) * .34 * exp(-s / 2600.);
            }
            vec3 m = normalize(vec3(d.x + (n - .5) * .018, -d.y, d.z));
            float fres = .1 + .5 * pow(1. - abs(d.y), 4.);
            sum += far * (pool * (.6 + .5 * n) + beams(p, m) * fres);
        }
    }

    // Lasers: thin, steady beams; softer where they pass behind the text
    float quiet = mix(1., .22, below);
    vec3 las = vec3(0.);
    for (int i = 0; i < ${MAXL}; i++) {
        if (i >= uNL) break;
        vec3 a = uLD[i], w = c - uS;
        float b = dot(d, a), e = dot(a, w), f = dot(d, w), den = max(1. - b * b, .001);
        float s = max((e - b * f) / den, 0.), t = max(s * b - f, 0.);
        vec3 p = c + t * d;
        float D = length(p - uS - s * a) * uF / (uF + p.z);          // in screen pixels
        float core = exp(-D * D / (uSoft * uSoft)), glow = exp(-D / 7.) * .13;
        if (core + glow > .003) las += uLC[i] * (core + glow) * (.16 + 1.25 * haze(p)) * exp(-s / 1500.);
    }
    // Laser sheet: a flat fan of light over the logo, haze rolling through it
    if (uSheet.a > .003) {
        vec3 fwd = normalize(vec3(0., -uTilt.x, -1.)), n = normalize(vec3(0., -1., uTilt.x));
        float dn = dot(n, d), t = dot(n, uS - c) / (abs(dn) < .0005 ? .0005 : dn);
        vec3 p = c + t * d, v = p - uS; float R = length(v);
        if (t > 0. && dot(v, fwd) > 0.) {
            float ang = acos(clamp(dot(v / R, fwd), -1., 1.)) / uTilt.y;
            float h1 = haze(vec3(p.x * .9, p.z * .8 + uT * 18., 0.)), h2 = haze(vec3(p.x * 1.7 - uT * 7., p.z * 1.3, 90.));
            float smoke = pow(clamp(h1 * .65 + h2 * .5, 0., 1.), 1.9) * 1.7;
            float I = smoke * (1. - smoothstep(.93, 1., ang)) * exp(-R / 1300.) * 170. / (R + 150.) / max(abs(dn) * 3., .55);
            I += exp(-pow((ang - .965) * 60., 2.)) * .35 * exp(-R / 1100.);
            las += uSheet.rgb * uSheet.a * I * 1.5;
        }
    }
    sum += las * quiet;
    // Calm behind the menu, above the truss
    sum *= mix(.3, 1., smoothstep(uTruss - 34., uTruss + 4., px.y));

    vec3 col = vec3(.0196) + (1. - exp(-sum * 1.05));
    // A little noise hides colour steps in the dark gradients
    float g = fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5453);
    gl_FragColor = vec4(col + (g - .5) / 160., 1.);
}`;

    let gl = null, U = {}, budget = 1.3e6;
    function initGL() {
        gl = rigCv.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
        if (!gl) return;
        const prog = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
            const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
        }
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            if (!gl.isContextLost()) console.warn('Light show: no shader support');
            gl = null; return;
        }
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p');
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        U = {};
        for (const n of ['uRes', 'uView', 'uF', 'uT', 'uFloor', 'uFloorOn', 'uTextY', 'uSoft', 'uTruss', 'uO', 'uD', 'uC', 'uNB', 'uNL', 'uS', 'uLD', 'uLC', 'uSheet', 'uTilt', 'uN']) U[n] = gl.getUniformLocation(prog, n);
        // Tileable smoke texture
        const N = 256, field = new Float32Array(N * N), px = new Uint8Array(N * N);
        for (const [cells, amp] of [[4, 0.42], [8, 0.27], [16, 0.17], [32, 0.09], [64, 0.05]]) {
            const grid = Array.from({ length: cells * cells }, Math.random), step = N / cells;
            const at = (x, y) => grid[(y % cells) * cells + (x % cells)], sm = v => v * v * (3 - 2 * v);
            for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
                const gx = Math.floor(x / step), gy = Math.floor(y / step), fx = sm(x / step - gx), fy = sm(y / step - gy);
                field[y * N + x] += amp * mix(mix(at(gx, gy), at(gx + 1, gy), fx), mix(at(gx, gy + 1), at(gx + 1, gy + 1), fx), fy);
            }
        }
        for (let i = 0; i < field.length; i++) px[i] = 255 * clamp01((field[i] - 0.5) * 1.7 + 0.5);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, N, N, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, px);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.uniform1i(U.uN, 0);
    }
    rigCv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
    rigCv.addEventListener('webglcontextrestored', () => { initGL(); sizeRig(); });

    function sizeRig() {
        const k = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(budget / (RW * RH)));
        const w = Math.max(1, Math.round(RW * k)), h = Math.max(1, Math.round(RH * k));
        if (rigCv.width !== w || rigCv.height !== h) { rigCv.width = w; rigCv.height = h; }
    }
    // Slow computer: draw fewer pixels instead of dropping frames
    let slow = 0, seen = 0, lastMs = 0;
    function watchSpeed(ms) {
        const dt = ms - lastMs; lastMs = ms;
        if (dt <= 0 || dt > 250) return;
        seen++; if (dt > 25) slow++;
        if (seen < 60) return;
        if (slow > 30 && budget > 2.2e5) { budget = Math.max(2.2e5, budget * 0.6); sizeRig(); }
        seen = slow = 0;
    }

    function measure() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        // Measure the canvas itself: on phones 100vh is taller than the window while the address
        // bar shows, and light drawn for the window height would then land below the fixtures
        RW = rigCv.clientWidth || window.innerWidth; RH = rigCv.clientHeight || window.innerHeight;
        F = 1.15 * Math.max(RW, RH); trussY = RW < 1100 ? 96 : 104; floorY = RH + 14;
        if (topCv.width !== Math.round(RW * dpr) || topCv.height !== Math.round(TOP_H * dpr)) { topCv.width = Math.round(RW * dpr); topCv.height = Math.round(TOP_H * dpr); trussCv = null; }
        sizeRig();
        // Layout position without the scroll and 3D transforms
        let x = 0, y = 0;
        for (let el = stage; el; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; }
        aim = { x: x + stage.offsetWidth / 2, y: y + stage.offsetHeight / 2, w: stage.offsetWidth, h: stage.offsetHeight };
        rig();
    }

    // ---------- State of every fixture at time t ----------
    const target = p => 'u' in p ? room(aim.x + p.u * aim.w, aim.y + p.v * aim.h, LOGO_Z) : room(RW / 2 * (1 + p.x), RH * p.y, p.z);
    function state(t) {
        const c = cueAt(t), { cue, prev, since } = c, show = look === 'show';
        const pk = cue.pf ? ease(since / cue.pf) : 1, rgbK = pick ? 0 : mix(prev.rgb || 0, cue.rgb || 0, ease(since / (cue.cf || 0.5)));
        const beams = heads.map(h => {
            const pivot = [h.fx * RW, trussY + 22, 0];
            let to, level, hit = null, col = colNow;
            if (show) {
                const a = prev.pos(h), b = cue.pos(h), A = target(a), B = target(b);
                to = A.map((v, i) => mix(v, B[i], pk));
                const dk = ease((since - (cue.late ? cue.late(h) : 0)) / Math.max(cue.df || 0, MIN_FADE));
                level = mix(prev.dim(h), cue.dim(h), dk) * mix(fxLevel(prev.fx, prev.rate, h.pair, h.d, c.before), fxLevel(cue.fx, cue.rate, h.pair, h.d, since), c.fx);
                // How much of the light still lands on the logo while a head swings on or off it
                const w = ('u' in a ? 1 - pk : 0) + ('u' in b ? pk : 0), q = F / (F + to[2]);
                if (w > 0.001) hit = { w, u: ((to[0] - RW / 2) * q + RW / 2 - aim.x) / aim.w, v: ((to[1] - RH / 2) * q + RH / 2 - aim.y) / aim.h };
                if (rgbK) { const q = RGB[h.last === 1 ? h.pair * 2 : h.pair]; col = colNow.map((v, i) => mix(v, q[i], rgbK)); }
            } else {
                to = target(LOOKS[look].pos(h, t)); level = LOOKS[look].dim(h);
            }
            // The head turns around its pivot and the beam leaves from the lens at the front of it
            const way = to.map((v, i) => v - pivot[i]), far = Math.hypot(...way), dir = way.map(v => v / far);
            const lens = pivot.map((v, i) => v + dir[i] * LENS * headScale()), len = far - LENS * headScale();
            return { h, lens, dir, len, level: level * lookFade, hit, col };
        });
        const ups = show ? floor.map(s => {
            const lv = mix(prev.floor, cue.floor, ease(since / (cue.ff || 0.6)));
            const fx = mix(fxLevel(prev.floorFx, 0, 0, s.out, c.before), fxLevel(cue.floorFx, 0, 0, s.out, since), c.fx);
            const lean = mix(prev.fan, cue.fan, ease(since / (cue.nf || 4))) * (0.35 + 0.65 * s.out) + 0.04 * Math.sin(t * 0.4);
            const d = [s.side * lean, -1, -0.12], l = Math.hypot(...d);
            return { lens: s.p, dir: d.map(v => v / l), level: lv * fx * (RW < 700 ? 0.4 : 0.8) * lookFade };
        }) : [];
        return { c, beams, ups, show };
    }

    // ---------- Draw the light ----------
    const O = new Float32Array(MAXB * 4), D = new Float32Array(MAXB * 4), C = new Float32Array(MAXB * 3), LD = new Float32Array(MAXL * 3), LC = new Float32Array(MAXL * 3);
    function drawLight(t, st) {
        if (!gl) return;
        const spot = Math.min(aim.w, aim.h * 1.4) * 0.27, ref = Math.hypot(aim.x, aim.y - trussY, LOGO_Z);
        let n = 0;
        const add = (o, d, end, tan, col, lv) => { O.set([...o, end], n * 4); D.set([...d, tan], n * 4); C.set(col.map(v => v * lv), n * 3); n++; };
        for (const b of st.beams) {
            const down = b.dir[1] > 0.01 ? Math.min(6000, (floorY - b.lens[1]) / b.dir[1]) : 6000, past = b.hit ? 1 - b.hit.w : 1;
            add(b.lens, b.dir, mix(b.len * 1.02, down, past * past), spot / ref, b.col, b.level);
        }
        for (const s of st.ups) add(s.lens, s.dir, 1e5, 0.022, colNow, s.level);

        // Lasers fade away as the logo scrolls out of the hero
        const { cue, prev, lt, since, before } = st.c, scrollFade = clamp01(1 - window.scrollY / (RH * 0.45));
        const same = cue.laser === prev.laser, k = same ? 1 : ease(since / (cue.lf || 1.5));
        const on = st.show ? lookFade * scrollFade : 0, S = room(aim.x, aim.y - window.scrollY, LASER_Z);
        const main = pick ? ICE : GOLD, pairCol = [main, pick ? colNow : [1, 0.93, 0.8]];
        let m = 0, sheet = 0;
        const R = Math.max(RW, RH);
        for (const [name, lv, s] of [[prev.laser, same ? 0 : 1 - k, before], [cue.laser, k, same ? before : since]]) {
            if (name === 'sheet') sheet = lv;
            if (!name || lv * on < 0.004) continue;
            for (const b of laserLook(name, lt, s)) {
                if (m >= MAXL) break;
                const v = [Math.sin(b.a) * b.r * R, -Math.cos(b.a) * b.r * R, -LASER_Z - 300], l = Math.hypot(...v);
                LD.set(v.map(x => x / l), m * 3); LC.set(pairCol[b.c].map(x => x * lv * on * 1.15), m * 3); m++;
            }
        }
        gl.viewport(0, 0, rigCv.width, rigCv.height);
        gl.uniform2f(U.uRes, rigCv.width, rigCv.height); gl.uniform2f(U.uView, RW, RH);
        gl.uniform1f(U.uF, F); gl.uniform1f(U.uT, t % 4000); gl.uniform1f(U.uFloor, floorY);
        gl.uniform1f(U.uFloorOn, st.show ? scrollFade : 0);
        gl.uniform1f(U.uTextY, aim.y + aim.h * 0.62 - window.scrollY);
        gl.uniform1f(U.uSoft, Math.max(1.15, 0.9 * RW / rigCv.width));
        gl.uniform1f(U.uTruss, trussY);
        gl.uniform4fv(U.uO, O); gl.uniform4fv(U.uD, D); gl.uniform3fv(U.uC, C); gl.uniform1i(U.uNB, n);
        gl.uniform3fv(U.uS, S); gl.uniform3fv(U.uLD, LD); gl.uniform3fv(U.uLC, LC); gl.uniform1i(U.uNL, m);
        gl.uniform4f(U.uSheet, ...main, sheet * on);
        gl.uniform2f(U.uTilt, 0.44 + 0.07 * Math.sin(lt * 0.33), 0.92);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // ---------- Truss and moving heads, over the page ----------
    let trussCv = null;
    function bakeTruss() {
        trussCv = document.createElement('canvas');
        trussCv.width = topCv.width; trussCv.height = topCv.height;
        const c = trussCv.getContext('2d'), top = trussY - 21, bot = trussY - 3;
        c.scale(dpr, dpr); c.lineCap = 'round';
        const tube = (y, r, hi) => {
            const g = c.createLinearGradient(0, y - r, 0, y + r);
            g.addColorStop(0, '#0d0c0a'); g.addColorStop(0.35, hi); g.addColorStop(1, '#090807');
            c.fillStyle = g; c.fillRect(0, y - r, RW, r * 2);
        };
        const bays = Math.max(6, 2 * Math.round(RW / 68)), bay = RW / bays;   // even number: mirrored lacing
        const lace = (dx, col, w) => {
            c.strokeStyle = col; c.lineWidth = w; c.beginPath();
            for (let i = 0; i < bays; i++) {
                const x = i * bay, up = i % 2 === 0;
                c.moveTo(x + dx, up ? bot : top); c.lineTo(x + bay + dx, up ? top : bot);
            }
            c.stroke();
        };
        lace(0, '#1b1916', 1.6);                       // back face
        tube(top + 4, 1, '#26221c'); tube(bot - 4, 1, '#26221c');
        lace(bay / 2 - bay / 2, '#38322a', 2); lace(0.6, 'rgba(236,217,166,.13)', 0.7);
        tube(top, 2.4, '#5b5142'); tube(bot, 2.4, '#6b5f4b');
    }
    const css = (c, a) => `rgba(${c.map(v => Math.round(255 * Math.min(1, v))).join(',')},${a})`;
    function drawTop(st) {
        tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        tctx.globalCompositeOperation = 'source-over';
        tctx.clearRect(0, 0, RW, TOP_H);
        // Once scrolled, a dark band behind the truss keeps passing text from showing through
        const k = clamp01((window.scrollY - 20) / 80);
        if (k > 0) {
            const band = tctx.createLinearGradient(0, 0, 0, trussY + 66);
            band.addColorStop(0, `rgba(5,5,5,${0.95 * k})`); band.addColorStop(0.78, `rgba(5,5,5,${0.95 * k})`); band.addColorStop(1, 'rgba(5,5,5,0)');
            tctx.fillStyle = band; tctx.fillRect(0, 0, RW, trussY + 66);
        }
        if (!trussCv) bakeTruss();
        tctx.drawImage(trussCv, 0, 0, RW, TOP_H);

        const s = headScale();
        for (const b of st.beams) {
            const x = b.h.fx * RW, y = trussY + 22, lv = Math.min(1, b.level);
            const flat = Math.max(0.3, Math.hypot(b.dir[0], b.dir[1])), ang = Math.atan2(b.dir[1], b.dir[0]) - Math.PI / 2;
            tctx.save(); tctx.translate(x, y); tctx.scale(s, s);
            // Clamp and base
            tctx.fillStyle = '#080706'; tctx.fillRect(-3, -27, 6, 8);
            const base = tctx.createLinearGradient(0, -20, 0, -11);
            base.addColorStop(0, '#3a352d'); base.addColorStop(0.4, '#1d1a16'); base.addColorStop(1, '#0b0a08');
            tctx.fillStyle = base; tctx.beginPath(); tctx.roundRect(-14, -20, 28, 9, 2.5); tctx.fill();
            // Yoke
            const yoke = tctx.createLinearGradient(-14, 0, 14, 0);
            yoke.addColorStop(0, '#3a352d'); yoke.addColorStop(0.18, '#151310'); yoke.addColorStop(0.82, '#151310'); yoke.addColorStop(1, '#3a352d');
            tctx.fillStyle = yoke;
            tctx.beginPath(); tctx.roundRect(-14.5, -13, 4.5, 18, 2); tctx.roundRect(10, -13, 4.5, 18, 2); tctx.fill();
            // Head, shortened when it points towards or away from the viewer
            tctx.rotate(ang);
            const front = LENS * flat, back = -11 * flat, body = tctx.createLinearGradient(-9.5, 0, 9.5, 0);
            body.addColorStop(0, '#0c0b09'); body.addColorStop(0.3, '#575044'); body.addColorStop(0.6, '#26221c'); body.addColorStop(1, '#070605');
            tctx.fillStyle = body;
            tctx.beginPath(); tctx.moveTo(-7, back); tctx.quadraticCurveTo(0, back - 5, 7, back); tctx.lineTo(9.5, front); tctx.lineTo(-9.5, front); tctx.closePath(); tctx.fill();
            tctx.strokeStyle = 'rgba(0,0,0,.6)'; tctx.lineWidth = 0.8;
            tctx.beginPath(); for (const q of [0.2, 0.36, 0.52]) { const yy = mix(back, front, q); tctx.moveTo(-7.4, yy); tctx.lineTo(7.4, yy); } tctx.stroke();
            // Lens
            const ry = 2 + 6 * Math.sqrt(Math.max(0, 1 - flat * flat));
            tctx.fillStyle = '#050505'; tctx.beginPath(); tctx.ellipse(0, front, 9.5, ry + 1, 0, 0, 7); tctx.fill();
            tctx.fillStyle = '#23201b'; tctx.beginPath(); tctx.ellipse(0, front, 7.6, ry, 0, 0, 7); tctx.fill();
            if (lv > 0.01) {
                tctx.fillStyle = css(b.col.map(v => mix(v, 1, 0.65)), lv); tctx.beginPath(); tctx.ellipse(0, front, 7.6, ry, 0, 0, 7); tctx.fill();
                tctx.globalCompositeOperation = 'lighter';
                const gl = tctx.createRadialGradient(0, front, 0, 0, front, 44);
                gl.addColorStop(0, css(b.col, 0.6 * lv)); gl.addColorStop(0.22, css(b.col, 0.16 * lv)); gl.addColorStop(1, css(b.col, 0));
                tctx.fillStyle = gl; tctx.fillRect(-44, front - 44, 88, 88);
            }
            tctx.restore();
        }
    }

    // ---------- Light on the logo ----------
    // The logo itself is nearly dark; a bright copy shows where the beams land, in their colour
    const lit = document.getElementById('logo-light'), lctx = lit && lit.getContext('2d');
    const logoImg = document.querySelector('.brand-logo');
    let bright = null;
    function brightLogo(w, h) {
        if (bright && bright.width === w) return bright;
        bright = document.createElement('canvas'); bright.width = w; bright.height = h;
        const c = bright.getContext('2d');
        c.drawImage(logoImg, 0, 0, w, h);
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.4;
        c.drawImage(logoImg, 0, 0, w, h);
        return bright;
    }
    function lightLogo(st) {
        if (!lctx || !logoImg.complete || !logoImg.naturalWidth) return;
        const w = Math.round(lit.clientWidth * dpr), h = Math.round(lit.clientHeight * dpr);
        if (!w || !h) return;
        if (lit.width !== w || lit.height !== h) { lit.width = w; lit.height = h; }
        lctx.globalCompositeOperation = 'source-over';
        lctx.fillStyle = '#424242'; lctx.fillRect(0, 0, w, h);
        lctx.globalCompositeOperation = 'lighter';
        let sum = 0;
        for (const b of st.beams) {
            const lv = b.hit ? b.level * b.hit.w * b.hit.w : 0;
            if (lv < 0.004) continue;
            sum += lv;
            lctx.save();
            lctx.translate((0.5 + b.hit.u) * w, (0.5 + b.hit.v) * h);
            lctx.rotate(Math.atan2(b.dir[1], b.dir[0])); lctx.scale(1.35, 1);   // stretched: the beam lands at an angle
            const r = w * 0.44, col = b.col.map(v => mix(v, 1, 0.22)), g = lctx.createRadialGradient(0, 0, 0, 0, 0, r);
            g.addColorStop(0, css(col, 0.62 * lv)); g.addColorStop(0.55, css(col, 0.42 * lv)); g.addColorStop(1, css(col, 0));
            lctx.fillStyle = g; lctx.fillRect(-r, -r, r * 2, r * 2);
            lctx.restore();
        }
        lctx.globalCompositeOperation = 'multiply'; lctx.drawImage(brightLogo(w, h), 0, 0);
        lctx.globalCompositeOperation = 'destination-in'; lctx.drawImage(bright, 0, 0);
        lit.style.opacity = Math.min(1, sum * 1.2).toFixed(3);
    }

    // ---------- Run ----------
    let t0 = null;
    function frame(ms) {
        if (t0 === null) t0 = ms;
        const t = reduceMotion ? STILL : (ms - t0) / 1000;
        if (reduceMotion) { look = 'show'; lookFade = 1; } else { stepLook(t); stepColour(t); }
        const st = state(t);
        drawLight(t, st);
        drawTop(st);
        if (st.show && window.scrollY < hero.offsetHeight) lightLogo(st);
    }
    let running = false, raf = 0;
    function loop(ms) { watchSpeed(ms); frame(ms); raf = running ? requestAnimationFrame(loop) : 0; }
    function setRunning(on) {
        if (reduceMotion) return;
        if (on && !running) { running = true; raf = requestAnimationFrame(loop); }
        if (!on) { running = false; cancelAnimationFrame(raf); }
    }

    // Colour buttons on the truss
    const swatches = [...document.querySelectorAll('.rig-colors [data-colour]')];
    const markPick = () => swatches.forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.colour === pick)));
    // On small screens the buttons are folded to one: the first tap opens them, a choice or a tap elsewhere folds them
    const rack = document.querySelector('.rig-colors');
    const folds = window.matchMedia('(max-width: 1099px)');
    const fold = () => rack && rack.classList.remove('open');
    document.addEventListener('click', e => { if (rack && !rack.contains(e.target)) fold(); });
    window.addEventListener('scroll', fold, { passive: true });
    swatches.forEach(b => b.addEventListener('click', () => {
        if (folds.matches && !rack.classList.contains('open')) { rack.classList.add('open'); return; }
        fold();
        pick = +b.dataset.colour;
        try { localStorage.setItem('lightColour', String(pick)); } catch (e) {}
        markPick();
        if (reduceMotion) { colNow = COLOURS[pick].slice(); frame(0); }
    }));
    markPick();

    initGL();
    measure();
    window.addEventListener('resize', () => { measure(); if (reduceMotion) frame(0); });
    setInterval(measure, 1500); // the page can reflow as fonts load
    if (reduceMotion) {
        frame(0);
        logoImg.addEventListener('load', () => frame(0));
        window.addEventListener('scroll', () => requestAnimationFrame(() => frame(0)), { passive: true });
        return;
    }
    document.addEventListener('visibilitychange', () => setRunning(!document.hidden));
    setRunning(true);
})();
