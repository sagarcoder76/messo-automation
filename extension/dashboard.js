/*
 * Messo Automation — Combined Dashboard
 * Listing draft (ListIQ-style) · Photo Studio (SnapSeller-style) ·
 * Shipping & Profit (SupplierHub + ProfitDekho-style) · Bulk Templates ·
 * Lens Research. Pure logic is in the marked block (unit-tested in Node);
 * everything else is thin DOM wiring. No libraries, no network by default.
 */
"use strict";

/*PURE-START*/
const MessoPure = (() => {
  const norm = (s) => String(s || "").toLowerCase();
  const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);

  /* ---- CRC32 + minimal ZIP (STORE method, no compression = fast) ---- */
  let crcTable = null;
  function crc32(data) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crcTable[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) crc = crcTable[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZip(files) {
    // files: [{name, data:Uint8Array}] -> Uint8Array (valid .zip, STORE)
    const enc = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;
    const dosTime = (12 << 11) | (0 << 5) | 0;
    const dosDate = ((2024 - 1980) << 9) | (1 << 5) | 1;
    const push = (u8) => { chunks.push(u8); offset += u8.length; };
    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const crc = crc32(f.data);
      const size = f.data.length;
      const localOffset = offset;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, nameBytes.length, true); lh.setUint16(28, 0, true);
      push(new Uint8Array(lh.buffer)); push(nameBytes); push(f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true); ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
      ch.setUint16(28, nameBytes.length, true);
      ch.setUint32(42, localOffset, true);
      central.push(new Uint8Array(ch.buffer)); central.push(nameBytes);
    }
    const cdStart = offset;
    let cdSize = 0;
    central.forEach((c) => { chunks.push(c); offset += c.length; cdSize += c.length; });
    const eo = new DataView(new ArrayBuffer(22));
    eo.setUint32(0, 0x06054b50, true);
    eo.setUint16(8, files.length, true); eo.setUint16(10, files.length, true);
    eo.setUint32(12, cdSize, true); eo.setUint32(16, cdStart, true);
    chunks.push(new Uint8Array(eo.buffer));
    const out = new Uint8Array(offset + 22);
    let p = 0;
    for (const c of chunks) { out.set(c, p); p += c.length; }
    return out;
  }

  /* ---- shipping slabs (indicative seller-reported ranges, not official) ---- */
  const SLABS = [
    { max: 250, label: "0–250 g", local: [38, 45], regional: [50, 58], national: [60, 70] },
    { max: 500, label: "251–500 g", local: [55, 65], regional: [75, 88], national: [88, 100] },
    { max: 1000, label: "501 g–1 kg", local: [80, 95], regional: [110, 130], national: [130, 150] },
    { max: 1500, label: "1–1.5 kg", local: [120, 140], regional: [160, 185], national: [190, 220] },
    { max: Infinity, label: "1.5 kg+", local: [150, 170], regional: [170, 190], national: [200, 230] },
  ];
  function slabIndexFor(grams) {
    for (let i = 0; i < SLABS.length; i++) if (grams <= SLABS[i].max) return i;
    return SLABS.length - 1;
  }
  function slabMid(slab, zone) {
    const mid = (r) => (r[0] + r[1]) / 2;
    if (zone === "mix") return (mid(slab.local) + mid(slab.regional) + mid(slab.national)) / 3;
    return mid(slab[zone] || slab.regional);
  }
  function chargeableWeight(deadG, L, W, H) {
    const dead = Math.max(0, deadG || 0);
    const vol = L > 0 && W > 0 && H > 0 ? (L * W * H) / 5000 : 0; // kg
    const volG = vol * 1000;
    return { dead, volumetricG: Math.round(volG), chargeableG: Math.round(Math.max(dead, volG)) };
  }

  /* ---- profit math (all rates are user assumptions) ---- */
  function computeProfit(a) {
    const price = a.price || 0, fee = ((a.feePct || 0) / 100) * price, ad = ((a.adPct || 0) / 100) * price;
    const ship = a.ship || 0, r = Math.min(0.95, Math.max(0, a.returnPct || 0) / 100);
    const delivered = price - fee - ad - (a.cost || 0) - (a.pack || 0) - ship;
    const returnLoss = ship + ship * 0.8 + (a.pack || 0); // fwd + ~reverse + packing
    const expected = delivered * (1 - r) - returnLoss * r;
    return { fee, ad, delivered, returnLoss, expected, marginPct: price > 0 ? (expected / price) * 100 : 0 };
  }
  function breakEvenPrice(a) {
    const r = Math.min(0.95, Math.max(0, a.returnPct || 0) / 100);
    const keep = 1 - ((a.feePct || 0) + (a.adPct || 0)) / 100;
    const denom = (1 - r) * keep;
    if (denom <= 0.01) return null;
    const ship = a.ship || 0;
    return ((1 - r) * ((a.cost || 0) + (a.pack || 0) + ship) + r * (ship * 1.8 + (a.pack || 0))) / denom;
  }
  function targetMarginPrice(a, marginPct) {
    const r = Math.min(0.95, Math.max(0, a.returnPct || 0) / 100);
    const keep = 1 - ((a.feePct || 0) + (a.adPct || 0)) / 100;
    const m = (marginPct || 0) / 100;
    const denom = (1 - r) * keep - m;
    if (denom <= 0.01) return null;
    const ship = a.ship || 0;
    return ((1 - r) * ((a.cost || 0) + (a.pack || 0) + ship) + r * (ship * 1.8 + (a.pack || 0))) / denom;
  }

  /* ---- SEO score for a Meesho draft ---- */
  const BANNED = ["best quality", "guaranteed", "no.1", "no 1", "100% original", "free delivery", "sale ends soon", "100% genuine", "original product"];
  function scoreListing(o) {
    let score = 0; const tips = [];
    const title = o.title || "", desc = o.desc || "";
    const bullets = (o.bullets || "").split("\n").filter((l) => l.trim().length > 2);
    if (title.length >= 40 && title.length <= 110) score += 25;
    else if (title.length > 110) { score += 10; tips.push("Title over 110 chars — shorten to the keyword-rich start."); }
    else { score += 10; if (title) tips.push("Title under 40 chars — add material/colour/use words buyers search."); }
    const kwWords = words(o.kw).filter((w) => w.length > 2);
    const titleWords = new Set(words(title));
    const kwHit = kwWords.filter((w) => titleWords.has(w)).length;
    if (kwWords.length) {
      const add = Math.round(20 * Math.min(1, kwHit / Math.min(4, kwWords.length)));
      score += add;
      if (kwHit < 3) tips.push(`Only ${kwHit} keyword(s) in title — include your main search words in the title.`);
    }
    if (o.category && (norm(title + desc).includes(norm(o.category.split("/")[0].trim())))) score += 10;
    else if (o.category) tips.push("Mention the category word (e.g. kurti, saree) in title/description.");
    let fabricHit = true;
    if (o.material) { fabricHit = norm(title + desc).includes(norm(o.material)); if (fabricHit) score += 5; else tips.push("Add the material (e.g. Cotton) to title/description."); }
    if (o.colour) { if (norm(title + desc).includes(norm(o.colour.split(" ")[0]))) score += 5; else tips.push("Add the colour word buyers will search for."); }
    if (desc.length > 200) score += 15; else if (desc) tips.push("Description is short — add fit, care and who-it-is-for lines (>200 chars).");
    if (bullets.length >= 4) score += 10; else if (bullets.length) tips.push("Add 4–5 highlight bullets (size, material, colour, care).");
    const badFound = BANNED.filter((b) => norm(title + " " + desc).includes(b));
    if (badFound.length) { score -= Math.min(20, badFound.length * 10); tips.push(`Remove risky words: ${badFound.join(", ")}.`); }
    if (!tips.length) tips.push("Solid draft — now match every word to the real product photos.");
    return { score: Math.max(0, Math.min(100, score)), tips };
  }

  /* ---- offline listing draft from facts ---- */
  function offlineListing(f) {
    const cap = (s) => String(s || "").replace(/\b\w/g, (c) => c.toUpperCase());
    const kwList = words(f.kw);
    const core = cap(kwList.slice(0, 6).join(" ")) || "Product";
    const coreNorm = norm(core);
    const has = (w) => !!w && coreNorm.includes(norm(w));
    const materialPart = f.material && !has(f.material) ? cap(f.material) + " " : "";
    let title = `${core} for Women`;
    if (f.cat && f.cat.includes("Kurti")) title = `${materialPart}${core} ${has("kurti") ? "" : "Kurti "}for Women`;
    else if (f.cat && f.cat.includes("Saree")) title = `${materialPart}${core} ${has("saree") ? "" : "Saree "}for Women`;
    else if (f.cat && f.cat.includes("T-Shirt")) title = `${core} ${has("t-shirt") || has("tshirt") ? "" : "T-Shirt "}for ${f.cat.includes("Men") ? "Men" : "Women"}`;
    else if (f.cat && f.cat.includes("Footwear")) title = `${core} ${has("footwear") || has("shoes") || has("sandals") ? "" : "Footwear "}for Women`;
    title = title.replace(/\s+/g, " ");
    if (f.colour && !norm(title).includes(norm(f.colour.split(" ")[0]))) title += ` - ${cap(f.colour)}`;
    title = title.replace(/\s+/g, " ").slice(0, 120);
    const desc = [
      `Presenting this ${f.material ? norm(f.material) + " " : ""}${norm(core)} — a comfortable, everyday pick from our ${f.cat || "collection"} collection${f.colour ? ", in a versatile " + norm(f.colour) + " shade" : ""}.`,
      `Available sizes: ${f.sizes || "Free Size"}. Please check the size chart in the images before ordering and choose carefully.`,
      `Package contents and exact details are as shown in the product photos. Colour may lightly vary due to screen settings. Care as per garment label — if you are between sizes, consider one size up for a relaxed fit.`,
    ].join("\n\n");
    const bullets = [
      `• ${f.cat || "Product"} — sizes ${f.sizes || "Free Size"}`,
      f.material ? `• Material: ${cap(f.material)}` : `• Fabric close-up in product photos`,
      f.colour ? `• Colour: ${cap(f.colour)} (as shown in photos)` : `• Colour as shown in photos`,
      f.weight ? `• Packed weight: ${f.weight} g` : `• Check listing details for weight`,
      `• See size chart in images before ordering`,
    ];
    const tags = Array.from(new Set(kwList.concat(words(f.cat ? f.cat.split("/")[0] : "")))).join(", ");
    return { title, desc, bullets: bullets.join("\n"), kw: tags };
  }

  /* ---- lens-research estimate (formula disclosed in UI) ---- */
  function estimateLens(a) {
    const ratings = a.ratings || 0, mult = a.mult || 20;
    const orders = Math.round(ratings * mult);
    const days = (a.ageMonths || 0) * 30;
    return { orders, perDay: days > 0 ? Math.round((orders / days) * 10) / 10 : null, revenue: orders * (a.price || 0) };
  }

  /* ---- uniform-border trim scan on RGBA pixels ---- */
  function scanTrimBounds(px, w, h, tol) {
    const t = tol == null ? 18 : tol;
    const corner = [px[0], px[1], px[2]];
    const diffAt = (x, y) => {
      const i = (y * w + x) * 4;
      return Math.abs(px[i] - corner[0]) + Math.abs(px[i + 1] - corner[1]) + Math.abs(px[i + 2] - corner[2]);
    };
    const step = Math.max(1, Math.floor(w / 60));
    const rowUniform = (y) => {
      let bad = 0, n = 0;
      for (let x = 0; x < w; x += step) { n++; if (diffAt(x, y) > t * 3) bad++; }
      return bad <= Math.max(1, n * 0.08);
    };
    const colUniform = (x) => {
      let bad = 0, n = 0;
      for (let y = 0; y < h; y += step) { n++; if (diffAt(x, y) > t * 3) bad++; }
      return bad <= Math.max(1, n * 0.08);
    };
    let y0 = 0; while (y0 < h && rowUniform(y0)) y0++;
    let y1 = h; while (y1 > y0 && rowUniform(y1 - 1)) y1--;
    let x0 = 0; while (x0 < w && colUniform(x0)) x0++;
    let x1 = w; while (x1 > x0 && colUniform(x1 - 1)) x1--;
    if (x1 - x0 < w * 0.3 || y1 - y0 < h * 0.3) return { x0: 0, y0: 0, x1: w, y1: h };
    return { x0, y0, x1, y1 };
  }

  function csvEscape(v) {
    const s = String(v == null ? "" : v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  return { words, norm, crc32, buildZip, SLABS, slabIndexFor, slabMid, chargeableWeight,
           computeProfit, breakEvenPrice, targetMarginPrice, scoreListing, offlineListing,
           estimateLens, scanTrimBounds, csvEscape };
})();
if (typeof globalThis !== "undefined") globalThis.MessoPure = MessoPure;
/*PURE-END*/

