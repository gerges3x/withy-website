"""Rebuilds the English pages of the Withy site (dist) so the feature sections match the apps.

Run from anywhere:  python -I tools/patch_en.py <path-to-dist>
It is idempotent: it always starts from site-original (the untouched build) and writes into dist.
"""
import re
import sys
from pathlib import Path

DIST = Path(sys.argv[1])
sys.path.insert(0, str(Path(__file__).resolve().parent))
import legal_en  # noqa: E402  (the legal pages' text)

SITE_URL = "https://get-withy.app"  # the domain (canonical links, sharing previews, sitemap.xml)

# Every page's own title and description (search results and link previews).
SEO = {
    "en/index.html": ("Withy: snow and a little Christmas world on your desktop",
                      "Real snow that settles on your windows, Santa, gifts that grow into trees, and SnowBuddy the snowman. For Windows."),
    "en/christmas-edition/index.html": ("Withy Christmas Edition: snow, Santa and lights on your desktop",
                                        "Snow that settles on your windows, Santa's sleigh, Christmas trees and lights, right on your Windows desktop. Pay once, keep it forever."),
    "en/snowbuddy/index.html": ("SnowBuddy: a little snowman buddy for your desktop | Withy",
                                "A snowman who follows your mouse, reminds you to drink water and rest your eyes, and keeps you company while you work."),
    "en/checkout/index.html": ("Checkout | Withy", "Complete your Withy order. Pay by card, or with InstaPay in Egypt."),
    "en/about/index.html": ("About Withy", "Who makes Withy, and why a little snow on your desktop makes the day better."),
    "en/support/index.html": ("Help and install guide | Withy", "How to install Withy, activate your key, and fix common problems."),
    "en/contact/index.html": ("Contact support | Withy", "Questions about your order, key or download? Write to us, a real person answers."),
    "en/privacy/index.html": ("Privacy Policy | Withy", "What Withy collects, why, and what the apps never touch."),
    "en/terms/index.html": ("Terms of Use | Withy", "The licence and the rules for buying and using Withy, Withy Pro and SnowBuddy."),
    "en/refunds/index.html": ("Refund Policy | Withy", "A full refund within 14 days, for any reason."),
    "en/shipping/index.html": ("Shipping and Delivery Policy | Withy", "Withy is delivered online: your serial and download arrive right after you pay."),
    "en/credits/index.html": ("Credits | Withy", "The data, sounds, art and tools behind Withy."),
    "en/thanks/index.html": ("Your order | Withy", "Your Withy serial and download."),
    "en/review/index.html": ("Write a review | Withy", "Tell us how Withy is treating you."),
    "en/updates/index.html": ("What’s new in Withy", "Release notes for Withy Christmas Edition, Withy Pro and SnowBuddy. Every update is free."),
    "en/demo/world/index.html": ("Withy desktop demo", "Play with snow, Santa, lights and frost on a little Christmas desktop, right in your browser."),
}
SHARE_IMG = {"en/christmas-edition/index.html": "christmas-edition", "en/snowbuddy/index.html": "snowbuddy"}
NOINDEX = {"en/checkout/index.html", "en/thanks/index.html", "en/review/index.html", "en/demo/world/index.html", "404.html"}


def seo(rel, t):
    """One title, description, canonical link and sharing preview per page."""
    title, desc = SEO.get(rel, (None, None))
    if not title:
        return t
    path = "/" + rel[: -len("index.html")]
    img = f"{SITE_URL}/img/share/{SHARE_IMG.get(rel, 'withy')}.jpg"  # small (~100 KB) so WhatsApp shows it
    t = re.sub(r"<title>.*?</title>", f"<title>{title}</title>", t, count=1, flags=re.S)
    t = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{desc}">', t, count=1)
    # the sharing tags from add_head() are relative: drop them and write absolute ones
    t = re.sub(r'<meta (property|name)="(og|twitter):[^"]*" content="[^"]*">', "", t)
    t = re.sub(r'<link rel="canonical" href="[^"]*">', "", t)
    head = (f'<link rel="canonical" href="{SITE_URL}{path}"><meta property="og:type" content="website">'
            f'<meta property="og:site_name" content="Withy"><meta property="og:title" content="{title}">'
            f'<meta property="og:description" content="{desc}"><meta property="og:url" content="{SITE_URL}{path}">'
            f'<meta property="og:image" content="{img}"><meta property="og:image:secure_url" content="{img}">'
            f'<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200">'
            f'<meta property="og:image:height" content="630"><meta property="og:image:alt" content="{title}">'
            f'<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{title}">'
            f'<meta name="twitter:description" content="{desc}"><meta name="twitter:image" content="{img}">')
    if rel in NOINDEX and 'name="robots"' not in t:
        head += '<meta name="robots" content="noindex">'
    return t.replace("</head>", head + "</head>", 1)
ORIG = DIST.parent.parent.parent / "site-original" / "dist"


def read(rel):
    return (ORIG / rel).read_text(encoding="utf-8")


def snowbuddy(text):
    """The snowman app is called SnowBuddy (formerly "Withy Companion"). Its page moved from /en/companion/ to /en/snowbuddy/."""
    text = text.replace("/en/companion/", "/en/snowbuddy/").replace("/en/#companion\"", "/en/#snowbuddy\"").replace('id="companion"', 'id="snowbuddy"')
    text = text.replace("Withy Companion", "SnowBuddy")
    return re.sub(r"(?<![/\w])Companion(?!Page)", "SnowBuddy", text)


PRICE_OF = {"7.99": "christmas-edition", "4.99": "companion", "9.99": "bundle"}


def tag_prices(t):
    """Mark every dollar price so withy-support.js can show it in pounds to visitors in Egypt."""
    t = re.sub(r'<div class="price"(?![^>]*data-price)([^>]*)>(\s*)<span class="cur">\$</span><span class="amt">(7\.99|4\.99|9\.99)</span>',
               lambda m: f'<div class="price" data-price="{PRICE_OF[m.group(3)]}"{m.group(1)}>{m.group(2)}<span class="cur">$</span><span class="amt">{m.group(3)}</span>', t)
    return t.replace("Christmas Edition $7.99 · SnowBuddy $4.99 · Withy Pro $9.99",
                     'Christmas Edition <span data-price-inline="christmas-edition">$7.99</span> · '
                     'SnowBuddy <span data-price-inline="companion">$4.99</span> · Withy Pro <span data-price-inline="bundle">$9.99</span>')


