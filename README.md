# Messo Automation: Chrome extension for Meesho sellers

A Manifest V3 Chrome extension for the Meesho Supplier Panel (`supplier.meesho.com`):

1. **Autofill**: capture a catalog form you filled by hand, then autofill the next one. It never clicks Submit.
2. **Least-Price Image tester**: generates framing variants of your front photo (trim, crop, square / 4:5 pad), uploads each one through the real photo input, reads the shipping figure the panel shows, ranks them, and can apply the best one. Your original is restored after the test.
3. **Profit calculator** (toolbar popup): per-order profit from your own fee %, packing, shipping, ads and returns.

It does **not** change weight, dimensions, category or price, and it does not auto-submit.

## Install (developer / unpacked)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder (the one containing `manifest.json`).
3. Open `https://supplier.meesho.com`, then **Catalog Uploads → Add Single Catalog**. Click the green **Messo ◂** tab on the right.

## Build the Web Store upload (.zip)

```bash
./build.sh          # creates dist/messo-automation-1.0.0.zip
```

Upload the zip at the Chrome Web Store Developer Dashboard (one-time developer registration fee applies). You will need a privacy policy URL, screenshots, and a justification for the `storage` permission and the `supplier.meesho.com` host permission.

## How the Least-Price Image test works

1. Your photo is decoded in the browser (no upload to any server).
2. `lib/variants.js` renders each variant to a JPEG on a canvas:
   - **Trim** detects the product bounding box against the border colour.
   - **Crop** keeps a centred fraction of that box.
   - **Pad** fits the result into a 1000×1000 or 1000×1250 white canvas with a margin.
3. For each variant, `content-panel.js` assigns the file to the form's `<input type="file">` and fires `input`/`change`, then waits for the shipping figure to change and settle.
4. Results are ranked by shipping (lowest first). Ties go to the lower **QC risk** (tighter crops get a higher risk number because Meesho image QC can reject them).

### Autolist (v1.0.4)

- Captures **custom dropdowns** (GST, HSN, and similar fields that are not plain `<select>`), not only standard inputs. Labels are found from the text beside each control.
- Fill selects custom dropdown options by clicking them. If an option is not found, it is reported in the Preview and in the Log.
- Redesigned panel with a version badge. If the badge does not show 1.0.4, reload the extension at `chrome://extensions` and refresh the Meesho tab.
- The Log tab lists every field the scan found, so you can send it to get the capture tuned.

### Autolist (v1.0.3)

- **Auto capture:** scans the whole filled form and lets you choose which fields to save.
- **Manual capture:** tap fields on the form to pick them. The form controls are paused while this mode is on.
- Price, SKU, stock, weight, dimensions, size and photo fields are **off by default**, because they differ per product. Turn them on only when they really are the same for the next product.
- **Preview** shows what Fill will change before it changes anything. Fill skips fields that already have a value, unless "overwrite" is ticked.
- **Edit**, **Delete**, and **Export / Import JSON** for templates (backup and transfer between computers).
- Limit: custom dropdowns that are not standard `<select>` elements are not captured yet. Some sites also need a manual refresh after Fill.

### Shipping check (v1.0.2)

- Generate 6, 10 or 20 variations (aspect 1:1, 4:5, 3:4, 5:4, 2:3; margin 3–14%; optional trim; white or off-white background).
- Each variation is uploaded through the photo input, the panel's shipping figure is read after it settles, and a live progress bar shows the cheapest so far.
- Results are stamped with the rate, ranked, and shown as the top 6 with Preview, Download and Apply.
- **Stop** halts the run. The true original photo is always put back.
- Early stop after 6 checks if every variation gives the same shipping as the original.

Whether a given variation changes the Meesho shipping figure depends on Meesho's own calculation. The tool only reports what the panel shows.

### What the test showed in practice

On a real product (a 1-jar snack pack), all 9 framings read the same shipping (₹77). The test now stops early after 3 framings when nothing changes, and reports "no framing reduced shipping" instead of picking the original as a "best". A framing counts as a win only if it is strictly cheaper than the original.

To reduce shipping, the levers are the **declared packed weight, dimensions and category** (enter real measured values only), not the photo.

### Honest limits

- **Shipping is not reliably driven by image framing.** Meesho's shipping charge is primarily based on declared weight, dimensions and category. The tester measures what the panel actually shows, so if every variant reads the same number, that is the answer: framing does not help for that product.
- **Selectors are heuristics.** Meesho changes its markup. Auto-detection looks for the first file input and for text like "Shipping … ₹NN". If it cannot find them, use the optional selector fields in the panel. The tester is not verified against the live panel from this build environment.
- **Meesho's rules apply.** Use your own seller account, follow Meesho's image guidelines, and check every variant visually before you submit.
- This project is an independent tool and is not affiliated with Meesho.

## Files

| File | Purpose |
| --- | --- |
| `manifest.json` | MV3 manifest (permissions: `storage`; host: `supplier.meesho.com`) |
| `lib/variants.js` | Image engine: border detection, crop, pad, ranking |
| `content-panel.js` | Floating panel: capture/autofill, least-price tester |
| `popup.html`, `popup.js` | Profit calculator |
| `icons/` | Extension icons (16/48/128) |
| `build.sh` | Packages the extension into `dist/*.zip` |

## Privacy

Templates, selectors and settings are stored with `chrome.storage.local` on your computer. Photos are processed in the browser and are not uploaded anywhere. The extension has no backend and no analytics.
