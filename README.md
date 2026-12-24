# Messo Automation

Photo → Meesho listing, one-click catalog autofill, and least-price front-image testing —
our clean-room implementation of how **ListIQ, SnapSeller, ProfitDekho Lens and SupplierHub**
work. Start with **[docs/UNDERSTANDING.md](docs/UNDERSTANDING.md)** (what I understood
from those 4 products, in simple language) — then use the two tools below.

> ⚠️ Honest rules built into this project: it **never auto-submits** a catalog (you press
> Meesho's Submit), **never changes declared weight/dimensions/category**, and templates
> stay on your own computer. Panel shipping figures are estimates — final charge is the
> courier's measured slab. See §2 of the understanding doc before trusting any
> "lowest shipping guaranteed" claim, ours included.

## What's here

| Path | What it is |
|---|---|
| [`docs/SHIPMENT-OPTIMISER-RESEARCH.md`](docs/SHIPMENT-OPTIMISER-RESEARCH.md) | Shipment Optimiser deep-dive: SupplierHub ka complete working (screenshot decode + public pages), 6+ free tools ki working check, reality check (panel figure vs courier slab), aur **humara banane ka step-by-step process** |
| [`docs/UNDERSTANDING.md`](docs/UNDERSTANDING.md) | Competitor breakdown: the photo→shipping trick, capture/autofill mechanism, side-by-side table, risks |
| [`extension/`](extension/) | Chrome Extension (Manifest V3) — **combined dashboard** (`extension/dashboard.html`: listing, photo studio, shipping & profit, bulk templates, lens research) + sidebar on `supplier.meesho.com`: **Capture** form → template, **Autofill** next catalog, **Least-Price Image Tester**; Lens card on `meesho.com` product pages |
| [`extension/test-page/`](extension/test-page/) | Mock Meesho-like form to test safely (see its README for the localhost step) |
| [`web/index.html`](web/index.html) | Redirect to the combined dashboard (single source of truth inside the extension — one install, one UI) |
| [`index.html`](index.html) | Public landing **website** (GitHub Pages-ready): features, how-it-works, comparison, install steps & FAQ — links into the dashboard |
| [`shipment-reducer/`](shipment-reducer/) | **Shipment Reducer** — nayi standalone website (SupplierHub Shipment Analyser jaisa complete flow: 3-step category→photo→lowest-rate, sidebar tools, Recent History, Multi-Listing, Insights) lekin better: no credits/login, 11-variant sorted leaderboard, packing optimizer, panel-verification log |
| [`price-drop.html`](price-drop.html) | **Price Drop Tool page**: SupplierHub-style lowest-shipping finder, better: 11 sorted variants incl. extreme zoom-out, packing optimizer (slab-wise target volume), panel-verification log with saved runs, no credits/login + selling-price-drop checker with break-even (estimates labelled; real figure verified in panel via extension) |

## Quick start — combined dashboard (one tool)

No build step, no libraries — vanilla JS + canvas only, so it loads fast.
Serve the repo and open the dashboard page:

```bash
python3 -m http.server 8000 --bind 0.0.0.0
# dashboard → http://localhost:8000/extension/dashboard.html   (or the /web/ redirect)
```

One dashboard, five tabs — the competitors' processes combined:

1. **✨ Create Listing** (ListIQ-style): photo + facts → listing draft (offline, or your own
   Gemini key with the photo), live **SEO score** with fix-tips, copy buttons, template-JSON export.
2. **📷 Photo Studio** (SnapSeller-style): auto-trim borders, 8 framing variants on-device
   (tight crop, pads, square, 4:5, lifestyle backdrop), **download all as ZIP** — then test the
   compact ones in Meesho's panel with the extension's Least-Price Image Tester.
3. **🚚 Shipping & Profit** (SupplierHub + ProfitDekho-style): live slab (dead vs volumetric
   L×B×H÷5000) + profit after your fee/ad/return assumptions, expected profit after returns,
   break-even price and target-margin price — all rates editable, nothing fake-official.
4. **📦 Bulk & Templates** (SnapSeller/ProfitDekho-style): common fields + per-size
   price/MRP/stock/SKU grid → save locally, export extension JSON or sizes CSV.
5. **🔎 Lens Research** (ProfitDekho-style): competitor snapshot → labelled estimates
   (orders = ratings × your multiplier, formula shown), push their price into the Profit tab.

Installed as an extension, the same dashboard opens from the toolbar popup
(**🎛 Open Combined Dashboard**) or the Meesho panel sidebar's **🎛 Dashboard** button.


**Public website (GitHub Pages):** the root `index.html` is the landing page and the
dashboard stays at `extension/dashboard.html` inside the same repo — so one codebase
serves as both site and extension. To publish: merge to `main`, then repo
**Settings → Pages → Deploy from a branch → `main` / (root)**. Site →
`https://sagarcoder76.github.io/messo-automation/`, dashboard →
`https://sagarcoder76.github.io/messo-automation/extension/dashboard.html`.
(Until this branch merges, Pages from `main` shows the previous version — the landing
page goes live with the merge.)

## Quick start — Chrome extension

1. Chrome → `chrome://extensions` → **Developer mode ON** → **Load unpacked** → select `extension/`.
2. (Optional) Toolbar icon → **🎛 Open Combined Dashboard** for listing/photo/profit tools.
3. Open `supplier.meesho.com` → **Catalog Uploads → Add Single Catalog**.
   The ⚡ MESSO AUTO sidebar opens on the right.
4. Fill one catalog **by hand** (as you normally do) → name the template → **📥 Capture this form**.
   Scanning is free and unlimited; one template per category (Kurti fields ≠ Watch fields).
5. Next product (same category): open the form → panel → **Fill**. Fields flash green;
   anything missed is listed in the log. Upload photos, review, press Meesho's **Submit** yourself.
6. **Shipping too high?** With the form open and front photo uploaded:
   panel → **Generate variants** → for each variant **Use in form** (or Download + upload manually
   if Meesho's control ignores it) → wait for the panel to recalculate → **Read shipping & record**.
   The lowest variant gets a LOWEST badge with the saving vs your original.
   ⚠️ Borders/pads can fail Meesho image QC — keep the original if a variant looks off.
7. On `meesho.com` product pages, the **Lens card** appears under the price
   (title/price/rating shown by Meesho, orders shown only if page data has them —
   we don't invent numbers), with photo downloads and a “save as template seed” button.

Templates live in `chrome.storage.local`. **Export/Import JSON** in the panel backs them up
(the file contains your GST/HSN/prices — keep it private).

### Test first on the mock page

Fastest: `python scripts/make-test-build.py` creates a ready-to-load test build in `dist-test/extension` (localhost-enabled, your real `extension/` untouched) — then follow [`docs/TESTING.md`](docs/TESTING.md) checklist. Or manually: follow [`extension/test-page/README.md`](extension/test-page/README.md) and temporarily add
`http://localhost:8000/*` to the manifest matches in a *copy* of the extension, load that
copy unpacked, and practice capture/fill/tester on the mock form (its “panel” prices
shipping by variant filename: original ₹92 → white-pad-64 ₹55).

## How it works (30-second version)

Meesho has no supplier listing API, so all these tools run **inside your logged-in browser**:

- **Capture:** extension scans every visible input/select/custom-dropdown on the live form,
  identifies each by label/id/name/placeholder/size-row header, saves values as a template.
- **Autofill:** replays values with React-safe setters (`HTMLInputElement` prototype desc +
  `input/change/blur` events), clicks dropdowns and picks Meesho's exact option text,
  fills the per-size price grid. Missed fields are reported, never silently submitted.
- **Least-price image:** same photo, same weight, same category — only front-image framing
  changes (tight crop / white pad / square pad…), uploaded through the real control one by
  one; the panel's “Shipping (added separately)” figure is read back after each, lowest kept.
- **Lens:** parses JSON-LD / `__NEXT_DATA__` / visible DOM on product pages; every number
  labelled Shown / Calculated / Unavailable.

## Not yet built (needs your go-ahead / credentials)

- Generative AI image editing (true background replacement / lifestyle generation) — needs an
  image-model key or server budget. Photo Studio v0.2 does on-device framing/trim/backdrops.
- Meesho bulk-upload workbook generation in Meesho's exact file format, P&L parsing of the
  actual settlement file, label-PDF cropping (planned local-only; profit tab uses your own rates).
- Chrome Web Store publish — needs your developer account. Replace the placeholder
  green-bolt icons in `extension/icons/` with final artwork first.
- Real-panel field mapping polish — Meesho changes categories/forms often; test on your
  category with the mock flow first, then one real catalog, and tell me which fields missed
  (the panel's **Scan fields** log is made for exactly that report).

## Safety & compliance

Independent tool, not affiliated with Meesho/Amazon/Flipkart or the 4 products studied.
Use only on your own seller account, follow Meesho's current supplier & image guidelines,
declare honest packed weight/dimensions, and review all AI/filled content before publishing.