def buy_to_pricing(rel, t):
    """Every BUY button leads to the three plans; only the plan cards go on to checkout."""
    if "checkout" in rel:
        return t
    target = "#pricing" if rel == "en/index.html" else "/en/#pricing"
    def fix(m):
        s = t.rfind("<section", 0, m.start())
        if s >= 0 and 'id="pricing"' in t[s:t.find(">", s)]:
            return m.group(0)
        return f'href="{target}"'
    return re.sub(r'href="/en/checkout/\?product=[a-z-]+"', fix, t)


def write(rel, text):
    if rel.startswith("en/"):
        text = snowbuddy(text)
        if "checkout" not in rel:
            text = add_join(text)
        text = text.replace('<a href="/en/credits/">Third-party notices</a>', '<a href="/en/updates/">What’s new</a> <a href="/en/credits/">Credits</a>')
        text = text.replace('<li><a href="/en/refunds/">Refunds</a></li>', '<li><a href="/en/refunds/">Refunds</a></li> <li><a href="/en/shipping/">Delivery</a></li>', 1)
        text = text.replace('<li><a href="/en/contact/">Contact</a></li>', '<li><a href="/en/about/">About</a></li> <li><a href="/en/contact/">Contact</a></li>', 1)
        text = text.replace('<p class="rights">© 2026 Withy. All rights reserved.</p>',
                            '<p class="rights">© 2026 Withy. Made and sold by <b>Gerges Magdy</b>, independent developer, Egypt · '
                            '<a href="mailto:support@get-withy.app">support@get-withy.app</a></p>', 1)
        text = tag_prices(text)
        text = buy_to_pricing(rel, text)
        text = seo(rel, text)
    if rel.endswith(".html") and "withy-music.js" not in text and 'http-equiv="refresh"' not in text:
        text = text.replace("</body>", '<script src="/withy-music.js" defer></script></body>', 1)
    (DIST / rel).write_text(text, encoding="utf-8")


def swap(text, start_marker, end_marker, new, label):
    i = text.find(start_marker)
    assert i >= 0, f"{label}: start not found"
    j = text.find(end_marker, i)
    assert j >= 0, f"{label}: end not found"
    return text[:i] + new + text[j:]


def sub1(text, old, new, label):
    assert old in text, f"{label}: not found"
    return text.replace(old, new)


HEAD_EXTRA = (
    '<link rel="stylesheet" href="/withy-live.css">'
    '<script src="/withy-live.js" defer></script><script src="/withy-buddy.js" defer></script>'
)


def og(title, desc, path):
    return (
        f'<meta property="og:type" content="website"><meta property="og:site_name" content="Withy">'
        f'<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">'
        f'<meta property="og:image" content="/img/art/hero-clean.jpg"><meta property="og:url" content="{path}">'
        f'<meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="{path}">'
    )


def add_head(text, title, desc, path):
    if "withy-live.css" in text:
        return text
    return text.replace("</head>", og(title, desc, path) + HEAD_EXTRA + "</head>", 1)


ICONS = {
    "pointer": '<path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/>',
    "bolt": '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    "eyeoff": '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/>',
    "shield": '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    "monitor": '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    "bell": '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    "cloud": '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    "layers": '<path d="m12 2 10 5-10 5L2 7l10-5z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
}


def svg(name, size=20):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>')


SCENES = [
    # scene, hint, title, one short line
    ("settle", "Drag the window", "Snow that settles", "It piles up on your windows and taskbar, and slides off when you move them."),
    ("snowman", "Scrub the snow", "Build a snowman", "Roll the snow into balls and stack them up."),
    ("santa", "Click to send Santa", "Santa drops by", "He flies over your screen and leaves gifts in the snow."),
    ("trees", "Click to drop a gift", "Gifts become trees", "Bring five gifts together and watch a tree grow."),
    ("plow", "Click to move it", "Snowplow on patrol", "It clears your taskbar and any window you put it on."),
    ("lights", "Drag to hang lights", "Christmas lights", "Hang twinkling lights from window to window."),
]


def scene_cards():
    return "".join(
        f'<article class="moment"> <div class="moment-art moment-live wl-stage" data-scene="{scene}">'
        f' <span class="feat-hint">{hint}</span> </div> <h3>{title}</h3> <p>{text}</p> </article>'
        for scene, hint, title, text in SCENES
    )


def little_section(lead):
    return (
        '<section class="little section" id="little"> <div class="wrap"> <div class="sec-head"> <div class="title-stars">'
        '<h2 class="h1">Little Things Happen Here.</h2> </div>'
        f'<p class="lead">{lead}</p> </div>'
        f'<div class="grid grid-3">{scene_cards()}</div>'
        '<p class="wl-more">…and a few more surprises waiting on your desktop.</p>'
        '</div> </section> '
    )


ACTS = {
    "music": ("music", "Music"),
    "water": ("drop", "Water"),
    "eyes": ("clock", "Breaks"),
    "copy": ("clip", "Clipboard"),
}
ACT_ICONS = {
    "music": '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    "drop": '<path d="M12 2.7 17.7 8.4a8 8 0 1 1-11.3 0Z"/>',
    "clock": '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    "clip": '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
}


def act_btn(key):
    icon, label = ACTS[key]
    return (
        f'<button type="button" class="buddy-chip" data-act="{key}" aria-pressed="false">'
        f'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
        f'stroke-linejoin="round" aria-hidden="true">{ACT_ICONS[icon]}</svg>{label}</button>'
    )


def buddy_stage():
    return (
        '<div class="buddy" data-buddy>'
        '<div class="buddy-stage" data-buddy-stage><div class="buddy-bubble" data-buddy-bubble role="status" aria-live="polite"></div></div>'
        f'<div class="buddy-chips" role="group" aria-label="Show what he does">{"".join(act_btn(k) for k in ACTS)}</div>'
        '</div>'
    )


HOME_COMPANION = (
    '<section class="companion-intro section" id="companion"> <div class="wrap"> <div class="buddy-split">'
    + buddy_stage()
    + '<div class="panel-copy"> <span class="eyebrow">Withy Companion</span>'
    '<h2 class="h1">Meet Your Little Buddy.</h2>'
    '<p class="lead">A little snowman who keeps you company while you work, and reminds you to look after yourself.</p>'
    '<div class="panel-actions"> <div class="price" style="color:var(--gold-light)"> <span class="cur">$</span><span class="amt">4.99</span> </div> '
    '<a class="btn btn-primary" href="/en/checkout/?product=companion">BUY NOW</a> '
    '<a class="btn btn-secondary" href="/en/companion/">Learn More</a> </div>'
    '</div> </div> </div> </section> '
)


