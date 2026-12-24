# Chrome Web Store listing pack (draft)

Everything needed to publish — fill the dashboard form from this page.
Publish flow: chromewebstore.google.com/developer/dashboard → one-time $5
developer fee → **New item** → upload the ZIP from
`python scripts/make-test-build.py --pack-store` → fill listing → Submit for review.

## Name & summary

- **Name:** Messo Automation — Meesho Autofill & Listing Toolkit
- **Summary (≤132 chars):**
  `Capture a Meesho catalog form once, autofill every next listing, test front photos for lowest shipping. Free dashboard included.`
  (124 chars)

## Detailed description (paste-ready)

```
Messo Automation is a free, browser-based toolkit for Meesho sellers that works inside the seller pages you already use.

EXTENSION (on supplier.meesho.com)
• Capture once: fill one catalog by hand, save it as a category template (fields, dropdowns, size-price rows).
• Autofill: replay the template on the next product in one click — with a missed-field report. You review and press Meesho's Submit yourself; the extension never auto-submits.
• Least-Price Image Tester: test framed/clean variants of your front photo against the panel's own shipping figure and keep the lowest. Declared weight is never changed.
• Lens: on meesho.com product pages, see price/rating/photos in one card, clearly labelled by source.

DASHBOARD (opens from the toolbar icon)
• Create Listing: photo + facts → SEO title, description, highlights and keywords with a live score (optional bring-your-own Gemini key, or free offline draft).
• Photo Studio: auto-trim and framing variants generated on your device, downloadable as a ZIP.
• Shipping & Profit: live weight slab (dead vs volumetric) and profit after fees, ads and expected returns, plus break-even price.
• Bulk & Templates: per-size price/stock/SKU grid exported as extension templates or CSV.
• Lens Research: competitor snapshots turned into labelled estimates with formulas shown.

Privacy: no server, no account, no analytics. Templates and photos stay on your computer. See the privacy policy for details.
Independent tool — not affiliated with Meesho.
```

## Categories & language
- Category: **Shopping**
- Listing language: English (add Hindi/Hinglish later if desired)

## Permission justifications (for the store form)
| Permission | Why |
|---|---|
| `storage` | Save your catalog templates & settings locally on your computer |
| `activeTab` | Let the toolbar popup toggle the panel / open the dashboard on the current tab |
| Host: `supplier.meesho.com` | Capture/autofill/tester must run inside the supplier panel form |
| Host: `meesho.com`, `www.meesho.com` | Lens card on product pages |

Content scripts are declared only for those Meesho hosts (+ localhost **only** in the
local test build — the store ZIP excludes it; verify before upload).

## Single purpose statement
"Capture reusable Meesho catalog templates and autofill seller-panel forms, test
front-image variants against the panel's shipping figure, and provide listing,
photo, shipping/profit and research tools for Meesho sellers."

## Data practices disclosures (answer truthfully)
- **Does it collect user data?** No data is collected by the developer — there is
  no server. Templates/photos are processed and stored **locally** in the user's browser.
- **Data categories handled locally:** website content the user captures (form
  values), and files the user chooses to process (product photos).
- **Transferred to third parties?** Only at the user's explicit action: if the user
  pastes their own Gemini API key and clicks AI-generate, their chosen photo/facts
  are sent from their browser to Google's Gemini API. If you prefer a simpler
  declaration, remove the Gemini feature before submitting and answer "No".
- **Sold / used for unrelated purposes / creditworthiness:** No to all.
- **Authentication info:** The extension never receives or stores Meesho
  credentials; it operates on pages in the user's already signed-in browser session.
- **Remote code:** None. No eval/remote scripts; Gemini is called via `fetch` to Google's API only when the user initiates it with their own key.

## Privacy policy URL
`https://sagarcoder76.github.io/messo-automation/privacy.html`
(requires: merge site branch to `main` + enable GitHub Pages — see README)

## Assets checklist
- [x] Icon 128×128 (`extension/icons/icon128.png`) — replace with final artwork if desired
- [ ] Screenshots 1280×800 (min 640×400): dashboard Create, Photo Studio variants, Profits tab, panel Capture/Fill on mock, Lens card
- [ ] Promo tile 440×280 (optional but recommended)
- [ ] Store ZIP from `--pack-store` (manifest at root, no test-page, no localhost)

## After publishing
Review typically takes a few days. Test installs after approval via the store
listing URL; keep the unpacked dev build for changes and bump `version` each release.