/* ============================ DOM APP ============================ */
const $ = (id) => document.getElementById(id);
const num = (id) => { const v = parseFloat($(id).value); return isNaN(v) ? 0 : v; };
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

let toastTimer = null;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function saveJson(obj, name) {
  saveBlob(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }), name);
}

/* ---- tabs ---- */
const PAGE_META = {
  create: ["Create Listing", "Photo + facts → SEO listing draft for Meesho. Review before publishing."],
  studio: ["Photo Studio", "Real photo, fast framing variants — ready to test in Meesho's panel."],
  profit: ["Shipping & Profit", "Slab from packed size + profit after fees, ads and returns. Live."],
  bulk: ["Bulk & Templates", "Build once, autofill every catalog from the extension panel."],
  lens: ["Lens Research", "Competitor snapshot → labelled estimates with formulas."],
};
function activateTab(id) {
  if (!PAGE_META[id]) id = "create";
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === id));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === id));
  $("page-title").textContent = PAGE_META[id][0];
  $("page-sub").textContent = PAGE_META[id][1];
  if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => activateTab(b.dataset.tab)));
$("goto-studio").addEventListener("click", () => activateTab("studio"));
$("goto-bulk").addEventListener("click", () => activateTab("bulk"));

/* ---- shared photo state ---- */
const photoState = { originalImg: null, originalUrl: null, srcEl: null, srcW: 0, srcH: 0, variants: [] };

