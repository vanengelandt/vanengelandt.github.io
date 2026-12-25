// Scroll-driven 3D: every [data-3d] element gets --p (0 → 1) as its block scrolls into view.
// The values glide after the scroll position, so a mouse wheel moves the page like a camera
// on a dolly instead of in steps. Leaving the hero, the logo comes past the viewer while the
// text sinks back into the dark; giant outlined words slide past. Cards with [data-tilt] lean
// towards the pointer.
(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const header = document.querySelector('.site-header');
    const heroInner = document.querySelector('[data-hero-out]');
    const hero = heroInner && heroInner.closest('section');
    const heroParts = heroInner ? [...heroInner.children] : [];
    const cue = document.querySelector('.scroll-cue');
    const ghosts = [...document.querySelectorAll('[data-ghost]')];

    const items = [...document.querySelectorAll('[data-3d]')];
    if (!reduce) root.classList.add('js');

    const clamp = v => Math.max(0, Math.min(1, v));
    const ease = t => t * t * (3 - 2 * t) * 0.35 + (1 - Math.pow(1 - t, 3)) * 0.65;

    // Everything that moves is a smoothed value: .now follows .to
    const itemState = items.map(el => ({ el, now: 0, to: 0, side: 0, set: -1 }));
    const heroState = { now: 0, to: 0, set: -1 };
    const ghostState = ghosts.map(el => ({ el, now: null, to: null, set: null }));

    // The centre of a row lands first and its two sides follow together
    function layout() {
        const mid = window.innerWidth / 2;
        for (const s of itemState) {
            const r = (s.el.parentElement || s.el).getBoundingClientRect(), off = (r.left + r.width / 2 - mid) / window.innerWidth;
            s.side = Math.min(1, Math.abs(off) / 0.36);
            if (Math.abs(off) < 0.04) delete s.el.dataset.side; else s.el.dataset.side = off < 0 ? 'left' : 'right';
        }
    }

    // Where everything should be for the current scroll position
    function aim() {
        const vh = window.innerHeight;
        if (header && !header.classList.contains('solid')) header.classList.toggle('scrolled', window.scrollY > 40);
        if (reduce) return;
        const left = root.scrollHeight - vh - window.scrollY;   // near the end of the page everything has landed
        for (const s of itemState) {
            // Measure the untransformed parent so the element's own 3D motion doesn't feed back
            const r = (s.el.parentElement || s.el).getBoundingClientRect();
            const start = vh * (1 - 0.1 * s.side), end = vh * (0.56 - 0.1 * s.side);
            s.to = left < 4 ? 1 : clamp((start - r.top) / (start - end));
        }
        if (hero) heroState.to = clamp(window.scrollY / (hero.offsetHeight * 0.8));
        for (const s of ghostState) {
            const r = s.el.parentElement.getBoundingClientRect();
            if (r.bottom < -vh || r.top > vh * 2) continue;
            const dir = parseFloat(s.el.dataset.ghost || 1) || 1;
            const t = (vh - r.top) / (vh + r.height);          // 0 entering, 1 leaving
            const span = s.el.scrollWidth * 0.7 + window.innerWidth * 0.1;
            s.to = (dir > 0 ? 0.3 - t : t - 0.7) * span;
            if (s.now === null) s.now = s.to;
        }
    }

    function draw() {
        for (const s of itemState) {
            const p = +ease(s.now).toFixed(4);
            if (p === s.set) continue;
            s.set = p; s.el.style.setProperty('--p', p);
        }
        if (hero && heroState.now !== heroState.set) {
            const out = heroState.set = heroState.now;
            heroParts.forEach((el, i) => {
                if (i === 0) {
                    // The logo comes forward, past the viewer
                    el.style.transform = out ? `translate3d(0, ${-out * 40}px, ${out * 460}px) rotateX(${-out * 10}deg)` : '';
                    el.style.opacity = (1 - out * 1.7).toFixed(3);
                } else {
                    // The text sinks back into the room, each line a little deeper than the one above
                    const k = 1 + i * 0.25;
                    el.style.transform = out ? `translate3d(0, ${out * 90 * k}px, ${-out * 420 * k}px) rotateX(${out * 14}deg)` : '';
                    el.style.opacity = (1 - out * (1.15 + i * 0.1)).toFixed(3);
                }
            });
            if (cue) cue.style.opacity = (1 - out * 5).toFixed(3);
        }
        for (const s of ghostState) {
            if (s.now === null || s.now === s.set) continue;
            s.set = s.now; s.el.style.setProperty('--g', s.now.toFixed(1));
        }
    }

    let raf = 0, last = 0;
    function tick(ms) {
        const k = last ? 1 - Math.exp(-Math.min(0.1, Math.max(0.001, (ms - last) / 1000)) * 9) : 0.14;
        last = ms;
        aim();
        let moving = false;
        const glide = (s, eps) => {
            if (s.now === null || s.now === s.to) return;
            const d = s.to - s.now;
            if (Math.abs(d) < eps) s.now = s.to; else { s.now += d * k; moving = true; }
        };
        itemState.forEach(s => glide(s, 0.0008)); glide(heroState, 0.0008); ghostState.forEach(s => glide(s, 0.3));
        draw();
        raf = moving ? requestAnimationFrame(tick) : 0;
        if (!moving) last = 0;
    }
    const wake = () => { if (reduce) aim(); else if (!raf) raf = requestAnimationFrame(tick); };
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', () => { layout(); wake(); });
    window.addEventListener('load', () => { layout(); wake(); });
    layout(); aim();
    if (!reduce) {
        // First paint: no gliding in from zero, the page starts where it is
        itemState.forEach(s => { s.now = s.to; }); heroState.now = heroState.to;
        draw();
    }

    if (reduce || !window.matchMedia('(hover: hover)').matches) return;
    document.querySelectorAll('[data-tilt]').forEach(card => {
        card.addEventListener('pointermove', e => {
            const r = card.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
            card.style.setProperty('--tx', (x * 8).toFixed(2) + 'deg');
            card.style.setProperty('--ty', (-y * 8).toFixed(2) + 'deg');
            card.style.setProperty('--mx', ((x + 0.5) * 100).toFixed(1) + '%');
            card.style.setProperty('--my', ((y + 0.5) * 100).toFixed(1) + '%');
        });
        card.addEventListener('pointerleave', () => {
            card.style.setProperty('--tx', '0deg');
            card.style.setProperty('--ty', '0deg');
        });
    });
})();
