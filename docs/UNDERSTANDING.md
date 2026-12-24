# What I understood — ListIQ, ProfitDekho Lens, SnapSeller & SupplierHub

> Simple-language notes from studying the 4 products (live sites checked 24 Dec 2026),
> before building our own version in this repo. Last section = what we are building.

---

## 1. The one big idea behind all 4

Meesho does **not give suppliers a public listing API** (Amazon does — SP-API).
So these tools cannot "connect and auto-publish" on Meesho. Instead:

```
Your laptop browser (already logged in to supplier.meesho.com)
        │
        └─ Chrome Extension (content script) runs inside the Meesho page
              ├─ reads the form Meesho loaded (fields, dropdown options, size grid)
              ├─ fills values / uploads images into that same form
              └─ YOU review → YOU press Meesho's own Submit button
```

- The extension uses **your own login session** in your browser. It never needs your password.
- Nothing auto-submits (all 4 competitors promise this — it's the trust + safety line).
- If Meesho changes its page/form, the extension breaks until updated. This is normal for all of them.

## 2. How the "price drop by uploading a photo" trick works

When you add a catalog, the Meesho panel shows a **Customer Price Breakdown** with a line:

> **Shipping (added separately): ₹XX**

Sellers noticed: **same product, same declared weight, same category — only the front
photo changed — and that shipping figure changed** (one seller-reported example: ₹147 → ₹55).

Meesho has not published the exact formula. The photo is *one input* among:
category default charge, declared (packed) weight slab, and zone. Meesho's system appears
to infer parcel size/packing partly from the listing image (a spread-out flat-lay "looks bigger"
than a compact folded shot), so the slab — and price — can move.

### How the tools exploit it (SnapSeller's "Least Price Image", ProfitDekho "shipping check")

1. Open Add Single Catalog, pick category, enter **honest packed weight**.
2. Upload your normal front photo (this is variant #0, the baseline).
3. Tool creates variants — framed/padded/cropped/background versions of the *same* photo.
4. For each variant: upload it through the real front-image control → Meesho recalculates →
   extension **reads the shipping figure back from the panel DOM** → records it.
5. Keep the variant with the lowest figure, show "₹92 → ₹55, saved ₹37/order". Others discarded.

SupplierHub's homepage claims the same result differently ("upload image + pick category →
AI vision checks weight/dimensions → lowest rate ₹38"), and ListIQ doesn't sell this feature
at all — ListIQ's saving is time/SEO, not shipping.

### ⚠️ The honest-warning part (we bake this into our tool)

- Final settlement shipping is the courier's **chargeable weight = max(dead weight,
  volumetric weight = L×B×H ÷ 5000)**, rounded to a slab, × zone. A photo cannot change your
  real parcel. If the panel figure and the courier's measured slab disagree, the courier wins.
- **Never declare a lower-than-real weight** to chase a slab — that creates a *weight
  discrepancy charge on top of* the correct slab (worse than honest).
- Borders/badges/text on the first image can **fail Meesho image QC** (clean photo, plain
  background, no offers/text). Our tester therefore warns you and keeps the original if
  nothing clearly beats it.
- Treat any "guaranteed cheapest shipping ₹38" marketing claim (SupplierHub) as a *panel
  estimate to verify*, not a guarantee. SnapSeller/ProfitDekho now say the same.

So "reduced price via photo" = **(a)** possibly lower shown shipping slab for lighter-looking
images, and **(b)** lower *cost per listing* overall (AI title/images for ~₹2.50–₹10/listing
instead of a photographer + copywriter + 20 min manual typing).

## 3. How ProfitDekho Lens autofill / capture actually works

This is the core mechanism we replicate:

```
1st product (by hand)                    Every next product (same category)
─────────────────────                    ──────────────────────────────────
Fill Meesho form normally        ──►     Open Add Single Catalog
Click "Capture / Save template"          Pick saved template → "Autofill"
Extension scans the live form:           Extension replays every value:
 • every <input>/<textarea>/<select>       • text/number → React native value-setter
 • custom React dropdowns (role=combobox)  • dropdown → click open → click matching option text
 • size checkboxes + per-size price grid   • size grid rows filled per size
 • label text via aria-label/<label>/      • filled fields flash green
   placeholder/row header (e.g. "Price — M")• missed fields reported (retry/skip)
Saved as a TEMPLATE per category         YOU upload photos → YOU press Submit
(in chrome.storage.local, or ProfitDekho's server)
```

Key technical points (why naive autofill fails on Meesho):

- Meesho's panel is **React**. Setting `input.value = x` does **not** update React state.
  Working extensions use the prototype setter
  (`HTMLInputElement.prototype` descriptor) + dispatch `input/change/blur` events.
- Dropdown values must **match Meesho's own option text exactly** — read from the options
  Meesho itself downloaded, never invented.
- Templates are **category-specific**: a Kurti form and a Watch form ask different fields.
- ProfitDekho detail worth copying: their templates deliberately do **not** save
  Title/Description/Style Code — those change per product and shouldn't be replayed blindly.
- SnapSeller/Rocket-Listing style: save GST, HSN, brand, manufacturer details once, reuse forever.

### ProfitDekho Lens is more than autofill (the "Lens" research panel)

On a normal `meesho.com` product page it injects a card under the price:
listing price vs Meesho Price (MSP), average rating + star-wise review filter,
estimated orders/day & lifetime orders, listing age, estimated bank settlement.
Sources are labelled honestly in SnapSeller's version: **Shown by Meesho** (visible on page) /
**Calculated** (e.g. revenue = orders × (price − shipping)) / **Estimated** (modelled,
orders are inferred from hidden page data + review counts — *not* official Meesho numbers).

Plus in-panel: P&L from the "Payments to date" file (settlement − ads − product cost −
packing − return loss, per SKU), order manifest/picklist, smart label crop/sort,
SKU cost mapping, one-click photo download, "Manojit AI" assistant.

## 4. Side-by-side

| | ListIQ (listiq.in) | SnapSeller (snapseller.in) | ProfitDekho Lens (profitdekho.in) | SupplierHub (supplierhub.in) |
|---|---|---|---|---|
| Core promise | Photo → SEO listing in 2 min | 1 photo → full AI photoshoot + listing | Profit/orders/labels inside your panel | Lowest Meesho shipping + seller tools |
| AI part | Claude vision: fabric, colour, category → title/bullets/keywords, score vs banned-words/limits; AI images & video | AI studio/lifestyle/infographic images from 1 photo; AI title draft | Listing SEO from photo; Manojit AI chat (Hinglish/English) | "AI vision verifies weight/dimensions" from image |
| Meesho publish route | Chrome extension fills form + uploads images | Extension autofill (single + bulk), saved profiles | **Autolist** templates (Premium) | Catalog builder (auto attributes, size matrix) |
| Amazon route | **Official SP-API direct push** (paid) | — | — | — |
| Shipping-photo trick | ❌ (fee calculator only) | ✅ **Least Price Image**: ≤50 framed variants tested in your panel | ✅ Shipping check + photo variations (Premium) | ✅ Headline feature (its homepage *is* this) |
| Research lens | Competitor URL analysis on website | ✅ price/shipping/rating/est. orders on product, store & listing pages | ✅ Product Insight + star filter + price band | Market analytics extension (listed) |
| Other tools | Fee/GST/HSN/barcode/invoice tools | Label crop (local), profit calculator, bulk upload | P&L, analytics, manifest, label manager, SKU mapping, photo download | Label crop, shipping finder |
| Price | From ₹199/mo, credits (~₹2.50/listing Growth) | 1 credit = 1 listing; ₹99/10 … ₹999/150; 3 free | Free tools forever; Premium ₹229/mo, no autopay | Credits (5 free), pay-as-you-go |
| Scale claim | 60,000+ sellers, 2,00,000+ listings | — | 7k+ sellers | 35,000+ sellers (site header) |

Flipkart note: same pattern — no publishing API, so their extensions fill Seller Hub forms.

## 5. Risks / limits all of them share

1. **DOM fragility** — Meesho redesigns → extension needs an update before it works again.
2. **Category variance** — fields/options differ per category; one template ≠ all products.
3. **Bulk upload is a different page** — single-catalog autofill ≠ bulk/catalog-file upload.
4. **Estimates ≠ official data** — orders/revenue/profit figures are directional.
5. **AI content can be wrong** — fabric/size claims must be human-checked before publishing.
6. **Image QC** — no borders/text/offers on image 1; framed variants may get rejected.
7. **Weight honesty** — explained in §2. This is where sellers actually lose money.

## 6. What we are building here (this repo)

A clean-room version of the shared mechanism — no copying their code, our own code:

1. **`extension/` — Messo Automation Chrome Extension (Manifest V3)**
   - On `supplier.meesho.com`: docked sidebar → **Capture** current form as a
     category template (dynamic scan, incl. React dropdowns + size-price rows),
     **Autofill** from any saved template (React setter + green highlight + missed-field
     report), **Export/Import** templates as JSON. Never auto-submits.
   - **Least-Price Image Tester**: generates framed/cropped/padded variants of your front
     photo, applies each to the real upload control, reads the panel's shipping line,
     keeps the lowest, shows the saving. Weight/category are never touched.
   - On `meesho.com` product pages: **Lens card** — title, price, rating, photos
     (downloadable), each value labelled Shown/Calculated/Unavailable. No fake order numbers.
   - **`extension/test-page/`** — a mock Meesho-like form so you can test capture/fill/tester
     without touching your real seller account.
2. **`web/` — mini dashboard** (live-previewable): upload photo → draft a Meesho listing
   (title/description/keywords) offline + optional bring-your-own-key AI, shipping-slab
   estimator (dead vs volumetric), export a template JSON your extension can import.

### Not built (needs your decision / credentials)
- Real AI photo generation (needs Gemini/OpenAI key or server), Amazon SP-API push,
  bulk-upload file generation, P&L file parser, label PDF cropping (planned next, local-only).
- Publishing to the Chrome Web Store (needs your developer account + ₹~450 one-time fee there).

---
*Sources: listiq.in, listiq.in/meesho-listing-generator, supplierhub.in (+/meesho-tools),
snapseller.in (+/meesho-lens, +/meesho-low-shipping-image), profitdekho.in (+/profitdekho-lens,
privacy/terms), Chrome Web Store listings — checked 24 Dec 2026.*