function renderPhotoThumbs() {
  ["photos-create", "photos-studio"].forEach((boxId) => {
    const box = $(boxId);
    box.innerHTML = "";
    if (!photoState.srcEl) return;
    const img = document.createElement("img");
    // canvas source -> dataURL thumb; image source -> its dataURL
    img.src = photoState.srcEl.tagName === "CANVAS"
      ? photoState.srcEl.toDataURL("image/jpeg", 0.85)
      : photoState.originalUrl;
    img.alt = "Product photo";
    box.appendChild(img);
  });
}

function loadPhotoFile(file) {
  if (!file || !file.type.startsWith("image/")) { toast("Please choose an image file."); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    photoState.originalImg = img;
    photoState.originalUrl = url;
    photoState.srcEl = img;
    photoState.srcW = img.naturalWidth; photoState.srcH = img.naturalHeight;
    photoState.variants = [];
    $("zip-btn").disabled = true;
    $("variants-grid").innerHTML = "";
    $("studio-status").textContent = `Photo loaded (${photoState.srcW}×${photoState.srcH}). Click "Generate all variants" — or trim borders first.`;
    renderPhotoThumbs();
    toast("Photo loaded — shared across Create & Studio.");
  };
  img.onerror = () => toast("Could not read that image.");
  img.src = url;
}

