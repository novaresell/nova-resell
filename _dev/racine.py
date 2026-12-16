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

# ---- Guides (pages de référencement) : _dev/guides/<adresse>.html → <racine>/<adresse>/index.html
import json, html as H, datetime
STORE = 'https://chromewebstore.google.com/detail/ahnbljlkhdpenpchhamlgppappcknbcj'
TODAY = datetime.date.today().isoformat()
guides = []
for g in sorted((src / '_dev' / 'guides').glob('*.html')):
    raw = g.read_text(encoding='utf-8')
    meta = json.loads(re.match(r'<!--(.*?)-->', raw, re.S).group(1)); body = raw.split('-->', 1)[1].strip()
    slug = g.stem; url = f'{ROOT}{slug}/'; guides.append((slug, meta))
faq_ld = lambda body: [{"@type": "Question", "name": H.unescape(q), "acceptedAnswer": {"@type": "Answer", "text": H.unescape(re.sub(r'<[^>]+>', '', a))}}
                       for q, a in re.findall(r'<details><summary>(.*?)</summary><p>(.*?)</p></details>', body, re.S)]
nav = ''.join(f'<a href="/{s}/">{H.escape(m["crumb"])}</a>' for s, m in guides)
CSS = """:root{--nuit:#15133A;--encre:#1F1C4E;--trait:#2F2B6B;--anneau:#7C6DFF;--anneau-clair:#A79CFF;--kraft:#D9AE7E;--lait:#F3F1FF;--brume:#ABA6D6;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--nuit);color:var(--lait);font:17px/1.65 Figtree,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--anneau-clair);text-underline-offset:3px}.wrap{max-width:760px;margin:0 auto;padding:0 max(20px,env(safe-area-inset-left))}
header{border-bottom:1px solid var(--trait)}header .wrap{max-width:1100px;display:flex;align-items:center;gap:16px;padding-block:12px}
.logo{display:flex;align-items:center;gap:10px;color:var(--lait);text-decoration:none;font:800 19px "Bricolage Grotesque",system-ui,sans-serif}.logo img{width:34px;height:34px;border-radius:9px}
.btn{display:inline-block;padding:12px 20px;border-radius:999px;background:var(--anneau);color:#fff;font-weight:700;text-decoration:none}header .btn{margin-left:auto;font-size:15px}
.crumbs{font-size:14px;color:var(--brume);margin:28px 0 10px}.crumbs a{color:var(--brume)}
h1,h2{font-family:"Bricolage Grotesque",system-ui,sans-serif;letter-spacing:-.02em;line-height:1.1}h1{font-size:clamp(34px,6vw,52px);margin:0 0 18px}h2{font-size:clamp(24px,3.4vw,32px);margin:44px 0 12px}
.lead{font-size:20px;color:var(--brume)}li{margin:6px 0}b{color:#fff}
details{border:1px solid var(--trait);border-radius:14px;padding:14px 18px;margin:10px 0;background:var(--encre)}summary{cursor:pointer;font-weight:700}details p{margin:10px 0 0;color:var(--brume)}
.cta{margin:52px 0;padding:28px;border-radius:20px;background:var(--encre);border:1px solid var(--trait)}.cta p{margin:0 0 16px}
footer{border-top:1px solid var(--trait);padding:28px 0 44px;color:var(--brume);font-size:14px}footer nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px}footer a{color:var(--brume)}"""
for slug, meta in guides:
    body = (src / '_dev' / 'guides' / f'{slug}.html').read_text(encoding='utf-8').split('-->', 1)[1].strip()
    url = f'{ROOT}{slug}/'; esc = lambda x: H.escape(x, False).replace('"', '&quot;'); t, d = esc(meta['title']), esc(meta['description'])
    ld = [{"@context": "https://schema.org", "@type": "Article", "headline": meta['h1'], "description": meta['description'], "inLanguage": "fr",
           "mainEntityOfPage": url, "image": f"{ROOT}nova-resell/img/promo-poster.jpg", "datePublished": meta.get('date', '2026-12-15'), "dateModified": TODAY,
           "author": {"@type": "Organization", "name": "Nova Resell", "url": ROOT}, "publisher": {"@type": "Organization", "name": "Nova Resell", "logo": {"@type": "ImageObject", "url": f"{ROOT}nova-resell/icon-512.png"}}},
          {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
              {"@type": "ListItem", "position": 1, "name": "Nova Resell", "item": ROOT}, {"@type": "ListItem", "position": 2, "name": meta['crumb'], "item": url}]}]
    fq = faq_ld(body)
    if fq: ld.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": fq})
    page = f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{t}</title>
