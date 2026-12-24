# Testing — Step by Step (bilkul simple)

Extension ko Chrome Web Store par upload karne se **pehle** test karna hai.
Neeche ke steps apne laptop par follow karo. Har step me **Expected result**
likha hai — agar waisa dikhe to next step par jao.

Time lagega: ~10–15 minute. Real Meesho account ko koi risk nahi,
pehle mock page par test hoga.

---

## STEP 0 — Code download karo (1 baar)

GitHub repo kholo → branch dropdown se **`arena/aabc9418-messo-automation`**
select karo → green **Code** button → **Download ZIP** → ZIP extract karo.

> Agar tumhare paas pehle se repo clone hai to terminal me:
> `git checkout arena/aabc9418-messo-automation` chalao.

**Expected:** ek folder milega jiske andar `extension/`, `scripts/`, `docs/` folders hain.

## STEP 1 — Python check karo

Terminal kholo (Windows: `Win+R` → `cmd` → Enter · Mac: Terminal app · Linux: `Ctrl+Alt+T`),
phir project folder me jao aur ye chalao:

```
python --version
```

- **Expected:** `Python 3.x.x` dikhe → next step.
- **Error aaye ("not recognized"):** python.org se Python install karo,
  install ke time **"Add python.exe to PATH"** tick karna mat bhoolna,
  phir terminal band karke dobara kholo.

## STEP 2 — Test build banao (1 command)

Project folder ke andar:

```
python scripts/make-test-build.py
```

(Windows par `python` ki jagah `py` bhi chalega: `py scripts\make-test-build.py`)

**Expected:** `✓ Test build created: dist-test/extension` print hoga.
Ye ek test copy hai jo mock page par bhi chalegi. Tumhara original `extension/` nahi badlega.

## STEP 3 — Website server start karo

Usi terminal me:

```
python -m http.server 8000 --bind 0.0.0.0
```

**Expected:** kuch print nahi hoga, cursor ruk jayega — matlab server chal raha hai.
**Terminal band mat karna** jab tak testing chal rahi hai.
(Stop karne ke liye `Ctrl+C`.)

## STEP 4 — Extension Chrome me load karo

1. Chrome kholo, address bar me likho: `chrome://extensions`
2. Top-right corner me **Developer mode** ON karo
3. Top-left **Load unpacked** button dabao
4. File explorer me folder select karo: **`dist-test › extension`** ← ye folder select karna hai (`dist-test` nahi!)
5. Puzzle-piece icon par click karke **Messo Automation pin** kar do 📌

**Expected:** extension card me koi **red error** nahi dikhna chahiye.
Agar error dikhe to card par **Details** kholo aur screenshot bhej do.

## STEP 5 — Mock page kholo (safe test page)

Browser me ye kholo:

```
http://localhost:8000/extension/test-page/meesho-mock-listing.html
```

**Expected:**
- Upar peeli patti: "🧪 MOCK PAGE — this is NOT Meesho"
- Right side ⚡ **MESSO AUTO** sidebar khula hoga

Agar sidebar na dikhe: page **reload** karo (F5). Phir bhi na dikhe to Step 4 dobara check karo
(sahi folder `dist-test/extension` load hua tha?).

## STEP 6 — Capture test karo

1. Mock form apne haath se bharo: Product Name, Brand, Material (dropdown click karke choose karo),
   GST, HSN, Weight, sizes tick karke har size ka Price/MRP/Stock/SKU bharo
2. Right sidebar me **Template name** me likho: `Kurti Test`
3. **📥 Capture this form** button dabao

**Expected:** neeche Log me aayega → `Captured template "Kurti Test" — N field(s) saved…`
Aur saved templates list me "Kurti Test" dikhega.

## STEP 7 — Autofill test karo

1. Mock page par **Clear form** button dabao (form khali ho jayega)
2. Sidebar me **Kurti Test** template ke aage **Fill** dabao