function wireDrop(dropId, inputId) {
  const drop = $(dropId), input = $(inputId);
  drop.addEventListener("click", () => input.click());
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("drag"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
  drop.addEventListener("drop", (e) => {
    e.preventDefault(); drop.classList.remove("drag");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) loadPhotoFile(e.dataTransfer.files[0]);
  });
  input.addEventListener("change", () => { if (input.files[0]) loadPhotoFile(input.files[0]); });
}
wireDrop("drop-create", "photo-create");
wireDrop("drop-studio", "photo-studio");

/* scaled working copy of the current source (max 1200px = fast canvas ops) */
function workingCanvas() {
  const el = photoState.srcEl;
  if (!el) return null;
  const W = el.naturalWidth || el.width, H = el.naturalHeight || el.height;
  const scale = Math.min(1, 1200 / Math.max(W, H));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W * scale));
  c.height = Math.max(1, Math.round(H * scale));
  c.getContext("2d").drawImage(el, 0, 0, c.width, c.height);
  return c;
}

$("trim-btn").addEventListener("click", () => {
  if (!photoState.srcEl) { toast("Upload a photo first."); return; }
  const base = workingCanvas();
  const pw = Math.min(240, base.width), ph = Math.round((base.height * pw) / base.width);
  const proxy = document.createElement("canvas"); proxy.width = pw; proxy.height = ph;
  proxy.getContext("2d").drawImage(base, 0, 0, pw, ph);
  const data = proxy.getContext("2d").getImageData(0, 0, pw, ph).data;
  const b = MessoPure.scanTrimBounds(data, pw, ph, 18);
  const fx0 = b.x0 / pw, fy0 = b.y0 / ph, fx1 = b.x1 / pw, fy1 = b.y1 / ph;
  if (fx0 < 0.01 && fy0 < 0.01 && fx1 > 0.99 && fy1 > 0.99) { toast("No uniform borders found — photo is already tight."); return; }
  const cropped = document.createElement("canvas");
  cropped.width = Math.round(base.width * (fx1 - fx0));
  cropped.height = Math.round(base.height * (fy1 - fy0));
  cropped.getContext("2d").drawImage(base, base.width * fx0, base.height * fy0, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
  photoState.srcEl = cropped;
  photoState.variants = []; $("zip-btn").disabled = true; $("variants-grid").innerHTML = "";
  renderPhotoThumbs();
  $("studio-status").textContent = "Borders trimmed. Generate variants from the trimmed photo.";
  toast("Borders trimmed ✂");
});

$("studio-reset").addEventListener("click", () => {
  if (!photoState.originalImg) { toast("No photo uploaded yet."); return; }
  photoState.srcEl = photoState.originalImg;
  photoState.variants = []; $("zip-btn").disabled = true; $("variants-grid").innerHTML = "";
  renderPhotoThumbs();
  $("studio-status").textContent = "Reset to the original uploaded photo.";
});

/* ---- photo studio variants ---- */
const PALETTES = {
  white: ["#ffffff", "#e8eef3"], peach: ["#ffe9d6", "#ffd3ae"], sage: ["#e3ecdd", "#b7cfae"],
  denim: ["#dbeafe", "#8fb4e6"], sand: ["#f7ecd4", "#e2c99b"],
};
function contain(ctx, img, x, y, w, h) {
  const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
  const s = Math.min(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
function canvasBlob(c) { return new Promise((r) => c.toBlob(r, "image/jpeg", 0.9)); }

async function generateVariants() {
  if (!photoState.srcEl) { toast("Upload a photo first."); return; }
  const base = workingCanvas();
  const W = base.width, H = base.height;
  const pal = PALETTES[$("palette").value] || PALETTES.white;
  const specs = [
    { id: "original", label: "Original", note: "Your photo as-is (baseline)", make: () => { const c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").drawImage(base, 0, 0); return c; } },
    { id: "tight-crop", label: "Tight crop", note: "Product fills frame — test first", make: () => { const c = document.createElement("canvas"); c.width = Math.round(W * 0.84); c.height = Math.round(H * 0.84); c.getContext("2d").drawImage(base, -W * 0.08, -H * 0.08, W, H); return c; } },
    { id: "white-pad-32", label: "White pad 32", note: "Clean breathing room", make: () => padCanvas(base, 32, "#ffffff") },
    { id: "white-pad-64", label: "White pad 64", note: "Test in panel", make: () => padCanvas(base, 64, "#ffffff") },
    { id: "square-1x1", label: "Square 1:1", note: "Marketplace-friendly ratio", make: () => { const s = Math.max(W, H); const c = document.createElement("canvas"); c.width = s; c.height = s; const x = c.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, s, s); contain(x, base, 0, 0, s, s); return c; } },
    { id: "ratio-4x5", label: "Portrait 4:5", note: "Gallery slot ratio", make: () => { const tw = Math.round(Math.max(W, H * 0.8)), th = Math.round(tw / 0.8); const c = document.createElement("canvas"); c.width = tw; c.height = th; const x = c.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, tw, th); contain(x, base, 0, 0, tw, th); return c; } },
    { id: "grey-pad-32", label: "Grey pad 32", note: "Soft separation from white feeds", make: () => padCanvas(base, 32, "#eef1f4") },
    { id: "lifestyle", label: "Lifestyle backdrop", note: "Gallery/store use (not image 1)", make: () => {
        const s = 1000, c = document.createElement("canvas"); c.width = s; c.height = s;
        const x = c.getContext("2d");
        const g = x.createLinearGradient(0, 0, 0, s); g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
        x.fillStyle = g; x.fillRect(0, 0, s, s);
        x.save(); x.translate(s / 2, s * 0.82); x.scale(1, 0.22);
        const rg = x.createRadialGradient(0, 0, 10, 0, 0, s * 0.34);
        rg.addColorStop(0, "rgba(0,0,0,0.28)"); rg.addColorStop(1, "rgba(0,0,0,0)");
        x.fillStyle = rg; x.beginPath(); x.arc(0, 0, s * 0.34, 0, Math.PI * 2); x.fill(); x.restore();
        contain(x, base, s * 0.1, s * 0.08, s * 0.8, s * 0.74);
        return c;
      } },
  ];
  $("studio-status").textContent = "Generating variants on your device…";
  photoState.variants = [];
  for (const spec of specs) {
    const canvas = spec.make();
    const blob = await canvasBlob(canvas);
    if (blob) photoState.variants.push({ ...spec, blob, url: URL.createObjectURL(blob), w: canvas.width, h: canvas.height });
  }
  renderVariants();
  $("zip-btn").disabled = !photoState.variants.length;
  $("studio-status").textContent = `${photoState.variants.length} variants ready. Download one, test it in Meesho's panel (extension → Least-Price Image Tester), keep the winner.`;
}
function padCanvas(base, pad, bg) {
  const c = document.createElement("canvas");
  c.width = base.width + pad * 2; c.height = base.height + pad * 2;
  const x = c.getContext("2d"); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(base, pad, pad);
  return c;
}
function renderVariants() {
  const grid = $("variants-grid");
  grid.innerHTML = "";
  photoState.variants.forEach((v) => {
    const card = document.createElement("div"); card.className = "variant";
    const img = document.createElement("img"); img.src = v.url; img.alt = v.label;
    const meta = document.createElement("div"); meta.className = "vmeta";
    const b = document.createElement("b"); b.textContent = v.label;
    const small = document.createElement("small");
    small.textContent = `${v.note} · ${v.w}×${v.h} · ${Math.round(v.blob.size / 1024)} KB`;
    const dl = document.createElement("button"); dl.className = "btn"; dl.textContent = "⬇ Download";
    dl.addEventListener("click", () => saveBlob(v.blob, `messo-${v.id}.jpg`));
    meta.append(b, small, dl);
    card.append(img, meta);
    grid.appendChild(card);
  });
}
$("gen-variants-btn").addEventListener("click", generateVariants);
$("palette").addEventListener("change", () => { if (photoState.srcEl) generateVariants(); });

$("zip-btn").addEventListener("click", async () => {
  if (!photoState.variants.length) return;
  $("zip-btn").textContent = "Zipping…";
  const files = [];
  for (const v of photoState.variants) {
    files.push({ name: `messo-${v.id}.jpg`, data: new Uint8Array(await v.blob.arrayBuffer()) });
  }
  const zip = MessoPure.buildZip(files);
  saveBlob(new Blob([zip], { type: "application/zip" }), "messo-photo-variants.zip");
  $("zip-btn").textContent = "⬇ Download all (ZIP)";
  toast("ZIP downloaded — test variants in Meesho's panel.");
});

/* ---- listing generation + SEO ---- */
function currentFacts() {
  return { kw: $("kw").value.trim(), cat: $("cat").value, material: $("material").value.trim(),
           colour: $("colour").value.trim(), sizes: $("sizes").value.trim(),
           weight: $("weight").value.trim() };
}
function showOutput(o) {
  $("empty-state").classList.add("hidden");
  $("output").classList.remove("hidden");
  $("o-title").value = o.title || "";
  $("o-desc").value = o.desc || "";
  $("o-bullets").value = o.bullets || "";
  $("o-kw").value = o.kw || "";
  updateSeo();
}
function updateSeo() {
  const f = currentFacts();
  const r = MessoPure.scoreListing({ title: $("o-title").value, desc: $("o-desc").value,
    bullets: $("o-bullets").value, kw: $("o-kw").value, category: f.cat, material: f.material, colour: f.colour });
  $("seo-num").textContent = r.score;
  $("seo-fill").style.width = r.score + "%";
  const ul = $("seo-tips"); ul.innerHTML = "";
  r.tips.forEach((t) => { const li = document.createElement("li"); li.textContent = t; ul.appendChild(li); });
  $("c-title").textContent = `${$("o-title").value.length} chars`;
}
["o-title", "o-desc", "o-bullets", "o-kw"].forEach((id) => $(id).addEventListener("input", debounce(updateSeo, 120)));

$("gen-btn").addEventListener("click", () => {
  showOutput(MessoPure.offlineListing(currentFacts()));
  toast("Draft generated — check the SEO tips, then fix in your words.");
});

document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const el = $(btn.dataset.copy);
    try { await navigator.clipboard.writeText(el.value); }
    catch (e) { el.select(); document.execCommand("copy"); }
    toast("Copied ✓");
  });
});

