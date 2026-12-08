"""Static site generator (stdlib only). Usage: python build.py
Writes HTML, sitemap.xml, robots.txt, llms.txt, llms-full.txt into public/."""
import html
import json
import pathlib

from content import BASE, EMAIL, EN, PLAY, PRIVACY, PRIVACY_UPDATED, TR

OUT = pathlib.Path(__file__).resolve().parent / "public"
E = html.escape
PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.6v18.8a1 1 0 0 0 1.5.9l15-9.4a1 1 0 0 0 0-1.7L5.5 1.7A1 1 0 0 0 4 2.6z"/></svg>'
IMG = "assets/img/"


def pic(root, name, alt, w, h, cls="", eager=False):
    load = 'fetchpriority="high"' if eager else 'loading="lazy" decoding="async"'
    return (f'<picture><source srcset="{root}{IMG}{name}.webp" type="image/webp">'
            f'<img src="{root}{IMG}{name}.png" alt="{E(alt)}" width="{w}" height="{h}" {load}{cls}></picture>')


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "</script>"


def head(t, root, canonical, title, desc, alt_links, og_image, locale, lang, extra=""):
    alts = "".join(f'<link rel="alternate" hreflang="{h}" href="{u}">' for h, u in alt_links)
    return f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<meta name="theme-color" content="#F6F5F1">
<link rel="canonical" href="{canonical}">
{alts}
<link rel="icon" type="image/png" sizes="48x48" href="{root}{IMG}favicon-48.png">
<link rel="apple-touch-icon" href="{root}{IMG}apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="QSlice">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{canonical}">
<meta property="og:image" content="{og_image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="509">
<meta property="og:locale" content="{locale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{E(title)}">
<meta name="twitter:description" content="{E(desc)}">
<meta name="twitter:image" content="{og_image}">
<link rel="stylesheet" href="{root}assets/site.css">
{extra}
</head>
"""


def header(t, root, active_lang, privacy_href, home_href):
    n = t["nav"]
    sw = (f'<span class="lang" role="group" aria-label="{t["lang_label"]}">'
          + (f'<span aria-current="true">EN</span><a href="{root}tr/" hreflang="tr" lang="tr">TR</a>' if active_lang == "en"
             else f'<a href="{root}" hreflang="en" lang="en">EN</a><span aria-current="true">TR</span>')
          + "</span>")
    home = "" if home_href is None else home_href
    return f"""<body>
<a class="skip" href="#main">{t["skip"]}</a>
<header class="top"><div class="wrap bar">
<a class="brand" href="{root if active_lang == 'en' else root + 'tr/'}"><img src="{root}{IMG}icon-96.png" width="32" height="32" alt="" ><span>QSlice</span></a>
<nav class="main" aria-label="{t["menu_label"]}">
<a href="{home}#features">{n["features"]}</a><a href="{home}#how">{n["how"]}</a><a href="{home}#exams">{n["exams"]}</a><a href="{home}#faq">{n["faq"]}</a><a href="{privacy_href}">{n["privacy"]}</a>
{sw}
<a class="btn btn-primary" href="{PLAY}" rel="noopener">{t["cta_short"]}</a>
</nav></div></header>
"""


def footer(t, root):
    home_en, home_tr = root, root + "tr/"
    return f"""<footer class="foot"><div class="wrap">
