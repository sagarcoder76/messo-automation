# Shipment Optimiser — Research Report + How We Make It

> Focus: **sirf Shipment Optimiser** (SupplierHub ka core tool).
> Sources: tumhara screenshot (SupplierHub logged-in app) + supplierhub.in
> public pages scrape + free tools ki live working check (Dec 2026).
> Last me: **hum step-by-step kaise bana rahe hain** — yehi is doc ka main hissa hai.

---

## 1. Screenshot decode — SupplierHub app me kya dikhta hai

| Screenshot element | Matlab |
|---|---|
| Top nav: logo, Home, Plans, Tools▾ | Marketing + app ek hi site par |
| `⭐ 0 credits` + `+ Buy Credits` (purple) | Har analysis = 1 credit. Tumhare 0 credits matlab free quota khatm |
| Left sidebar "Tools — Switch between tools" | 3 tools: **Shipping Optimizer** (active), Multi-Listing, Meesho Insights (NEW badge) |
| Green banner "No credit charged if shipping is more than ₹100… auto-refunded" | Trust hook: agar unka best rate ₹100+ aaye to credit wapas — "pay only when we actually save you money" |
| H1 "Shipment Analyser" + sub | "Select a category & upload a product image to get the lowest Meesho shipping rate" |
| `+ New Request` (lavender box me) | Nayi analysis shuru karne ka button → form khulta hai |
| Recent History + empty state "No analyses yet" | Pichhli analyses yaha list hoti hain |

## 2. SupplierHub Optimiser — complete working (public evidence se)

**Unka claimed flow (homepage + tool landing page):**
1. **Pick your Category** — "Browse or search Meesho's full product taxonomy" (demo me: `Women › Ethnic Wear › Kurta Sets`, "Best match · 1,200+ products")
2. **Upload Product Image** — "AI vision engine analyses the image to verify weight, dimensions, and item type automatically"
3. **Get Lowest Rate Instantly** — "We query all Meesho logistics routes and surface the single cheapest shipping charge — guaranteed"

**Result screen (homepage demo):** "Analysis Complete · 4 products found · Sorted lowest · Cheapest: ₹38" — cards ₹38 / ₹52 / ₹67 / ₹89 per shipment, "★ Lowest" badge, source "Your Upload".

**Business model:** 5 free credits signup par (no card, Google login) → phir pay-as-you-go credits, **1 credit per successful lookup**, zero subscription. Tool page `/meesho-image-generator` login-wall ke peeche hai ("Try" → `/login`), isliye andar ka server logic scraper se verify nahi hota.

**Claim vs reality (humari analysis):**
- "AI vision se weight/dimensions verify" — photo se asli weight **nahi** nikal sakta; ye perceived size/category inference hi ho sakta hai.
- "All logistics routes query" — Meesho shipping seller ko panel/settlement me milta hai, koi public route API SupplierHub ko nahi mil sakti. Plausible mechanism: **category default slab + image framing analysis → estimated rates model** (jaise baaki free tools karte hain), jo "₹38/52/67/89" jaisi specific list bana kar deta hai.
- "Guaranteed cheapest" + ₹100 refund promise = marketing trust mechanism. Panel ka asli figure hi final proof hai — ye baat honest tools bhi maante hain (neeche dekho).

## 3. Free tools — working check ki hui

Sab free tools ek hi core pattern par chalte hain: **photo → framing variants → estimate ya panel-test → lowest pick**. Fark verification aur limits me hai.

