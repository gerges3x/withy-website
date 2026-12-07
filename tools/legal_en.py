"""The English legal pages (Refunds, Terms, Privacy, Credits), used by patch_en.py.

TODO for the seller before launch: SELLER (your full legal name), the domain in SITE_URL (patch_en.py), and check the
refund window (14 days) is what you want. This is a sensible starting text, not legal advice.
"""

SELLER = "Gerges Magdy"                # the person who sells Withy (shown in Terms and Privacy)
COUNTRY = "Egypt"
UPDATED = "7 December 2026"
EMAIL = "support@get-withy.app"
PHONE = "+20 122 909 2355"    # shown on About, Contact, Terms, Privacy and Delivery (Paymob asks for one)
ADDRESS = "26 Luxor Street, Giza, Egypt"
# The prices that count are in shop/worker.js; these are the same, shown on the legal pages.
PRICES = [("Withy Christmas Edition", "EGP 120", "$7.99"), ("SnowBuddy", "EGP 75", "$4.99"), ("Withy Pro (both apps)", "EGP 150", "$9.99")]
SUPPORT = '<a href="/en/contact/">our support page</a>'
REFUND_DAYS = 14


def _card(eyebrow, title, lead, sections):
    body = "".join(f'<div> <h2>{h}</h2> {html} </div>' for h, html in sections)
    return (
        '<main id="main"> <section class="prose-band"> <div class="wrap"> <article class="prose-card legal">'
        f'<span class="eyebrow" style="margin-bottom:8px">{eyebrow}</span> <h1>{title}</h1>'
        f'<p class="lead" style="margin-bottom:10px">{lead}</p>'
        f'<p class="legal-date">Last updated: {UPDATED}</p>{body}'
        '<div style="margin-top:32px"> <a class="btn btn-secondary btn-sm" href="/en/">← Back to home</a> </div>'
        '</article> </div> </section> </main>'
    )


def contact_block():
    """The seller's details: name, email, phone and address (phone and address show once they are filled in above)."""
    rows = [("Seller", f"{SELLER}, independent developer"), ("Email", f'<a href="mailto:{EMAIL}">{EMAIL}</a>')]
    if PHONE:
        rows.append(("Phone", f'<a href="tel:{PHONE.replace(" ", "")}">{PHONE}</a>'))
    rows.append(("Address", ADDRESS or COUNTRY))
    return '<dl class="seller-card">' + "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in rows) + "</dl>"


def price_table():
    rows = "".join(f"<tr><td>{n}</td><td><b>{e}</b></td><td>{u}</td></tr>" for n, e, u in PRICES)
    return ('<table class="price-table"><thead><tr><th>Product</th><th>Price in Egypt</th><th>Price outside Egypt</th></tr></thead>'
            f"<tbody>{rows}</tbody></table><p>Prices include everything: there are no extra fees and no subscription.</p>")


def ul(*items):
    return "<ul>" + "".join(f"<li>{i}</li>" for i in items) + "</ul>"


REFUNDS = _card("Legal", "Refund Policy", "If Withy isn't right for you, you get your money back.", [
    (f"{REFUND_DAYS}-day refund", f"<p>You can ask for a full refund within <b>{REFUND_DAYS} days</b> of your purchase, for any reason. "
     f"Write to us through {SUPPORT} with your order number (it starts with <b>W-</b> or <b>P-</b>) or the email you bought with.</p>"),
    ("After a refund", "<p>The licence key from that order is turned off, so it stops activating on new computers. "
     "Please remove Withy from your computers.</p>"),
    ("How the money comes back", ul(
        "<b>Card payments</b> go back to the same card through our payment partner. Your bank usually shows it within 5 to 10 business days.",
        "<b>InstaPay payments</b> go back by InstaPay to the account that sent the money, within 7 business days of our reply.",
    )),
    ("InstaPay transfers we can't confirm", "<p>If we can't match your receipt to a transfer, we write to you first. "
     "If we still can't confirm it, any money that did reach us is sent back in full.</p>"),
    ("Bought twice by mistake?", "<p>Tell us and we refund the extra order straight away, even after "
     f"{REFUND_DAYS} days.</p>"),
    ("After " + str(REFUND_DAYS) + " days", "<p>Refunds after this window are up to us, but if Withy doesn't work on a supported computer "
     "and we can't fix it, we will refund you.</p>"),
])