<div class="cols">
<div><h2>{t["foot_pub"]}</h2><p><strong>Demrivo</strong><br>Muhammed Esat Demir</p></div>
<div><h2>{t["foot_app"]}</h2><p class="mono">com.demrivo.qslice</p><p><a href="{PLAY}" rel="noopener">Google Play</a></p></div>
<div><h2>{t["foot_contact"]}</h2><p><a href="mailto:{EMAIL}">{EMAIL}</a></p></div>
<div><h2>{t["foot_links"]}</h2><ul><li><a href="{root}privacy/">{t["foot_legal"]}</a></li><li><a href="{home_en}" hreflang="en" lang="en">English site</a></li><li><a href="{home_tr}" hreflang="tr" lang="tr">Türkçe site</a></li><li><a href="{root}llms.txt">llms.txt</a></li></ul></div>
</div>
<p class="small">© 2026 Demrivo. {t["foot_note"]}</p>
</div></footer>
</body></html>
"""


def landing(t):
    root = "./" if t["lang"] == "en" else "../"
    url = BASE + t["path"]
    en_url, tr_url = BASE + "/", BASE + "/tr/"
    alts = [("en", en_url), ("tr", tr_url), ("x-default", en_url)]
    lang = t["lang"]
    og = f"{BASE}/{IMG}{lang}-og.jpg"
    shots = [f"{BASE}/{IMG}{lang}-shot-{i}.png" for i in range(1, 6)]

    graph = {"@context": "https://schema.org", "@graph": [
        {"@type": "SoftwareApplication", "@id": url + "#app", "name": "QSlice", "applicationCategory": "EducationalApplication",
         "operatingSystem": "Android", "description": t["sw_desc"], "inLanguage": ["en", "tr"], "url": url, "downloadUrl": PLAY,
         "installUrl": PLAY, "softwareVersion": "1.2.1", "image": og, "screenshot": shots, "featureList": t["feature_list"],
         "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}, "publisher": {"@id": BASE + "/#org"}},
        {"@type": "Organization", "@id": BASE + "/#org", "name": "Demrivo", "url": BASE + "/", "email": EMAIL,
         "founder": {"@type": "Person", "name": "Muhammed Esat Demir"}, "logo": f"{BASE}/{IMG}icon-192.png"},
        {"@type": "FAQPage", "@id": url + "#faq", "inLanguage": t["lang"], "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in t["faq"]]},
        {"@type": "HowTo", "@id": url + "#howto", "name": t["howto_name"], "inLanguage": t["lang"], "tool": [{"@type": "HowToTool", "name": "Android"}],
         "step": [{"@type": "HowToStep", "position": i + 1, "name": n, "text": d, "url": f"{url}#how"} for i, (n, d) in enumerate(t["steps"])]},
        {"@type": "WebPage", "@id": url, "name": t["title"], "inLanguage": t["lang"], "isPartOf": {"@type": "WebSite", "name": "QSlice", "url": BASE + "/"},
         "about": {"@id": url + "#app"}},
    ]}

    out = head(t, root, url, t["title"], t["desc"], alts, og, t["locale"], t["lang"], ld(graph))
    out += header(t, root, lang, root + "privacy/", "")
    badges = "".join(f"<li>{E(b)}</li>" for b in t["badges"])
    out += f"""<main id="main">
<div class="wrap">
<section class="hero" aria-labelledby="h1">
<div>
<p class="kicker">{t["kicker"]}</p>
<h1 id="h1">{E(t["h1"])}</h1>
<p class="lead">{E(t["lead"])}</p>
<ul class="badges">{badges}</ul>
<div class="cta"><a class="btn btn-primary" href="{PLAY}" rel="noopener">{PLAY_ICON}{t["cta"]}</a><a class="btn btn-ghost" href="#how">{t["nav"]["how"]}</a></div>
</div>
<div class="shots">
<figure>{pic(root, f"{lang}-shot-1", t["shots_alt"][0], 480, 860, eager=True)}</figure>
<figure>{pic(root, f"{lang}-shot-3", t["shots_alt"][2], 480, 860, eager=True)}</figure>
</div>
</section>
</div>
<div class="wrap"><figure style="margin:0;border:1px solid var(--rule);border-radius:14px;overflow:hidden">{pic(root, f"{lang}-feature", t["hero_alt"], 1200, 509)}</figure></div>

<div class="wrap">
<section class="s" id="how" aria-labelledby="how-h"><article>
<header class="s-head"><p class="kicker">{t["how_kicker"]}</p><h2 id="how-h">{E(t["how_h"])}</h2><p class="answer">{E(t["how_answer"])}</p></header>
<ol class="steps">
""" + "".join(f'<li><span class="n">0{i+1}</span><h3>{E(n)}</h3><p>{E(d)}</p></li>' for i, (n, d) in enumerate(t["steps"])) + f"""
</ol></article></section>

<section class="s" id="features" aria-labelledby="feat-h"><article>
<header class="s-head"><p class="kicker">{t["feat_kicker"]}</p><h2 id="feat-h">{E(t["feat_h"])}</h2><p class="answer">{E(t["feat_answer"])}</p></header>
<div class="grid">
""" + "".join(f'<div class="card{" ok" if k in ("Privacy", "Gizlilik") else ""}"><p class="tag">{E(k)}</p><h3>{E(n)}</h3><p>{E(d)}</p></div>' for k, n, d in t["features"]) + f"""
</div></article></section>