PF_ICONS = {  # 24px line icons for the pricing features
    "snow": '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
    "gift": '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3.5 9h17M12 9v11"/><path d="M12 9C10.5 6 7 5 7 7s3 2 5 2c2 0 5 0 5-2s-3.5-1-5 2z"/>',
    "lights": '<path d="M3 5c3 3 6 4.2 9 4.2S18 8 21 5"/><path d="M5.8 9.2h2.4l.4 3.3a1.6 1.6 0 0 1-3.2 0zM10.8 10.8h2.4l.4 3.3a1.6 1.6 0 0 1-3.2 0zM15.8 9.2h2.4l.4 3.3a1.6 1.6 0 0 1-3.2 0z"/>',
    "plow": '<path d="M7 16.5h7.5M18 16.5h2.5v-4L18 8.5h-4.5v4H7.5"/><circle cx="9" cy="17" r="1.8"/><circle cx="16.4" cy="17" r="1.8"/><path d="M5.5 10.5 2.5 9v9.5l3-1.5z"/>',
    "eye": '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    "drop": '<path d="M12 2.7 17.7 8.4a8 8 0 1 1-11.3 0Z"/>',
    "music": '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    "clip": '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    "star": '<path d="M12 2.5l2.6 6.6 7 .5-5.4 4.5 1.8 6.9L12 17.2 5.9 21l1.8-6.9L2.4 9.6l7-.5z"/>',
    "snowman": '<circle cx="12" cy="7" r="3.5"/><circle cx="12" cy="16" r="5.5"/><path d="M9.5 3.6h5M12 7.2l1.6.6"/>',
    "key": '<circle cx="7.5" cy="15.5" r="4"/><path d="m10.4 12.6 9.6-9.6M17 6l3 3M15 8l2 2"/>',
    "tag": '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
}


def pf(icon, text):
    return (f'<li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" '
            f'stroke-linejoin="round" aria-hidden="true">{PF_ICONS[icon]}</svg><span>{text}</span></li>')


def price_card(icon, title, badge, price, was, note, buy, feats, extra_cls="", ribbon="", try_btn=False, size=72):
    badge_html = f'<span class="badge" style="position:absolute;inset-block-start:18px;inset-inline-end:18px">{badge}</span>' if badge else ""
    ribbon_html = f'<span class="ribbon">{ribbon}</span>' if ribbon else ""
    price_html = (f'<div class="price-stack"> <s class="price-was" data-was="{buy}">${was}</s> <div class="price" data-price="{buy}"> <span class="cur">$</span><span class="amt">{price}</span> </div> </div>'
                  if was else f'<div class="price" data-price="{buy}"> <span class="cur">$</span><span class="amt">{price}</span> </div>')
    ctas = f'<a class="btn btn-primary" href="/en/checkout/?product={buy}">BUY NOW</a>'
    if try_btn:
        ctas += ' <a class="btn btn-secondary" href="/en/#demo">TRY IT</a>'
    return (
        f'<div class="price-card {extra_cls} card card-paper snowcap"> {ribbon_html}{badge_html} '
        f'<img class="price-top pc-icon" src="{icon}" alt="" width="{size}" height="{size}"> <h3 class="h3">{title}</h3> {price_html} '
        f'<p class="price-note">{note}</p> <ul class="pc-feats">{"".join(pf(i, t) for i, t in feats)}</ul>'
        f'<div class="price-cta-wrap">{ctas}</div> </div>'
    )


PRICING = (
    '<section class="pricing section" id="pricing"> <div class="wrap"> <div class="sec-head"> <h2 class="h1">Choose Your Withy</h2>'
    '<p class="lead">Pay once. One key works on 2 computers.</p> </div>'
    '<div class="price-row price-row-3">'
    + price_card("/img/icons/christmas-edition.png", "Christmas Edition", "Windows", "7.99", None,
                 "The whole Christmas world on your desktop.", "christmas-edition",
                 [("snow", "Snow that settles on your windows"), ("gift", "Santa’s gifts grow into trees"),
                  ("lights", "Lights, frost and a New Year show"), ("plow", "A snowplow on your taskbar")], try_btn=True)
    + price_card("/img/icons/withy-pro.png", "Withy Pro", None, "9.99", "12.98",
                 "Both apps in one. The full Withy.", "bundle",
                 [("star", "<b>Everything</b> in Christmas Edition"), ("snowman", "<b>SnowBuddy</b> built right in"),
                  ("tag", "<b>Save 23%</b> on buying both"), ("key", "One key, 2 computers")],
                 extra_cls="price-card-bundle pc-pro", ribbon="Best value", size=104)
    + price_card("/img/icons/snowbuddy.png", "SnowBuddy", "Windows", "4.99", None,
                 "A little snowman who keeps you company.", "companion",
                 [("eye", "Follows your mouse around"), ("drop", "Water and eye-break reminders"),
                  ("music", "Reacts to your music"), ("clip", "Quick tools: clipboard and notes")])
    + '</div> <p class="pc-egp" data-egp-note hidden>Prices in Egyptian pounds when you pay with InstaPay.</p>'
    '</div> <img class="pricing-gift" src="/img/art/final-gift-new.jpg" alt="" aria-hidden="true" loading="lazy"> </section> '
)

FAQ = [
    ("What is Withy?", "Real snow and a little Christmas world on your Windows desktop."),
    ("How do I get it?", "Pay by card, or with InstaPay in Egypt. Your licence key and download link arrive by email."),
    ("How many computers?", "One key works on 2 computers, Windows or Mac. Moving to a new one? Free a place from Settings, Licence."),
    ("What’s in Withy Pro?", "Everything in Christmas Edition, plus the Companion snowman built in."),
    ("Will it get in my way?", "No. Clicks pass through the snow, it’s light on your PC, and it pauses for games and videos."),
    ("Which Windows?", "Windows 10 or 11, 64-bit. A Mac version is coming."),
]


def faq_html():
    return "".join(f"<details> <summary>{q}</summary> <p>{a}</p> </details>" for q, a in FAQ)


