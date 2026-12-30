/*
 * Messo Automation: image variant engine (content-script context, no network,
 * no libraries). Exposes window.MA.
 *
 * It only changes the FRAMING of the front photo (aspect ratio, margin, trim,
 * background tint). It never changes weight, dimensions, category or price.
 */
(function () {
  "use strict";
  const MA = (window.MA = window.MA || {});

  const ASPECTS = [
    { name: "1:1", w: 1000, h: 1000 },
    { name: "4:5", w: 1000, h: 1250 },
    { name: "3:4", w: 1000, h: 1333 },
    { name: "5:4", w: 1250, h: 1000 },
    { name: "2:3", w: 1000, h: 1500 }
  ];
  const MARGINS = [0.03, 0.06, 0.10, 0.14];
  const BGS = [
    { name: "white", hex: "#ffffff" },
    { name: "off-white", hex: "#f8f6f1" }
  ];

  /**
   * Build `n` variants (including the original). Mild changes come first, so a
   * small run still covers the most likely useful framings.
   */
  MA.buildVariants = function (n) {
    const out = [{ id: "orig", label: "Original photo", risk: 0, original: true }];
    const combos = [];
    ASPECTS.forEach((a, ai) =>
      MARGINS.forEach((m, mi) =>
        [false, true].forEach((trim) =>
          BGS.forEach((bg, bi) => {
            const changes = (ai > 0 ? 1 : 0) + (mi > 1 ? 1 : 0) + (trim ? 1 : 0) + (bi > 0 ? 1 : 0);
            combos.push({ a, m, trim, bg, ai, mi, bi, changes });
          })
        )
      )
    );
    combos.sort((x, y) => x.changes - y.changes || x.ai - y.ai || x.mi - y.mi || x.bi - y.bi);
    combos.slice(0, Math.max(0, n - 1)).forEach((c, k) => {
      const pct = Math.round(c.m * 100);
      out.push({
        id: `v${k + 1}`,
        label: `${c.a.name} · margin ${pct}%${c.trim ? " · trim" : ""} · ${c.bg.name}`,
        size: { w: c.a.w, h: c.a.h },
        margin: c.m,
        trim: c.trim,
        bg: c.bg.hex,
        risk: c.changes
      });
    });
    return out;
  };

  MA.decode = (blob) => createImageBitmap(blob);

  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /** Bounding box of the product, ignoring a uniform studio background. */
  MA.detectContentBox = function (bmp, threshold = 18) {
    const scale = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas(w, h).getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };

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
    const padX = (x1 - x0) * 0.02, padY = (y1 - y0) * 0.02;
    x0 = Math.max(0, Math.floor(x0 - padX)); y0 = Math.max(0, Math.floor(y0 - padY));
    x1 = Math.min(bmp.width, Math.ceil(x1 + padX)); y1 = Math.min(bmp.height, Math.ceil(y1 + padY));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };

  /** Render one variant to a JPEG Blob. */
  MA.render = async function (bmp, spec) {
    const src = spec.trim ? MA.detectContentBox(bmp) : { x: 0, y: 0, w: bmp.width, h: bmp.height };
    const out = spec.size || { w: bmp.width, h: bmp.height };
    const c = canvas(out.w, out.h);
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = spec.bg || "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);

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

  /** Lowest shipping first; ties go to the smaller change from the original. */
  MA.rank = function (results) {
    const ok = results.filter((r) => typeof r.shipping === "number" && !isNaN(r.shipping));
    ok.sort((a, b) => a.shipping - b.shipping || a.risk - b.risk);
    return ok;
  };

  MA.delta = (value, baseline) =>
    typeof value === "number" && typeof baseline === "number" ? Math.round((value - baseline) * 100) / 100 : null;
})();