<meta name="description" content="{d}">
<meta name="robots" content="index, follow, max-image-preview:large">
<link rel="canonical" href="{url}">
<link rel="icon" href="/nova-resell/icon-192.png">
<meta name="theme-color" content="#15133A">
<meta property="og:type" content="article"><meta property="og:site_name" content="Nova Resell"><meta property="og:locale" content="fr_FR">
<meta property="og:title" content="{t}"><meta property="og:description" content="{d}"><meta property="og:url" content="{url}">
<meta property="og:image" content="{ROOT}nova-resell/img/promo-poster.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;700&family=Bricolage+Grotesque:opsz,wght@12..96,800&display=swap" rel="stylesheet">
<style>{CSS}</style>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<header><div class="wrap"><a class="logo" href="/"><img src="/nova-resell/icon-192.png" alt="" width="34" height="34">Nova Resell</a><a class="btn" href="{STORE}" target="_blank" rel="noopener">Ajouter à Chrome</a></div></header>
<main class="wrap">
<nav class="crumbs" aria-label="Fil d'Ariane"><a href="/">Nova Resell</a> › {H.escape(meta['crumb'])}</nav>
<article>
<h1>{H.escape(meta['h1'])}</h1>
{body}
</article>
<div class="cta"><p><b>Nova Resell</b> : le bot Vinted gratuit avec IA. Annonces depuis tes photos, republication, réponses, offres aux favoris, bordereaux.</p><a class="btn" href="{STORE}" target="_blank" rel="noopener">Ajouter Nova à Chrome</a> &nbsp; <a href="/">Découvrir Nova</a></div>
</main>
<footer><div class="wrap">© 2026 Nova Resell, outil indépendant sans lien avec Vinted · <a href="mailto:contact.novaresell@gmail.com">contact.novaresell@gmail.com</a>
<nav aria-label="Guides"><a href="/">Accueil</a>{nav}<a href="/nova-resell/aide.html">Aide</a><a href="/nova-resell/telephone.html">Mode téléphone</a></nav></div></footer>
</body>
</html>
'''
    (out / slug).mkdir(exist_ok=True); (out / slug / 'index.html').write_text(page, encoding='utf-8')

# Politique de confidentialité à l'adresse courte /confidentialite/ (adresse donnée au Chrome Web Store)
(out / 'confidentialite').mkdir(exist_ok=True)
(out / 'confidentialite' / 'index.html').write_text((src / 'confidentialite.html').read_text(encoding='utf-8'), encoding='utf-8')

# Sitemap complet (accueil + guides + pages utiles servies depuis /nova-resell/)
urls = [(ROOT, '1.0')] + [(f'{ROOT}{s}/', '0.8') for s, _ in guides] + [(f'{ROOT}confidentialite/', '0.3')] + [(f'{ROOT}nova-resell/{p}', pr) for p, pr in
        [('aide.html', '0.7'), ('telephone.html', '0.7'), ('conditions.html', '0.3'), ('vente.html', '0.3')]]
(out / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ''.join(f'  <url><loc>{u}</loc><lastmod>{TODAY}</lastmod><priority>{p}</priority></url>\n' for u, p in urls) + '</urlset>\n', encoding='utf-8')
(out / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {ROOT}sitemap.xml\n', encoding='utf-8')
print('guides :', ', '.join(s for s, _ in guides))