<section class="s" aria-labelledby="shots-h">
<header class="s-head"><h2 id="shots-h">{E(t["shots_h"])}</h2></header>
<div class="scroller" tabindex="0" role="group" aria-labelledby="shots-h">
""" + "".join(f'<figure>{pic(root, f"{lang}-shot-{i+1}", a, 480, 860)}</figure>' for i, a in enumerate(t["shots_alt"])) + f"""
</div></section>

<section class="s" id="exams" aria-labelledby="exams-h"><article>
<header class="s-head"><p class="kicker">{t["exams_kicker"]}</p><h2 id="exams-h">{E(t["exams_h"])}</h2><p class="answer">{E(t["exams_answer"])}</p></header>
<ul class="chips">""" + "".join(f'<li{" class=mono" if lang == "tr" and len(x) < 6 else ""}>{E(x)}</li>' for x in t["exams"]) + f"""</ul>
</article></section>

<section class="s" id="privacy" aria-labelledby="priv-h"><article>
<header class="s-head"><p class="kicker">{t["privacy_kicker"]}</p><h2 id="priv-h">{E(t["privacy_h"])}</h2><p class="answer">{E(t["privacy_answer"])}</p></header>
<div class="ledger">""" + "".join(f'<div><span>{E(a)}</span><b class="{c}">{E(b)}</b></div>' for a, b, c in t["ledger"]) + f"""</div>
<p style="margin-top:20px"><a href="{root}privacy/">{t["privacy_link"]} →</a></p>
</article></section>

<section class="s" id="faq" aria-labelledby="faq-h"><article>
<header class="s-head"><p class="kicker">{t["faq_kicker"]}</p><h2 id="faq-h">{E(t["faq_h"])}</h2></header>
<div class="faq">
""" + "".join(f'<details><summary><h3 style="font:inherit;letter-spacing:0;color:inherit">{E(q)}</h3></summary><div class="a"><p>{E(a)}</p></div></details>' for q, a in t["faq"]) + """
</div></article></section>
</div>
</main>
"""
    out += footer(t, root)
    return out


def privacy_page():
    root = "../"
    url = BASE + "/privacy/"
    t = EN
    title = "QSlice Privacy Policy / Gizlilik Politikası | Demrivo"
    desc = "QSlice (com.demrivo.qslice) privacy policy: on-device processing, optional cloud Smart Repair, rewarded ads with Google AdMob, no accounts. Gizlilik politikası İngilizce ve Türkçe."
    graph = {"@context": "https://schema.org", "@type": "WebPage", "@id": url, "name": title, "url": url, "inLanguage": ["en", "tr"],
             "dateModified": PRIVACY_UPDATED, "about": {"@type": "SoftwareApplication", "name": "QSlice", "applicationCategory": "EducationalApplication", "operatingSystem": "Android"},
             "publisher": {"@type": "Organization", "name": "Demrivo", "email": EMAIL, "founder": {"@type": "Person", "name": "Muhammed Esat Demir"}}}
    out = head(t, root, url, title, desc, [("en", url), ("tr", url), ("x-default", url)], f"{BASE}/{IMG}en-og.jpg", "en_US", "en", ld(graph))
    out += header(t, root, "en", "#en", root)
    out += '<main id="main"><div class="wrap legal">\n<p class="kicker">Demrivo · com.demrivo.qslice</p>\n'
    out += '<div class="toc"><a class="btn btn-ghost" href="#en">English</a><a class="btn btn-ghost" href="#tr">Türkçe</a></div>\n'
    for code in ("en", "tr"):
        p = PRIVACY[code]
        out += f'<article class="langsec" id="{code}" lang="{code}">\n<h1>{E(p["h1"])}</h1>\n'
        out += f'<p class="meta">{p["updated"]}: {PRIVACY_UPDATED}</p>\n<p>{E(p["intro"])}</p>\n'
        for h, paras in p["sections"]:
            out += f"<h2>{E(h)}</h2>" + chr(10) + "".join(f"<p>{linkmail(x)}</p>" + chr(10) for x in paras)
        out += "</article>\n"
    out += "</div></main>\n" + footer(t, root)
    return out


def linkmail(x):
    link = '<a href="mailto:' + EMAIL + '">' + EMAIL + "</a>"
    return E(x).replace(EMAIL, link)


def write(path, text):
    p = OUT / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8", newline="\n")


def sitemap():
    pages = [("/", "daily"), ("/tr/", "daily"), ("/privacy/", "monthly")]
    alt = {"/": [("en", "/"), ("tr", "/tr/"), ("x-default", "/")], "/tr/": [("en", "/"), ("tr", "/tr/"), ("x-default", "/")],
           "/privacy/": [("en", "/privacy/"), ("tr", "/privacy/"), ("x-default", "/privacy/")]}
    s = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
    for p, _ in pages:
        s += f"<url><loc>{BASE}{p}</loc><lastmod>{PRIVACY_UPDATED}</lastmod>\n"
        s += "".join(f'<xhtml:link rel="alternate" hreflang="{h}" href="{BASE}{u}"/>\n' for h, u in alt[p])
        s += "</url>\n"
    return s + "</urlset>\n"


def robots():
    bots = ["*", "Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "ClaudeBot", "Google-Extended"]
    return "".join(f"User-agent: {b}\nAllow: /\n\n" for b in bots) + f"Sitemap: {BASE}/sitemap.xml\n"


def llms(full):
    l = f"""# QSlice