TERMS = _card("Legal", "Terms of Use", "The short, fair rules for buying and using Withy.", [
    ("Who we are", f"<p>Withy, Withy Pro and SnowBuddy are made and sold by {SELLER}, an independent developer based in {COUNTRY} "
     f"(“we”). Questions: {SUPPORT}.</p>" + contact_block()),
    ("What you buy", ul(
        "<b>Withy Christmas Edition</b>: real snow and a little Christmas world on your desktop.",
        "<b>SnowBuddy</b>: the snowman buddy that keeps you company while you work.",
        "<b>Withy Pro</b>: both of the above in one app.",
        "Each is a one-time purchase, not a subscription.",
    )),
    ("Your licence", "<p>When you pay, you get a personal licence key. With it you may install and use the product you bought on "
     "<b>up to 2 computers</b> that you own or use (Windows, or Mac once the Mac version is out). To move to a new computer, free a place "
     "in the app (Settings, Licence) or ask us.</p>"
     + ul("Don't share, sell or publish your key.", "Don't copy, modify, reverse-engineer or resell the software.",
          "You may use Withy at home or at work, and show it in videos and streams.")),
    ("Prices", price_table()),
    ("Paying", "<p>The price is shown before you pay. <b>Card payments</b> (Visa, Mastercard, Meeza) are processed securely by "
     "<b>Paymob</b>; your card details go straight to Paymob and never reach us. <b>InstaPay payments</b> (Egypt) are checked by hand; "
     "your serial is sent once the transfer is confirmed.</p>"),
    ("Delivery", '<p>Withy is software delivered online: nothing is shipped. Right after a card payment, your order page shows your serial '
     'and the download, and we email them to you. See our <a href="/en/shipping/">Shipping and Delivery Policy</a>.</p>'),
    ("Updates", "<p>Fixes and updates for the version you bought are free. A future major version or a new season may be sold separately.</p>"),
    ("Refunds", '<p>See our <a href="/en/refunds/">Refund Policy</a>: a full refund within 14 days.</p>'),
    ("Offers by email", "<p>Joining our offers list is optional and never needed to buy. Every offer email has a link to leave the list.</p>"),
    ("No warranty", "<p>We work hard to make Withy reliable, but it is provided “as is”. We don't promise it will run on every computer "
     "or never have a bug. Windows may warn you the first time you open it; that is normal for small independent apps.</p>"),
    ("Limits", "<p>To the extent the law allows, we are not responsible for indirect losses, and our total responsibility for any claim is "
     "limited to what you paid for the product.</p>"),
    ("The rules that apply", f"<p>These terms are governed by the laws of {COUNTRY}. Your rights as a consumer under the laws of your own "
     "country still apply. If we change these terms, the new date appears at the top.</p>"),
])