| Tool | Free? | Working (check kiya gaya) | Verification | Limit / risk |
|---|---|---|---|---|
| **SnapSeller — Least Price Image** | Free access (fair usage) | Tumhare **apne panel session** me ≤50 framed versions real upload control se test hote hain | **Panel ka asli figure** har variant par read hota hai, lowest rakha jata hai | Extension chahiye; Meesho form badle to break; weight kabhi nahi badalta (safe) |
| **ListIQ — Meesho Image Generator (website)** | **100% free unlimited**, no signup | 20 variants browser me: 12 Clean Optimized (est ₹30–55), 6 Micro-Sticker (₹35–60), 2 Frame Shift (₹25–50), 1200×1200, <100KB auto-compress, ZIP download | Website = sirf estimate ranges (khud disclaimer: rule-based, no AI, guarantee nahi). Extension mode panel me auto-test karke lowest rakhta hai (licence key step hai) | Micro-sticker/text wale variant Meesho QC reject risk |
| **A+ Studio (Iprix)** | Free, no login | 5 honest white-bg 1024×1024 variants, **Perceived Bulk Score**, WASM background removal — sab browser me | Manual A/B: draft banao → panel figure note karo → dusra variant → compare karke publish | Khud likhte hain: panel figure hi confirm karega; misleading image = returns ₹140–170 + weight-discrepancy penalty |
| **TheLabelCutter** | Free, client-side | 50 variants: 1–2px micro-borders, −5px frame shifts, ≤5px micro-gradients (Hybrid 50/50), JSZip batch | Estimate slabs (<500g ₹43 target); khud ke tests: thick border se slab **₹86→₹127 spike** bhi dekha | ⚠️ Inki tip "declare weight under 500g" **unsafe hai — hum ye kabhi nahi karenge** (dispute charge) |
| **MeeShip Generator** | Pehla product free, phir paid | Variants banata + har ek ka panel shipping line check karta hai | Panel figure hi proof (example: jutti ₹300 price par ₹147 → ₹55 sirf photo badalne se; ek dress par **koi change nahi** aaya — khud report kiya) | Paid after free; result product-dependent |
| **ProfitDekho Lens — Shipping Check** | Premium (7-day trial me free) | Photo variations ke saath shipping check | Panel/lens ke andar | Trial ke baad Premium ₹229/mo |
| **GitHub free projects** (lacifar9, its-sartaj) | ₹0 forever | lacifar9: local AI bg-removal (rembg), 5 variants fill 76–84%, <500KB, 1080×1440. its-sartaj: 5 studio variants (fill 74–88%), extension draft slot me attach karta hai, **weight/price untouched, kabhi auto-submit nahi**, actual record (₹45/50/56/80) | Manual panel record / extension attach | HF Space sleep, khud setup — seller-friendly nahi |
| **AtraKit** | Free tool page | Server-side 10 variants, tiers: Test First / Test Second / Standard, green = lowest badge | Panel me upload karke khud check karne ko kehta hai | Server processing (privacy), claims zyada |

### Sab tools se mila consensus (variant science)
- **Fill ratio sweet spot:** free tools 62–90% fill par test karte hain (A+ ke Compact-40/70 levels, Sartaj 74/80/82/84/88%, lacifar9 76–84%, AtraKit 62–70%). Ek hi "best %" nahi hai — isliye **spread of levels test karna hi sahi strategy hai**.
- **Format:** 1000×1000 (1:1) ya 1080×1440 (3:4), JPG, optimized ~100–300KB.
- **Background:** primary image par saaf halka/white background; text/logo/badge = QC reject risk (ListIQ ki apni QC list bhi yehi kehti hai).
- **Panel verification hi ground truth hai** — honest tools sab yehi kehte hain; kuch products par photo se **koi change nahi** aata (MeeShip ka apna independent test).

## 4. Reality check — shipping asal me banta kaise hai

Do alag cheezein hain, inhe mix karna hi confusion hai:

1. **Panel me dikha shipping ("Shipping (added separately)")** — listing banate time Meesho category + declared details + photo inference se ek figure dikhata hai. Seller reports: photo badalne se ye figure **kabhi-kabhi** badal jata hai (₹147→₹55 example), kabhi nahi.
2. **Asli settlement deduction** — courier chargeable weight = **max(dead weight, volumetric L×B×H÷5000)** → slab × zone. Ye parcel se banta hai, photo se nahi. Jeetne ka pakka tareeka: **snug packing** (volumetric ko dead weight se neeche rakho), sahi weight declare karo.
3. **Returns/RTO** — har return par reverse shipping bhi slab se lagta hai; sahi photo + size chart = kam returns = asal bachat.

> Hamara design in teeno tracks ko alag-alag handle karega — koi ek jhoothi "guarantee" nahi.

## 5. 🔨 HUM KAISE BANA RAHE HAIN — Step-by-Step Process

### Flow diagram (seller ka safar)
```
Seller: Category + Photo + Asli Packed Weight/Size
        │
        ▼  [WEBSITE: Shipment Reducer — browser me hi, server nahi]
   Variant Engine → Slab Engine → Packing Optimizer → Leaderboard (sorted)
        │  ZIP + numbered panel-test sheet download
        ▼  [EXTENSION: Meesho supplier panel — asli ground truth]
   Tester har variant real draft me upload → panel figure read → lowest rakho
        │  Asli figures wapas log me (Record)
        ▼
   History save (localStorage) → Publish winning photo → Returns track
```

### Phase 1 — Website: input flow ✅ (done in `shipment-reducer/`)
1. **Category cascade** (Women/Men/Kids/Home… → subcategory, path preview) — SupplierHub ke "full taxonomy" demo jaisa flow, humari apni curated list.
2. **Photo upload** (drag-drop) — sirf browser canvas me, kahin upload nahi.
3. **Asli inputs:** packed weight (g), L×B×H (cm), zone, optional current panel ₹. Humari rule: weight **kabhi auto-change nahi**, ye input hi slab ki neev hai.