$("export-btn").addEventListener("click", () => {
  const f = currentFacts();
  const fields = [];
  const add = (label, value, kind) => { if (value) fields.push({ key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_"), label, kind: kind || "text", value: String(value), id: "", name: "", placeholder: "", ariaLabel: "", tag: "input" }); };
  add("Product Name", $("o-title").value);
  add("Material", f.material);
  add("Price", $("price").value, "number");
  add("Net Weight", f.weight, "number");
  const tpl = { id: "web_" + Date.now(), name: (f.kw || "Listing template").slice(0, 40),
    createdAt: new Date().toISOString(), sourceUrl: location.href, fields,
    _meta: { description: $("o-desc").value, bullets: $("o-bullets").value, keywords: $("o-kw").value, category: f.cat, sizes: f.sizes, mrp: $("mrp").value } };
  saveJson(tpl, "messo-template.json");
  toast("Template JSON downloaded — import it in the Meesho panel sidebar.");
});

/* Gemini BYOK */
const geminiKeyInput = $("gemini-key");
geminiKeyInput.value = localStorage.getItem("messo_gemini_key") || "";
geminiKeyInput.addEventListener("change", () => localStorage.setItem("messo_gemini_key", geminiKeyInput.value.trim()));
$("ai-btn").addEventListener("click", async () => {
  const status = $("ai-status");
  const key = geminiKeyInput.value.trim();
  if (!key) { status.textContent = "Paste your Gemini API key first (or use the offline draft)."; return; }
  const f = currentFacts();
  const parts = [{ text:
    `You write Meesho (India) seller listings. The photo is attached. Product facts (trust these over the photo if they conflict): keywords="${f.kw}", category="${f.cat}", material="${f.material}", colour="${f.colour}", sizes="${f.sizes}". ` +
    `Return ONLY JSON with keys title, description, bullets, keywords. Title under 110 chars, searchable, no ALL-CAPS spam, no emojis. Description: 3 short honest paragraphs, no invented fabric/size/claims. Bullets: 5 lines starting with "• ". Keywords: comma-separated lowercase search terms.` }];
  if (photoState.srcEl) {
    const url = photoState.srcEl.tagName === "CANVAS" ? photoState.srcEl.toDataURL("image/jpeg", 0.85) : photoState.originalUrl;
    const m = String(url || "").match(/^data:([^;]+);base64,(.*)$/s);
    if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
  }
  status.textContent = "Calling Gemini from your browser…";
  try {
    const resp = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(key),
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts }] }) });
    const data = await resp.json();
    if (!resp.ok) throw new Error((data.error && data.error.message) || ("HTTP " + resp.status));
    const text = (((data.candidates || [])[0] || {}).content.parts || []).map((p) => p.text || "").join("");
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    showOutput({ title: parsed.title || "", desc: parsed.description || "",
      bullets: Array.isArray(parsed.bullets) ? parsed.bullets.join("\n") : (parsed.bullets || ""), kw: parsed.keywords || "" });
    status.textContent = "Done — review every word before publishing.";
  } catch (e) { status.textContent = "AI failed: " + e.message + " (offline draft still works)"; }
});

