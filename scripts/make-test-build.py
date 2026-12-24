#!/usr/bin/env python3
"""
Messo Automation — test-build & store-pack helper (Python stdlib only).

Test BEFORE uploading to the Chrome Web Store:

  1) Make a safe test build (adds localhost to the manifest matches so the
     extension injects on the mock page; your real extension/ is untouched):
         python scripts/make-test-build.py
  2) Serve the repo:
         python -m http.server 8000 --bind 0.0.0.0
  3) chrome://extensions -> Developer mode ON -> Load unpacked
         -> select the  dist-test/extension  folder
  4) Open http://localhost:8000/extension/test-page/meesho-mock-listing.html
     and run through docs/TESTING.md checklist.

Pack a clean Web Store ZIP (manifest at zip root, test-page excluded):
         python scripts/make-test-build.py --pack-store
     -> dist/messo-automation-extension-v0.2.0.zip
     Upload THAT zip at the Chrome Web Store developer dashboard.
     (Never upload dist-test/ — it contains the localhost test matches.)
"""
import json
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXT = ROOT / "extension"
TEST_DIR = ROOT / "dist-test" / "extension"
DIST = ROOT / "dist"
LOCAL_MATCHES = ["http://localhost:8000/*", "http://127.0.0.1:8000/*"]


def make_test_build() -> None:
    if TEST_DIR.exists():
        shutil.rmtree(TEST_DIR.parent)
    shutil.copytree(EXT, TEST_DIR)
    manifest_path = TEST_DIR / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for cs in manifest.get("content_scripts", []):
        for m in LOCAL_MATCHES:
            if m not in cs["matches"]:
                cs["matches"].append(m)
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print("✓ Test build created: dist-test/extension (original extension/ untouched)")
    print("")
    print("Next steps:")
    print("  1. python -m http.server 8000 --bind 0.0.0.0")
    print("  2. chrome://extensions -> Developer mode ON -> Load unpacked")
    print("     -> select folder:  " + str(TEST_DIR))
    print("  3. Open: http://localhost:8000/extension/test-page/meesho-mock-listing.html")
    print("  4. Work through docs/TESTING.md checklist.")


def pack_store() -> None:
    manifest = json.loads((EXT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest.get("version", "0.0.0")
    DIST.mkdir(parents=True, exist_ok=True)
    zip_path = DIST / f"messo-automation-extension-v{version}.zip"
    if zip_path.exists():
        zip_path.unlink()
    count = 0
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for path in sorted(EXT.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(EXT)
            if rel.parts[0] == "test-page":
                continue  # mock page is for local testing only, not the store build
            z.write(path, rel.as_posix())
            count += 1
            print(f"  + {rel.as_posix()}")
    size_kb = zip_path.stat().st_size / 1024
    print(f"\n✓ Store ZIP packed ({count} files, {size_kb:.1f} KB): {zip_path}")
    print("  Upload this ZIP in the Chrome Web Store developer dashboard.")
    print("  Reminder: do NOT upload dist-test/ (it has localhost test matches).")


if __name__ == "__main__":
    if "--pack-store" in sys.argv:
        pack_store()
    else:
        make_test_build()