# ───── the hero desktop: the app's own tray panel, driven by /withy-desk.js ─────
WD_ICONS = {
    "gift": '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3.5 9h17M12 9v11"/><path d="M12 9C10.5 6 7 5 7 7s3 2 5 2c2 0 5 0 5-2s-3.5-1-5 2z"/>',
    "lights": '<path d="M3 5c3 3 6 4.2 9 4.2S18 8 21 5"/><path d="M7 7.6v1.6M12 9.2v1.6M17 7.6v1.6"/><path d="M5.8 9.2h2.4l.4 3.3a1.6 1.6 0 0 1-3.2 0zM10.8 10.8h2.4l.4 3.3a1.6 1.6 0 0 1-3.2 0zM15.8 9.2h2.4l.4 3.3a1.6 1.6 0 0 1-3.2 0z"/>',
    "freeze": '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.6 4.8 12 6.6l2.4-1.8M9.6 19.2 12 17.4l2.4 1.8"/>',
    "plow": '<path d="M7 16.5h7.5M18 16.5h2.5v-4L18 8.5h-4.5v4H7.5"/><path d="M13.5 12.5V7h-4v5.5"/><circle cx="9" cy="17" r="1.8"/><circle cx="16.4" cy="17" r="1.8"/><path d="M5.5 10.5 2.5 9v9.5l3-1.5z"/>',
    "play": '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    "pause": '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    "reset": '<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/><path d="M7 10h.01M11 13h.01M8 15h.01"/>',
    "broom": '<path d="M15 3.5 10.5 12"/><path d="M7.5 11.5 13.5 14.5l-1.7 6c-3-.6-6.3-2.4-8.3-5z"/><path d="M8.2 18l1.2-2.6M5.9 16.4 7.6 14"/>',
    "tree": '<path d="M12 3 7.5 9h2.5L6 14h3l-4 5.5h14L15 14h3l-4-5h2.5z"/><path d="M12 19.5v2"/>',
    "sparkle": '<path d="M12 3.5c.6 4.6 3.9 7.9 8.5 8.5-4.6.6-7.9 3.9-8.5 8.5-.6-4.6-3.9-7.9-8.5-8.5 4.6-.6 7.9-3.9 8.5-8.5z"/>',
}


def wd_svg(name):
    return (f'<svg class="i" data-icon="{name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{WD_ICONS[name]}</svg>')


def wd_flakes(n):
    """A small night window with n drifting flakes: the snow amount, shown rather than named (as in the app)."""
    if not n:
        return '<span class="wd-flakes none"></span>'
    h = ""
    for i in range(n):
        x, d, delay, s = (i * 37 + 11) % 100, 1.4 + ((i * 53) % 10) / 6, -((i * 29) % 30) / 10, 2 + (i % 3)
        h += f'<i style="left:{x}%;width:{s}px;height:{s}px;animation-duration:{d:.2f}s;animation-delay:{delay}s"></i>'
    return f'<span class="wd-flakes">{h}</span>'


def desk_panel(full=False):
    chips = "".join(
        f'<button type="button" class="wd-chip" data-v="{v}" aria-pressed="false">{wd_flakes(n)}<b>{label}</b></button>'
        for v, (label, n) in enumerate([("Stop", 0), ("Light", 6), ("Normal", 12), ("Heavy", 22), ("Blizzard", 40)]))
    winds = "".join(f'<button type="button" data-v="{v}" aria-pressed="false">{w}</button>' for v, w in enumerate(["Calm", "Breezy", "Windy"]))
    tiles = "".join(
        f'<button type="button" class="wd-tile" data-act="{a}" aria-pressed="false" title="{tip}">{wd_svg(icon)}<b>{label}</b></button>'
        for a, icon, label, tip in [
            ("santa", "gift", "Santa", "Santa flies over now"),
            ("lights", "lights", "Lights", "Hang a string of lights: drag from point to point. Double-click takes them all down"),
            ("freeze", "freeze", "Freeze", "Frost the screen over"),
            ("plow", "plow", "Plow on", "The snowplow patrols the taskbar"),
        ])
    links = ('<div class="p-links"> <a href="/en/">← Back to Withy</a> <a class="btn btn-primary btn-sm" href="/en/#pricing">BUY NOW</a> </div>'
             if full else "")
    return (
        '<aside class="tray wd-panel" dir="ltr" data-panel aria-label="Withy">'
        '<span class="wd-lightstring" aria-hidden="true"></span>'
        '<div class="wd-head"><img src="/brand/withy-app-icon-burgundy.svg" alt="" width="30" height="30"><b>Withy</b>'
        '<span class="wd-pill" data-pill>Snowing</span></div>'
        f'<div class="wd-chips" data-amount role="group" aria-label="Snowfall">{chips}</div>'
        f'<div class="wd-ctl"><span class="wd-lb">Wind</span><div class="wd-seg" data-wind role="group" aria-label="Wind">{winds}</div></div>'
        f'<div class="wd-tiles">{tiles}</div>'
        '<div class="wd-foot">'
        f'<button type="button" class="wd-play" data-act="pause">{wd_svg("pause")}{wd_svg("play")}<span>Pause</span></button>'
        f'<button type="button" class="wd-ib" data-act="reset" aria-label="Reset" title="Reset: a blizzard buries the screen, then the plow digs it out">{wd_svg("reset")}</button>'
        f'<button type="button" class="wd-ib" data-act="clear" aria-label="Clear everything" title="Clear everything (tap twice)">{wd_svg("broom")}</button>'
        '</div>'
        f'{links}'
        '</aside>'
        '<div class="wd-toast" data-toast role="status" aria-live="polite"></div>'
        f'<div hidden>{wd_svg("tree")}{wd_svg("sparkle")}</div>'
    )


def patch_desk(t, full=False):
    t, n = re.subn(r'<aside class="tray"[\s\S]*?</aside>', lambda m: desk_panel(full), t, count=1)
    assert n == 1, "desk: tray not found"
    t = sub1(t, '<div class="santa-layer" data-santa-layer aria-hidden="true"></div> <div class="gifts-layer" data-gifts-layer></div> ', "", "desk layers")
    t = sub1(t, '<script type="module" src="/_astro/DesktopWorldSim.astro_astro_type_script_index_0_lang.sL1cEA4u.js"></script>',
             '<link rel="stylesheet" href="/withy-desk.css"><script src="/withy-desk.js" defer></script>', "desk script")
    t = t.replace('<p class="desk-caption">Browser simulation — preview of the Windows desktop application.</p>',
                  '<p class="desk-caption">A live preview in your browser. Withy itself runs right on your Windows desktop.</p>')
    return t


EDITION_BAND = (
    '<!-- ═══ 4. Christmas Edition ═══ --> <section class="edition-band section" id="christmas-edition"> <div class="wrap"> '
    '<div class="ce-card"> <div class="ce-copy"> <span class="eyebrow">Christmas Edition</span>'
    '<h2 class="h2">A little Christmas world on your desktop.</h2>'
    '<p class="ce-lead">Snow, Santa, trees and lights, living on top of your windows.</p>'
    '<div class="ce-buy"> <div class="price"><span class="cur">$</span><span class="amt">7.99</span></div>'
    '<a class="btn btn-primary" href="/en/checkout/?product=christmas-edition">BUY NOW</a>'
    '<a class="btn btn-secondary" href="/en/christmas-edition/">Learn more</a> </div>'
    '<p class="ce-fine">One-time purchase · One key, 2 computers · Windows (Mac soon)</p> </div>'
    '<div class="ce-stage wl-stage" data-scene="reset" aria-label="Reset: a blizzard buries the screen and the plow digs it out"></div>'
    '</div> </div> </section> '
)