> QSlice is a free Android app by Demrivo that turns a user's own digital or scanned exam PDF into an offline, resettable multiple-choice quiz. Parsing and OCR run on the device. An optional cloud Smart Repair re-reads misread pages; there are no accounts.

- Package: com.demrivo.qslice
- Publisher: Demrivo (Muhammed Esat Demir), {EMAIL}
- Platform: Android. Interface languages: English, Turkish. Price: free.
- Google Play: {PLAY}

## Pages

- [QSlice (English)]({BASE}/): product overview, how it works, features, FAQ
- [QSlice (Türkçe)]({BASE}/tr/): Turkish version of the same page
- [Privacy Policy / Gizlilik Politikası]({BASE}/privacy/): bilingual policy used for Google Play
- [Full reference for LLMs]({BASE}/llms-full.txt): all facts and FAQ in one file
"""
    if not full:
        return l
    f = l + """
## What QSlice does

1. Import: the user picks a digital or scanned exam PDF with Android's system file picker.
2. Parse: pdf.js extracts text coordinates; Google ML Kit Text Recognition and Tesseract OCR read scanned pages. A pure TypeScript parser rebuilds two-column layouts into questions, options A-E and answer key tables.
3. Study: Practice Mode gives instant green/red feedback; Exam Mode hides answers and shows a score breakdown at the end. Focus View shows one question at a time; List View scrolls the whole test.

Other features: answer key table matching (including fused number rows), an editor for questions, options and answers, attempt history with scores, unlimited resets.

## Privacy facts

- Import, parsing and OCR (pdf.js, ML Kit, Tesseract) happen on the device and work offline.
- Smart Repair is optional: only when the user starts it, pages (at most six pages per repair, up to five repairs per deck depending on its length) are sent encrypted to a cloud text analysis service (OpenAI API) and are not kept permanently.
- The first Smart Repair is free; later ones are unlocked by an opt-in rewarded ad (Google AdMob).
- No accounts and no first-party analytics.
- Data lives in the app's private sandbox storage; allowBackup is false.
- Intended for ages 13 and up; not directed at children under 13.
- The app ships with no exam content; users import their own files.

## Known limits

- Images, figures and formulas inside questions are not imported, only text.
- Side-by-side or table-style options may be misread.
- OCR can make mistakes; scanned questions should be checked. Missing answers can be entered by hand.
- Works best with two-column multiple-choice PDFs with options A-E.

## Use cases

English: university past papers, standardized test prep, certification mock exams, language proficiency tests, self-study worksheets.
Turkish: üniversite giriş sınavları, kamu personeli seçme sınavları, açıköğretim testleri, akademik ve yabancı dil yeterlilik sınavları, ehliyet ve sertifika denemeleri, üniversite vize-final çıkmış soruları.

## FAQ (English)
"""
    f += "".join(f"\n### {q}\n{a}\n" for q, a in EN["faq"])
    f += "\n## SSS (Türkçe)\n" + "".join(f"\n### {q}\n{a}\n" for q, a in TR["faq"])
    return f + f"\n## Contact\n\nDemrivo, Muhammed Esat Demir: {EMAIL}\n"


def main():
    write("index.html", landing(EN))
    write("tr/index.html", landing(TR))
    write("privacy/index.html", privacy_page())
    write("sitemap.xml", sitemap())
    write("robots.txt", robots())
    write("llms.txt", llms(False))
    write("llms-full.txt", llms(True))
    write(".nojekyll", "")
    write("404.html", f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>404 | QSlice</title><meta name="robots" content="noindex"><p>Not found. <a href="{BASE}/">QSlice</a></p></html>\n')
    print("built")


if __name__ == "__main__":
    main()