/* ---- shipping & profit ---- */
function profitArgs() {
  const cw = MessoPure.chargeableWeight(num("pf-weight"), num("pf-len"), num("pf-wid"), num("pf-hei"));
  const slab = MessoPure.SLABS[MessoPure.slabIndexFor(cw.chargeableG)];
  const zone = $("pf-zone").value;
  return {
    cw, slab, zone, ship: cw.chargeableG > 0 ? MessoPure.slabMid(slab, zone) : 0,
    price: num("pf-price"), cost: num("pf-cost"), pack: num("pf-pack"),
    feePct: num("pf-feepct"), adPct: num("pf-adpct"), returnPct: num("pf-returnpct"),
  };
}
function renderProfit() {
  const a = profitArgs();
  const r = MessoPure.computeProfit(a);
  $("pf-dead").textContent = a.cw.dead ? `${a.cw.dead} g` : "—";
  $("pf-vol").textContent = a.cw.volumetricG ? `${a.cw.volumetricG} g` : "— (enter L×B×H)";
  $("pf-charge").textContent = a.cw.chargeableG ? `${a.cw.chargeableG} g` : "—";
  $("pf-slab").textContent = a.cw.chargeableG ? a.slab.label : "—";
  $("pf-ship").textContent = a.ship ? `${inr(a.ship)} (${a.zone})` : "—";
  const hasPrice = a.price > 0;
  $("pf-delivered").textContent = hasPrice ? inr(r.delivered) : "—";
  $("pf-expected").textContent = hasPrice ? inr(r.expected) : "—";
  $("pf-expected").style.color = hasPrice && r.expected < 0 ? "var(--red)" : "";
  $("pf-margin").textContent = hasPrice ? r.marginPct.toFixed(1) + "%" : "—";
  const perDay = num("pf-ordersday");
  $("pf-monthly").textContent = hasPrice && perDay > 0 ? `${inr(r.expected * perDay * 30)}/month (${perDay}/day)` : "—";
  const be = MessoPure.breakEvenPrice(a);
  $("pf-breakeven").textContent = be ? inr(be) : "—";
  const tp = MessoPure.targetMarginPrice(a, num("pf-targetmargin"));
  $("pf-targetprice").textContent = tp ? `${inr(tp)} (for ${num("pf-targetmargin")}% expected margin)` : "—";
  const idx = MessoPure.slabIndexFor(a.cw.chargeableG);
  $("slab-rows").innerHTML = MessoPure.SLABS.map((s, i) =>
    `<tr class="${a.cw.chargeableG && i === idx ? "hot" : ""}"><td>${s.label}</td><td>₹${s.local[0]}–${s.local[1]}</td><td>₹${s.regional[0]}–${s.regional[1]}</td><td>₹${s.national[0]}–${s.national[1]}</td></tr>`).join("");
}
["pf-price", "pf-cost", "pf-pack", "pf-feepct", "pf-adpct", "pf-returnpct", "pf-zone",
 "pf-weight", "pf-len", "pf-wid", "pf-hei", "pf-ordersday", "pf-targetmargin"]
  .forEach((id) => $(id).addEventListener("input", debounce(renderProfit, 90)));
