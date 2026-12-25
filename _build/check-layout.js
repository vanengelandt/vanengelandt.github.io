// Open every page in a real browser on four screen sizes and look for layout mistakes.
// Run from the repository root:  npm install --no-save playwright && node _build/check-layout.js
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');

const ROOT = process.cwd();
const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2' };
const SIZES = [[1440, 900], [1100, 800], [768, 1024], [360, 740]];
const LANGS = ['', 'nl/', 'fr/', 'zh/', 'th/', 'vi/'];
const pages = ['404.html', ...LANGS.flatMap(l => ['index.html', 'mirrorball.html', 'verkoopsvoorwaarden.html', 'privacy.html'].map(p => l + p)),
    ...fs.readdirSync('blog').filter(f => f.endsWith('.html')).map(f => 'blog/' + f)];

const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    fs.readFile(file.endsWith('/') ? file + 'index.html' : file, (err, data) => {
        res.writeHead(err ? 404 : 200, { 'content-type': TYPES[file.split('.').pop()] || 'text/html' });
        res.end(data || '');
    });
});

async function check(browser, base, page, [width, height]) {
    const errors = [];
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const tab = await context.newPage();
    await tab.route(url => !url.href.startsWith(base), route => route.abort()); // no YouTube, no visitor counter
    tab.on('pageerror', e => errors.push('script error: ' + e.message));
    tab.on('response', r => { if (r.status() >= 400) errors.push('missing file: ' + r.url().slice(base.length)); });
    await tab.goto(base + page);
    await tab.evaluate(() => document.fonts.ready);
    errors.push(...await tab.evaluate(() => {
        const out = [], width = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth > width) out.push(`page is ${document.documentElement.scrollWidth - width}px too wide`);
        const lines = el => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].filter(b => b.width > 1).map(b => Math.round(b.top / 8))).size; };
        for (const el of document.querySelectorAll('.nav-links a')) if (el.offsetWidth && lines(el) > 1) out.push(`menu item on two lines: ${el.textContent.trim()}`);
        for (const el of document.querySelectorAll('h1, h2, h3, .btn')) {
            const b = el.getBoundingClientRect();
            if (b.width && !el.closest('[data-3d], .work-track') && (b.left < -1 || b.right > width + 1)) out.push(`runs off the screen: ${el.textContent.trim().slice(0, 40)}`);
        }
        const rack = document.querySelector('.rig-colors');
        if (rack && width < 1100 && rack.offsetHeight > 60) out.push('colour buttons are not folded on a small screen');
        return out;
    }));
    await context.close();
    return errors.map(e => `${page} at ${width}px: ${e}`);
}

server.listen(0, async () => {
    const base = `http://localhost:${server.address().port}/`;
    const browser = await chromium.launch();
    const jobs = pages.flatMap(p => SIZES.map(s => [p, s]));
    const total = jobs.length, errors = [];
    await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) errors.push(...await check(browser, base, ...jobs.shift())); }));
    await browser.close();
    server.close();
    console.log(errors.length ? errors.join('\n') : `Layout is good: ${pages.length} pages, ${total} screens checked.`);
    process.exitCode = errors.length ? 1 : 0;
});
