# Testing Messo Automation before the Chrome Web Store

> **Bilkul simple step-by-step guide chahiye?** Pehle [`TESTING-STEPS.md`](TESTING-STEPS.md) follow karo (Step 0–12, Hindi+Hinglish labels ke saath). Ye page uska detailed checklist version hai.

**Yes — test everything unpacked first.** Publishing is the *last* step.
Testing here = load the extension as a developer build in your own Chrome,
run the checklist below, fix issues, then pack the clean store ZIP.

## 1 · Make the test build (1 command)

```bash
python scripts/make-test-build.py        # Windows: py scripts\make-test-build.py
```

This copies `extension/` → `dist-test/extension/` and adds **localhost matches**
so the sidebar also injects on the mock page. Your real `extension/` is untouched.
(`dist-test/` is git-ignored. Never upload `dist-test/` to the store.)

## 2 · Serve + install

```bash
python -m http.server 8000 --bind 0.0.0.0
```

1. `chrome://extensions` → **Developer mode ON** (top-right)
2. **Load unpacked** → select **`dist-test/extension`**
3. Pin the Messo icon (puzzle-piece menu → pin)
4. Open the mock catalog:
   `http://localhost:8000/extension/test-page/meesho-mock-listing.html`

## 3 · Mock-page checklist (do this first — zero risk)

**Panel & popup**
- [ ] ⚡ MESSO AUTO sidebar opens on the right; tab toggles it
- [ ] Toolbar popup: on mock/Meesho page shows ✓; on `google.com` shows ✗ + disabled
- [ ] Popup **🎛 Open Combined Dashboard** opens a new tab; sidebar **🎛 Dashboard** too

**Capture → Fill**
- [ ] Fill mock form by hand (incl. Material dropdown, Care dropdown, sizes + price rows)
- [ ] Panel → name template → **📥 Capture this form** → log shows field count
- [ ] **Scan fields** preview lists sensible labels (Price (M), Material, …)
- [ ] Mock **Clear form** → choose template → **Fill** → fields flash green, values back
- [ ] Try filling with a *different-category* template → misses reported in log, no crash

**Template transfer**
- [ ] **⬇ Export JSON** → sidebar **⬆ Import JSON** on a cleared form → Fill works
- [ ] Dashboard **Bulk & Templates**: build → Save → ⬇ JSON → import it in the sidebar → Fill

**Least-Price Image Tester (mock)**
- [ ] Upload any photo as Front Image → mock shipping line appears (₹92 original)
- [ ] Panel → **Read current shipping** → logs the figure
- [ ] **Generate variants** → 7 thumbnails appear
- [ ] For `white-pad-64`: **Use in form** → wait 1s → **Read shipping & record** → ₹55
- [ ] Lowest badge moves to white-pad-64 with saving vs original
- [ ] If "Use in form" doesn't set the mock input in your Chrome: Download variant → upload manually → record still works

**Dashboard tabs** (`http://localhost:8000/extension/dashboard.html` or popup button)
- [ ] Create: photo drop, **Generate listing**, SEO score changes with title edits, Copy buttons
- [ ] Photo Studio: upload → trim (or "no borders" message) → Generate variants → ZIP downloads & opens
- [ ] Shipping & Profit: type price/cost/weight/size → slab + profit update live; break-even/target prices appear
- [ ] Bulk: tick sizes, fill grid, Save → template listed; CSV downloads
- [ ] Lens Research: enter ratings 12400, mult 20, age 11 → estimates with formula; "use price" jumps to Profit

## 4 · Real Meesho panel (only after mock passes, your own account)

- [ ] Open your usual **Add Single Catalog** category → sidebar opens
- [ ] **Scan fields** first — screenshot/log it (this is the diagnostic we need)
- [ ] Capture a template from a form you filled for a *real draft you intend to submit*
- [ ] Fill a second draft, review every field, upload photos yourself
- [ ] ⚠️ **Do not submit dummy/test catalogs to Meesho QC.** Stop at review; close without submitting.
- [ ] Image tester: only on a draft you are actually creating; keep the original if a variant looks QC-risky
- [ ] Product page: open any `meesho.com` product → Lens card under price → copy/photo links work

## 5 · Bug report format (so fixes are fast)

```
Steps: …
Expected: …   Actual: …
Page: mock / supplier (category: …) / product page
Scan-fields log (redact prices/GST if sharing): …
Screenshot (redact order/customer info): …
Chrome version: …
```

## 6 · Pre-store gate

- [ ] All mock checklist items pass
- [ ] Real-panel scan log reviewed for your category
- [ ] `python scripts/make-test-build.py --pack-store` → ZIP contains `manifest.json` at root, **no** `test-page/`, **no** localhost matches (grep the ZIP!)
- [ ] Version in `manifest.json` bumped for the release
- [ ] Store assets ready per `docs/STORE_LISTING.md` (screenshots, privacy policy URL = live `/privacy.html`)
- [ ] Remove the unpacked test build when done testing (keep it only while developing)