$("pf-zone").addEventListener("change", renderProfit);

$("pf-use-listing").addEventListener("click", () => {
  if ($("price").value) $("pf-price").value = $("price").value;
  if ($("weight").value) $("pf-weight").value = $("weight").value;
  if ($("len").value) $("pf-len").value = $("len").value;
  if ($("wid").value) $("pf-wid").value = $("wid").value;
  if ($("hei").value) $("pf-hei").value = $("hei").value;
  renderProfit();
  toast("Copied price / weight / parcel size from Create Listing.");
});

/* ---- bulk & templates ---- */
const TPL_KEY = "messo_dash_templates_v1";
const bulkState = {
  order: ["S", "M", "L", "XL", "XXL"],
  checked: new Set(["S", "M", "L", "XL", "XXL"]),
  rows: {},
};
function loadTemplates() {
  try { return JSON.parse(localStorage.getItem(TPL_KEY) || "[]"); } catch (e) { return []; }
}
function persistTemplates(list) { localStorage.setItem(TPL_KEY, JSON.stringify(list)); }
function defaultSku(size) {
  const base = ($("b-name").value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 18)) || "ITEM";
  return `${base}-${size}`;
}
function ensureRow(size) {
  if (!bulkState.rows[size]) bulkState.rows[size] = { price: "", mrp: "", stock: "", sku: defaultSku(size) };
}
function renderSizeChips() {
  const box = $("b-sizes");
  box.innerHTML = "";
  bulkState.order.forEach((size) => {
    const lab = document.createElement("label"); lab.className = "size-chip";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = bulkState.checked.has(size);
    cb.addEventListener("change", () => {
      if (cb.checked) { bulkState.checked.add(size); ensureRow(size); } else bulkState.checked.delete(size);
      renderRows();
    });
    lab.append(cb, document.createTextNode(size));
    box.appendChild(lab);
  });
}
function renderRows() {
  const tbody = $("b-rows");
  tbody.innerHTML = "";
  bulkState.order.filter((s) => bulkState.checked.has(s)).forEach((size) => {
    ensureRow(size);
    const row = bulkState.rows[size];
    const tr = document.createElement("tr");
    const tdSize = document.createElement("td"); tdSize.innerHTML = `<b></b>`; tdSize.querySelector("b").textContent = size;
    tr.appendChild(tdSize);
    ["price", "mrp", "stock", "sku"].forEach((field) => {
      const td = document.createElement("td");
      const inp = document.createElement("input");
      inp.value = row[field]; inp.dataset.size = size; inp.dataset.field = field;
      if (field === "price" || field === "mrp" || field === "stock") inp.type = "number";
      td.appendChild(inp); tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
}
$("b-rows").addEventListener("input", (e) => {
  const t = e.target;
  if (t.dataset && t.dataset.size) bulkState.rows[t.dataset.size][t.dataset.field] = t.value;
});
$("b-name").addEventListener("input", debounce(() => {
  Object.keys(bulkState.rows).forEach((s) => { if (!bulkState.rows[s].price) bulkState.rows[s].sku = defaultSku(s); });
  renderRows();
}, 300));
$("b-add-size").addEventListener("click", () => {
  const v = $("b-custom-size").value.trim().toUpperCase();
  if (!v) { toast("Type a size first (e.g. 28 or 6-12M)."); return; }
  if (!bulkState.order.includes(v)) bulkState.order.push(v);
  bulkState.checked.add(v); ensureRow(v);
  $("b-custom-size").value = "";
  renderSizeChips(); renderRows();
});

function buildBulkTemplate() {
  const fields = [];
  const add = (label, value, kind) => { if (value !== "" && value != null) fields.push({ key: label.toLowerCase().replace(/[^a-z0-9]+/g, "_"), label, kind: kind || "text", value: String(value), id: "", name: "", placeholder: "", ariaLabel: "", tag: "input" }); };
  add("Brand", $("b-brand").value.trim());
  add("GST Rate", $("b-gst").value.trim(), "number");
  add("HSN Code", $("b-hsn").value.trim());
  add("Material", $("b-material").value.trim());
  add("Care Instructions", $("b-care").value.trim());
  add("Country of Origin", $("b-origin").value.trim());
  add("Net Weight", $("b-weight").value.trim(), "number");
  const sizeRows = [];
  bulkState.order.filter((s) => bulkState.checked.has(s)).forEach((size) => {
    const r = bulkState.rows[size] || {};
    sizeRows.push({ size, price: r.price || "", mrp: r.mrp || "", stock: r.stock || "", sku: r.sku || "" });
    add(`Price (${size})`, r.price, "number");
    add(`MRP (${size})`, r.mrp, "number");
    add(`Inventory (${size})`, r.stock, "number");
    add(`SKU (${size})`, r.sku);
  });
  return {
    id: "bulk_" + Date.now(),
    name: $("b-name").value.trim() || "Bulk template",
    createdAt: new Date().toISOString(),
    sourceUrl: location.href,
    fields,
    _meta: { category: $("b-cat").value, sizes: sizeRows },
  };
}
function renderTemplates() {
  const list = loadTemplates();
  const ul = $("tpl-list");
  ul.innerHTML = "";
  $("tpl-empty").style.display = list.length ? "none" : "";
  list.forEach((t) => {
    const li = document.createElement("li");
    const mid = document.createElement("div"); mid.style.flex = "1"; mid.style.minWidth = "0";
    const b = document.createElement("b"); b.textContent = t.name || t.id;
    const small = document.createElement("small");
    small.textContent = `${(t.fields || []).length} fields · ${t._meta && t._meta.category ? t._meta.category + " · " : ""}${new Date(t.createdAt || Date.now()).toLocaleDateString("en-IN")}`;
    mid.append(b, small);
    const dl = document.createElement("button"); dl.className = "btn tiny-btn"; dl.textContent = "⬇ JSON";
    dl.dataset.action = "download"; dl.dataset.id = t.id;
    const del = document.createElement("button"); del.className = "btn tiny-btn"; del.textContent = "Delete";
    del.dataset.action = "delete"; del.dataset.id = t.id;
    li.append(mid, dl, del);
    ul.appendChild(li);
  });
}
$("tpl-list").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  const list = loadTemplates();
  const tpl = list.find((t) => t.id === btn.dataset.id);
  if (btn.dataset.action === "download" && tpl) { saveJson(tpl, "messo-template.json"); toast("Template downloaded — import in the panel sidebar."); }
  if (btn.dataset.action === "delete") { persistTemplates(list.filter((t) => t.id !== btn.dataset.id)); renderTemplates(); toast("Template deleted."); }
});
$("b-save").addEventListener("click", () => {
  if (!$("b-name").value.trim()) { toast("Give the template a name first."); return; }
  if (!bulkState.checked.size) { toast("Tick at least one size."); return; }
  const list = loadTemplates();
  list.unshift(buildBulkTemplate());
  persistTemplates(list);
  renderTemplates();
  toast("Template saved on this device ✓");
});
$("b-export-json").addEventListener("click", () => { saveJson(buildBulkTemplate(), "messo-template.json"); toast("JSON downloaded — import in the panel sidebar → Fill."); });
$("b-export-csv").addEventListener("click", () => {
  const rows = [["Size", "Price", "MRP", "Stock", "SKU"]];
  bulkState.order.filter((s) => bulkState.checked.has(s)).forEach((s) => {
    const r = bulkState.rows[s] || {};
    rows.push([s, r.price || "", r.mrp || "", r.stock || "", r.sku || ""]);
  });
  const csv = rows.map((r) => r.map(MessoPure.csvEscape).join(",")).join("\n");
  saveBlob(new Blob([csv], { type: "text/csv" }), "messo-sizes.csv");
  toast("CSV prep sheet downloaded.");
});
$("b-import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const incoming = [];
    if (data.fields) incoming.push(data);
    else Object.values(data).forEach((v) => { if (v && v.fields) incoming.push(v); });
    if (!incoming.length) throw new Error("No template fields found in this file.");
    const list = loadTemplates();
    incoming.forEach((t) => { t.id = t.id || ("imp_" + Date.now()); list.unshift(t); });
    persistTemplates(list);
    renderTemplates();
    toast(`Imported ${incoming.length} template(s) ✓`);
  } catch (err) { toast("Import failed: " + err.message); }
  e.target.value = "";
});

