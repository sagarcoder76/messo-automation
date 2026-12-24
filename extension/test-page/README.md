# Testing on the mock page (without touching your real Meesho account)

The extension's `manifest.json` only injects on real Meesho hosts — by design.
To test against `meesho-mock-listing.html`, temporarily add localhost:

1. Serve this folder: `python3 -m http.server 8000` from the repo root
   (the web dashboard preview server will not serve this; run your own).
2. In `extension/manifest.json`, add `"http://localhost:8000/*"` to **both**
   `content_scripts[].matches` arrays. (Or copy `extension/` to a scratch folder
   and edit the copy — keep the shipped manifest Meesho-only.)
3. `chrome://extensions` → Developer mode → **Load unpacked** → select `extension/`.
4. Open `http://localhost:8000/extension/test-page/meesho-mock-listing.html`.
5. Fill the mock form by hand → ⚡ panel → **Capture this form**.
6. Click **Clear form** on the mock → pick the template → **Fill**. Fields flash green.
7. Upload any photo as Front Image → panel → **Generate variants** → for a variant,
   **Use in form** → wait 1s → **Read shipping & record**.
   The mock prices shipping by filename (`pad-white-64` = ₹55 … original = ₹92),
   so the tester should crown `White pad 64px` the lowest.

Before using on the real panel (or publishing), remove the localhost match again.

> On the real `supplier.meesho.com`, "Use in form" sets the file input with a
> `DataTransfer`. Some React upload controls ignore that — then use the variant's
> **Download** button and upload it manually; recording works the same.
