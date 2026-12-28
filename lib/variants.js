/*
 * Messo Automation: image variant engine (runs in the content-script context,
 * no network, no libraries). Exposes window.MA.
 *
 * It only changes FRAMING of the front photo (trim borders, crop, pad to a
 * square or 4:5 canvas). It never changes weight, dimensions, category or price.
 */
(function () {
  "use strict";
  const MA = (window.MA = window.MA || {});

  // Each variant = one framing to test. risk: 0 (safest) .. 3 (riskiest for Meesho image QC).
  MA.VARIANTS = [
    { id: "orig",         label: "Original (baseline)",      risk: 0 },
    { id: "square",       label: "Square pad 1:1",           canvas: "square",   margin: 0.04, risk: 1 },
    { id: "trim-square",  label: "Trim borders + square",    trim: true, canvas: "square", margin: 0.06, risk: 1 },
    { id: "fourfive",     label: "4:5 portrait pad",         canvas: "fourfive", margin: 0.05, risk: 1 },
    { id: "trim-fourfive",label: "Trim + 4:5 portrait",      trim: true, canvas: "fourfive", margin: 0.06, risk: 1 },
    { id: "margin12",     label: "Square, wider white margin", canvas: "square", margin: 0.12, risk: 1 },
    { id: "crop90",       label: "Crop 90% + square",        crop: 0.9, canvas: "square", margin: 0.04, risk: 2 },
    { id: "trim-crop85",  label: "Trim + crop 85% + square", trim: true, crop: 0.85, canvas: "square", margin: 0.05, risk: 2 },
    { id: "crop78",       label: "Crop 78% + square (tight)", crop: 0.78, canvas: "square", margin: 0.03, risk: 3 }
  ];

  const CANVAS = {
    square: { w: 1000, h: 1000 },
    fourfive: { w: 1000, h: 1250 }
  };

  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /** Decode a Blob/File into an ImageBitmap. */
  MA.decode = (blob) => createImageBitmap(blob);

  /**
   * Find the bounding box of the product, ignoring a uniform border colour
   * (white or grey studio background). Works on a downscaled copy for speed.
   */
  MA.detectContentBox = function (bmp, threshold = 18) {
    const scale = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas(w, h).getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };

    // Background colour = average of the outer ring of pixels.
    let r = 0, g = 0, b = 0, n = 0;
    const ring = (x, y) => { const p = at(x, y); if (p[3] > 10) { r += p[0]; g += p[1]; b += p[2]; n++; } };
    for (let x = 0; x < w; x++) { ring(x, 0); ring(x, h - 1); }
    for (let y = 0; y < h; y++) { ring(0, y); ring(w - 1, y); }
    const full = { x: 0, y: 0, w: bmp.width, h: bmp.height };
    if (!n) return full;
    const bg = [r / n, g / n, b / n];

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = at(x, y);
        const diff = Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]);
        if (p[3] > 10 && diff > threshold * 3) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return full;

    const sx = bmp.width / w, sy = bmp.height / h;
    let x0 = Math.floor(minX * sx), y0 = Math.floor(minY * sy);
    let x1 = Math.ceil((maxX + 1) * sx), y1 = Math.ceil((maxY + 1) * sy);
    // 2% breathing room so the product never touches the edge.
    const padX = (x1 - x0) * 0.02, padY = (y1 - y0) * 0.02;
    x0 = Math.max(0, Math.floor(x0 - padX)); y0 = Math.max(0, Math.floor(y0 - padY));
    x1 = Math.min(bmp.width, Math.ceil(x1 + padX)); y1 = Math.min(bmp.height, Math.ceil(y1 + padY));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };

  /** Render one variant of a decoded bitmap to a JPEG Blob. */
  MA.render = async function (bmp, spec) {
    // 1. source rectangle
    let src = spec.trim ? MA.detectContentBox(bmp) : { x: 0, y: 0, w: bmp.width, h: bmp.height };
    if (spec.crop && spec.crop < 1) {
      const nw = src.w * spec.crop, nh = src.h * spec.crop;
      src = { x: src.x + (src.w - nw) / 2, y: src.y + (src.h - nh) / 2, w: nw, h: nh };
    }

    // 2. output canvas
    const out = CANVAS[spec.canvas] || { w: bmp.width, h: bmp.height };
    const c = canvas(out.w, out.h);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);

    // 3. contain-fit the source inside the margin box
    const m = spec.margin || 0;
    const boxW = c.width * (1 - 2 * m), boxH = c.height * (1 - 2 * m);
    const k = Math.min(boxW / src.w, boxH / src.h);
    const dw = src.w * k, dh = src.h * k;
    const dx = (c.width - dw) / 2, dy = (c.height - dh) / 2;
    ctx.drawImage(bmp, src.x, src.y, src.w, src.h, dx, dy, dw, dh);

    return new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.92)
    );
  };

  /**
   * Rank results: lowest shipping first; on equal shipping prefer the safer
   * framing (lower risk), then the smaller change from the original.
   * results: [{id,label,risk,shipping,error?}]
   */
  MA.rank = function (results) {
    const ok = results.filter((r) => typeof r.shipping === "number" && !isNaN(r.shipping));
    ok.sort((a, b) => a.shipping - b.shipping || a.risk - b.risk);
    return ok;
  };

  /** Pure helper for the UI: difference vs baseline, rounded to paise. */
  MA.delta = (value, baseline) =>
    typeof value === "number" && typeof baseline === "number" ? Math.round((value - baseline) * 100) / 100 : null;
})();