PRIVACY = _card("Legal", "Privacy Policy", "What we collect, why, and what we never touch.", [
    ("In short", ul(
        "We collect only what we need to sell you Withy and help you.",
        "The apps run on your computer. They don't watch what you type or send your files anywhere.",
        "We never sell your data.",
    )),
    ("When you buy", "<p>We keep your <b>name, email and country</b>, the product, your order number and your licence key. "
     "For <b>InstaPay</b>, we also keep the screenshot of your transfer and the reference you give us, to check the payment. "
     "For <b>card</b> payments, your card details go straight to Paymob and never reach us.</p>"),
    ("When you write to us", "<p>We keep your message, name and email to answer you.</p>"),
    ("Offers list (optional)", "<p>If you join, we keep your email (and name and country if you gave them) to send offers and news. "
     "Leave any time with the link in every email; we then stop writing to you.</p>"),
    ("Activation", "<p>When you activate a key, the app sends the key, an anonymous ID for your computer (a scrambled code made from "
     "Windows' machine ID) and your computer's name to our activation server, so one key works on up to 2 computers. "
     "That's all it sends. After that the app checks your licence offline.</p>"),
    ("What the apps do on your computer", ul(
        "<b>Withy</b> reads where your windows and mouse pointer are, so snow can sit on windows. Settings stay in <code>%AppData%\\Withy</code>.",
        "<b>Weather</b>: if you pick a city, Withy asks Open-Meteo for the weather there (the city or its coordinates are sent). Nothing else.",
        "<b>SnowBuddy</b> can show the song that's playing, remember recent copies for its clipboard tool, notice new downloads and when a "
        "render finishes, and look away from password boxes. All of it stays on your computer and is never sent to us.",
        "No keystroke logging, no screenshots, no tracking, no ads.",
    )),
    ("Who helps us", "<p>A few trusted services process data for us, only to run the shop:</p>" + ul(
        "<b>Cloudflare</b>: hosts this website, the shop and the activation server, and stores orders and receipts.",
        "<b>Paymob</b>: card payments (Visa, Mastercard, Meeza).",
        "<b>Resend</b>: sends our emails (your key, receipts, replies).",
        "<b>Google Fonts</b>: the website's fonts load from Google, which sees your IP address.",
    )),
    ("How long we keep it", ul(
        "Orders and keys: as long as your licence is in use, and as long as tax rules require.",
        "Transfer screenshots: up to 12 months after the order.",
        "Support messages: up to 2 years.",
        "Offers list: until you leave it.",
    )),
    ("Your rights", f"<p>You can ask to see, correct or delete your data, or object to how we use it. Write to us through {SUPPORT}. "
     f"We follow {COUNTRY}'s Personal Data Protection Law (No. 151 of 2020) and, for buyers abroad, the privacy rights of your country, "
     "such as the GDPR in Europe.</p>"),
    ("Who is responsible", contact_block()),
])

CREDITS = _card("Acknowledgements", "Credits", "The people, data and tools that make Withy possible.", [
    ("Weather data", '<p>Weather in Withy comes from <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a>, '
     'used under the <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> licence.</p>'),
    ("Sounds", '<p>Sleigh bells, wind, the plow\'s engine, Santa\'s voice and the fireworks are from '
     '<a href="https://pixabay.com/" target="_blank" rel="noopener">Pixabay</a>, used under the Pixabay Content License.</p>'),
    ("Website music", '<p>“Jingle Bells (Calm)” by Kevin MacLeod '
     '(<a href="https://incompetech.com/" target="_blank" rel="noopener">incompetech.com</a>), licensed under '
     '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons: By Attribution 4.0</a>.</p>'),
    ("Art", "<p>The Santa sleigh and Christmas tree drawings are used under commercial licences.</p>"),
    ("Built with", "<p>.NET, Direct3D 11, DirectComposition, Vortice.Windows and Microsoft Edge WebView2 for the apps; "
     "Astro and Cloudflare for this website.</p>"),
    ("Fonts", "<p>Playfair Display, Inter, Lemonada and Alexandria, under the SIL Open Font License.</p>"),
])


SHIPPING = _card("Legal", "Shipping and Delivery Policy", "Withy is software: it arrives online, in minutes, never by post.", [
    ("What you receive", ul(
        "A <b>serial number</b> (licence key) for the product you bought, for <b>2 computers</b>.",
        "A <b>download link</b> for the app: Windows now, Mac as soon as the Mac version is out.",
        "Nothing physical is shipped, and there are no shipping fees.",
    )),
    ("When it arrives", ul(
        "<b>Card (Visa, Mastercard, Meeza, by Paymob):</b> right away. After paying you land on your order page, which shows your serial "
        "and the download buttons, and we email them to you within minutes.",
        "<b>InstaPay (Egypt):</b> you can download the app right away; your serial appears on your order page and arrives by email once we "
        "confirm your transfer, usually within a few hours.",
    )),
    ("Where it goes", "<p>To the email address you write at checkout. Please check it carefully. "
     "If nothing arrives, look in your spam folder, then write to us and we will send it again.</p>"),
    ("Lost your serial or link?", f"<p>Write to {SUPPORT} with the email you bought with or your order number (it starts with <b>W-</b>), "
     "and we send everything again, free, at any time.</p>"),
    ("Delivery problems", f'<p>If you paid and received nothing within 24 hours, contact us and we fix it quickly, or refund you in full '
     f'(see the <a href="/en/refunds/">Refund Policy</a>).</p>' + contact_block()),
])
