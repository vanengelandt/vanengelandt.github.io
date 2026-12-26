# Building the language pages

Edit `index.html` (English), `_build/terms-template.html`, `i18n/terms.<lang>.json`, `_build/privacy-template.html`, `i18n/privacy.<lang>.json` or the strings in `js/i18n.js`, then run from the repository root:

    python3 _build/build.py

It writes `/nl/`, `/fr/`, `/zh/`, `/th/`, `/vi/`, the root terms page and `sitemap.xml`, and refreshes the `?v=` stamps on CSS and JS links. Commit the generated files too: GitHub Pages serves them as they are.

# Blog

Write a post as `_build/posts/<slug>.md`: front matter (`title`, `description`, `date`, `tag`, `lead`) then Markdown with tables. Then run:

    pip install markdown        (once)
    python3 _build/blog.py

It writes `blog/<slug>.html`, the `blog/index.html` overview and the blog entries in `sitemap.xml`. The blog is English only; `build.py` keeps the blog pages in the sitemap when it rebuilds.

`blog.py` also puts the three newest posts on the English home page (between the `blog:start` / `blog:end` markers). Run `python3 _build/build.py` afterwards so the language pages get them too.

# Check for mistakes

GitHub runs these checks on every pull request (`.github/workflows/check.yml`). To run them yourself:

    python3 _build/check.py            links, translations, company details
    node _build/check-layout.js        every page in a browser on four screen sizes

The address, VAT number, IBAN and email are written at the top of `_build/check.py`. Change them there first if they ever change.

# Photo in "About"

Replace `images/about/peter-event-services-1200.jpg` (1200x1500) and `peter-event-services-700.jpg` (700x875). Remove the location data from a phone photo first. Give a new photo a new file name, here and in `index.html`, or phones may keep showing the old one.
