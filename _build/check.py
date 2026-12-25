"""Look for mistakes in the built pages. Run from the repository root:  python3 _build/check.py

Checks links, anchors and images, translations that are missing, and that the
company details are the same everywhere. Needs: pip install beautifulsoup4
"""
import glob, json, os, re, subprocess, sys
from urllib.parse import unquote, urlparse

from bs4 import BeautifulSoup

SITE = 'https://vanengelandt.net/'
ADDRESS = 'Plaatsweg 17, 8560 Gullegem (Wevelgem)'
VAT = 'BE0671.817.248'
IBAN = 'BE33 0689 3189 0646'
EMAIL = 'info@vanengelandt.net'
LANGS = ['en', 'nl', 'fr', 'zh', 'th', 'vi']

errors = []


def error(page, text):
    errors.append(f'{page}: {text}')


def target(page, link):
    """The file in this repository that a link points to, or None for another website."""
    if link.startswith(SITE):
        link = '/' + link[len(SITE):]
    parts = urlparse(link)
    if parts.scheme or link.startswith('//'):
        return None
    path = unquote(parts.path)
    if not path:
        return page
    path = path.lstrip('/') if path.startswith('/') else os.path.join(os.path.dirname(page), path)
    path = os.path.normpath(path) if path else '.'
    return os.path.normpath(os.path.join(path, 'index.html')) if os.path.isdir(path) else path


def links(soup):
    for tag, attr in (('a', 'href'), ('link', 'href'), ('img', 'src'), ('script', 'src'), ('button', 'data-full')):
        for el in soup.find_all(tag):
            if el.get(attr):
                yield el[attr]
    for el in soup.find_all(srcset=True):
        for part in el['srcset'].split(','):
            yield part.split()[0]


def check_pages():
    pages = [p for p in glob.glob('**/*.html', recursive=True) if not p.startswith('_')]
    soups = {p: BeautifulSoup(open(p, encoding='utf-8').read(), 'html.parser') for p in pages}
    ids = {p: [e['id'] for e in s.find_all(id=True)] for p, s in soups.items()}
    for page, soup in soups.items():
        for i in {i for i in ids[page] if ids[page].count(i) > 1}:
            error(page, f'the id "{i}" is used more than once')
        for link in links(soup):
            file = target(page, link)
            if file is None:
                if link.startswith('http://'):
                    error(page, f'unsafe http link {link}')
                continue
            if not os.path.exists(file):
                error(page, f'broken link {link}')
            elif urlparse(link).fragment and file in ids and urlparse(link).fragment not in ids[file]:
                error(page, f'link to a missing section {link}')
        for img in soup.find_all('img'):
            if img.get('alt') is None:
                error(page, f'image without alt text {img.get("src")}')
        for data in soup.find_all('script', type='application/ld+json'):
            try:
                json.loads(data.string)
            except ValueError as e:
                error(page, f'search data is not valid JSON: {e}')
        if page == 'indexnew.html':  # only forwards to the home page
            continue
        if not (soup.title and soup.title.text.strip()):
            error(page, 'no title')
        if not (soup.find('meta', attrs={'name': 'description'}) or {}).get('content'):
            error(page, 'no description')
        if len(soup.find_all('h1')) != 1:
            error(page, 'needs exactly one main heading')
        for el in soup.find_all(attrs={'data-i18n': True}):
            if not el.get_text(strip=True) and el['data-i18n'] != 'terms.notice':
                error(page, f'empty text {el["data-i18n"]}')


def check_company():
    files = [f for f in subprocess.check_output(['git', 'ls-files', '-co', '--exclude-standard'], text=True).split('\n')
             if f.endswith(('.html', '.json', '.js', '.py', '.md')) and f != '_build/check.py' and os.path.exists(f)]
    for f in files:
        s = open(f, encoding='utf-8').read()
        for m in re.finditer(r'Plaatsweg 17, ', s):
            if not s.startswith(ADDRESS, m.start()):
                error(f, f'address is not "{ADDRESS}": {s[m.start():m.start() + 45]!r}')
        for m in re.finditer(r'BE\s?0671[\d. ]*\d', s):
            if re.sub(r'\D', '', m.group(0)) != re.sub(r'\D', '', VAT):
                error(f, f'VAT number is not {VAT}: {m.group(0)}')
        for m in re.finditer(r'BE33[\d ]*\d', s):
            if m.group(0).replace(' ', '') != IBAN.replace(' ', ''):
                error(f, f'IBAN is not {IBAN}: {m.group(0)}')
        for m in re.finditer(r'mailto:([^?"\\\']+)', s):
            if m.group(1) != EMAIL:
                error(f, f'email is not {EMAIL}: {m.group(1)}')


def flat(value, key=''):
    if isinstance(value, dict):
        return {k2: v2 for k, v in value.items() for k2, v2 in flat(v, f'{key}/{k}').items()}
    if isinstance(value, list):
        return {k2: v2 for i, v in enumerate(value) for k2, v2 in flat(v, f'{key}/{i}').items()}
    return {key: value}


def check_translations():
    sets = {'js/i18n.js': json.loads(subprocess.check_output(['node', '-e', '''
const s = require("fs").readFileSync("js/i18n.js", "utf8");
const m = s.match(/const T = (\\{[\\s\\S]*?\\n    \\});/);
process.stdout.write(JSON.stringify(eval("(" + m[1] + ")")));
''']))}
    for name in ('terms', 'mirrorball', 'privacy'):
        sets[f'i18n/{name}'] = {l: json.load(open(f'i18n/{name}.{l}.json', encoding='utf-8')) for l in LANGS}
    for name, texts in sets.items():
        want = flat(texts['en'])
        for lang in LANGS:
            have = flat(texts[lang])
            for k in sorted(set(want) ^ set(have)):
                error(name, f'{lang}: {k} is in only one of English and {lang}')
            for k, v in have.items():
                if v == '' and not (lang == 'nl' and k == '/terms.notice'):
                    error(name, f'{lang}: {k} is empty')
    # Dutch speaks to clients with "u", also for the plugin. The AI prompt example speaks to Claude.
    for name in ('js/i18n.js', 'i18n/mirrorball', 'i18n/privacy'):
        for k, v in flat(sets[name]['nl']).items():
            if re.search(r'\b(je|jij|jouw|jullie)\b', v, re.I):
                error(name, f'nl: {k} says "je", the site uses "u"')


check_pages()
check_company()
check_translations()
print('\n'.join(errors) if errors else 'No mistakes found.')
sys.exit(bool(errors))