def patch_home():
    t = read("en/index.html")
    t = patch_desk(t)
    t = swap(t, '<!-- ═══ 4. Christmas Edition', '<!-- ═══ 4b.', EDITION_BAND, "edition band")
    t = add_head(t, "Withy: real snow and a little Christmas world on your desktop",
                 "Snow that settles on your windows, Santa, snowmen and trees, plus a snowman buddy. For Windows.", "/en/")
    t = swap(t, '<!-- ═══ 3. Little Things', '<!-- ═══ 4. Christmas Edition',
             '<!-- ═══ 3. Little Things ═══ --> ' + little_section("Play with them, just like on your desktop."), "little")
    t = swap(t, '<section class="companion-intro section" id="companion">', '<!-- ═══ 6. Pricing', HOME_COMPANION, "companion")
    t = swap(t, '<section class="pricing section" id="pricing">', '<!-- ═══ 7. FAQ', PRICING, "pricing")
    t = re.sub(r'<div class="faq">.*?</div> </div> </section>', lambda m: f'<div class="faq">{faq_html()}</div> </div> </section>', t, count=1, flags=re.S)
    t = sub1(t, "Withy Seasonal Edition $7.99 · Withy Companion $4.99 · Complete Bundle $9.99",
             "Christmas Edition $7.99 · Companion $4.99 · Withy Pro $9.99", "final note")
    t = t.replace("Withy Seasonal Edition", "Withy Christmas Edition")
    write("en/index.html", t)


def patch_edition():
    t = read("en/christmas-edition/index.html")
    t = add_head(t, "Withy Christmas Edition: real snow on your Windows desktop",
                 "Snow that settles, Santa, snowmen, trees and lights. One-time purchase.", "/en/christmas-edition/")
    t = swap(t, '<section class="section" style="background:linear-gradient(180deg, #2a0d16, #3a1220)">', '<section class="section" style="background:#14060a">',
             little_section("Play with them, just like on your desktop.").replace(
                 'class="little section" id="little"', 'class="little section" id="little" style="background:linear-gradient(180deg, #2a0d16, #3a1220)"'), "edition features")
    t = t.replace('<div class="spec-item"> <b>Activation</b> <p>Offline WITHY-... licence key</p> </div>',
                  '<div class="spec-item"> <b>Delivery</b> <p>Download link and licence key by email</p> </div>')
    write("en/christmas-edition/index.html", t)


REDIRECT = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SnowBuddy</title>'
    '<meta name="robots" content="noindex"><link rel="canonical" href="/en/snowbuddy/">'
    '<meta http-equiv="refresh" content="0; url=/en/snowbuddy/">'
    "<script>location.replace('/en/snowbuddy/' + location.search + location.hash)</script>"
    '</head><body><a href="/en/snowbuddy/">SnowBuddy</a></body></html>'
)


def patch_companion():
    t = read("en/companion/index.html")
    t = add_head(t, "Withy Companion: a snowman buddy for your Windows desktop",
                 "A little snowman who keeps you company while you work and reminds you to look after yourself.", "/en/companion/")
    t = sub1(t, '<p class="lead">A little friend who reminds you to take a break, stay hydrated, and keeps an eye on your work.</p>',
             '<p class="lead">A little snowman who keeps you company while you work, and reminds you to look after yourself.</p>', "comp lead")
    t = sub1(t, 'Sold separately — no Christmas Edition required.', 'Works on its own. Also inside Withy Pro.', "comp note")
    t = sub1(t, '<a class="btn btn-secondary" href="/en/#pricing"> See Bundle </a>', '<a class="btn btn-secondary" href="/en/#pricing"> See Withy Pro </a>', "comp bundle")
    t = sub1(t, '<div class="comp-stage"> <canvas class="snowman-canvas" data-snowman-canvas="companion" width="175" height="200" aria-label="Withy Companion"></canvas> </div>',
             '<div class="comp-hero-buddy">' + buddy_stage() + '</div>', "comp hero buddy")
    tools = [("Water &amp; breaks", "He reminds you to drink water and rest your eyes."),
             ("Music", "Play a song and he puts his headphones on."),
             ("Quick tools", "Clipboard history, notes and a colour picker, one shortcut away.")]
    body = (
        '<section class="section" style="background:#0c1a15"> <div class="wrap"> <div class="grid grid-3">'
        + "".join(f'<article class="card"><h3 class="h3" style="color:var(--gold-light);margin-bottom:6px">{a}</h3>'
                  f'<p style="margin:0;color:var(--muted);font-size:.95rem">{b}</p></article>' for a, b in tools)
        + '</div> </div> </section>'
    )
    t = swap(t, '<section class="section" style="background:linear-gradient(180deg, #183d32, #0e2a22)">', '<script type="module" src="/_astro/CompanionPage', body + " ", "comp body")
    (DIST / "en/snowbuddy").mkdir(exist_ok=True)
    write("en/snowbuddy/index.html", t)
    # the old address keeps working: it forwards to the new page
    (DIST / "en/companion/index.html").write_text(REDIRECT, encoding="utf-8")