**Expected:** saare fields apne-aap bhar jayenge, bhare gaye fields par **hari (green) chamak** hogi,
Log me `Done: X filled…` aayega.
⚠️ Dhyan do: extension **Submit button nahi dabata** — ye sahi hai, aisa hi hona chahiye.

Agar kuch fields miss ho jayen to Log me `✗` ke saath list aayegi — wo text copy karke bhej dena.

## STEP 8 — Least-Price Image Tester test karo

1. Mock form me **Front Image** par koi bhi photo upload karo
   → neeche shipping line aayegi: **₹92** (original photo ka)
2. Sidebar me **Read current shipping** dabao → Log me ₹92 print hoga
3. **Generate variants** dabao → 7 photo variants ki grid banegi
4. **White pad 64** wale card par **Use in form** dabao → 1 second ruko
   → shipping line badal jayegi: **₹55**
5. **Read shipping & record** dabao

**Expected:** "White pad 64" card par **LOWEST** badge lagega aur Log me saving dikhegi
(₹92 → ₹55). 

> Agar "Use in form" se image set na ho to: card ka **Download** dabao,
> phir mock form me manually wo file upload karo, phir record karo — result same aayega.

## STEP 9 — Dashboard test karo (5 tabs, 2 minute)

Toolbar par Messo icon → **🎛 Open Combined Dashboard** (ya sidebar ka Dashboard button).
Har tab kholo aur ek-ek cheez try karo:

| Tab | Test karo | Expected |
|---|---|---|
| ✨ Create Listing | Photo upload + naam likh kar **Generate listing** | Title/description bhar jaye, SEO score dikhe |
| 📷 Photo Studio | **Generate all variants** → **Download all (ZIP)** | Thumbnails bane, ZIP file download ho |
| 🚚 Shipping & Profit | Price 349, cost 140, weight 300 likho | Slab + profit numbers live update hon |
| 📦 Bulk & Templates | Naam + sizes + price bhar kar **Save template** | Saved list me template dikhe |
| 🔎 Lens Research | Ratings 12400, months 11 → **Analyse** | Est. orders/revenue with formula dikhe |

## STEP 10 — Real Meesho panel (sirf mock pass hone ke baad)

1. Apne account se `supplier.meesho.com` → **Add Single Catalog** (apni category)
2. Pehle sirf **🔍 Scan fields** dabao — Log ka output screenshot/text bhej dena (prices chhupa kar)
3. Ek **asli draft** ke liye form bhar kar **Capture** karo, dusra draft **Fill** karke dekho
4. ⚠️ **Galti se bhi test catalog Submit (QC) mat karna** — review tak hi dekho, phir band kar do
5. Product page (`meesho.com` par koi product) → price ke neeche **Lens card** check karo

## STEP 11 — Result bhejo

Pass ho ya fail, ye bhej dena (fail ho to khaas karke):

```
Kaunsi step par atke: STEP __
Expected: …        Actual (jo dikha): …
Screenshot (order/customer info chhupa kar)
Scan fields ka log (agar Step 10 me problem aayi)
```

## STEP 12 — Sab pass? Store ZIP banao 🎉

```
python scripts/make-test-build.py --pack-store
```

`dist/` folder me **`messo-automation-extension-v0.2.0.zip`** banegi —
yahi file Chrome Web Store par upload hogi.
(`dist-test/` wali copy upload **mat** karna — usme localhost test setting hai.)

---

## Common problems — turant fix

| Problem | Fix |
|---|---|
| `python not recognized` | Step 1 dobara: Python install + "Add to PATH" tick |
| Server start nahi ho raha / port busy | Dusri window chal rahi hai to band karo, terminal me `Ctrl+C` karke dobara chalao |
| Chrome me extension card me red error | Load unpacked me galat folder select hua hai — `dist-test/extension` select karo |
| Mock page par sidebar nahi dikhta | F5 reload · extension enabled hai? · mock URL me `localhost:8000` hi hai? |
| Fill ke baad kuch fields khali | Log ki `✗` list copy karke bhejo — category-wise mapping fix hoga |
| "Use in form" kaam nahi karta | Download karke manually upload karo (Step 8 note dekho) |