/* ---- lens research ---- */
$("lens-btn").addEventListener("click", () => {
  const ratings = num("l-ratings"), price = num("l-price");
  if (!ratings) { toast("Enter the rating count shown on the product page."); return; }
  const mult = num("l-mult") || 20;
  const est = MessoPure.estimateLens({ ratings, mult, ageMonths: num("l-age"), price });
  $("lens-empty").classList.add("hidden");
  $("lens-out").classList.remove("hidden");
  $("ln-orders").textContent = est.orders.toLocaleString("en-IN");
  $("ln-perday").textContent = est.perDay == null ? "— (add listed months)" : est.perDay + "/day";
  $("ln-revenue").textContent = price ? inr(est.revenue) : "—";
  $("ln-formula").textContent = `Estimate = ${ratings.toLocaleString("en-IN")} ratings × ${mult} (your assumption). Directional only — not official Meesho data.`;
  const mine = num("pf-price");
  const verdict = $("ln-verdict");
  if (price && mine) {
    const diff = mine - price;
    verdict.textContent = diff === 0 ? `Same price ₹${price}` : diff > 0
      ? `You are ₹${Math.round(diff)} higher (₹${mine} vs ₹${price})`
      : `You are ₹${Math.round(-diff)} lower (₹${mine} vs ₹${price})`;
  } else verdict.textContent = "Add your price in Shipping & Profit to compare.";
});
$("ln-useprice").addEventListener("click", () => {
  const p = num("l-price");
  if (!p) { toast("Enter their price first."); return; }
  $("pf-price").value = p;
  renderProfit();
  activateTab("profit");
  toast(`Meesho price set to ₹${p} — check profit at their price.`);
});

/* ---- init ---- */
renderSizeChips();
renderRows();
renderTemplates();
renderProfit();
activateTab((location.hash || "#create").slice(1));