CHECKOUT_MAIN = (
    '<main id="main"> <section class="prose-band" style="padding-block:124px 84px"> <div class="wrap">'
    '<div class="sec-head" style="margin-bottom:36px"> <span class="eyebrow">Checkout</span> <h1 class="h1">Complete Your Order</h1> </div>'
    '<div class="checkout-grid" data-co>'
    # 1 — the order form
    '<form class="checkout-form card" data-co-form novalidate>'
    '<div class="co-field"> <span class="co-lbl">Product</span> <div class="co-options" role="group" aria-label="Product">'
    '<button type="button" class="co-opt" data-co-product="christmas-edition"><span>Withy Christmas Edition</span> <b>$7.99</b></button>'
    '<button type="button" class="co-opt" data-co-product="companion"><span>SnowBuddy</span> <b>$4.99</b></button>'
    '<button type="button" class="co-opt co-opt-bundle" data-co-product="bundle"><span>Withy Pro</span> <b>$9.99</b></button>'
    '</div> </div>'
    '<div class="co-field"> <label class="co-lbl" for="co-country">Country</label>'
    '<select id="co-country" class="co-input" required data-co-country><option value="">Choose your country</option></select>'
    '<p class="co-hint">Payment options depend on your country.</p> </div>'
    '<div class="co-two"> <div class="co-field"> <label class="co-lbl" for="co-name">Full name</label>'
    '<input id="co-name" name="name" type="text" autocomplete="name" required placeholder="Your name" class="co-input"> </div>'
    '<div class="co-field"> <label class="co-lbl" for="co-email">Email</label>'
    '<input id="co-email" name="email" type="email" autocomplete="email" required placeholder="you@example.com" class="co-input"> </div> </div>'
    '<input class="co-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'
    '<label class="co-check"><input type="checkbox" name="offers" value="yes"> <span>Send me Withy offers and news <small>(optional)</small></span></label>'
    '<div class="co-field" data-co-methods-wrap hidden> <span class="co-lbl">Pay with</span> <div class="co-methods" data-co-methods></div> </div>'
    '<p class="co-soon-note" data-co-soon hidden>Payments open very soon. <a href="/en/#join">Join the list</a> and we’ll email you the moment they do.</p>'
    '<p class="co-error" data-co-error role="alert" hidden></p>'
    '<button type="submit" class="btn btn-primary btn-lg co-go" data-co-go>Continue</button>'
    '<p class="co-fine">One-time purchase. One serial works on 2 computers, Windows or Mac. After paying you get your serial and download '
    'right away, and by email. Card payments are processed securely by Paymob.</p>'
    '<p class="co-fine co-seller">Sold by <b>Gerges Magdy</b>, independent developer, Egypt · <a href="/en/terms/">Terms</a> · '
    '<a href="/en/refunds/">Refunds</a> · <a href="/en/shipping/">Delivery</a> · <a href="/en/privacy/">Privacy</a></p>'
    '</form>'
    # 2 — InstaPay: send the money, then upload the receipt
    '<div class="checkout-form card co-ip" data-co-instapay hidden>'
    '<button type="button" class="co-back" data-ip-back>← Back</button>'
    '<div class="co-ip-head"><img src="/img/pay/instapay-logo.png" alt="InstaPay" width="68" height="44"><span>Pay <b data-ip-amount>EGP 0</b> for <span data-ip-product></span></span></div>'
    '<ol class="co-steps">'
    '<li><b>Send the amount with InstaPay</b>'
    '<div class="co-ip-send"> <img class="co-ip-qr" data-ip-qr src="/img/pay/instapay-qr.png" alt="InstaPay QR code" width="150" height="150">'
    '<div class="co-ip-to"> <small>Send to</small> <div class="co-ip-addr"><code data-ip-address></code><button type="button" class="co-copy" data-ip-copy>Copy</button></div>'
    '<a class="btn btn-primary co-ip-open" data-ip-link href="#" target="_blank" rel="noopener">Open InstaPay</a>'
    '<small>Or scan the code with your bank app.</small> </div> </div></li>'
    '<li><b>Upload a screenshot of the transfer</b>'
    '<label class="co-drop" data-ip-drop><input type="file" accept="image/*,application/pdf" data-ip-file hidden>'
    '<span class="co-drop-cta">Choose a screenshot</span><small>or drop it here · photo or PDF, up to 8 MB</small>'
    '<span class="co-preview" data-ip-preview></span></label>'
    '<input class="co-input" data-ip-ref type="text" placeholder="Transfer reference number (optional)" maxlength="60"></li>'
    '</ol>'
    '<p class="co-error" data-ip-error role="alert" hidden></p>'
    '<button type="button" class="btn btn-primary btn-lg co-go" data-ip-send>Send receipt</button>'
    '<p class="co-fine">We check every transfer by hand, then email your key and download link.</p>'
    '</div>'
    # 3 — done
    '<div class="checkout-form card co-done" data-co-done hidden>'
    '<div class="co-done-ic" aria-hidden="true">✓</div><h2 class="h3">We got your receipt.</h2>'
    '<p>We\'ll check the transfer and email your key and download link to <b data-done-email></b>, usually within <span data-done-hours></span>.</p>'
    '<p class="co-fine">Order number: <b data-done-order></b>. Keep it in case you need to contact us.</p>'
    '<a class="btn btn-secondary" href="/en/">Back to Withy</a>'
    '</div>'
    # summary
    '<aside class="checkout-summary card card-paper"> <h2 class="h3" style="color:var(--burgundy);margin-bottom:14px">Order summary</h2>'
    '<div class="co-sum-row"> <span data-sum-name>Withy Christmas Edition</span> <b data-sum-regular>$7.99</b> </div>'
    '<div class="co-sum-row co-sum-disc" data-sum-disc-row hidden> <span>You save with Withy Pro</span> <b data-sum-disc></b> </div>'
    '<hr style="border:0;border-top:1px solid var(--cream-line);margin:14px 0">'
    '<div class="co-sum-row co-sum-total"> <span>Total</span> <b data-sum-total>$7.99</b> </div>'
    '<ul class="co-trust"><li>2 computers per key</li><li>Free updates for this version</li><li>Help by email</li></ul>'
    '<a href="/en/#pricing" style="display:inline-block;margin-top:14px;font-size:.85rem;color:var(--burgundy)">← Back to pricing</a> </aside>'
    '</div> </div> </section>'
    '<link rel="stylesheet" href="/withy-shop.css"><script src="/withy-config.js"></script><script src="/withy-checkout.js" defer></script>'
    '</main>'
)


CONTACT_MAIN = (
    '<main id="main"> <section class="prose-band" style="padding-block:124px 84px"> <div class="wrap">'
    '<div class="sec-head" style="margin-bottom:32px"> <span class="eyebrow">Support</span> <h1 class="h1">How can we help?</h1>'
    '<p class="lead">Write to us. A real person answers, usually within a day.</p> </div>'
    '<div class="sp-grid">'
    '<form class="checkout-form card sp-form" data-support novalidate>'
    '<div class="co-two"> <div class="co-field"> <label class="co-lbl" for="sp-name">Name</label><input id="sp-name" name="name" class="co-input" autocomplete="name" required> </div>'
    '<div class="co-field"> <label class="co-lbl" for="sp-email">Email</label><input id="sp-email" name="email" type="email" class="co-input" autocomplete="email" required> </div> </div>'
    '<div class="co-two"> <div class="co-field"> <label class="co-lbl" for="sp-topic">About</label><select id="sp-topic" name="topic" class="co-input">'
    '<option>My licence key</option><option>Download or install</option><option>Payment</option><option>A problem in the app</option><option>Something else</option></select> </div>'
    '<div class="co-field"> <label class="co-lbl" for="sp-order">Order number <small style="opacity:.7">(optional)</small></label><input id="sp-order" name="order" class="co-input" placeholder="W-XXXXXX" maxlength="20"> </div> </div>'
    '<div class="co-field"> <label class="co-lbl" for="sp-msg">Message</label><textarea id="sp-msg" name="message" class="co-input" required maxlength="4000"></textarea> </div>'
    '<input class="co-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'
    '<p class="co-error" data-sp-error role="alert" hidden></p>'
    '<button class="btn btn-primary btn-lg co-go" type="submit">Send message</button>'
    '<div class="sp-ok" data-sp-ok hidden>Thanks! We got your message and sent you a copy. We usually answer within a day.</div>'
    '</form>'
    '<aside class="checkout-summary card card-paper sp-side"> <h2 class="h3" style="color:var(--burgundy)">Or email us</h2>'
    '<a class="sp-mail" data-support-email href="mailto:support@get-withy.app">support@get-withy.app</a>'
    '<p style="margin:0;color:var(--ink-soft,#5B5560)">Lost your key? Write with the email you used to buy, and we\'ll send it again.</p>'
    '<a href="/en/support/" style="color:var(--burgundy)">Install help and FAQ →</a>'
    + legal_en.contact_block() + ' </aside>'
    '</div> </div> </section>'
    '<link rel="stylesheet" href="/withy-shop.css"><script src="/withy-config.js"></script><script src="/withy-support.js" defer></script>'
    '</main>'
)

