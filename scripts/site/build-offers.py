"""Builds the offers page and its topic pages, in Hebrew and English, from features.html (head, top bar, footer).
Usage: python scripts/site/build-offers.py website   (run it after scripts/site/build-pages.mjs)
The offers page compares affiliate offers; each topic page answers one search (bank fees, trading accounts,
cash-flow apps, and one page per provider). None of them names the site's own product in its content."""
import re, sys, os, html, json
site = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
with open(os.path.join(ROOT, 'data', 'benefits.json'), encoding='utf-8') as catalog_file:
    CATALOG = json.load(catalog_file)['offers']
CATALOG_BY_ID = {offer['id']: offer for offer in CATALOG}
# The offers the tabs render; a new catalog id must be added here deliberately.
SITE_OFFER_IDS = ['onezero-bank', 'psagot-trade', 'ibi-trade', 'meitav-trade', 'riseup-cashflow', 'cover-referral', 'wise-transfer']
os.chdir(site)
ORIGIN = 'https://sergey-bar.github.io/Penny/'
L = {'bank': 'https://onezero.onelink.me/kAPm/nsavhvci', 'riseup': 'https://riseup-friends.link/cmr?icrc=i0Cefk-9g',
     'psagot': 'https://www.psagotrade.com/friendaffiliate/?account=150211915', 'ibi': 'https://cloud.mc.ibi.co.il/rc?c=C00015233',
     'meitav': 'https://landing.meitav.co.il/he-IL/landing/trade/tradeleadsfreinds?utm_medium=A03A05DDBBA07FB071E5C2B3AF912852'}

def svg(d, fill=False):
    return ('<svg viewBox="0 0 24 24" fill="%s" stroke="%s" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>'
            % ('currentColor' if fill else 'none', 'none' if fill else 'currentColor', d))
I = {
 'bank': svg('<path d="M3 10l9-6 9 6M5 10v8M9.500 10v8M14.500 10v8M19 10v8M3 21h18"/>'),
 'chart': svg('<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'),
 'flow': svg('<path d="M3 7a2 2 0 0 1 2-2h13v4M3 7v10a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14h.010"/>'),
 'fee': svg('<circle cx="12" cy="12" r="9"/><path d="M9 15l6-6M9.500 9.500h.010M14.500 14.500h.010"/>'),
 'il': svg('<path d="M5 20V11M11 20V4M17 20v-7M2 20h20"/>'),
 'globe': svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
 'deposit': svg('<path d="M12 4v11m-4.500-4.500L12 15l4.500-4.500M5 19.500h14"/>'),
 'gift': svg('<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.500-3-5-3-5-.500S10 7 12 7zm0 0c1.500-3 5-3 5-.500S14 7 12 7z"/>'),
 'plus': svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
 'card': svg('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10.500h18M7 15h4"/>'),
 'shield': svg('<path d="M12 3l8 3v6c0 4.500-3.200 8-8 9-4.800-1-8-4.500-8-9V6z"/>'),
 'link': svg('<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700L12 6.300M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>'),
 'family': svg('<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 4.600a3.500 3.500 0 0 1 0 6.800M18 14.200a6.500 6.500 0 0 1 3.500 5.800"/>'),
 'person': svg('<path d="M21 12a8 8 0 0 1-11.600 7.100L4 20l1-4.600A8 8 0 1 1 21 12z"/>'),
 'ai': svg('<path d="M11 4l1.800 4.700L17.500 10.500l-4.700 1.800L11 17l-1.800-4.700L4.500 10.500l4.700-1.800zM19 15v4M17 17h4"/>'),
 'phone': svg('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'),
 'pension': svg('<path d="M4 20h16M7 17v-5m5 5V9m5 8V5"/>'),
 'umbrella': svg('<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9zM12 12v6a2 2 0 0 0 4 0"/>'),
 'calendar': svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'),
 'lock': svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
 'bell': svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20.500h4"/>'),
 'cart': svg('<path d="M3 4h2.500l2.200 11h10.300l2-7.500H6.300"/><circle cx="9.500" cy="19.500" r="1.500"/><circle cx="17" cy="19.500" r="1.500"/>'),
 'star': svg('<path d="M12 3.500l2.700 5.500 6 .900-4.350 4.200 1 6-5.350-2.800-5.350 2.800 1-6L3.300 9.900l6-.900z"/>'),
 'yes': '<svg class="ox-mark yes" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>',
 'no': '<svg class="ox-mark no" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>',
 'na': '<svg class="ox-mark na" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 12h10"/></svg>',
}

def rowhead(icon, text): return '<span class="ox-crit">%s<span>%s</span></span>' % (I[icon], text)
def val(v, n=''): return '<b>%s</b>%s' % (v, '<small>%s</small>' % n if n else '')
def badge(text, up='', logo=''):
    if logo: return '<img class="row-logo ox-badge" src="%sassets/logos/%s" alt="" width="44" height="44" loading="lazy" decoding="async">' % (up, logo)
    return '<span class="row-logo mono ox-badge" aria-hidden="true">%s</span>' % text