### Phase 2 — Variant Engine 🔄 (working hai, science upgrade next)
Abhi: 8 variants (crop/pad/zoom-out/square) canvas par, har card par factor dikhta hai.
**Research ke baad upgrade (next build):**
- Fill-ratio **spaced levels**: product ko 90% → 84% → 80% → 74% → 68% → 62% fill par 1000×1000 pure-white canvas par resize (free tools ka consensus), JPG optimized <200KB presets
- **Numbered panel-test sheet** (CSV/JSON): Variant #01, #02… kis order me panel test karna hai — taaki seller ek-ek karke figure record kare
- Text/sticker/badge wale variants **nahi** banayenge (QC reject risk) — sirf saaf framing
- (Phase 3 baad me) On-device background removal — A+/lacifar9 jaisa WASM/local model, bina server ke

### Phase 3 — Slab + Estimate Engine ✅
- Chargeable = max(dead, volumetric) → slab table (0–250g … 1.5kg+) → zone rate.
- Har variant: factor × volumetric → naya chargeable (dead weight floor kabhi cross nahi hota) → estimated ₹.
- Har number ke neeche "estimate" label + model transparent — SupplierHub ke black-box "₹38 guaranteed" se zyada bharosa.

### Phase 4 — Packing Optimizer ✅ (SupplierHub me nahi hai)
- Har neeche wale slab ke liye **target max parcel volume** (cm³ = slabGram × 5), kitna % kam karna hai, est. saving.
- Agar dead weight hi slab se upar hai to seedha "impossible — packing se nahi ghatega" likhta hai. Ye **asal courier saving** ka lever hai.

### Phase 5 — Leaderboard + Downloads ✅
- Results sorted lowest → highest, ★ Lowest badge, saving/order + saving/month (orders/day se).
- Best variant single download + saare variants ZIP (custom client-side ZIP, koi server nahi).

### Phase 6 — Panel Verification (Extension = ground truth) ✅/🔄
- Website se ZIP gaye variants ko **extension tester** Meesho draft me ek-ek upload karke panel ka "Shipping (added separately)" figure read karta hai (SnapSeller/ListIQ extension wala hi pattern, humara apna code).
- Seller website par wapas aakar har card me **Panel ₹ + Record** karta hai → tool asal saving calculate karta hai.
- **Next upgrade:** extension se result JSON export → website me 1-click import, manual typing khatm.

### Phase 7 — History + Trust Layer ✅
- Har analysis auto-save (category, photo thumb, estimates, asli figures) — Recent History me click karke pura purana result khulta hai. Data sirf localStorage me.
- Har jagah guardrails: "weight sahi declare karo", "QC: saaf photo, no text/badge", "estimate hai, panel final hai", **kabhi auto-submit nahi, kabhi weight auto-change nahi**.

### Phase 8 — Free model (business side) ✅
- Koi credit, koi login, koi server cost nahi — isiliye **unlimited free** sustainable hai. SupplierHub ko credits isliye chahiye kyunki unka backend/login infra hai; humara browser-based hai.

### Build order (kya done, kya next)
| Step | Kaam | Status |
|---|---|---|
| 1 | Website analyser (category/photo/variants/leaderboard/packopt/history) | ✅ Done (`shipment-reducer/`) |
| 2 | Fill-ratio spaced variants (62–90%, 1000×1000 white JPG) + numbered test sheet | 🔄 Next build |
| 3 | Extension tester result JSON → website import (auto actuals) | 🔄 Planned |
| 4 | On-device background removal (optional, heavy) | ⏳ Baad me |
| 5 | Real panel par apni category se scan-test, factor calibration | ⏳ Tumhare test ke baad |
| 6 | Website ko sirf Optimiser-focused rakhna / baki tools side me | ⏳ Tumhara decision |

### Acceptance tests (har phase ke liye)
- [ ] Variants: photo change hone par sab download hote hain, ZIP khulta hai, front image dekhne me saaf hai
- [ ] Estimate: dead-weight floor kabhi cross nahi, slab boundaries sahi, packing optimizer target volume sahi (gram × 5)
- [ ] Panel loop: mock page par tester ₹92→₹55 record karta hai; real panel par scan log sahi fields dikhata hai
- [ ] Safety: submit button kabhi auto-click nahi, weight input kabhi auto-change nahi, koi data bahar nahi jata

---

## 6. Ek line me nishkarsh

SupplierHub optimiser = **category + photo → model-based rates → credits me bechta hai**.
Free tools sikhaate hain ki asal jeet **framing variants + panel verification** se milti hai.
**Humara Shipment Reducer** = wahi flow, **free + transparent + packing optimizer + asli-figure log** ke saath — aur yahi process hai jisse hum bana rahe hain.

*Sources: supplierhub.in (homepage, /meesho-tools, /meesho-image-generator — login-wall), tumhara app screenshot, snapseller.in/meesho-low-shipping-image, listiq.in/tools/meesho-image-generator, aplusstudio.iprixmedia.com low-shipping tool, thelabelcutter.com/low-shipping, meeship.in guides, github lacifar9-vector/its-sartaj projects, atrakit.com generator, robnu.com + stitchmagic.in reality-check guides — Dec 2026 me check kiye gaye.*