JOIN_STRIP = (
    '<section class="join-strip" id="join" data-join> <div class="wrap join-in"> <div> <b>Get Withy offers first.</b>'
    '<span>New seasons, gifts and discounts. No spam, leave any time.</span> </div>'
    '<form class="join-form" data-subscribe novalidate> <input type="email" name="email" class="co-input" placeholder="Your email" aria-label="Your email" required>'
    '<input class="co-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'
    '<button class="btn btn-primary" type="submit">Join</button> <span class="join-msg" data-join-msg role="status"></span> </form> </div> </section>'
)


def add_join(t):
    """The optional offers sign-up, above the footer, plus its tiny script."""
    if 'data-join' in t or '<footer class="footer">' not in t:
        return t
    t = t.replace('<footer class="footer">', JOIN_STRIP + '<footer class="footer">', 1)
    if 'withy-support.js' not in t:
        t = t.replace('</body>', '<link rel="stylesheet" href="/withy-shop.css"><script src="/withy-config.js"></script><script src="/withy-support.js" defer></script></body>', 1)
    return t


def patch_rest():
    for rel in ["en/about/index.html", "en/support/index.html", "en/contact/index.html", "en/privacy/index.html",
                "en/terms/index.html", "en/refunds/index.html", "en/credits/index.html", "en/checkout/index.html", "en/demo/world/index.html"]:
        t = read(rel)
        t = t.replace("Withy Seasonal Edition", "Withy Christmas Edition").replace("Seasonal Edition", "Christmas Edition")
        t = t.replace("Complete Bundle", "Withy Pro").replace("Christmas Bundle", "Withy Pro")
        if rel.endswith("demo/world/index.html"):
            t = patch_desk(t, full=True)
            t = add_head(t, "Withy: the desktop demo", "Play with snow, Santa, lights and frost on a little Christmas desktop.", "/en/demo/world/")
        if rel.endswith("checkout/index.html"):
            t = re.sub(r'<main id="main">[\s\S]*?</main>', lambda m: CHECKOUT_MAIN, t, count=1)
            t = t.replace("<head>", '<head><meta name="robots" content="noindex">', 1)
        for page, html in (("refunds", legal_en.REFUNDS), ("terms", legal_en.TERMS), ("privacy", legal_en.PRIVACY), ("credits", legal_en.CREDITS)):
            if rel == f"en/{page}/index.html":
                t = re.sub(r'<main id="main">[\s\S]*?</main>', lambda m, h=html: h, t, count=1)
        if rel.endswith("contact/index.html"):
            t = re.sub(r'<main id="main">[\s\S]*?</main>', lambda m: CONTACT_MAIN, t, count=1)
        if rel.endswith("about/index.html"):
            t = sub1(t, '<div style="margin-top:32px"> <a class="btn btn-secondary btn-sm" href="/en/">',
                     '<div class="about-maker"> <h2 class="h3">Who makes Withy</h2> <p>Withy is made and sold by <b>Gerges Magdy</b>, an independent '
                     'developer in Egypt. Every app, every snowflake and every reply to your emails comes from the same small desk.</p>'
                     + legal_en.contact_block() + ' </div> <div style="margin-top:32px"> <a class="btn btn-secondary btn-sm" href="/en/">', "about maker")
            t = t.replace("</head>", '<link rel="stylesheet" href="/withy-shop.css"></head>', 1) if "withy-shop.css" not in t else t
        write(rel, t)
        if rel == "en/terms/index.html":  # the delivery policy uses the same page frame
            s = re.sub(r'<main id="main">[\s\S]*?</main>', lambda m: legal_en.SHIPPING, t, count=1)
            (DIST / "en/shipping").mkdir(parents=True, exist_ok=True)
            write("en/shipping/index.html", s)


WIN_ICON = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="currentColor"><path d="M3 5.1 10.4 4v7.3H3zM11.4 3.9 21 2.5v8.8h-9.6zM3 12.3h7.4v7.3L3 18.5zM11.4 12.3H21v8.9l-9.6-1.4z"/></svg>'
MAC_ICON = ('<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="currentColor"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2-.1 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.4-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>')
THANKS_MAIN = (
    '<main id="main"> <section class="prose-band ord-band"> <div class="wrap">'
    '<div class="checkout-form card ord" data-ord>'
    # 1. waiting for the bank
    '<div class="ord-state" data-ord-loading> <div class="ord-flake" aria-hidden="true"><span>❄</span></div>'
    '<h1 class="h2">Confirming your payment<span class="ord-dots"><i>.</i><i>.</i><i>.</i></span></h1>'
    '<p class="thx-sub">This takes a few seconds. Please keep this page open.</p>'
    '<ol class="ord-progress" data-ord-progress><li>Payment</li><li>Your serial</li><li>Your download</li></ol> </div>'
    # 2. the order: serial + downloads
    '<div class="ord-state" data-ord-main hidden>'
    '<div class="ord-head"><img data-ord-icon src="/img/icons/christmas-edition.png" width="76" height="76" alt="">'
    '<div><span class="ord-chip" data-ord-chip></span><h1 class="h2" data-ord-title>Thank you!</h1><p class="thx-sub" data-ord-sub></p></div></div>'
    '<div class="ord-key" data-ord-key hidden><small>Your serial number</small><code data-ord-keytext></code>'
    '<button type="button" class="ord-copy" data-ord-copy>Copy serial</button></div>'
    '<div class="ord-key ord-key-wait" data-ord-keywait hidden><div class="ord-lock" aria-hidden="true">🔒</div>'
    '<b>Your serial appears here as soon as we confirm your transfer</b>'
    '<small>Usually within <span data-ord-hours>a few hours</span>. We email it to you too, so you can close this page. '
    'You can download the app now.</small><div class="ord-shimmer" aria-hidden="true"></div></div>'
    '<div class="ord-dl"><a class="ord-btn" data-ord-win href="#">' + WIN_ICON + '<span><b>Download for Windows</b><small>Windows 10 and 11</small></span></a>'
    '<a class="ord-btn" data-ord-mac href="#">' + MAC_ICON + '<span><b>Download for Mac</b><small data-ord-mac-sub>macOS</small></span></a></div>'
    '<p class="ord-toast" data-ord-toast role="status" hidden>Your download is starting…</p>'
    '<ol class="thx-steps"><li>Open the file you downloaded.</li><li>Paste your serial when Withy asks for it.</li>'
    '<li>Enjoy. Your serial works on <b>2 computers</b>.</li></ol>'
    '<p class="co-fine" data-ord-fine></p> </div>'
    # 3. something went wrong
    '<div class="ord-state" data-ord-problem hidden> <div class="ord-bad" aria-hidden="true">!</div>'
    '<h1 class="h2" data-ord-ptitle></h1><p class="thx-sub" data-ord-ptext></p>'
    '<div class="ord-actions" data-ord-pacts></div> </div>'
    '</div>'
    '<p class="ord-seller">Sold by <b>Gerges Magdy</b>, independent developer, Egypt · Card payments by Paymob · '
    '<a href="/en/support/">Help</a> · <a href="/en/refunds/">Refunds</a></p>'
    '</div> </section>'
    '<link rel="stylesheet" href="/withy-shop.css"><script src="/withy-config.js"></script><script src="/withy-pages.js" defer></script></main>'
)