def plain(h):
    """A header cell as plain text, for the label each value carries when a table stacks into cards on phones."""
    h = re.sub(r'<(span|i)[^>]*aria-hidden="true"[^>]*>.*?</\1>', '', h, flags=re.S)
    return html.escape(re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', h))).strip(), quote=True)

def table(cid, cap, head, rows, offer_cols=(), cls='', own_rows=0):
    """A comparison table. Wide screens: a hairline table whose head row sticks under the top bar.
    Phones: every row stacks into a card, each value under its column's name (data-label)."""
    labels = [plain(h) for h in head]
    th = ''.join('<th scope="col"%s>%s</th>' % (' class="is-offer"' if i - 1 in offer_cols else '', h) for i, h in enumerate(head))
    body = ''.join('<tr%s><th scope="row">%s</th>%s</tr>' % (' class="is-own"' if n < own_rows else '', r[0], ''.join(
        '<td data-label="%s"%s>%s</td>' % (labels[i + 1], ' class="is-offer"' if i in offer_cols else '', c) for i, c in enumerate(r[1:]))) for n, r in enumerate(rows))
    return ('<div class="ox-table %s" role="region" tabindex="0" aria-labelledby="%s"><table><caption id="%s">%s</caption><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>'
            % (cls, cid, cid, cap, th, body))

MONTHS = 'January February March April May June July August September October November December'.split()

def checked_on(word, iso, lang):
    """A date people read, with the ISO date in the markup."""
    y, mo, d = iso.split('-')
    shown = '%d.%d.%s' % (int(d), int(mo), y) if lang == 'he' else '%d %s %s' % (int(d), MONTHS[int(mo) - 1], y)
    return '%s%s<time datetime="%s">%s</time>' % (word, '' if lang == 'he' else ' ', iso, shown)

def checked_for(lang, href):
    """The per-offer last-verified date, so a shared header date cannot overstate freshness."""
    for offer in CATALOG:
        if offer['ctaUrl'] == html.unescape(href):
            return checked_on('נבדק ב-' if lang == 'he' else 'Checked', offer['lastVerified'], lang)
    return M[lang]['asof']

def card(kind, name, points, steps, terms, href, cta, badge_html, lang, fit=None, disclosure='', about=''):
    """An offer in scan-first form: one line per benefit, the number first, then the terms, the date and the disclosure."""
    m = M[lang]
    asof = checked_for(lang, href)
    pts = ''.join('<li>%s<span><b>%s</b> %s</span></li>' % (I[i], b, t) for i, b, t in points)
    ol = ('<ol class="ox-steps">%s</ol>' % ''.join('<li>%s</li>' % x for x in steps)) if steps else ''
    # Who it suits. The conditions that limit it stay in the terms line under it.
    if fit:
        ol += '<div class="ox-fit"><div class="ox-fit-col is-yes"><p class="ox-fit-h">%s</p><ul>%s</ul></div></div>' % (m['fit_yes'], ''.join('<li>%s</li>' % x for x in fit[0]))
    disc = ('<p class="ox-offer-disclosure"><b>%s</b> %s</p>' % (m['disclose'], disclosure)) if disclosure else ''
    return ('<article class="ox-offer"><header class="ox-offer-head">%s<div><p class="ox-kind">%s</p><h3>%s</h3></div></header><p class="ox-about">%s</p><ul class="ox-points">%s</ul>%s'
            '<p class="ox-terms"><b>%s</b> %s</p>%s<div class="ox-offer-foot"><a class="btn btn-primary" rel="sponsored noopener" target="_blank" href="%s">%s<span class="sr"> %s</span></a>'
            '<p class="ox-fine"><span class="ox-tag">%s</span><span>%s</span></p></div></article>') % (badge_html, kind, name, about, pts, ol, m['terms'], terms, disc, href, cta, m['newtab'], m['aff'], asof)

def mono(text):
    return '<span class="row-logo mono" aria-hidden="true">%s</span>' % text

def stats(items):
    """Key figures in the hero: the number first, what it is under it."""
    return '<ul class="ox-stats">%s</ul>' % ''.join('<li><b>%s</b><span>%s</span></li>' % q for q in items)

# ---------- data ----------
# ONE ZERO plans, from onezerobank.com/plans (read 2026-12-01).
PLAN_ROWS = [  # (he, en, Zero, One, One+, One Business)
 ('פטור מורחב מעמלות עו״ש', 'Wide exemption from account fees', 1, 1, 1, 1),
 ('פיקדונות בריבית, על כל סכום', 'Interest-bearing deposits, on any amount', 1, 1, 1, 1),
 ('כרטיס בלי עמלות מט״ח', 'Card with no foreign-currency fees', 0, 1, 1, 1),
 ('בלי דמי כרטיס', 'No card fee', 0, 1, 1, 1),
 ('בלי עמלה על המרת מט״ח בחשבון', 'No fee on currency conversion in the account', 0, 1, 1, 1),
 ('עמלות מסחר מוזלות בניירות ערך', 'Reduced securities trading fees', 0, 1, 1, 1),
 ('10 פעולות קנייה ומכירה בני״ע בחינם בחודש', '10 free securities trades a month', 0, 0, 1, 0),
 ('בלי דמי ניהול ומשמרת בהשקעות', 'No custody or management fee on investments', 1, 1, 1, 1),
 ('בלי עמלת ערבות בנקאית', 'No bank-guarantee fee', 0, 1, 1, 1),
 ('צ׳ק אפ פיננסי יומי', 'Daily financial check-up', 0, 1, 1, 1),
 ('ייעוץ פנסיוני', 'Pension advice', 0, 1, 1, 1),
 ('תובנות מותאמות אישית', 'Personalised insights', 0, 1, 1, 1),
]
# What each plan is, in a word: the tables name a plan by it rather than by the bank's name, which the logo already gives.
PLAN_KIND = {'he': ['בסיסי', 'מורחב', 'פרימיום', 'עסקי'], 'en': ['basic', 'extended', 'premium', 'business']}
plan_label = lambda lang, k, name: '<bdi>%s</bdi> (%s)' % (name, PLAN_KIND[lang][k])
PLANS = {
 'he': [('Zero', 'תשלום לפי שימוש', 'בלי עמלות עו״ש עיקריות ובלי דמי ניהול ומשמרת. מחויבים רק על מה שמשתמשים.', 'למי שרוצה חשבון בלי תשלום חודשי קבוע.'),
        ('One', 'חינם בהעברת 5,000 ₪ בחודש, אחרת 49 ₪', 'בלי עמלות עו״ש ודמי כרטיס, כרטיס וחשבון בלי עמלות מט״ח, ופיקדונות בריבית.', 'למי שמעביר לחשבון 5,000 ₪ בחודש, ומשלם או קונה במט״ח.'),
        ('One+', 'חינם בהעברת 10,000 ₪ בחודש, אחרת 89 ₪', 'כל מה שב-One, ועוד 10 פעולות בניירות ערך בחינם בכל חודש.', 'למי שמעביר 10,000 ₪ בחודש וקונה ניירות ערך כמה פעמים בחודש.'),
        ('One Business', 'חינם בהעברת 5,000 ₪ בחודש, אחרת 49 ₪', 'ניהול מע״מ אוטומטי וחשבוניות דיגיטליות, וכל מה שב-One.', 'לעצמאים ולעסקים קטנים שאינם תאגידים.')],
 'en': [('Zero', 'Pay as you go', 'No main account fees and no custody or management fee. You pay only for what you use.', 'For anyone who wants an account with no fixed monthly payment.'),
        ('One', 'Free with ₪5,000 transferred a month, otherwise ₪49', 'No account or card fees, a card and account with no foreign-currency fees, and interest-bearing deposits.', 'For anyone who transfers ₪5,000 a month in, and pays or buys in foreign currency.'),
        ('One+', 'Free with ₪10,000 transferred a month, otherwise ₪89', 'Everything in One, plus 10 free securities trades every month.', 'For anyone who transfers ₪10,000 a month in and buys securities several times a month.'),
        ('One Business', 'Free with ₪5,000 transferred a month, otherwise ₪49', 'Automatic VAT handling and digital invoices, plus everything in One.', 'For freelancers and small businesses that are not corporations.')],
}
# Monthly prices of the account tracks, from Supermarker (TheMarker), "Bank fees reform" page, read 2026-12-01.
BANK_FEES = [('onezero.png', 'ONE ZERO', 'ONE ZERO', '0', '0', '0'), ('hapoalim.png', 'הפועלים', 'Hapoalim', '10', '22', '17.22'), ('leumi.png', 'לאומי', 'Leumi', '10', '25', '18.4'),
             ('discount.png', 'דיסקונט', 'Discount', '9', '25', '19.8'), ('mizrahi.png', 'מזרחי טפחות', 'Mizrahi Tefahot', '10', '29', '18'), ('fibi.png', 'הבינלאומי', 'First International', '9', '26', '17.22'),
             ('mercantile.png', 'מרכנתיל', 'Mercantile', '8.5', '26.5', '19.8'), ('massad.png', 'מסד', 'Massad', '10', '30', '17.22'), ('yahav.png', 'יהב', 'Yahav', '10', '20', '17.22'), ('bankjerusalem.co.il.png', 'ירושלים', 'Bank of Jerusalem', '9.5', '9.5', '14.9')]

STAND = {
 'he': ('במה בולט', [('ליווי אנושי', 'מומחי תזרים'), ('מחיר', 'המנוי הזול ביותר'), ('חינם', 'מסלול ידני ו-API'), ('רוחב', 'פנסיה, ביטוחים ומשכנתא'), ('חיבור', '15 גופים')]),
 'en': ('Where it stands out', [('Human guidance', 'Cash-flow experts'), ('Price', 'Cheapest paid plan'), ('Free', 'Manual plan and API'), ('Breadth', 'Pension, insurance and mortgage'), ('Connection', '15 institutions')]),
}
ACCOUNTS = {
 'he': dict(cols=['חשבון', 'דמי טיפול ומשמרת', 'קנייה ומכירה בישראל', 'קנייה ומכירה בארה״ב', 'הפקדה ראשונית', 'כדאי לדעת'], low='הנמוך בעמודה', rows=[
  ('פסגות טרייד', 'psagot.co.il.png', '', [('0 ₪', 'ללא הגבלת זמן'), ('0.07%', 'לפעולה', 1), ('1 סנט למניה', 'מינימום 6.5 דולר'), ('10,000 ₪', ''), ('חדר מסחר זמין', 'ארץ וחו״ל במערכת אחת')]),
  ('IBI טרייד', 'ibi.co.il.png', '', [('פטור לשנתיים', 'אחר כך 15 ₪ בחודש, מתקזז מול עמלות'), ('0.08%', 'מינימום 2.35 ₪'), ('1 סנט למניה', 'מינימום 7.5 דולר'), ('15,000 ₪', ''), ('חדר מסחר עד 23:00', 'גם בטלפון')]),
  ('מיטב טרייד', 'meitav.png', '', [('פטור ל-3 שנים', 'אחר כך 15 ₪ בחודש, מתקזז מול עמלות'), ('0.08%', 'מינימום 4.65 ₪'), ('1 סנט למניה', 'מינימום 7.5 דולר'), ('5,000 ₪', ''), ('קורס שוק ההון', 'ספריית VOD ל-3 חודשים')]),
  ('אקסלנס טרייד', 'excellence.svg', '', [('פטור לשנתיים', 'אחר כך 15 ₪ בחודש, מתקזז מול עמלות'), ('0.07%', 'מינימום 3 ₪', 1), ('1 סנט למניה', 'מינימום 5 דולר'), ('10,000 ₪', ''), ('המרת מט״ח בעלות קבועה', '')]),
  ('אלטשולר שחם טרייד', 'altshuler.png', '', [('0 ₪', 'בלי מועד סיום, ניתן לשינוי'), ('0.07%', 'מינימום 2.9 ₪', 1), ('1 סנט למניה', 'מינימום 6 דולר'), ('5,000 ₪', ''), ('הוראת קבע להשקעה', 'שברי מניות, קורס')]),
  ('אינטראקטיב ישראל', '', 'IB', [('0 ₪', 'בלי דמי טיפול ובלי דמי משמרת'), ('אין', 'בלי מסחר בבורסת תל אביב'), ('1 סנט למניה', 'מינימום 2.5 דולר', 1), ('בלי מינימום', '', 1), ('כ-160 שווקים בחו״ל', 'פיקוח ומיסוי שונים מבית השקעות ישראלי')]),
  ('בנק הפועלים', 'hapoalim.png', '', [('בלי דמי טיפול', 'דמי משמרת 0.6% בישראל, 0.8% בחו״ל'), ('0.4%', 'תעריף ספר'), ('0.3%', 'מינימום 20 דולר'), ('דרך חשבון הבנק', ''), ('המחיר נקבע בהצעה אישית', '')]),
  ('בנק לאומי', 'leumi.png', '', [('בלי דמי טיפול', 'דמי משמרת 0.6% בישראל, 0.8% בחו״ל'), ('0.4%', 'תעריף ספר'), ('0.3%', 'מינימום 24 דולר'), ('דרך חשבון הבנק', ''), ('המחיר נקבע בהצעה אישית', '')]),
  ('בנק דיסקונט', 'discount.png', '', [('בלי דמי טיפול', 'דמי משמרת 0.8%'), ('0.4%', 'תעריף ספר'), ('0.59%', 'מינימום 23.5 דולר'), ('דרך חשבון הבנק', ''), ('המחיר נקבע בהצעה אישית', '')]),
  ('מזרחי טפחות', 'mizrahi.png', '', [('בלי דמי טיפול', 'דמי משמרת 0.7% בישראל, 0.78% בחו״ל'), ('0.52%', 'תעריף ספר'), ('0.3%', 'מינימום 25 דולר'), ('דרך חשבון הבנק', ''), ('המחיר נקבע בהצעה אישית', '')])]),
 'en': dict(cols=['Account', 'Account and custody fees', 'Buying and selling in Israel', 'Buying and selling in the US', 'First deposit', 'Good to know'], low='Lowest in the column', rows=[
  ('Psagot Trade', 'psagot.co.il.png', '', [('₪0', 'No time limit'), ('0.07%', 'Per trade', 1), ('1 cent per share', '6.5 USD minimum'), ('₪10,000', ''), ('Trading desk available', 'Israel and abroad in one system')]),
  ('IBI Trade', 'ibi.co.il.png', '', [('Waived for 2 years', 'Then ₪15 a month, offset by trading fees'), ('0.08%', '₪2.35 minimum'), ('1 cent per share', '7.5 USD minimum'), ('₪15,000', ''), ('Trading desk until 23:00', 'By phone too')]),
  ('Meitav Trade', 'meitav.png', '', [('Waived for 3 years', 'Then ₪15 a month, offset by trading fees'), ('0.08%', '₪4.65 minimum'), ('1 cent per share', '7.5 USD minimum'), ('₪5,000', ''), ('Capital-markets course', 'VOD library for 3 months')]),
  ('Excellence Trade', 'excellence.svg', '', [('Waived for 2 years', 'Then ₪15 a month, offset by trading fees'), ('0.07%', '₪3 minimum', 1), ('1 cent per share', '5 USD minimum'), ('₪10,000', ''), ('Fixed-cost currency conversion', '')]),
  ('Altshuler Shaham Trade', 'altshuler.png', '', [('₪0', 'No end date, may change'), ('0.07%', '₪2.9 minimum', 1), ('1 cent per share', '6 USD minimum'), ('₪5,000', ''), ('Standing order to invest', 'Fractional shares, a course')]),
  ('Interactive Israel', '', 'IB', [('₪0', 'No account fee and no custody fee'), ('None', 'No trading on the Tel Aviv exchange'), ('1 cent per share', '2.5 USD minimum', 1), ('No minimum', '', 1), ('About 160 markets abroad', 'Supervision and tax differ from an Israeli investment house')]),
  ('Bank Hapoalim', 'hapoalim.png', '', [('No account fee', 'Custody fee 0.6% in Israel, 0.8% abroad'), ('0.4%', 'List price'), ('0.3%', '20 USD minimum'), ('Through the bank account', ''), ('The price is set in a personal offer', '')]),
  ('Bank Leumi', 'leumi.png', '', [('No account fee', 'Custody fee 0.6% in Israel, 0.8% abroad'), ('0.4%', 'List price'), ('0.3%', '24 USD minimum'), ('Through the bank account', ''), ('The price is set in a personal offer', '')]),
  ('Bank Discount', 'discount.png', '', [('No account fee', 'Custody fee 0.8%'), ('0.4%', 'List price'), ('0.59%', '23.5 USD minimum'), ('Through the bank account', ''), ('The price is set in a personal offer', '')]),
  ('Mizrahi Tefahot', 'mizrahi.png', '', [('No account fee', 'Custody fee 0.7% in Israel, 0.78% abroad'), ('0.52%', 'List price'), ('0.3%', '25 USD minimum'), ('Through the bank account', ''), ('The price is set in a personal offer', '')])]),
}

PLAT_BADGE = {'RiseUp': 'R', 'Shavve': 'S', 'Moneytor': 'M', 'FamilyBiz': 'F', 'Cover': 'C', 'MyFinanda': 'MF'}
PLAT_LOGO = {'RiseUp': 'riseup.co.il.png', 'Shavve': 'shavve.io.png', 'Moneytor': 'moneytor.co.il.png', 'FamilyBiz': 'familybiz.co.il.png', 'Cover': 'cover.co.il.png'}
# Short forms for the cash-flow table: one bold value and at most a few words under it.
SHORT = {
 'he': {
  '55 ₪ לחודש, אחרי חודש חינם. אין מסלול שנתי': ('55 ₪', 'חודש ראשון חינם'),
  '19 ₪ (Pro), אחרי 30 יום חינם': ('19 ₪', '30 יום חינם'),
  '49 ₪ (פרימיום, אחרי 7 ימי ניסיון). בסיסי ידני: 0 ₪': ('49 ₪', '7 ימי ניסיון'),
  '29.2 ₪ (פרימיום, בתשלום שנתי). בסיסי: 0 ₪': ('29.2 ₪', 'בתשלום שנתי'),
  'המחירון לא זמין כרגע': ('לא זמין', ''),
  'בנקאות פתוחה מורשית, בלי סיסמה': ('בנקאות פתוחה', ''),
  'בנקאות פתוחה מורשית, קריאה בלבד': ('בנקאות פתוחה', 'קריאה בלבד'),
  'בן או בת זוג בחינם': ('בן/בת זוג', 'בחינם'),
  'מומחי תזרים, בוואטסאפ': ('מומחי תזרים', ''),
  'הפניה למומחים בתשלום': ('הפניה למומחים', 'בתשלום'),
  'ביטוח ופנסיה דרך סוכנות מורשית': ('סוכנות ביטוח', ''),
  'חיבור ה-AI שלכם': ('AI משלכם', ''),
  'API ו-MCP בפרימיום': ('API ו-MCP', 'בפרימיום'),
  'iOS, אנדרואיד ודפדפן': ('iOS, Android', 'ודפדפן'),
  'iOS ודפדפן': ('iOS', 'ודפדפן'),
  'בחבילות בתשלום': ('בתשלום', ''),
 },
 'en': {
  '₪55 a month, after a free month. No yearly plan': ('₪55', 'first month free'),
  '₪19 (Pro), after 30 free days': ('₪19', '30 days free'),
  '₪49 (Premium, after a 7-day trial). Manual basic: ₪0': ('₪49', '7-day trial'),
  '₪29.2 (Premium, billed yearly). Basic: ₪0': ('₪29.2', 'billed yearly'),
  'Price list not available right now': ('Not available', ''),
  'Licensed open banking, no password': ('Open banking', ''),
  'Licensed open banking, read only': ('Open banking', 'read only'),
  'partner free': ('Partner', 'free'),
  'cash-flow experts, on WhatsApp': ('Cash-flow experts', ''),
  'Referral to paid experts': ('Expert referral', 'paid'),
  'Insurance and pension through a licensed agency': ('Insurance agency', ''),
  'connect your own AI': ('Your own AI', ''),
  'API and MCP in Premium': ('API and MCP', 'in Premium'),
  'iOS, Android and web': ('iOS, Android', 'and web'),
  'iOS and web': ('iOS', 'and web'),
  'in paid packages': ('Paid plans', ''),
 },
}

LABEL = {'he': {'כל הבנקים והכרטיסים במקום אחד': 'הכול במקום אחד', 'מפוקח כנותן שירות מידע פיננסי': 'מפוקח'},
         'en': {'All banks and cards in one place': 'Everything in one place', 'Licensed as a financial information service': 'Licensed'}}
PLATFORMS = ['RiseUp', 'Shavve', 'Moneytor', 'FamilyBiz', 'MyFinanda']
PLAT_ROWS = [(0, 'fee'), (1, 'calendar'), (3, 'bank'), (4, 'link'), (6, 'shield'), (7, 'flow'), (8, 'pension'), (9, 'umbrella'), (11, 'family'), (12, 'person'), (13, 'ai'), (14, 'phone')]

def platform_table(lang):
    s = open('../scripts/site/content/compare-sections.%s.partial' % lang, encoding='utf-8').read()
    t = s[s.index('<table'):s.index('</table>')]
    clean = lambda x: re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', x))).strip()
    heads = [clean(h) for h in re.findall(r'<th[^>]*>(.*?)</th>', t.split('</thead>')[0], flags=re.S)]
    rows = [[clean(c) for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', r, flags=re.S)] for r in re.findall(r'<tr[^>]*>(.*?)</tr>', t.split('</thead>')[1], flags=re.S)]
    rows = [r for r in rows if len(r) == len(heads)]
    cols = [heads.index(n) for n in PLATFORMS]
    yes, no, na = (('כן', 'לא', 'לא צוין') if lang == 'he' else ('Yes', 'No', 'Not stated'))
    def cell(v):
        if v.startswith(na): return I['na'] + '<small>%s</small>' % na
        if v == yes or v.startswith(yes + ' ') or v.startswith(yes + ','):
            rest = v[len(yes):].lstrip(' ,')
            if rest in SHORT[lang]: rest = ' '.join(x for x in SHORT[lang][rest] if x)
            return I['yes'] + ('<small>%s</small>' % rest if rest else '<span class="sr">%s</span>' % yes)
        if v == no:
            return I['no'] + '<span class="sr">%s</span>' % no
        if v in SHORT[lang]: return val(*SHORT[lang][v])
        head = re.split(r'\s\(|\.\s|,\s', v, maxsplit=1)[0]
        return val(head.strip(), v[len(head):].lstrip(' (.,').replace(')', '').strip())
    out = []
    for idx, icon in PLAT_ROWS:
        r = rows[idx]
        out.append([rowhead(icon, LABEL[lang].get(r[0], r[0]))] + [cell(r[c]) for c in cols])
    return out

T = {
 'he': dict(nav='הטבות', 
   cover=dict(kind='פנסיה וביטוחים', cta='להרשמה ל-COVER בחינם', h='כל הפנסיה והביטוחים שלכם, במקום אחד', side='איך זה עובד',
     rows=[('שלב 1', 'נרשמים בחינם', 'באתר COVER, בלי להתקין כלום'), ('שלב 2', 'רואים את הכול', 'פנסיה, חסכונות וביטוחים מכל החברות'), ('שלב 3', 'מקבלים המלצות', 'וסוכן AI שעונה גם בוואטסאפ')],
     proof='הנתונים מגיעים מהמסלקה הפנסיונית וממשרד האוצר.',
     points=[('pension', 'חינם', 'כל הפנסיה והביטוחים במקום אחד'), ('ai', 'המלצות', 'לשיפור התנאים שלכם'), ('gift', '₪100', 'על כל חבר מתאים שמצרפים, אחרי שנרשמתם')],
     fit=['לא בטוחים איפה כל החסכונות והביטוחים שלכם', 'רוצים לדעת כמה אתם משלמים עליהם', 'נוח לכם שחברה חיצונית תרכז את המידע'],
     ref_h='נרשמתם? ₪100 על כל חבר שתצרפו', ref_sub='בתוך COVER מחכה לכם קישור אישי משלכם. ההטבה היא על צירוף חברים, לא על ההרשמה עצמה.',
     ref=[('שולחים את הקישור שלכם', 'מעתיקים אותו מהחשבון שלכם ב-COVER ושולחים לחברים.'), ('החבר משלים את ההצטרפות', 'חבר חדש, עם שכר פנסיוני מעל ₪10,000 בחודש.'), ('מקבלים ₪100 ב-Wolt או Buyme', 'השובר נשלח עד 14 ימי עסקים, בדרך כלל תוך ימים ספורים.')],
     src='COVER: היכולות לפי אתר cover.co.il. תנאי "חבר מביא חבר" לפי מה שמוצג לרשומים בתוך השירות, נבדק ב-22 בדצמבר 2026. מספר השוברים מוגבל, והחברה רשאית לשנות או להפסיק את המבצע בכל עת.'),
   wise=dict(kind='העברות כספים לחו״ל', cta='להרשמה ל-Wise', h='העברה לחו״ל בלי עמלה, עד ₪2,200', side='איך מקבלים את ההטבה',
     rows=[('שלב 1', 'נרשמים', 'דרך הקישור שבדף, כדי שההטבה תחול'), ('שלב 2', 'מזינים סכום', 'ורואים מראש כמה יגיע ליעד'), ('שלב 3', 'מעבירים', 'עד ₪2,200 במטבע אחר, בלי עמלה')],
     proof='ההטבה ניתנת ללקוחות חדשים שנרשמים דרך הזמנה.',
     points=[('gift', '₪0 עמלה', 'על העברה במטבע אחר, עד ₪2,200'), ('globe', 'שער אמצע השוק', 'בלי תוספת שמוסתרת בשער'), ('fee', 'העמלה מוצגת מראש', 'לפני שמאשרים את ההעברה')],
     fit=['שולחים כסף למשפחה או לחברים בחו״ל', 'משלמים לספק, לשכר דירה או ללימודים במטבע זר', 'יש לכם תעודה מזהה ישראלית בתוקף'],
     ref_h='איך משווים עלות של העברה לחו״ל', ref_sub='העמלה היא רק חלק מהמחיר. שלוש בדיקות לפני ששולחים, בבנק או בכל שירות אחר.',
     ref=[('כמה יגיע ליעד', 'משווים את הסכום שהמקבל יקבל בסוף, ולא רק את העמלה.'), ('באיזה שער ממירים', 'שער גרוע יכול לעלות יותר מהעמלה. משווים לשער אמצע השוק של אותו רגע.'), ('מה יורד בדרך', 'בהעברה בנקאית, גם בנקים בדרך ובנק היעד עשויים לגבות עמלה.')],
     src='Wise: ההטבה לפי תנאי ההזמנה שמוצגים ללקוחות Wise, נבדק ב-22 בדצמבר 2026. השער, הצגת העמלה והדרישה לתעודה מזהה לפי אתר Wise. החברה רשאית לשנות את ההטבה.'),
   title='הטבות הצטרפות לבנק ולחשבון מסחר, והשוואת עמלות 2026 · Penny',
   desc='הטבות הצטרפות ל-ONE ZERO, פסגות טרייד, IBI, מיטב טרייד, RiseUp, COVER ו-Wise, עם השוואה קצרה של מסלולי בנק, עמלות מסחר ותוכניות ניהול כסף.',
   h1='הטבות הצטרפות, עם התנאים מראש', lead='עד ₪1,150 במעבר לבנק דיגיטלי, עד ₪300 לחשבון מסחר, והטבות לניהול תזרים, לפנסיה ולהעברות לחו״ל. בכל אחת כתוב מה מקבלים, מה צריך לעשות ומה התנאים.',
   note='קישורי שותפים: אם תצטרפו דרכם, ייתכן שנקבל עמלה או הטבה. זו לא המלצה ולא ייעוץ פיננסי.',
   tabs=['בנק', 'חשבון מסחר', 'ניהול תזרים', 'פנסיה', 'לחו״ל'], tabs_label='תחומים',
   bank=dict(kind='בנק דיגיטלי', name='ONE ZERO', desc='עד 1,150 ₪ ב-BUYME על פתיחת חשבון.',
     steps=['מורידים את האפליקציה ופותחים חשבון One או ‎+One', 'מזינים את הקוד <bdi dir="ltr"><b>SBRARZA3</b></bdi> במסך "ניהול הטבות"', 'מעבירים לחשבון 500 ₪ תוך 90 ימים'],
     terms='ההטבות כפופות לתנאי המבצעים באתר הבנק.', cta='לפתיחת חשבון ב-ONE ZERO',
     plans_h='ארבעת המסלולים של ONE ZERO', plans_more='ההבדלים בין המסלולים', plans_cap='מה כלול בכל מסלול', feature='מה כלול',
     fees_h='המסלולים של ONE ZERO מול עשרה בנקים', fees_cap='מחיר חודשי ודמי כרטיס', cols=['חשבון', 'מחיר חודשי', 'דמי כרטיס אשראי'],
     src='ההטבות: שלושת התקנונים של ONE ZERO, "חבר מביא חבר" (עד 31.12.2026), העברת משכורת והתנהלות שוטפת (שניהם עד 31.1.2027), ודף "חבר מביא חבר" באפליקציה. נבדק ב-22 בדצמבר 2026. המסלולים לפי אתר ONE ZERO, והמחירים בבנקים לפי סופרמרקר (דהמרקר), נכון ל-1 בדצמבר 2026. ב-ONE ZERO אין מסלולי עמלות: ב-One וב-One+ החשבון חינם בהעברה חודשית, ואחרת 49 או 89 ₪. לפי בנק ישראל, המסלולים בבנקים יוחלפו ב-1 ביולי 2027 בעמלה אחת של עד 10 ₪ בחודש. הטבלה כוללת את כל הבנקים שבהשוואת סופרמרקר ואת פפר, לפי האתר שלו. פאגי ואוצר החייל הם חלק מהבינלאומי, איגוד מוזג למזרחי טפחות, ובנק אש עדיין פועל בהזמנה בלבד.'),
   trade=dict(cap='חשבונות מסחר עצמאי', crit='קריטריון',
     psagot=dict(kind='חשבון מסחר', name='פסגות טרייד', desc='200 ₪ לחשבון המסחר, ופטור מדמי טיפול ללא הגבלת זמן.', terms='בהפקדה של 10,000 ₪ לפחות ופעילות של 90 יום, לפי התנאים בדף ההצטרפות.', cta='לפתיחת חשבון בפסגות'),
     ibi=dict(kind='חשבון מסחר', name='IBI טרייד', desc='חבילת הטבות למצטרפים עם קוד הפניה, ופטור מדמי טיפול לשנתיים.', terms='פירוט ההטבות מוצג בתהליך ההצטרפות.', cta='לפתיחת חשבון ב-IBI'),
     meitav=dict(kind='חשבון מסחר', name='מיטב טרייד', cta='לפתיחת חשבון במיטב')),
   riseup=dict(kind='מעקב תזרים במנוי', name='RiseUp', desc='מעקב תזרים חודשי עם AI, ליווי של מומחי תזרים ותווי קנייה לסופר בהנחה.', terms='ההנחה ניתנת למצטרפים חדשים דרך הקישור, לפי התנאים בדף ההצטרפות. אחריה המחיר הרגיל, 55 ₪ בחודש, בלי התחייבות.', cta='להצטרפות ל-RiseUp',
     h='פלטפורמות לניהול תזרים: השוואה', cap='פלטפורמות לניהול כסף', crit='פיצ׳ר',
     src='לפי מה שכל מוצר מפרסם על עצמו באתר שלו או בחנות האפליקציות. "לא צוין" פירושו שלא מצאנו מידע, לא שהיכולת חסרה. תווי הקנייה, היכולות והאבטחה של RiseUp: לפי האפליקציה ואתר RiseUp, נבדק ב-6 בדצמבר 2026. המחיר וההנחה למצטרפים נבדקו שוב ב-22 בדצמבר 2026.')),
 'en': dict(nav='Offers', 
   cover=dict(kind='Pension and insurance', cta='Sign up to COVER for free', h='All your pension and insurance, in one place', side='How it works',
     rows=[('Step 1', 'Sign up for free', 'On the COVER site, nothing to install'), ('Step 2', 'See everything', 'Pension, savings and insurance from every company'), ('Step 3', 'Get recommendations', 'And an AI agent that also answers on WhatsApp')],
     proof='The data comes from the pension clearing house and the Ministry of Finance.',
     points=[('pension', 'Free', 'all your pension and insurance in one place'), ('ai', 'Recommendations', 'for improving your terms'), ('gift', '₪100', 'for each eligible friend you refer, after you join')],
     fit=['You’re not sure where all your savings and insurance are', 'You want to know what you pay for them', 'You’re comfortable with an outside company collecting the data'],
     ref_h='Signed up? ₪100 for each friend you bring', ref_sub='Inside COVER you get a personal link of your own. The reward is for referring friends, not for signing up.',
     ref=[('Send your link', 'Copy it from your COVER account and send it to friends.'), ('Your friend finishes joining', 'A new customer, with a pensionable salary above ₪10,000 a month.'), ('Get ₪100 on Wolt or Buyme', 'The voucher is sent within 14 business days, usually within a few days.')],
     src='COVER: features per cover.co.il. The refer-a-friend terms are as shown to members inside the service, checked 22 December 2026. The number of vouchers is limited, and the company may change or stop the promotion at any time.'),
   wise=dict(kind='Money transfers abroad', cta='Sign up to Wise', h='A fee-free transfer abroad, up to ₪2,200', side='How to get the offer',
     rows=[('Step 1', 'Sign up', 'Through the link on this page, so the offer applies'), ('Step 2', 'Enter an amount', 'And see in advance how much will arrive'), ('Step 3', 'Send it', 'Up to ₪2,200 into another currency, with no fee')],
     proof='The offer is for new customers who sign up through an invitation.',
     points=[('gift', '₪0 fee', 'on a transfer into another currency, up to ₪2,200'), ('globe', 'Mid-market rate', 'with no markup hidden in the rate'), ('fee', 'The fee is shown up front', 'before you confirm the transfer')],
     fit=['You send money to family or friends abroad', 'You pay a supplier, rent or tuition in a foreign currency', 'You have a valid Israeli ID document'],
     ref_h='How to compare the cost of a transfer abroad', ref_sub='The fee is only part of the price. Three checks before you send, at a bank or any other service.',
     ref=[('How much arrives', 'Compare the amount the recipient ends up with, not only the fee.'), ('Which rate is used', 'A poor rate can cost more than the fee. Compare it with the mid-market rate at that moment.'), ('What is taken on the way', 'With a bank transfer, banks along the way and the receiving bank may also charge a fee.')],
     src='Wise: the offer is per the invitation terms shown to Wise customers, checked 22 December 2026. The rate, the fee display and the ID requirement are per the Wise site. The company may change the offer.'),
   title='Bank and trading offers with 2026 fee comparisons · Penny',
   desc='Sign-up offers from ONE ZERO, Psagot Trade, IBI, Meitav Trade, RiseUp, COVER and Wise, with a short comparison of bank plans, trading fees and money-app features.',
   h1='Sign-up offers, with the fine print up front', lead='Up to ₪1,150 for moving to a digital bank, up to ₪300 for a trading account, and offers for cash flow, pension and transfers abroad. Each one says what you get, what you need to do and what the terms are.',
   note='Affiliate links: if you sign up through them, we may earn a commission or a benefit. This is not a recommendation or financial advice.',
   tabs=['Bank', 'Trading account', 'Cash flow', 'Pension', 'Abroad'], tabs_label='Topics',
   bank=dict(kind='Digital bank', name='ONE ZERO', desc='Up to ₪1,150 in BUYME credit for opening an account.',
     steps=['Download the app and open a One or One+ account', 'Enter the code <b>SBRARZA3</b> on the "Manage benefits" screen', 'Transfer ₪500 into the account within 90 days'],
     terms='Benefits are subject to the promotion terms on the bank\'s site.', cta='Open a ONE ZERO account',
     plans_h='The four ONE ZERO plans', plans_more='How the plans differ', plans_cap='What each plan includes', feature='Included',
     fees_h='The ONE ZERO plans next to ten banks', fees_cap='Monthly price and card fee', cols=['Account', 'Monthly price', 'Credit card fee'],
     src='The offers: ONE ZERO’s three sets of terms, refer a friend (until 31 December 2026), salary transfer and regular account activity (both until 31 January 2027), and the refer-a-friend page in the app. Checked 22 December 2026. Plans per the ONE ZERO site, and bank prices per Supermarker (TheMarker), as of 1 December 2026. ONE ZERO has no fee tracks: on One and One+ the account is free with a monthly transfer, otherwise ₪49 or ₪89. According to the Bank of Israel, the tracks at the banks will be replaced on 1 July 2027 by a single fee of up to ₪10 a month. The table covers every bank in the Supermarker comparison, plus Pepper per its own site. Pagi and Otsar Hahayal are part of First International, Union was merged into Mizrahi Tefahot, and Esh Bank is still invitation-only.'),
   trade=dict(cap='Self-directed trading accounts', crit='Criterion',
     psagot=dict(kind='Trading account', name='Psagot Trade', desc='₪200 into the trading account, and no account fee with no time limit.', terms='With a deposit of at least ₪10,000 and 90 days of activity, per the terms on the sign-up page.', cta='Open a Psagot account'),
     ibi=dict(kind='Trading account', name='IBI Trade', desc='A benefits package for people joining with a referral code, and no account fee for two years.', terms='The benefits are detailed during sign-up.', cta='Open an IBI account'),
     meitav=dict(kind='Trading account', name='Meitav Trade', cta='Open a Meitav account')),
   riseup=dict(kind='Cash-flow subscription', name='RiseUp', desc='Monthly cash-flow tracking with AI, cash-flow experts to talk to, and discounted supermarket vouchers.', terms='The discount is for new members joining through the link, per the terms on the sign-up page. After it the regular price applies, ₪55 a month, with no commitment.', cta='Join RiseUp',
     h='Cash-flow platforms compared', cap='Money platforms', crit='Feature',
     src='Based on what each product publishes about itself on its site or in the app store. "Not stated" means we found no information, not that the capability is missing. RiseUp vouchers, features and security: per the RiseUp app and site, checked 6 December 2026. The price and the sign-up discount were checked again on 22 December 2026.')),
}


X = {
 'he': dict(about=dict(
    bank='בנק ישראלי בלי סניפים: חשבון, כרטיס, פיקדונות והשקעות באפליקציה אחת. במסלול One אין עמלות עו״ש ודמי כרטיס כשמעבירים 5,000 ₪ בחודש.',
    psagot='חשבון למסחר עצמאי בבורסה בישראל ובחו״ל. היתרון שלו: אין דמי טיפול חודשיים, גם אחרי השנים הראשונות.',
    ibi='חשבון למסחר עצמאי, עם חדר מסחר שעונה גם בטלפון עד 23:00. המתנה הגדולה מבין השלוש, וגם ההפקדה הגבוהה ביותר.',
    meitav='חשבון למסחר עצמאי שאפשר לפתוח עם 5,000 ₪, עם קורס שוק ההון ללקוחות חדשים. נוח למי שמתחיל.',
    rise='שירות במנוי שמחבר את הבנק והכרטיסים, ומראה כבר בתחילת החודש כמה יישאר בסופו.',
    cover='שירות שאוסף את נתוני הפנסיה, החסכונות והביטוחים שלכם מכל החברות, ומראה מה אפשר לשפר.',
    wise='שירות להעברת כסף לחו״ל ולהמרת מטבע, באתר ובאפליקציה.'), short='בקצרה', lowest='הנמוך בשורה',
   bank_tldr=[('עד 1,150 ₪', 'בשוברי BUYME ללקוחות חדשים'), ('0 ₪', 'במסלול One, בהעברת 5,000 ₪ בחודש'), ('8.5 עד 30 ₪', 'בחודש על מסלול בבנקים האחרים')],
   bank_points=[('gift', '150 ₪', 'ב-BUYME עם הקוד, בהפקדת 500 ₪'), ('plus', 'ועוד עד 1,000 ₪', 'ב-BUYME, בהעברת משכורת של 7,000 ₪ לפחות'), ('card', '0 ₪', 'דמי כרטיס ועמלות מט״ח ב-One'), ('fee', '0 ₪', 'עמלות עו״ש ב-One, בהעברת 5,000 ₪ בחודש')],
   bank_fit=(['מעבירים לחשבון ₪5,000 בחודש או יותר, ואז One בחינם', 'משלמים או קונים במט״ח', 'מסתדרים עם בנק באפליקציה, בלי סניף'],
             ['מעבירים פחות מ-₪5,000 בחודש: One עולה ₪49', 'לא תעבירו לחשבון משכורת או ₪500: בלי זה אין הטבה']),
   psagot_fit=(['מתכננים להפקיד ₪10,000 לפחות', 'רוצים פטור מדמי טיפול בלי הגבלת זמן'],
               ['מפקידים פחות מ-₪10,000', 'עלולים לסגור את החשבון לפני 90 יום: המתנה מוחזרת']),
   ibi_fit=(['מפקידים ₪15,000 לפחות ומשאירים את החשבון 90 יום', 'מצטרפים עד 31.12.2026'],
            ['רוצים פטור קבוע: אחרי שנתיים דמי הטיפול ₪15 בחודש, בקיזוז עמלות מסחר']),
   rise_fit=(['קונים בקרפור, בוויקטורי, ברמי לוי או בחישוק', 'רוצים לדעת כבר בתחילת החודש כמה יישאר בסופו', 'רוצים ליווי של אדם, לא רק אפליקציה', 'מנהלים את הכסף בזוג'],
             ['לא רוצים מנוי: אחרי ההנחה המחיר ₪55 בחודש', 'מעדיפים שנתוני החשבון לא יעברו לשירות חיצוני']),
   psagot_points=[('gift', '200 ₪', 'לחשבון המסחר'), ('fee', '0 ₪', 'דמי טיפול, ללא הגבלת זמן'), ('deposit', '10,000 ₪', 'הפקדה ראשונית מינימלית')],
   psagot_terms='המתנה ניתנת אחרי הפקדה של 10,000 ₪ לפחות ו-90 יום של פעילות. סגירת החשבון לפני כן מחייבת להחזיר אותה.',
   ibi_points=[('gift', '300 ₪', 'לחשבון המסחר'), ('fee', 'שנתיים', 'בלי דמי טיפול'), ('deposit', '15,000 ₪', 'הפקדה ראשונית מינימלית')],
   ibi_terms='ללקוחות חדשים, אחרי הפקדה של 15,000 ₪, כשהחשבון נשאר פתוח 90 יום. עד 31.12.2026. אחרי שנתיים דמי הטיפול הם 15 ₪ בחודש, ומתקזזים מול עמלות.',
   meitav_points=[('gift', '100 ₪', 'לחשבון המסחר'), ('fee', '3 שנים', 'בלי דמי טיפול'), ('deposit', '5,000 ₪', 'הפקדה ראשונית מינימלית')],
   meitav_terms='ללקוחות חדשים עד 31.12.2026, כש-5,000 ₪ נשארים בחשבון 3 חודשים. אחרי 3 שנים דמי הטיפול 15 ₪ בחודש. כולל קרנות נאמנות מנוהלות וכספיות בלי עמלה ובדיקת החזר מס בחינם. אין כפל מבצעים.',
   meitav_fit=(['מתחילים להשקיע עם 5,000 ₪', 'רוצים קורס שוק ההון וכלי AI לניתוח מניות'], []),
   trade_h='עשרה חשבונות מסחר: בתי השקעות ובנקים',
   trade_src='נבדק ב-1 בדצמבר 2026. פסגות: האתר הרשמי ודף ההצטרפות. IBI: דף "חבר מביא חבר" הרשמי. מיטב טרייד: עלון "מבצע סוף שנה 2026" של החברה, בתוקף עד 31.12.2026. כל השאר, ובהם אינטראקטיב ישראל וארבעת הבנקים: השוואת חשבונות המסחר של סופרמרקר (דהמרקר), תשעת החשבונות שהיא כוללת. בבנקים מוצג תעריף הספר, ואפשר לקבל הצעה אישית נמוכה ממנו. תעריפים ומבצעים משתנים: בדקו בדף ההצטרפות לפני הפתיחה.',
   rise_tldr=[('חודש ראשון חינם', 'למצטרפים דרך הקישור'), ('50% הנחה', 'על החודשיים שאחריו'), ('עד 7%', 'הנחה בסופר, עם תווי קנייה')],
   rise_points=[('gift', 'חודש ראשון', 'חינם'), ('fee', '50% הנחה', 'על החודשיים שאחריו'), ('cart', 'עד 7% הנחה', 'בסופר, עם תווי קנייה'), ('ai', 'עוזר AI', 'שמנתח את התזרים שלכם'), ('person', 'ליווי', 'של מומחי תזרים, בוואטסאפ'), ('family', 'בן או בת זוג', 'בחינם')]),
 'en': dict(about=dict(
    bank='An Israeli bank with no branches: account, card, deposits and investments in one app. On the One plan there are no account or card fees when you transfer ₪5,000 a month.',
    psagot='An account for trading on your own in Israel and abroad. Its advantage: no monthly account fee, even after the first years.',
    ibi='An account for trading on your own, with a trading desk that also answers by phone until 23:00. The biggest gift of the three, and the highest deposit.',
    meitav='An account for trading on your own that opens with ₪5,000, with a capital-markets course for new customers. Convenient for beginners.',
    rise='A subscription service that connects your bank and cards, and shows at the start of the month how much will be left at the end.',
    cover='A service that collects your pension, savings and insurance data from every company, and shows what could be improved.',
    wise='A service for sending money abroad and converting currency, on the web and in an app.'), short='In short', lowest='Lowest in the row',
   bank_tldr=[('Up to ₪1,150', 'in BUYME vouchers for new customers'), ('₪0', 'on the One plan, with ₪5,000 transferred a month'), ('₪8.5 to ₪30', 'a month for a track at the other banks')],
   bank_points=[('gift', '₪150', 'in BUYME vouchers with the code, when you deposit ₪500'), ('plus', 'Up to ₪1,000 more', 'in BUYME vouchers, with a salary of at least ₪7,000 transferred in'), ('card', '₪0', 'card fee and foreign-currency fees on One'), ('fee', '₪0', 'account fees on One, with ₪5,000 transferred a month')],
   bank_fit=(['You move ₪5,000 or more into the account a month, so One is free', 'You pay or buy in foreign currency', 'You are fine with an app-only bank, no branch'],
             ['You move less than ₪5,000 a month: One costs ₪49', 'You won’t transfer a salary or ₪500: no transfer, no gift']),
   psagot_fit=(['You plan to deposit at least ₪10,000', 'You want no account fee, with no time limit'],
               ['You deposit less than ₪10,000', 'You might close the account within 90 days: the gift is taken back']),
   ibi_fit=(['You deposit at least ₪15,000 and keep the account 90 days', 'You join by 31 December 2026'],
            ['You want a permanent fee waiver: after two years the fee is ₪15 a month, offset by trading fees']),
   rise_fit=(['You shop at Carrefour, Victory, Rami Levy or HaHishuk', 'You want to know at the start of the month what will be left at the end', 'You want guidance from a person, not only an app', 'You manage money as a couple'],
             ['You don’t want a subscription: after the discount it is ₪55 a month', 'You prefer your account data not to go to an outside service']),
   psagot_points=[('gift', '₪200', 'into the trading account'), ('fee', '₪0', 'account fee, with no time limit'), ('deposit', '₪10,000', 'minimum first deposit')],
   psagot_terms='The gift is paid after a deposit of at least ₪10,000 and 90 days of activity. If you close the account before then, you have to return it.',
   ibi_points=[('gift', '₪300', 'into the trading account'), ('fee', '2 years', 'with no account fee'), ('deposit', '₪15,000', 'minimum first deposit')],
   ibi_terms='For new customers, after a ₪15,000 deposit, with the account kept open for 90 days. Until 31 December 2026. After two years the account fee is ₪15 a month, offset by trading fees.',
   meitav_points=[('gift', '₪100', 'into the trading account'), ('fee', '3 years', 'with no account fee'), ('deposit', '₪5,000', 'minimum first deposit')],
   meitav_terms='For new customers until 31 December 2026, with ₪5,000 kept in the account for 3 months. After 3 years the account fee is ₪15 a month. Includes no-fee managed and money-market funds and a free tax-refund check. Promotions cannot be combined.',
   meitav_fit=(['You are starting to invest with ₪5,000', 'You want a capital-markets course and AI stock-analysis tools'], []),
   trade_h='Ten trading accounts: investment houses and banks',
   trade_src='Checked on 1 December 2026. Psagot: its official site and sign-up page. IBI: its official refer-a-friend page. Meitav Trade: the company\'s "End of year 2026" promotion leaflet, valid until 31 December 2026. All the others, including Interactive Israel and the four banks: the Supermarker (TheMarker) trading-account comparison, all nine accounts it lists. For the banks the list price is shown, and a personal offer can be lower. Fees and promotions change: check the sign-up page before you open an account.',
   rise_tldr=[('First month free', 'when you join through the link'), ('50% off', 'the two months after it'), ('Up to 7%', 'off at the supermarket, with vouchers')],
   rise_points=[('gift', 'First month', 'free'), ('fee', '50% off', 'the two months after it'), ('cart', 'Up to 7% off', 'at the supermarket, with vouchers'), ('ai', 'AI assistant', 'that reads your cash flow'), ('person', 'Guidance', 'from cash-flow experts, on WhatsApp'), ('family', 'A partner', 'at no extra cost')]),
}

META = {'he': ('הקישורים בדף הם קישורי שותפים', 'עודכן ב-1 בדצמבר 2026'), 'en': ('The links on this page are affiliate links', 'Updated 1 December 2026')}
HASHES = ['bank', 'trading', 'cashflow', 'pension', 'transfers']
TILES = {  # (logo, tab, one short line: the rest of the offer and its main condition). Name and value come from the catalog.
 'he': [('onezero.png', 0, 'ב-BUYME: ₪150 עם הקוד, והשאר בהעברת משכורת. עד 31.12.2026'), ('psagot.co.il.png', 1, 'ובלי דמי טיפול. בהפקדה של ₪10,000'),
        ('ibi.co.il.png', 1, 'ושנתיים בלי דמי טיפול. בהפקדה של ₪15,000, עד 31.12.2026'), ('meitav.png', 1, 'ו-3 שנים בלי דמי טיפול. בהפקדה של ₪5,000, עד 31.12.2026'),
        ('riseup.co.il.png', 2, 'ואז 50% הנחה לחודשיים'), ('cover.co.il.png', 3, 'כל הפנסיה והביטוחים במקום אחד'),
        ('', 4, 'בהעברה לחו״ל של עד ₪2,200, למצטרפים חדשים')],
 'en': [('onezero.png', 0, 'in BUYME vouchers: ₪150 with the code, the rest with a salary transfer. Until 31 December 2026'), ('psagot.co.il.png', 1, 'and no account fee. With a ₪10,000 deposit'),
        ('ibi.co.il.png', 1, 'and two years with no account fee. With a ₪15,000 deposit, until 31 December 2026'), ('meitav.png', 1, 'and 3 years with no account fee. With a ₪5,000 deposit, until 31 December 2026'),
        ('riseup.co.il.png', 2, 'then 50% off for two months'), ('cover.co.il.png', 3, 'All your pension and insurance in one place'),
        ('', 4, 'on a transfer abroad of up to ₪2,200, for new customers')],
}

# RiseUp's extras, from the RiseUp app menu, its "supermarket discount" screen, and riseup.co.il: subscription, howitworks, savedynamic, security (read 2026-12-06).
VOUCHERS = [('7%', 'קרפור', 'Carrefour', 'תו פלוס', 'Tav Plus'), ('6%', 'ויקטורי', 'Victory', 'ויקטורי 100%', 'Victory 100%'),
            ('5%', 'רמי לוי', 'Rami Levy', 'התו המלא', 'HaTav HaMale'), ('5%', 'החישוק', 'HaHishuk', '', '')]
RISE = {
 'he': dict(h='מנוי שיכול להחזיר את עצמו בסופר',
   lead='תזרים של כל הבית במקום אחד, עוזר AI שמסביר לאן הולך הכסף, מומחים שעונים בוואטסאפ, ותווי קנייה שמורידים עד 7% מהקנייה בסופר.',
   price_h='כמה זה עולה', price=[('חודש 1', '0 ₪', 'גישה מלאה לכל השירות'), ('חודשים 2 ו-3', '50% הנחה', 'למצטרפים דרך הקישור'), ('אחר כך', '55 ₪', 'לחודש, בלי התחייבות')],
   proof='לפי RiseUp, החיסכון החודשי של הלקוחות גדל בממוצע ב-1,625 ₪ תוך 3 חודשים.',
   v_h='תווי קנייה לסופר, בהנחה', v_sub='קונים את התו בתוך האפליקציה ומשלמים בו בקופה. ההנחה נכנסת לכיס מהקנייה הראשונה.', off='הנחה', tav='תו קנייה',
   save=[('2,500 ₪', 'קנייה בסופר בחודש'), ('175 ₪', 'נשאר אצלכם בחודש, בתו של 7%'), ('2,100 ₪', 'בשנה, יותר מכל המנוי')],
   save_note='מ-800 ₪ בחודש בקרפור, ההנחה כבר מכסה את מחיר המנוי. החישוב הוא דוגמה, וזמינות התווים לפי המלאי באפליקציה.',
   steps_h='ככה זה עובד', steps=[('מצטרפים', 'באפליקציה ל-iPhone ולאנדרואיד, או בדפדפן. החודש הראשון חינם.'),
     ('מחברים בנק וכרטיסים', 'בתהליך מאובטח. המערכת לומדת את ההכנסות וההוצאות שלכם.'),
     ('מקבלים תזרים', 'כבר בתחילת החודש רואים איך הוא ייגמר, וכמה בדיוק נשאר להוציא.'),
     ('עומדים ביעד השבועי', 'מספר אחד לשבוע, והתראה בזמן אמת כשמשהו חורג.')],
   f_h='מה מקבלים במנוי', feats=[('ai', 'עוזר AI לתזרים', 'ההכנסות וההוצאות בשפה פשוטה, ומה אפשר לשפר.'),
     ('person', 'ליווי כלכלי ללא הגבלה', 'צוות ייעוץ תזרימי בוואטסאפ, לפני כל החלטה קטנה או גדולה.'),
     ('deposit', 'חיסכון דינמי', 'המערכת מזהה מתי אפשר לחסוך יותר, ומגדילים את החיסכון בקופת גמל להשקעה של מיטב בקליק.'),
     ('family', 'בן או בת זוג בחינם', 'ניהול משותף של הכסף, בלי תוספת למנוי.')],
   f_more='וגם: יעד שבועי והתראות בזמן אמת, "מה יקרה אם...?", בדיקת החזר מס, וקהילה.',
   trust_h='המידע שלכם בידיים טובות', trust=[('shield', 'בעלת רישיון', 'בפיקוח הרשות לניירות ערך'), ('lock', 'מוצפן', 'ונשמר בשרתי Amazon'),
     ('fee', 'בלי התחייבות', 'מבטלים מתי שרוצים'), ('person', 'נמחק כשעוזבים', 'המידע הפיננסי נמחק ביציאה מהשירות')],
   trust_more='פירוט האבטחה באתר RiseUp',
   cmp_sub='RiseUp יקר יותר מחלק מהמתחרים. בתמורה מקבלים ליווי של אנשים בוואטסאפ ותווי קנייה בהנחה.'),
 'en': dict(h='A subscription that can pay for itself at the supermarket',
   lead='The whole household cash flow in one place, an AI assistant that explains where the money goes, experts who answer on WhatsApp, and vouchers that take up to 7% off the supermarket bill.',
   price_h='What it costs', price=[('Month 1', '₪0', 'full access to the service'), ('Months 2–3', '50% off', 'when you join through the link'), ('After that', '₪55', 'a month, no commitment')],
   proof='Per RiseUp, customers’ monthly savings grew by ₪1,625 on average within 3 months.',
   v_h='Supermarket vouchers, at a discount', v_sub='Buy the voucher inside the app and pay with it at the checkout. The discount is yours from the first shop.', off='off', tav='Voucher',
   save=[('₪2,500', 'spent at the supermarket a month'), ('₪175', 'stays with you each month, on a 7% voucher'), ('₪2,100', 'a year, more than the whole subscription')],
   save_note='From ₪800 a month at Carrefour, the discount already covers the subscription. The calculation is an example, and voucher availability depends on stock in the app.',
   steps_h='How it works', steps=[('Join', 'In the iPhone or Android app, or in the browser. The first month is free.'),
     ('Connect your bank and cards', 'Through a secure process. The system learns your income and spending.'),
     ('Get your cash flow', 'At the start of the month you already see how it will end, and exactly how much is left to spend.'),
     ('Stay on the weekly target', 'One number for the week, and a real-time alert when something runs over.')],
   f_h='What the subscription includes', feats=[('ai', 'AI cash-flow assistant', 'Your income and spending in plain words, and what you could improve.'),
     ('person', 'Unlimited financial guidance', 'A cash-flow advice team on WhatsApp, before any decision, small or large.'),
     ('deposit', 'Dynamic savings', 'The system spots when you can save more, and you add to a Meitav investment provident fund in one click.'),
     ('family', 'A partner at no extra cost', 'Manage the money together, with nothing added to the subscription.')],
   f_more='Also: a weekly target with real-time alerts, "What happens if...?", a tax-refund check, and a community.',
   trust_h='Your data in good hands', trust=[('shield', 'Licensed', 'supervised by the Israel Securities Authority'), ('lock', 'Encrypted', 'and stored on Amazon servers'),
     ('fee', 'No commitment', 'cancel whenever you like'), ('person', 'Deleted when you leave', 'your financial data is erased when you quit')],
   trust_more='Security details on the RiseUp site',
   cmp_sub='RiseUp costs more than some of the others. In return you get people on WhatsApp and discounted supermarket vouchers.'),
}
RISE_SECURITY = 'https://www.riseup.co.il/security/'

CODE = 'SBRARZA3'
PITCH = {
 'he': dict(
   bank_h='עד 1,150 ₪ במעבר ל-ONE ZERO', bank_lead='ONE ZERO הוא בנק דיגיטלי, בלי סניפים. במסלול One אין עמלות עו״ש, דמי כרטיס או עמלות מט״ח, כשמעבירים לחשבון 5,000 ₪ בחודש.',
   bank_side='איך מגיעים לסכום המלא', bank_rows=[('הקוד', 'CODE', 'אחרי שפותחים חשבון, מזינים במסך "ניהול הטבות"'), ('עם הקוד', '150 ₪', 'מפקידים 500 ₪ לפחות תוך 90 יום. לפותחים עד 31.12.2026'), ('ובנוסף', 'עד 1,000 ₪', '250 ₪ לרבעון במשך שנה, בהעברת משכורת של 7,000 ₪ לפחות')],
   bank_proof='ההטבות ניתנות בשוברי BUYME ללקוחות חדשים, לפי תקנוני הבנק.', copy='העתקה',
   bank_save_h='כמה זה חוסך מול בנק רגיל', bank_save=[('8.5–30 ₪', 'מסלול עו״ש בחודש, בבנקים האחרים'), ('14.9–19.8 ₪', 'דמי כרטיס אשראי בחודש'), ('0 ₪', 'שניהם ב-One, בהעברת 5,000 ₪ בחודש')],
   bank_save_note='עד כ-600 ₪ בשנה על עמלות עו״ש ודמי כרטיס, לפי מחירי סופרמרקר. בלי העברה של 5,000 ₪ בחודש, One עולה 49 ₪.',
   trade_h='עד 300 ₪ מתנה לחשבון מסחר', trade_lead='שלוש הטבות הצטרפות לבתי השקעות, שבכולם קנייה ומכירה בבורסה בתל אביב עולות 0.07% עד 0.08%. בוחרים לפי כמה מפקידים ומה חשוב לכם יותר.',
   trade_side='איזו מתאימה לכם', trade_rows=[('פטור קבוע', 'פסגות טרייד', '200 ₪ מתנה ובלי דמי טיפול, ללא הגבלת זמן. מ-10,000 ₪'), ('מתנה גדולה', 'IBI טרייד', '300 ₪ מתנה ושנתיים בלי דמי טיפול. מ-15,000 ₪'), ('הפקדה קטנה', 'מיטב טרייד', '100 ₪ מתנה ו-3 שנים בלי דמי טיפול. מ-5,000 ₪')],
   trade_proof='בכולן המתנה מותנית בכך שהחשבון נשאר פעיל כ-3 חודשים.'),
 'en': dict(
   bank_h='Up to ₪1,150 for moving to ONE ZERO', bank_lead='ONE ZERO is a digital bank with no branches. On the One plan there are no account fees, card fees or foreign-currency fees when you transfer ₪5,000 a month into the account.',
   bank_side='How to reach the full amount', bank_rows=[('The code', 'CODE', 'After opening the account, enter it on the "Manage benefits" screen'), ('With the code', '₪150', 'Deposit at least ₪500 within 90 days. For accounts opened by 31 December 2026'), ('On top of that', 'Up to ₪1,000', '₪250 a quarter for a year, with a salary of at least ₪7,000 transferred in')],
   bank_proof='The benefits are paid in BUYME vouchers to new customers, per the bank’s terms.', copy='Copy',
   bank_save_h='What it saves next to a regular bank', bank_save=[('₪8.5–30', 'a month for an account track at the other banks'), ('₪14.9–19.8', 'a month for the credit card'), ('₪0', 'for both on One, with ₪5,000 transferred a month')],
   bank_save_note='Up to about ₪600 a year in account and card fees, per Supermarker prices. Without ₪5,000 transferred a month, One costs ₪49.',
   trade_h='Up to ₪300 into a trading account', trade_lead='Three sign-up offers at investment houses where buying and selling on the Tel Aviv exchange costs 0.07% to 0.08%. Pick by how much you deposit and what matters more to you.',
   trade_side='Which one fits you', trade_rows=[('A lasting waiver', 'Psagot Trade', '₪200 gift and no account fee, with no time limit. From ₪10,000'), ('A bigger gift', 'IBI Trade', '₪300 gift and two years with no account fee. From ₪15,000'), ('A small deposit', 'Meitav Trade', '₪100 gift and three years with no account fee. From ₪5,000')],
   trade_proof='At all three, the gift requires the account to stay active for about 3 months.'),
}
assert max(float(q[4]) + float(q[5]) for q in BANK_FEES[1:]) * 12 < 600  # "up to about ₪600 a year" in fees (track + card)

def apply_catalog():
    """Reads the shared data/benefits.json for ids, links, values, eligibility and dates.

    Long-form editorial copy stays in this file, but every core field the app also shows comes
    from the catalog. compensation is deliberately never read: it cannot affect order or copy.
    """
    global CODE
    assert set(CATALOG_BY_ID) == set(SITE_OFFER_IDS), 'benefits.json ids must match the mapped offers'
    for offer in CATALOG:
        assert offer['ctaUrl'].startswith('https://'), offer['id']
        assert offer['termsUrl'].startswith('https://'), offer['id']
        assert offer['sourceUrl'].startswith('https://'), offer['id']
        assert offer['validFrom'] <= offer['lastVerified'], offer['id']
        if offer['validUntil']:
            assert offer['lastVerified'] <= offer['validUntil'], offer['id']
        for lang in ('he', 'en', 'ru'):
            tr = offer['translations'][lang]
            for field in ('title', 'summary', 'valueLabel', 'terms', 'eligibilityNote'):
                assert tr.get(field), '%s %s %s' % (offer['id'], lang, field)
            assert tr.get('steps'), '%s %s steps' % (offer['id'], lang)
    L.update({
        'bank': html.escape(CATALOG_BY_ID['onezero-bank']['ctaUrl'], quote=True),
        'psagot': html.escape(CATALOG_BY_ID['psagot-trade']['ctaUrl'], quote=True),
        'ibi': html.escape(CATALOG_BY_ID['ibi-trade']['ctaUrl'], quote=True),
        'meitav': html.escape(CATALOG_BY_ID['meitav-trade']['ctaUrl'], quote=True),
        'riseup': html.escape(CATALOG_BY_ID['riseup-cashflow']['ctaUrl'], quote=True),
    })
    CODE = CATALOG_BY_ID['onezero-bank']['eligibility']['requiresCode'] or CODE
    def catalog_text(value):
        """The catalogue is plain text; escape only HTML-significant characters."""
        return html.escape(str(value), quote=False)
    for lang in ('he', 'en'):
        t = T[lang]
        bank = CATALOG_BY_ID['onezero-bank']['translations'][lang]
        t['bank'].update(name=catalog_text(bank['title']), desc=catalog_text(bank['summary']),
                         steps=[catalog_text(step) for step in bank['steps']],
                         terms=catalog_text(bank['terms']))
        for slot, offer_id in (('psagot', 'psagot-trade'), ('ibi', 'ibi-trade'),
                               ('meitav', 'meitav-trade')):
            tr = CATALOG_BY_ID[offer_id]['translations'][lang]
            t['trade'][slot].update(name=catalog_text(tr['title']), desc=catalog_text(tr['summary']),
                                    terms=catalog_text(tr['terms']))
        rise = CATALOG_BY_ID['riseup-cashflow']['translations'][lang]
        t['riseup'].update(name=catalog_text(rise['title']), desc=catalog_text(rise['summary']),
                           terms=catalog_text(rise['terms']))
        for index, offer_id in enumerate(SITE_OFFER_IDS):
            logo, tab, short = TILES[lang][index]
            tr = CATALOG_BY_ID[offer_id]['translations'][lang]
            TILES[lang][index] = (logo, catalog_text(tr['title']), catalog_text(tr['valueLabel']), short, tab)
    checked = max(offer['lastVerified'] for offer in CATALOG)
    for lang in ('he', 'en'):
        META[lang] = (META[lang][0], checked_on('עודכן ב-' if lang == 'he' else 'Updated', checked, lang))
        M[lang]['asof'] = checked_on('נבדק ב-' if lang == 'he' else 'Checked', checked, lang)

def code_chip(lang):
    """The referral code, readable left to right inside Hebrew, with a button that copies it."""
    code = html.escape(CODE, quote=True)
    return '<bdi dir="ltr" class="ox-code">%s</bdi> <button type="button" class="ox-copy" data-copy="%s">%s</button>' % (code, code, PITCH[lang]['copy'])


def offer_tab(lang, up, offer_id, key, badge_html):
    """A tab with one offer: the pitch, the card, and a three-step block next to it."""
    offer = CATALOG_BY_ID[offer_id]
    tr = offer['translations'][lang]
    c = T[lang][key]
    esc = lambda value: html.escape(str(value), quote=False)
    url = html.escape(offer['ctaUrl'], quote=True)
    pitch = promo(key + '-promo-h', c['h'], esc(tr['summary']), c['side'], c['rows'], go(url, c['cta'], lang), c['proof'])
    offer_card = card(c['kind'], esc(tr['title']), c['points'], [], esc(tr['eligibilityNote']), url, c['cta'],
                      badge_html, lang, (c['fit'],), esc(offer['disclosure'][lang]), X[lang]['about'][key])
    steps = '<ol class="ox-how">%s</ol>' % ''.join('<li><h3>%s</h3><p>%s</p></li>' % x for x in c['ref'])
    steps += '<p class="ox-terms"><b>%s</b> %s</p>' % (M[lang]['terms'], esc(tr['terms']))
    return '%s<div class="ox-split ox-after">%s%s</div>' % (pitch, offer_card, block(c['ref_h'], steps, c['ref_sub']))


def go_rise(lang, cls='btn btn-primary btn-lg'):
    """The sign-up link: sponsored, in a new tab, and it says so to screen readers."""
    return '<a class="%s" rel="sponsored noopener" target="_blank" href="%s">%s<span class="sr"> %s</span></a>' % (cls, L['riseup'], T[lang]['riseup']['cta'], M[lang]['newtab'])

def promo(hid, h, lead, side_h, rows, acts, proof):
    """The pitch at the top of a tab: the promise, the facts that decide it as labelled rows, then the button(s)."""
    side = ''.join('<li><span class="ox-price-when">%s</span><b>%s</b><span class="ox-price-note">%s</span></li>' % x for x in rows)
    return ('<section class="ox-promo" aria-labelledby="%s"><div class="ox-promo-copy"><h2 id="%s">%s</h2><p>%s</p></div>'
            '<div class="ox-price"><h3>%s</h3><ol>%s</ol></div><div class="ox-promo-act">%s<p class="ox-proof">%s</p></div></section>'
            % (hid, hid, h, lead, side_h, side, '<div class="ox-acts">%s</div>' % acts if acts else '', proof))

def go(href, text, lang, cls='btn btn-primary btn-lg'):
    return '<a class="%s" rel="sponsored noopener" target="_blank" href="%s">%s<span class="sr"> %s</span></a>' % (cls, href, text, M[lang]['newtab'])

def save_strip(rows, win, note):
    """Three figures read in order; `win` is the one that is the reader's gain."""
    return '<ol class="ox-save">%s</ol><p class="ox-save-note">%s</p>' % (
        ''.join('<li%s><b>%s</b><span>%s</span></li>' % (' class="is-win"' if k == win else '', b, t) for k, (b, t) in enumerate(rows)), note)

def rise_promo(lang):
    q = RISE[lang]
    return promo('rise-promo-h', q['h'], q['lead'], q['price_h'], q['price'], go_rise(lang), q['proof'])

def rise_vouchers(lang):
    """The four supermarket vouchers as tickets, the biggest discount first, then what that is worth in a month."""
    q, he = RISE[lang], lang == 'he'
    tix = ''.join('<li class="ox-voucher%s"><p class="ox-voucher-pct"><b>%s</b> <span>%s</span></p><p class="ox-voucher-store"><b>%s</b>%s</p></li>'
                  % (' is-top' if k == 0 else '', pct, q['off'], he_n if he else en_n, '<span>%s · %s</span>' % (q['tav'], he_t if he else en_t) if he_t else '<span>%s</span>' % q['tav'])
                  for k, (pct, he_n, en_n, he_t, en_t) in enumerate(VOUCHERS))
    return block(q['v_h'], '<ul class="ox-vouchers">%s</ul>%s' % (tix, save_strip(q['save'], 1, q['save_note'])), q['v_sub'])

def rise_feats(lang):
    q = RISE[lang]
    return block(q['f_h'], '<ul class="ox-feats">%s</ul><p class="ox-feats-more">%s</p>' % (''.join('<li>%s<div><h3>%s</h3><p>%s</p></div></li>' % (I[i], h, d) for i, h, d in q['feats']), q['f_more']))

def rise_steps(lang):
    q = RISE[lang]
    return block(q['steps_h'], '<ol class="ox-how">%s</ol>' % ''.join('<li><h3>%s</h3><p>%s</p></li>' % x for x in q['steps']))

def rise_trust(lang):
    q = RISE[lang]
    return block(q['trust_h'], '<ul class="ox-trust">%s</ul><p class="ox-more"><a class="more" rel="noopener" target="_blank" href="%s"><span>%s</span>%s</a></p>' % (
        ''.join('<li>%s<span><b>%s</b> %s</span></li>' % (I[i], b, t) for i, b, t in q['trust']), RISE_SECURITY, q['trust_more'], ARROW))
assert 7 * 2500 // 100 == 175 and 175 * 12 == 2100  # the savings example adds up
assert 800 * 7 / 100 >= 55  # "from ₪800 a month the discount covers the subscription" (top regular price ₪55)

# Words the offer cards, the hero and the foot of every page share.
M = {
 'he': dict(terms='תנאים:', aff='קישור שותפים', asof='נבדק ב-1 בדצמבר 2026', disclose='גילוי נאות', sources='מקורות ותאריכי בדיקה',
            compares='מה משווים כאן', fit_yes='מתאים לכם אם', fit_no='פחות מתאים אם', glance='RiseUp במבט אחד', newtab='(נפתח בחלון חדש)'),
 'en': dict(terms='Terms:', aff='Affiliate link', asof='Checked 1 December 2026', disclose='Disclosure', sources='Sources and dates',
            compares='What this page compares', fit_yes='A good fit if', fit_no='Less of a fit if', glance='RiseUp at a glance', newtab='(opens in a new tab)'),
}

apply_catalog()

def block(title, body, sub=''):
    """One titled section of a page: a heading, an optional line under it, then the table, cards or offer."""
    return '<div class="ox-block"><div class="ox-block-head"><h2>%s</h2>%s</div>%s</div>' % (title, '<p>%s</p>' % sub if sub else '', body)

# When the main facts of a topic page were read; the provider pages use their offer's date.
TOPIC_CHECKED = {'bank-fees.html': '2026-12-01', 'trading-accounts.html': '2026-12-01', 'cashflow-apps.html': CATALOG_BY_ID['riseup-cashflow']['lastVerified'],
                 'one-zero.html': CATALOG_BY_ID['onezero-bank']['lastVerified'], 'psagot-trade.html': CATALOG_BY_ID['psagot-trade']['lastVerified'],
                 'ibi-trade.html': CATALOG_BY_ID['ibi-trade']['lastVerified'], 'meitav-trade.html': CATALOG_BY_ID['meitav-trade']['lastVerified'],
                 'riseup.html': CATALOG_BY_ID['riseup-cashflow']['lastVerified']}

def updated(lang, file):
    return checked_on('נבדק ב-' if lang == 'he' else 'Checked', TOPIC_CHECKED[file], lang) if file in TOPIC_CHECKED else META[lang][1]

def hero(lang, h1, lead, extra='', crumbs='', file='benefits.html'):
    """The page head: what the page compares, when it was checked, and the affiliate disclosure, before anything else."""
    m = M[lang]
    meta = '<p class="ox-meta"><span class="ox-chip ox-chip-date"><span>%s</span></span></p>' % updated(lang, file)  # the affiliate note is the box below, once
    disclose = '<p class="ox-disclose"><b>%s</b> %s</p>' % (m['disclose'], T[lang]['note'])
    tab = ' tab-hero' if file == 'benefits.html' else ''
    return ('<div class="page-head%s ox-hero">\n    <div class="wrap">\n      %s<h1>%s</h1>\n      <p class="lead">%s</p>\n      %s\n      %s\n      %s\n    </div>\n  </div>\n'
            % (tab, crumbs, h1, lead, meta, disclose, extra))

END = {
 'he': ('כל החיובים שלכם, במקום אחד.', 'מחברים חשבונות וכרטיסים ורואים כל עמלה וכל חיוב, על המחשב שלכם. חינם וקוד פתוח.', 'הורדה בחינם', 'לכל ההטבות', "לכל הפיצ'רים"),
 'en': ('Every charge you pay, in one place.', 'Connect your accounts and cards and see every fee and charge, on your own computer. Free and open source.', 'Free download', 'All offers', 'All features'),
}

def sources(lang, srcs, current='benefits.html'):
    """The checked sources, then the same closing band as the feature and comparison pages: download, or keep browsing."""
    h2, p, dl, back, feats = END[lang]
    more = ('features.html', feats) if current == 'benefits.html' else ('benefits.html', back)
    end = ('<section class="end-band"><div class="wrap"><div class="end-cta"><div><h2>%s</h2><p>%s</p></div><div class="cta">'
           '<a class="btn btn-primary btn-lg" href="install.html" data-download-open aria-haspopup="dialog" aria-controls="download-dialog">%s</a>'
           '<a class="btn btn-ghost btn-lg" href="%s">%s</a></div></div></div></section>') % (h2, p, dl, more[0], more[1])
    # The comparison links as one line, and the sources folded away: the facts stay one click from every table.
    w = W[lang]
    links = [('benefits.html', w['all'])] + [(f, v[4]) for f, v in TOPICS[lang].items()]
    nav = '<nav class="ox-links" aria-label="%s"><span>%s</span>%s</nav>' % (w['more'], w['more'], ''.join('<a href="%s">%s</a>' % (f, n) for f, n in links if f != current))
    return ('<section class="ox-sources"><div class="wrap">%s<details class="ox-src"><summary>%s · %s</summary>%s</details></div></section>' % (
        nav, M[lang]['sources'], updated(lang, current), ''.join('<p>%s</p>' % q for q in srcs)) + chr(10) + '  ' + end)

def main(lang, up):
    t = T[lang]; x = X[lang]; he = lang == 'he'; b = t['bank']; tr = t['trade']; r = t['riseup']
    money = lambda v: '<b>%s ₪</b>' % v if he else '<b>₪%s</b>' % v
    img = lambda f: '<img class="row-logo" src="%sassets/logos/%s" alt="" width="24" height="24" loading="lazy" decoding="async">' % (up, f)
    oz = [('Zero', ('0 ₪', 'תשלום לפי שימוש'), ('לפי התעריפון', '')), ('One', ('0 ₪', 'בהעברת 5,000 ₪ בחודש, אחרת 49 ₪'), ('0 ₪', '')),
          ('One+', ('0 ₪', 'בהעברת 10,000 ₪ בחודש, אחרת 89 ₪'), ('0 ₪', '')), ('One Business', ('0 ₪', 'בהעברת 5,000 ₪ בחודש, אחרת 49 ₪'), ('0 ₪', ''))]
    if not he:
        oz = [('Zero', ('₪0', 'Pay as you go'), ('Per the fee schedule', '')), ('One', ('₪0', 'With ₪5,000 transferred a month, otherwise ₪49'), ('₪0', '')),
              ('One+', ('₪0', 'With ₪10,000 transferred a month, otherwise ₪89'), ('₪0', '')), ('One Business', ('₪0', 'With ₪5,000 transferred a month, otherwise ₪49'), ('₪0', ''))]
    span = (lambda a, b_: ('%s ₪' % a if a == b_ else '%s עד %s ₪' % (a, b_))) if he else (lambda a, b_: ('₪%s' % a if a == b_ else '₪%s to ₪%s' % (a, b_)))
    track = ('מסלול בסיסי עד מורחב' if he else 'Basic to extended track')
    INF = float('inf')
    oz_card = [0, 0, 0, 0]  # the plans keep their own order, Zero (pay as you go) first
    keyed = [((0, oz_card[k]), [img('onezero.png') + plan_label(lang, k, n_), val(*price), val(*cardfee)]) for k, (n_, price, cardfee) in enumerate(oz)]
    keyed += [((float(q[3]), float(q[5])), [(img(q[0]) if q[0] else mono((q[1] if he else q[2])[0])) + (q[1] if he else q[2]), val(span(q[3], q[4]), track if q[3] != q[4] else ''), money(q[5])]) for q in BANK_FEES[1:]]
    keyed.append(((0, INF), [img('pepper.co.il.png') + ('פפר (לאומי)' if he else 'Pepper (Leumi)'), val('0 ₪' if he else '₪0', 'אין עמלות עו״ש בסיסיות' if he else 'No basic account fees'), val('לפי התעריפון' if he else 'Per the fee schedule')]))
    keyed.sort(key=lambda kr: kr[0])  # cheapest first: monthly price, then card fee; stable, so ties keep the order above
    rows = [r_ for _, r_ in keyed]
    fees = table('cmp-bank', b['fees_cap'], b['cols'], rows, cls='ox-providers', own_rows=4)
    # On the offers page each plan card lists what it includes, in place of a second table under the first
    # The plans side by side: price, who it suits, then only the rows where they differ; what all four include is one line.
    feat = lambda row: row[0] if he else row[1]
    same = [feat(r_) for r_ in PLAN_ROWS if all(r_[2:])]
    diff = [r_ for r_ in PLAN_ROWS if not all(r_[2:])]
    phead_ = [b['feature']] + ['<bdi>%s</bdi><small class="ox-plan-kind">%s</small>' % (q[0], PLAN_KIND[lang][k]) for k, q in enumerate(PLANS[lang])]
    prow = [('מחיר חודשי' if he else 'Monthly price')] + [val(*price) for _, price, _ in oz]
    frow = [('מתאים ל' if he else 'Suits')] + ['<span class="plain">%s</span>' % q[3] for q in PLANS[lang]]
    mrows = [[feat(r_)] + [I['yes'] + '<span class="sr">%s</span>' % ('כן' if he else 'Yes') if r_[2 + k] else I['na'] + '<span class="sr">%s</span>' % ('לא' if he else 'No') for k in range(4)] for r_ in diff]
    plan_cards = (table('cmp-plans', b['plans_cap'], phead_, [prow, frow] + mrows, cls='ox-marks ox-plan-table')
                  + '<p class="ox-plan-all"><b>%s</b> %s</p>' % ('בכל ארבעת המסלולים:' if he else 'All four plans:', ', '.join(same) + '.'))
    extra = lambda oid, key: (html.escape(CATALOG_BY_ID[oid]['disclosure'][lang], quote=False), x['about'][key])
    bank_card = card(b['kind'], b['name'], x['bank_points'], b['steps'], b['terms'], L['bank'], b['cta'], badge('', up, 'onezero.png'), lang, x['bank_fit'], *extra('onezero-bank', 'bank'))
    pt = PITCH[lang]
    bank_pitch = promo('bank-promo-h', pt['bank_h'], pt['bank_lead'], pt['bank_side'],
                       [(w_, code_chip(lang) if v_ == 'CODE' else v_, n_) for w_, v_, n_ in pt['bank_rows']], go(L['bank'], b['cta'], lang), pt['bank_proof'])
    # The steps are in the pitch above, so the card in this tab leaves them out (the topic pages keep them).
    bank_card_tab = card(b['kind'], b['name'], x['bank_points'], [], b['terms'], L['bank'], b['cta'], badge('', up, 'onezero.png'), lang, x['bank_fit'], *extra('onezero-bank', 'bank'))
    bank = ('%s%s<div class="ox-split">%s%s</div>%s'
            % (bank_pitch, block(pt['bank_save_h'], save_strip(pt['bank_save'], 2, pt['bank_save_note'])), bank_card_tab, block(b['plans_h'], plan_cards), block(b['fees_h'], fees)))

    acc = ACCOUNTS[lang]
    low = '<i class="ox-best">%s</i>' % acc['low']
    trows = [[(img(logo) if logo else mono(short)) + name] + [val(c[0], c[1]) + (low if len(c) > 2 else '') for c in cells] for name, logo, short, cells in acc['rows']]
    trade_table = table('cmp-trading', tr['cap'], acc['cols'], trows, cls='ox-providers ox-wide')
    p, i = tr['psagot'], tr['ibi']
    psagot_card = card(p['kind'], p['name'], x['psagot_points'], [], x['psagot_terms'], L['psagot'], p['cta'], badge('', up, 'psagot.co.il.png'), lang, x['psagot_fit'], *extra('psagot-trade', 'psagot'))
    ibi_card = card(i['kind'], i['name'], x['ibi_points'], [], x['ibi_terms'], L['ibi'], i['cta'], badge('', up, 'ibi.co.il.png'), lang, x['ibi_fit'], *extra('ibi-trade', 'ibi'))
    mt = tr['meitav']
    meitav_card = card(mt['kind'], mt['name'], x['meitav_points'], [], x['meitav_terms'], L['meitav'], mt['cta'], badge('', up, 'meitav.png'), lang, x['meitav_fit'], *extra('meitav-trade', 'meitav'))
    trade_pitch = promo('trade-promo-h', pt['trade_h'], pt['trade_lead'], pt['trade_side'], pt['trade_rows'], '', pt['trade_proof'])
    trade = '%s<div class="ox-pair ox-trio ox-after">%s%s%s</div>%s' % (trade_pitch, psagot_card, ibi_card, meitav_card, block(x['trade_h'], trade_table))

    phead = [r['crit']] + [(img(PLAT_LOGO[n]) if n in PLAT_LOGO else mono(PLAT_BADGE[n])) + n for n in PLATFORMS]
    plat = platform_table(lang)
    rise_card = card(r['kind'], r['name'], x['rise_points'], [], r['terms'], L['riseup'], r['cta'], badge('', up, 'riseup.co.il.png'), lang, x['rise_fit'], *extra('riseup-cashflow', 'rise'))
    stand = [[rowhead('star', STAND[lang][0])] + ['<span class="plain">%s</span>' % b_ for a_, b_ in STAND[lang][1]]]
    # The card next to RiseUp's key facts, like the bank tab, so it doesn't sit alone on half the width.
    # The pitch with the price, the vouchers that pay for it, the offer and its terms, and only then the comparison.
    rise = '%s%s<div class="ox-split">%s%s</div>%s%s%s' % (rise_promo(lang), rise_vouchers(lang), rise_card, rise_steps(lang), rise_feats(lang), rise_trust(lang),
        block(r['h'], table('cmp-riseup', r['cap'], phead, plat + stand, offer_cols=(0,), cls='ox-marks ox-wide'), RISE[lang]['cmp_sub']))

    P = dict(
        bank_card=bank_card, plans=plan_cards, fees=fees, bank_src=b['src'],
        psagot_card=psagot_card, ibi_card=ibi_card, meitav_card=meitav_card, accounts=trade_table, trade_src=x['trade_src'],
        houses=table('cmp-houses', tr['cap'], acc['cols'], trows[:6], cls='ox-providers ox-wide'),
        facts={n: table('facts-%s' % n, acc['cols'][0], [acc['cols'][0], acc['rows'][k][0]],
                        [[rowhead(ic, col), val(c[0], c[1])] for ic, col, c in zip(['fee', 'il', 'globe', 'deposit', 'plus'], acc['cols'][1:], acc['rows'][k][3])], cls='ox-facts')
               for n, k in (('psagot', 0), ('ibi', 1), ('meitav', 2))},
        rise_card=rise_card,
        platforms=table('cmp-platforms', r['cap'], phead, plat, offer_cols=(0,), cls='ox-marks ox-wide'), rise_src=r['src'],
        rise_facts=table('facts-riseup', r['cap'], [r['crit'], 'RiseUp'], [[q[0], q[1]] for q in plat], cls='ox-facts'),
    )
    icons = [I['bank'], I['chart'], I['flow'], I['pension'], I['globe']]
    tabs = ''.join('<button type="button" role="tab" id="ot-%d" aria-controls="op-%d" aria-selected="%s" data-tab-hash="%s"%s>%s<span>%s</span></button>'
                   % (n, n, 'true' if n == 0 else 'false', HASHES[n], '' if n == 0 else ' tabindex="-1"', icons[n], t['tabs'][n]) for n in range(len(HASHES)))
    # No `hidden` in the markup: site-offers.css hides the unselected panels only when JS runs, so without JS all of them show.
    panels = ''.join('<div class="ox-panel" role="tabpanel" id="op-%d" aria-labelledby="ot-%d" tabindex="0">%s</div>' % (n, n, body)
                     for n, body in enumerate([bank, trade, rise, offer_tab(lang, up, 'cover-referral', 'cover', badge('', up, PLAT_LOGO['Cover'])),
                                               offer_tab(lang, up, 'wise-transfer', 'wise', badge('W'))]))
    srcs = [b['src'], x['trade_src'], r['src'], t['cover']['src'], t['wise']['src']]
    tiles = '<ul class="ox-tiles">%s</ul>' % ''.join(
        '<li><button type="button" data-tab-target="ot-%d"><span class="ox-tile-brand">%s<span>%s</span></span><b>%s</b><span class="ox-tile-sub">%s</span></button></li>'
        % (tab, '<img class="row-logo" src="%sassets/logos/%s" alt="" width="36" height="36" decoding="async">' % (up, logo) if logo else mono(name[0]), name, big, sub) for logo, name, big, sub, tab in TILES[lang])
    return ('<main id="main" class="ox-page">\n  %s'
            '  <section class="ox-band">\n    <div class="wrap">\n      <div class="ox-tabs" role="tablist" aria-label="%s">%s</div>\n      %s\n    </div>\n  </section>\n  %s\n  %s\n</main>'
            % (hero(lang, t['h1'], t['lead'], tiles), t['tabs_label'], tabs, panels, '', sources(lang, srcs))), P


# ---------- topic pages ----------
# file: (h1, title, lead/description, intro paragraph or '', short label for the links list)
TOPICS = {
 'he': {
  'bank-fees.html': ('השוואת עמלות בנקים', 'השוואת עמלות בנקים: מחיר חודשי ודמי כרטיס בעשרה בנקים',
     'כמה עולה חשבון עו״ש בכל בנק: מחיר המסלול החודשי ודמי כרטיס האשראי בעשרה בנקים, לצד ארבעת המסלולים של ONE ZERO.',
     'מסלול עו״ש בבנקים עולה 8.5 עד 30 ₪ בחודש, ודמי כרטיס האשראי 14.9 עד 19.8 ₪ בחודש. ב-ONE ZERO אין מסלולי עמלות: במסלול One החשבון חינם בהעברת 5,000 ₪ בחודש.', 'עמלות בנקים'),
  'trading-accounts.html': ('השוואת חשבונות מסחר', 'השוואת חשבונות מסחר: עמלות בעשרה בתי השקעות ובנקים',
     'עמלות קנייה ומכירה, דמי טיפול והפקדה ראשונית בעשרה חשבונות מסחר: שישה בתי השקעות וברוקרים, וארבעה בנקים.',
     'בבתי ההשקעות עמלת הקנייה והמכירה בישראל היא 0.07% עד 0.08%, ובבנקים תעריף הספר הוא 0.4% עד 0.52%. בארה״ב בתי ההשקעות והברוקרים גובים סנט למניה, עם מינימום של 2.5 עד 7.5 דולר לפעולה.', 'חשבונות מסחר'),
  'cashflow-apps.html': ('אפליקציות לניהול תזרים: השוואה', 'אפליקציות לניהול תזרים ותקציב: השוואת חמש פלטפורמות',
     'מחיר, חיבור לבנקים, פנסיה, ביטוחים וליווי אישי בחמש פלטפורמות: RiseUp, Shavve, Moneytor, FamilyBiz ו-MyFinanda.', '', 'אפליקציות תזרים'),
  'one-zero.html': ('ONE ZERO: מסלולים, עמלות והטבת הצטרפות', 'ONE ZERO: מסלולים, עמלות והטבת הצטרפות',
     'ארבעת המסלולים של הבנק הדיגיטלי, מה כלול בכל אחד, ומה צריך לעשות כדי לקבל את הטבת ההצטרפות.', '', 'ONE ZERO'),
  'psagot-trade.html': ('פסגות טרייד: עמלות, דמי טיפול והטבת הצטרפות', 'פסגות טרייד: עמלות, דמי טיפול והטבת הצטרפות',
     'קנייה ומכירה בישראל ב-0.07%, בלי דמי טיפול, ו-200 ₪ מתנה למצטרפים דרך הקישור.', '', 'פסגות טרייד'),
  'ibi-trade.html': ('IBI טרייד: עמלות, דמי טיפול והטבת הצטרפות', 'IBI טרייד: עמלות, דמי טיפול והטבת הצטרפות',
     'קנייה ומכירה בישראל ב-0.08%, שנתיים בלי דמי טיפול, ו-300 ₪ מתנה ללקוחות חדשים.', '', 'IBI טרייד'),
  'meitav-trade.html': ('מיטב טרייד: עמלות, דמי טיפול והטבת הצטרפות', 'מיטב טרייד: עמלות, דמי טיפול והטבת הצטרפות',
     'קנייה ומכירה בישראל ב-0.08%, 3 שנים בלי דמי טיפול, ו-100 ₪ מתנה ללקוחות חדשים. פתיחת חשבון מ-5,000 ₪.', '', 'מיטב טרייד'),
  'riseup.html': ('RiseUp: מחיר, פיצ׳רים והטבת הצטרפות', 'RiseUp: מחיר, פיצ׳רים והטבת הצטרפות',
     'מעקב תזרים עם AI וליווי של מומחים, ותווי קנייה לסופר בהנחה של עד 7%. חודש ראשון חינם ו-50% הנחה על החודשיים שאחריו.', '', 'RiseUp'),
 },
 'en': {
  'bank-fees.html': ('Israeli bank fees compared', 'Israeli bank fees compared: monthly price and card fee',
     'What a checking account costs at each bank: the monthly track price and the credit card fee at ten banks, next to the four ONE ZERO plans.',
     'A checking-account track at the banks costs ₪8.5 to ₪30 a month, and the credit card fee is ₪14.9 to ₪19.8 a month. ONE ZERO has no fee tracks: on the One plan the account is free with ₪5,000 transferred a month.', 'Bank fees'),
  'trading-accounts.html': ('Israeli trading accounts compared', 'Israeli trading accounts compared: brokers and banks',
     'Trading fees, account fees and the first deposit at ten trading accounts: six investment houses and brokers, and four banks.',
     'At the investment houses, buying and selling in Israel costs 0.07% to 0.08%, and at the banks the list price is 0.4% to 0.52%. In the US the investment houses and brokers charge one cent a share, with a minimum of 2.5 to 7.5 USD per trade.', 'Trading accounts'),
  'cashflow-apps.html': ('Cash-flow apps compared', 'Cash-flow and budgeting apps in Israel, compared',
     'Price, bank connection, pension, insurance and personal guidance at five platforms: RiseUp, Shavve, Moneytor, FamilyBiz and MyFinanda.', '', 'Cash-flow apps'),
  'one-zero.html': ('ONE ZERO: plans, fees and the sign-up offer', 'ONE ZERO: plans, fees and the sign-up offer',
     'The four plans of the digital bank, what each one includes, and what you need to do to get the sign-up offer.', '', 'ONE ZERO'),
  'psagot-trade.html': ('Psagot Trade: fees and the sign-up offer', 'Psagot Trade: trading fees, account fee and the sign-up offer',
     'Buying and selling in Israel at 0.07%, no account fee, and a ₪200 gift when you join through the link.', '', 'Psagot Trade'),
  'ibi-trade.html': ('IBI Trade: fees and the sign-up offer', 'IBI Trade: trading fees, account fee and the sign-up offer',
     'Buying and selling in Israel at 0.08%, two years with no account fee, and a ₪300 gift for new customers.', '', 'IBI Trade'),
  'meitav-trade.html': ('Meitav Trade: fees and the sign-up offer', 'Meitav Trade: trading fees, account fee and the sign-up offer',
     'Buying and selling in Israel at 0.08%, three years with no account fee, and a ₪100 gift for new customers. Accounts from ₪5,000.', '', 'Meitav Trade'),
  'riseup.html': ('RiseUp: price, features and the sign-up offer', 'RiseUp: price, features and the sign-up offer',
     'Cash-flow tracking with AI and expert guidance, plus supermarket vouchers at up to 7% off. First month free, then 50% off the two months after it.', '', 'RiseUp'),
 },
}
W = {
 'he': dict(crumbs='פירורי לחם', more='עוד השוואות', all='כל ההטבות', glance='בקצרה', offer='הטבת ההצטרפות', offers='הטבות הצטרפות', plans='ארבעת המסלולים',
            houses='מול בתי ההשקעות האחרים', full_trade='להשוואה המלאה, כולל הבנקים', full_bank='להשוואת העמלות מול עשרה בנקים', full_flow='להשוואה מול ארבע פלטפורמות אחרות'),
 'en': dict(crumbs='Breadcrumbs', more='More comparisons', all='All offers', glance='At a glance', offer='The sign-up offer', offers='Sign-up offers', plans='The four plans',
            houses='Next to the other investment houses', full_trade='The full comparison, banks included', full_bank='Compare the fees with ten banks', full_flow='Compare with four other platforms'),
}

ARROW = '<svg class="arw" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>'
def topic_body(lang, file, P):
    w, t, x = W[lang], T[lang], X[lang]
    go = lambda href, text: '<p class="ox-more"><a class="more" href="%s"><span>%s</span>%s</a></p>' % (href, text, ARROW)
    pair = lambda *cards: '<div class="ox-pair%s">%s</div>' % (' ox-solo' if len(cards) == 1 else '', ''.join(cards))
    if file == 'bank-fees.html':
        return (block(t['bank']['fees_cap'], P['fees']) + block(t['bank']['plans_h'], P['plans'])
                + block(w['offer'], pair(P['bank_card']))), [P['bank_src']], x['bank_tldr']
    if file == 'trading-accounts.html':
        return block(x['trade_h'], P['accounts']) + block(w['offers'], '<div class="ox-pair ox-trio">%s%s%s</div>' % (P['psagot_card'], P['ibi_card'], P['meitav_card'])), [P['trade_src']], []
    if file == 'cashflow-apps.html':
        return block(t['riseup']['h'], P['platforms']) + block(w['offer'], pair(P['rise_card'])), [P['rise_src']], []
    if file == 'one-zero.html':
        return (block(w['offer'], pair(P['bank_card'])) + block(w['plans'], P['plans'] + go('bank-fees.html', w['full_bank']))), [P['bank_src']], x['bank_tldr']
    if file in ('psagot-trade.html', 'ibi-trade.html', 'meitav-trade.html'):
        n = file.split('-')[0]
        return (block(w['offer'], pair(P[n + '_card'])) + block(w['glance'], P['facts'][n]) + block(w['houses'], P['houses'] + go('trading-accounts.html', w['full_trade']))), [P['trade_src']], \
            [(q[1], q[2]) for q in x[n + '_points']]
    return (block(w['offer'], pair(P['rise_card'])) + rise_vouchers(lang) + rise_steps(lang) + rise_feats(lang) + rise_trust(lang) + block(w['glance'], P['rise_facts'] + go('cashflow-apps.html', w['full_flow']))), [P['rise_src']], x['rise_tldr']

def topic_main(lang, file, P):
    h1, _title, lead, intro, label = TOPICS[lang][file]
    w, t = W[lang], T[lang]
    body, srcs, figures = topic_body(lang, file, P)
    crumbs = '<nav class="crumbs" aria-label="%s"><a href="benefits.html">%s</a><span aria-hidden="true">/</span><span aria-current="page">%s</span></nav>\n      ' % (w['crumbs'], t['nav'], label)
    return ('<main id="main" class="ox-page">\n  %s'
            '  <section class="ox-band ox-topic">\n    <div class="wrap">\n      %s%s\n    </div>\n  </section>\n  %s\n  %s\n</main>'
            % (hero(lang, h1, lead, stats(figures) if figures else '', crumbs, file), '<p class="ox-intro">%s</p>' % intro if intro else '', body, '', sources(lang, srcs, file)))

N_ = r'(\d(?:[\d,.]*\d)?)'  # an amount never ends in its separator
def shekel_first(s):
    """Hebrew amounts read "₪1,150", as on the homepage. Ranges keep the sign on both ends; the figures do not change."""
    s = re.sub(N_ + '–' + N_ + ' ₪', r'<bdi dir="ltr">₪\1–\2</bdi>', s)  # a range reads left to right, or RTL flips it
    s = re.sub(N_ + ' (עד|או) ' + N_ + ' ₪', r'₪\1 \2 ₪\3', s)
    return re.sub(N_ + ' ₪', r'₪\1', s)
assert shekel_first('8.5 עד 30 ₪, 44–55 ₪, 49 או 89 ₪, עד 1,150 ₪') == '₪8.5 עד ₪30, <bdi dir="ltr">₪44–55</bdi>, ₪49 או ₪89, עד ₪1,150'

def write_page(lang, d, file, title, desc, main_html, crumb=None):
    """One page: the head and chrome of features.html around `main_html`, with its own title, links and structured data."""
    s = open(d + 'features.html', encoding='utf-8').read()
    if lang == 'he': desc = re.sub('</?bdi[^>]*>', '', shekel_first(desc))
    s = re.sub(r'<title>.*?</title>', lambda m: '<title>%s</title>' % title, s, count=1)
    for prop in ['<meta name="description" content="', '<meta property="og:description" content="']:
        s = re.sub(re.escape(prop) + r'[^"]*', lambda m: prop + html.escape(desc, quote=True), s, count=1)
    s = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + title, s, count=1)
    for a in ['<link rel="canonical" href="%s%sfeatures.html">' % (ORIGIN, d), 'hreflang="he" href="%sfeatures.html">' % ORIGIN, 'hreflang="en" href="%sen/features.html">' % ORIGIN,
              'hreflang="x-default" href="%sfeatures.html">' % ORIGIN, '<meta property="og:url" content="%s%sfeatures.html">' % (ORIGIN, d)]:
        assert a in s, a
        s = s.replace(a, a.replace('features.html', file))
    # A copied features head may carry a Russian alternate. Add the right one when this page has a Russian twin.
    s = re.sub(r'<link rel="alternate" hreflang="ru"[^>]*>\n?', '', s)
    if os.path.exists('ru/' + file):
        s = s.replace('</head>', '<link rel="alternate" hreflang="ru" href="%sru/%s">\n</head>' % (ORIGIN, file))
    s = re.sub(r'<script type="application/ld\+json">.*?</script>\n?', '', s, flags=re.S)
    # The features hub's map scripts have nothing to act on here: the same lean script set as the other subpages.
    s = re.sub(r'<script type="module" src="[^"]*assets/(?:hub-map|hub-live|reveal)\.js[^"]*"></script>\n?', '', s)
    if lang == 'he': main_html = shekel_first(main_html)
    i, j = s.index('<main id="main">'), s.index('</main>') + len('</main>')
    s = s[:i] + main_html + s[j:]
    # The offers components and the legacy component sheet are kept out of the shared bundle; load them here only.
    # features.html loads the legacy sheet itself; drop that link so the page gets exactly one.
    s = re.sub(r'\n<link rel="stylesheet" href="(?:\.\./)?assets/site\.legacy\.css\?v=[^"]*">', '', s)
    m = re.search(r'<link rel="stylesheet" href="((?:\.\./)?assets/)site\.bundle\.css\?v=[^"]*">', s)
    assert m, 'bundle link in features.html'
    s = s.replace(
        m.group(0),
        m.group(0) + '\n<link rel="stylesheet" href="%ssite.legacy.css">' % m.group(1),
        1,
    )
    s = re.sub(r'(data-lang="(?:he|en)" href="[^"]*?)features\.html', lambda m: m.group(1) + file, s)
    s = re.sub(r'features\.html(" hreflang="(?:he|en)" lang=)', lambda m: file + m.group(1), s)  # the footer's language link
    # The top bar marks the offers section as the current one, not "Features".
    k = s.index('</header>')
    bar = s[:k].replace('<summary aria-current="page">', '<summary>')
    assert bar.count('<li><a href="benefits.html">') >= 1, 'offers link in the top bar'  # the bar and the mobile menu
    s = bar.replace('<li><a href="benefits.html">', '<li><a href="benefits.html" aria-current="%s">' % ('page' if file == 'benefits.html' else 'true')) + s[k:]
    url = ORIGIN + d + file
    ld = [{'@context': 'https://schema.org', '@type': 'WebPage', 'inLanguage': lang, 'url': url, 'name': title.replace(' · Penny', ''), 'description': desc,
           'isPartOf': {'@type': 'WebSite', 'name': 'Penny', 'url': ORIGIN + d}}]
    if crumb:
        ld.append({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': T[lang]['nav'], 'item': ORIGIN + d + 'benefits.html'},
            {'@type': 'ListItem', 'position': 2, 'name': crumb, 'item': url}]})
    s = s.replace('</body>', '<script type="application/ld+json">%s</script>\n</body>' % json.dumps(ld, ensure_ascii=False).replace('<', '\\u003c'))
    # "One+" is Latin with a trailing "+": in a right-to-left line the "+" jumps to the front, so isolate it (body text only, never inside a tag)
    head, body = s.split('<body', 1)
    body = re.sub(r'(?<!<bdi>)(?:‎\+One|One\+)(?![^<>]*>)', '<bdi>One+</bdi>', body)
    s = head + '<body' + body
    open(d + file, 'w', encoding='utf-8', newline='\n').write(s)
    body = s[s.index('<main id="main"'):s.index('</main>')]
    assert 'Penny' not in body, 'product name leaked into the content of ' + d + file

for lang, d, up in [('he', '', ''), ('en', 'en/', '../')]:
    t = T[lang]
    page, P = main(lang, up)
    write_page(lang, d, 'benefits.html', t['title'], t['desc'], page)
    for file, (h1, title, lead, intro, label) in TOPICS[lang].items():
        assert len(lead) <= 165, (file, len(lead))
        write_page(lang, d, file, title + ' · Penny', lead, topic_main(lang, file, P), crumb=label)

# The sitemap lists every topic page once, in both languages (the same entry shape build-pages.mjs writes).
m = open('sitemap.xml', encoding='utf-8').read()
for file in TOPICS['he']:
    for d in ('', 'en/'):
        loc = ORIGIN + d + file
        if '<loc>%s</loc>' % loc in m: continue
        m = m.replace('</urlset>', '  <url>\n    <loc>%s</loc>\n    <xhtml:link rel="alternate" hreflang="he" href="%s%s"/>\n    <xhtml:link rel="alternate" hreflang="en" href="%sen/%s"/>\n  </url>\n</urlset>' % (loc, ORIGIN, file, ORIGIN, file))
open('sitemap.xml', 'w', encoding='utf-8', newline='\n').write(m)
print('ok: offers page and %d topic pages, in 2 languages' % len(TOPICS['he']))
