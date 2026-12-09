#!/usr/bin/env python3
"""Fabrique le site de la racine https://novaresell.github.io/ (dépôt novaresell/novaresell.github.io)
à partir de decouvrir.html. Usage : python3 _dev/racine.py <dossier du dépôt racine>
Les images, l'aide, l'appli téléphone… restent servies depuis /nova-resell/."""
import re, sys, pathlib, shutil
src = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
ROOT = 'https://novaresell.github.io/'
s = (src / 'decouvrir.html').read_text(encoding='utf-8')
s = s.replace('href="decouvrir.html"', 'href="/"')
s = s.replace(ROOT + 'nova-resell/decouvrir.html', ROOT)          # canonical, og:url, JSON-LD
def fix(m):
    attr, url = m.group(1), m.group(2)
    if re.match(r'(https?:|#|/|mailto:|data:)', url): return m.group(0)
    return f'{attr}="/nova-resell/{"" if url in ("./", "") else url}"'
s = re.sub(r'\b(href|src)="([^"]*)"', fix, s)
s = s.replace("fetch('nova-config.json", "fetch('/nova-resell/nova-config.json")
(out / 'index.html').write_text(s, encoding='utf-8')
(out / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {ROOT}sitemap.xml\nSitemap: {ROOT}nova-resell/sitemap.xml\n', encoding='utf-8')
(out / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>{ROOT}</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n', encoding='utf-8')
shutil.copy(src / 'googlef89f9b1e482b24fe.html', out / 'googlef89f9b1e482b24fe.html')
(out / '.nojekyll').write_text('')
print('ok :', ', '.join(p.name for p in sorted(out.iterdir())))