UPDATES_MAIN = (
    '<main id="main"> <section class="prose-band" style="padding-block:124px 84px"> <div class="wrap">'
    '<div class="sec-head" style="margin-bottom:28px"> <span class="eyebrow">Updates</span> <h1 class="h1">What’s new</h1>'
    '<p class="lead">Every update is free for the version you own. The app tells you when a new one is ready.</p> </div>'
    '<div class="news" data-news><p class="news-empty">Loading…</p></div> </div> </section>'
    '<link rel="stylesheet" href="/withy-shop.css"><script src="/withy-config.js"></script><script src="/withy-pages.js" defer></script></main>'
)


REVIEW_MAIN = (
    '<main id="main"> <section class="prose-band" style="padding-block:124px 84px"> <div class="wrap">'
    '<form class="checkout-form card rv" data-review novalidate>'
    '<div data-rv-form> <span class="eyebrow">Your review</span> <h1 class="h2">How is Withy treating you?</h1>'
    '<p class="thx-sub">A few honest words help other people find Withy, and help us make it better.</p>'
    '<fieldset class="rv-stars" aria-label="Your rating">'
    + "".join(f'<input type="radio" name="stars" id="rv{n}" value="{n}"{" checked" if n == 5 else ""}><label for="rv{n}" title="{n} star{"s" if n > 1 else ""}">★</label>' for n in (5, 4, 3, 2, 1)) +
    '</fieldset>'
    '<div class="co-field"> <label class="co-lbl" for="rv-msg">Your review</label>'
    '<textarea id="rv-msg" class="co-input" name="message" rows="5" required placeholder="What do you like? What would make it even better?"></textarea> </div>'
    '<div class="co-two"> <div class="co-field"> <label class="co-lbl" for="rv-name">Name</label>'
    '<input id="rv-name" class="co-input" name="name" autocomplete="name" required placeholder="As you would like it shown"> </div>'
    '<div class="co-field"> <label class="co-lbl" for="rv-email">Email</label>'
    '<input id="rv-email" class="co-input" name="email" type="email" autocomplete="email" required placeholder="you@example.com"> </div> </div>'
    '<input class="co-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">'
    '<p class="co-error" data-rv-error role="alert" hidden></p>'
    '<button type="submit" class="btn btn-primary btn-lg co-go">Send my review</button>'
    '<p class="co-fine">We may show your review and first name on this site. We never show your email.</p> </div>'
    '<div data-rv-done hidden> <div class="co-done-ic" aria-hidden="true">✓</div> <h1 class="h2">Thank you!</h1>'
    '<p class="thx-sub">Your review means a lot to us. Merry Christmas from Withy.</p>'
    '<a class="btn btn-secondary" href="/en/">Back to Withy</a> </div>'
    '</form> </div> </section>'
    '<link rel="stylesheet" href="/withy-shop.css"><script src="/withy-config.js"></script><script src="/withy-pages.js" defer></script></main>'
)


def patch_extras():
    """A 404 page (the site's own look), sitemap.xml and robots.txt."""
    t = read("en/terms/index.html")
    t = re.sub(r'<main id="main">[\s\S]*?</main>', lambda m: (
        '<main id="main"> <section class="prose-band"> <div class="wrap" style="text-align:center;padding-block:40px">'
        '<p style="font-size:4rem;margin:0">❄️</p> <h1 class="h1">This page melted away.</h1>'
        '<p class="lead" style="margin:12px auto 28px;max-width:520px">The link may be old, or the address has a typo.</p>'
        '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap"> <a class="btn btn-primary" href="/en/">Back to Withy</a>'
        '<a class="btn btn-secondary" href="/en/contact/">Contact support</a> </div> </div> </section> </main>'), t, count=1)
    t = re.sub(r"<title>.*?</title>", "<title>Page not found | Withy</title>", t, count=1, flags=re.S)
    t = t.replace("</head>", '<meta name="robots" content="noindex"></head>', 1)
    write("404.html", t)
    for rel, main in (("en/thanks/index.html", THANKS_MAIN), ("en/updates/index.html", UPDATES_MAIN), ("en/review/index.html", REVIEW_MAIN)):
        t = read("en/terms/index.html")
        t = re.sub(r'<main id="main">[\s\S]*?</main>', lambda m, h=main: h, t, count=1)
        (DIST / rel).parent.mkdir(parents=True, exist_ok=True)
        write(rel, t)
    pages = [r for r in SEO if r not in NOINDEX]
    urls = "".join(f"<url><loc>{SITE_URL}/{r[: -len('index.html')]}</loc></url>" for r in pages)
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
               + urls + '</urlset>\n')
    (DIST / "sitemap.xml").write_text(sitemap, encoding="utf-8")
    robots = ("User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /download/\nDisallow: /en/checkout/\n\n"
              f"Sitemap: {SITE_URL}/sitemap.xml\n")
    (DIST / "robots.txt").write_text(robots, encoding="utf-8")


if __name__ == "__main__":
    patch_home()
    patch_edition()
    patch_companion()
    patch_rest()
    patch_extras()
    print("patched")
