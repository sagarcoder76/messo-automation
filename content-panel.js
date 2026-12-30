/*
 * Messo Automation: floating panel on supplier.meesho.com.
 * - Autofill: capture a filled catalog form as a template, autofill the next one.
 * - Shipping check: generate photo variations, upload each one through the real
 *   photo input, read the shipping figure the panel shows, stamp and rank them.
 * It NEVER clicks Submit and NEVER edits weight, dimensions, category or price.
 */
(function () {
  "use strict";
  if (window.__maPanelLoaded) return;
  window.__maPanelLoaded = true;
  const MA = window.MA;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- storage ----------
  const store = {
    get: (key, def) => new Promise((res) => chrome.storage.local.get({ [key]: def }, (v) => res(v[key]))),
    set: (key, val) => new Promise((res) => chrome.storage.local.set({ [key]: val }, res))
  };

  // ---------- shadow-DOM UI (isolated from Meesho's CSS) ----------
  const host = document.createElement("div");
  host.id = "ma-host";
  host.style.cssText = "all:initial;position:fixed;top:90px;right:0;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
  <style>
    *{box-sizing:border-box;font-family:system-ui,Segoe UI,Roboto,sans-serif;font-size:13px}
    .toggle{background:#15803d;color:#fff;border:0;border-radius:8px 0 0 8px;padding:10px 12px;cursor:pointer;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.2)}
    .panel{width:400px;max-height:82vh;overflow:auto;background:#fff;color:#111;border:1px solid #d1d5db;border-radius:10px 0 0 10px;box-shadow:0 6px 24px rgba(0,0,0,.2);padding:12px;display:none}
    .panel.open{display:block}
    h3{margin:4px 0 8px;font-size:14px}
    .tabs{display:flex;gap:4px;margin-bottom:10px}
    .tabs button{flex:1;padding:6px;border:1px solid #d1d5db;background:#f9fafb;border-radius:6px;cursor:pointer}
    .tabs button.on{background:#15803d;color:#fff;border-color:#15803d}
    .tab{display:none}.tab.on{display:block}
    button.act{background:#15803d;color:#fff;border:0;border-radius:6px;padding:7px 10px;cursor:pointer;margin:3px 3px 3px 0}
    button.alt{background:#374151}
    button.stop{background:#dc2626}
    button:disabled{opacity:.5;cursor:not-allowed}
    input[type=text],input[type=number],input[type=file],select{width:100%;padding:6px;border:1px solid #d1d5db;border-radius:6px;margin:3px 0 8px}
    label.small{font-size:12px;color:#374151}
    .row{display:flex;gap:6px}.row>div{flex:1}
    .warn{background:#fef3c7;border:1px solid #f59e0b;border-radius:6px;padding:6px;margin:6px 0;font-size:12px}
    .log{background:#0f172a;color:#e2e8f0;border-radius:6px;padding:6px;height:140px;overflow:auto;font-family:monospace;font-size:11px;white-space:pre-wrap;margin-top:6px}
    .muted{color:#6b7280;font-size:12px}
    .progress{height:6px;background:#e5e7eb;border-radius:3px;overflow:hidden;margin:8px 0 4px}
    .bar{height:100%;width:0;background:#15803d;transition:width .3s}
    .summary{font-size:12px;background:#f3f4f6;border-radius:6px;padding:6px;margin:6px 0}
    .summary.win{background:#dcfce7}
    .card{display:flex;gap:8px;border:1px solid #e5e7eb;border-radius:8px;padding:6px;margin-bottom:6px;align-items:center}
    .card.best{border-color:#15803d;background:#f0fdf4}
    .thumbwrap{position:relative;flex:0 0 72px}
    .thumb{width:72px;height:72px;object-fit:cover;border-radius:6px;display:block;background:#f3f4f6}
    .stamp{position:absolute;left:3px;bottom:3px;background:#111827;color:#fff;font-weight:700;font-size:11px;border-radius:4px;padding:1px 4px}
    .card.best .stamp{background:#15803d}
    .body{flex:1;min-width:0}
    .title{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sub{font-size:11px;color:#6b7280;margin:2px 0 4px}
    .btns{display:flex;gap:4px;flex-wrap:wrap}
    .btns a,.btns button{font-size:11px;padding:3px 6px;border-radius:5px;border:1px solid #d1d5db;background:#fff;color:#111;text-decoration:none;cursor:pointer}
    .btns button.apply{background:#15803d;color:#fff;border-color:#15803d}
  </style>
  <button class="toggle" id="toggle">Messo ◂</button>
  <div class="panel" id="panel">
    <div class="tabs">
      <button data-tab="capture" class="on">Autofill</button>
      <button data-tab="least">Shipping check</button>
      <button data-tab="log">Log</button>
    </div>

    <div class="tab on" id="tab-capture">
      <h3>Catalog template</h3>
      <div class="muted">1) Ek catalog haath se bharein, phir Capture karein. 2) Agle catalog par template chunkar Autofill karein. Submit se pehle sab check karein.</div>
      <label class="small">Template name (e.g. "Kurti - cotton")</label>
      <input type="text" id="tplName" placeholder="Kurti - cotton">
      <button class="act" id="btnCapture">Capture this form</button>
      <label class="small">Saved templates</label>
      <select id="tplSelect"></select>
      <button class="act" id="btnAutofill">Autofill form</button>
      <button class="act alt" id="btnDeleteTpl">Delete</button>
      <div class="muted" id="capMsg"></div>
    </div>

    <div class="tab" id="tab-least">
      <h3>Shipping check (photo variations)</h3>
      <div class="warn">Har variation ko Meesho ke panel mein ek-ek karke check kiya jata hai. Shipping sach mein badle tabhi use maanein. Agar sab same aaye, to shipping ka lever packed weight, dimensions aur category hai.</div>
      <label class="small">Front photo (original)</label>
      <input type="file" id="lpFile" accept="image/*">
      <div class="row">
        <div><label class="small">Variations</label>
          <select id="lpCount"><option value="6">6</option><option value="10" selected>10</option><option value="20">20</option></select>
        </div>
        <div><label class="small">Wait per check (ms)</label>
          <input type="number" id="lpWait" value="5000" min="2500" step="500">
        </div>
      </div>
      <label class="small">Photo input selector (khali = auto)</label>
      <input type="text" id="lpFileSel" placeholder="input[type=file]">
      <label class="small">Shipping element selector (khali = auto "Shipping ₹NN")</label>
      <input type="text" id="lpShipSel" placeholder=".shipping-value">
      <div class="row">
        <div><button class="act" id="btnRun">Generate &amp; Check</button></div>
        <div><button class="act stop" id="btnStop" style="display:none">Stop</button></div>
      </div>
      <div class="progress"><div class="bar" id="lpBar"></div></div>
      <div class="muted" id="lpMsg"></div>
      <div class="summary" id="lpSummary" style="display:none"></div>
      <div id="lpCards"></div>
      <div class="muted">Top 6 sabse sasti dikhaye jate hain. Original photo test ke baad wapas laga di jati hai. Submit button hum nahi dabate.</div>
    </div>

    <div class="tab" id="tab-log"><div class="log" id="logBox"></div></div>
  </div>`;
  document.documentElement.appendChild(host);

  const $ = (id) => root.getElementById(id);
  const log = (msg) => {
    const t = new Date().toLocaleTimeString();
    $("logBox").textContent += `[${t}] ${msg}\n`;
    $("logBox").scrollTop = $("logBox").scrollHeight;
  };

  // toggle + tabs
  $("toggle").addEventListener("click", () => {
    const open = $("panel").classList.toggle("open");
    $("toggle").textContent = open ? "Messo ▸" : "Messo ◂";
  });
  root.querySelectorAll(".tabs button").forEach((b) =>
    b.addEventListener("click", () => {
      root.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
      root.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.id === "tab-" + b.dataset.tab));
    })
  );

  // =========================================================
  // 1. CAPTURE / AUTOFILL
  // =========================================================
  const SKIP_TYPES = ["file", "password", "hidden", "submit", "button", "checkbox", "radio", "search"];
  const norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);

  function labelOf(el) {
    const fromLabel = el.labels && el.labels[0] && el.labels[0].innerText;
    return fromLabel || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || el.id || "";
  }

  function visibleFields() {
    return [...document.querySelectorAll("input, select, textarea")].filter(
      (el) =>
        !el.closest("#ma-host") &&
        !SKIP_TYPES.includes((el.type || "").toLowerCase()) &&
        el.offsetParent !== null &&
        !el.disabled &&
        !el.readOnly
    );
  }

  function setValue(el, value) {
    if (el.tagName === "SELECT") {
      const want = norm(value);
      const opt = [...el.options].find((o) => norm(o.text) === want);
      if (!opt) return false;
      el.value = opt.value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    // React-safe: use the native setter so React sees the change.
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    ["input", "change", "blur"].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
    return true;
  }

  async function refreshTemplates(selectName) {
    const all = await store.get("maTemplates", {});
    const sel = $("tplSelect");
    sel.textContent = "";
    Object.keys(all).forEach((name) => {
      const o = document.createElement("option");
      o.value = name;
      o.textContent = `${name} (${Object.keys(all[name].fields).length} fields)`;
      sel.appendChild(o);
    });
    if (selectName) sel.value = selectName;
  }

  $("btnCapture").addEventListener("click", async () => {
    const name = $("tplName").value.trim();
    if (!name) return ($("capMsg").textContent = "Pehle template ka naam dein.");
    const fields = {};
    let count = 0;
    visibleFields().forEach((el) => {
      const key = norm(labelOf(el));
      const val = el.tagName === "SELECT" ? (el.options[el.selectedIndex] || {}).text : el.value;
      if (key && val && val.trim() !== "" && !(el.tagName === "SELECT" && el.selectedIndex <= 0)) {
        fields[key] = val;
        count++;
      }
    });
    const all = await store.get("maTemplates", {});
    all[name] = { savedAt: Date.now(), fields };
    await store.set("maTemplates", all);
    await refreshTemplates(name);
    $("capMsg").textContent = `"${name}" save hua, ${count} fields ke saath.`;
    log(`Captured template "${name}" (${count} fields)`);
  });

  $("btnAutofill").addEventListener("click", async () => {
    const name = $("tplSelect").value;
    const all = await store.get("maTemplates", {});
    if (!name || !all[name]) return ($("capMsg").textContent = "Pehle template chunein.");
    const { fields } = all[name];
    let filled = 0;
    const missed = [];
    visibleFields().forEach((el) => {
      const key = norm(labelOf(el));
      if (!key || !(key in fields)) return;
      if (el.tagName !== "SELECT" && el.value && el.value.trim() !== "") return; // don't overwrite
      if (setValue(el, fields[key])) filled++;
      else missed.push(labelOf(el));
    });
    const notFound = Object.keys(fields).length - filled - missed.length;
    $("capMsg").textContent = `${filled} fields bhare. ${notFound} template fields match nahi hue, ${missed.length} dropdown options nahi mile. Submit se pehle check karein.`;
    log(`Autofill "${name}": filled ${filled}, unmatched ${notFound}, missed options: ${missed.join(", ") || "none"}`);
  });

  $("btnDeleteTpl").addEventListener("click", async () => {
    const name = $("tplSelect").value;
    if (!name) return;
    const all = await store.get("maTemplates", {});
    delete all[name];
    await store.set("maTemplates", all);
    await refreshTemplates();
    log(`Deleted template "${name}"`);
  });

  // =========================================================
  // 2. SHIPPING CHECK (photo variations)
  // =========================================================
  let frontBlob = null;
  let frontName = "front.jpg";
  let lastResults = [];
  let running = false;
  let stopRequested = false;

  const setMsg = (t) => ($("lpMsg").textContent = t);
  const setBar = (pct) => ($("lpBar").style.width = Math.max(0, Math.min(100, pct)) + "%");

  $("lpFile").addEventListener("change", (e) => {
    frontBlob = e.target.files[0] || null;
    frontName = frontBlob ? frontBlob.name : "front.jpg";
    setMsg(frontBlob ? `Photo loaded: ${frontName} (${Math.round(frontBlob.size / 1024)} KB)` : "");
  });

  function findFileInput() {
    const sel = $("lpFileSel").value.trim();
    if (sel) {
      try { return document.querySelector(sel); } catch (_) { return null; }
    }
    return [...document.querySelectorAll('input[type="file"]')].find((el) => !el.closest("#ma-host")) || null;
  }

  function readShipping() {
    const sel = $("lpShipSel").value.trim();
    if (sel) {
      try {
        const el = document.querySelector(sel);
        const m = el && el.innerText.match(/([\d,]+(?:\.\d+)?)/);
        return m ? parseFloat(m[1].replace(/,/g, "")) : null;
      } catch (_) { return null; }
    }
    // Auto: the first rupee amount that follows the word "Shipping" closely.
    const text = document.body.innerText;
    const re = /shipping[\s\S]{0,80}?(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)/gi;
    const m = re.exec(text);
    return m ? parseFloat(m[1].replace(/,/g, "")) : null;
  }

  function uploadFile(input, blob, name) {
    const file = new File([blob], name, { type: blob.type || "image/jpeg" });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // Accept a value only after a minimum settle time (so we don't read a stale
  // figure before Meesho recalculates), and once it has been stable for 1.5 s.
  async function waitForShipping(waitMs) {
    const start = Date.now();
    const deadline = start + waitMs * 2;
    let last = null, stableSince = Date.now();
    while (Date.now() < deadline) {
      await sleep(400);
      const v = readShipping();
      if (v === null) continue;
      if (v !== last) { last = v; stableSince = Date.now(); continue; }
      if (Date.now() - start >= 2000 && Date.now() - stableSince >= 1500) return v;
    }
    return last;
  }

  const originalResult = () => lastResults.find((r) => r.original);
  const baselineShip = () => {
    const o = originalResult();
    return o && typeof o.shipping === "number" ? o.shipping : null;
  };

  function renderCards() {
    const box = $("lpCards");
    box.textContent = "";
    const ranked = MA.rank(lastResults);
    const baseline = baselineShip();
    ranked.slice(0, 6).forEach((r, idx) => {
      const card = document.createElement("div");
      card.className = "card" + (idx === 0 && !r.original ? " best" : "");

      const wrap = document.createElement("div");
      wrap.className = "thumbwrap";
      const img = document.createElement("img");
      img.className = "thumb";
      img.src = r.url;
      const stamp = document.createElement("span");
      stamp.className = "stamp";
      stamp.textContent = "₹" + r.shipping;
      wrap.append(img, stamp);

      const body = document.createElement("div");
      body.className = "body";
      const title = document.createElement("div");
      title.className = "title";
      title.textContent = r.label;
      const sub = document.createElement("div");
      sub.className = "sub";
      const d = MA.delta(r.shipping, baseline);
      sub.textContent = `#${idx + 1} lowest` + (r.original ? " · original" : d == null ? "" : d === 0 ? " · same as original" : ` · ${d > 0 ? "+" : ""}₹${d} vs original`);

      const btns = document.createElement("div");
      btns.className = "btns";
      const prev = document.createElement("a");
      prev.href = r.url; prev.target = "_blank"; prev.rel = "noopener"; prev.textContent = "Preview";
      const dl = document.createElement("a");
      dl.href = r.url; dl.download = `${frontName.replace(/\.[^.]+$/, "")}-${r.id}.jpg`; dl.textContent = "Download";
      const apply = document.createElement("button");
      apply.className = "apply"; apply.textContent = "Apply";
      apply.addEventListener("click", () => applyResult(r));
      btns.append(prev, dl, apply);

      body.append(title, sub, btns);
      card.append(wrap, body);
      box.appendChild(card);
    });
    if (!ranked.length) {
      const none = document.createElement("div");
      none.className = "muted";
      none.textContent = "Abhi koi shipping figure nahi padha gaya.";
      box.appendChild(none);
    }
  }

  function renderSummary(finalRun) {
    const s = $("lpSummary");
    const checked = lastResults.filter((r) => r.shipping != null).length;
    const ranked = MA.rank(lastResults);
    const baseline = baselineShip();
    const cheapest = ranked[0];
    s.style.display = "block";
    if (baseline == null) {
      s.className = "summary";
      s.textContent = `${lastResults.length} checked, lekin shipping read nahi hui. Shipping selector check karein.`;
      return;
    }
    if (cheapest && !cheapest.original && cheapest.shipping < baseline) {
      s.className = "summary win";
      s.textContent = `${checked} checked. Sabse sasti: ₹${cheapest.shipping} (original ₹${baseline} se ₹${baseline - cheapest.shipping} kam). Apply karke Meesho panel mein khud dobara check karein.`;
    } else {
      s.className = "summary";
      s.textContent = `${checked} checked. Koi variation shipping kam nahi kar payi (₹${baseline} hi raha). ${finalRun ? "" : "Abhi chal raha hai… "}Shipping ka asli lever packed weight, dimensions aur category hain.`;
    }
  }

  function setRunning(on) {
    running = on;
    $("btnRun").disabled = on;
    $("btnStop").style.display = on ? "inline-block" : "none";
  }

  $("btnRun").addEventListener("click", async () => {
    if (running) return;
    if (!frontBlob) return setMsg("Pehle apni front photo choose karein.");
    const input = findFileInput();
    if (!input) return setMsg("Photo input nahi mila. Catalog form kholein, ya photo input selector bharein.");

    const count = parseInt($("lpCount").value, 10) || 10;
    const waitMs = Math.max(2500, parseInt($("lpWait").value, 10) || 5000);
    setRunning(true);
    stopRequested = false;
    lastResults = [];
    $("lpCards").textContent = "";
    setBar(0);

    let bmp;
    try {
      bmp = await MA.decode(frontBlob);
    } catch (e) {
      setRunning(false);
      return setMsg("Photo decode nahi hui. Dusri image try karein.");
    }

    const variants = MA.buildVariants(count);
    log(`Shipping check started: ${variants.length} variations`);
    let before = readShipping();

    for (let i = 0; i < variants.length; i++) {
      if (stopRequested) break;
      const v = variants[i];
      setBar((i / variants.length) * 100);
      const cheapestSoFar = MA.rank(lastResults)[0];
      setMsg(`Checking ${i + 1}/${variants.length}: ${v.label}` + (cheapestSoFar ? ` · cheapest so far ₹${cheapestSoFar.shipping}` : ""));

      const r = { id: v.id, label: v.label, risk: v.risk, original: !!v.original, shipping: null };
      try {
        const blob = await MA.render(bmp, v);
        r.blob = blob;
        r.url = URL.createObjectURL(blob);
        uploadFile(input, blob, `${frontName.replace(/\.[^.]+$/, "")}-${v.id}.jpg`);
        r.shipping = await waitForShipping(waitMs);
        if (r.shipping != null) before = r.shipping;
        log(`${v.id} (${v.label}): ₹${r.shipping ?? "not read"}`);
      } catch (e) {
        r.error = String((e && e.message) || e);
        log(`Error on ${v.id}: ${r.error}`);
      }
      lastResults.push(r);
      renderCards();
      renderSummary(false);

      // Early stop: first 6 checks all identical to the original means framing
      // does not move the shipping figure for this product. Save the time.
      const base = baselineShip();
      if (i === 5 && base != null && lastResults.every((x) => x.shipping === base)) {
        log(`Early stop: 6 variations sab ₹${base} par aaye. Baaki skip.`);
        setMsg(`6 variations ne shipping nahi badli (₹${base}). Baaki skip kiye.`);
        break;
      }
    }

    // Always put the TRUE original photo back, even after a stop or error.
    if (frontBlob) {
      uploadFile(input, frontBlob, frontName);
    }
    const wasStopped = stopRequested;
    setBar(100);
    setRunning(false);
    stopRequested = false;
    renderCards();
    renderSummary(true);
    setMsg(wasStopped ? "Stop kiya gaya. Original photo wapas laga di gayi." : "Check poora hua. Original photo wapas laga di gayi.");
    log("Shipping check finished, original restored.");
  });

  $("btnStop").addEventListener("click", () => {
    stopRequested = true;
    setMsg("Stop ho raha hai, wait karein…");
    log("Stop requested");
  });

  async function applyResult(r) {
    if (!r.blob) return setMsg("Ye variation ka data nahi hai, dobara check karein.");
    const input = findFileInput();
    if (!input) return setMsg("Photo input nahi mila.");
    uploadFile(input, r.blob, `${frontName.replace(/\.[^.]+$/, "")}-${r.id}.jpg`);
    setMsg(`Applied: ${r.label}. Form mein check karke hi Submit karein.`);
    log(`Applied variation ${r.id} (₹${r.shipping})`);
  }

  // persist selectors between sessions
  (async () => {
    const saved = await store.get("maSelectors", {});
    if (saved.file) $("lpFileSel").value = saved.file;
    if (saved.ship) $("lpShipSel").value = saved.ship;
    if (saved.wait) $("lpWait").value = saved.wait;
    if (saved.count) $("lpCount").value = saved.count;
    ["lpFileSel", "lpShipSel", "lpWait", "lpCount"].forEach((id) =>
      $(id).addEventListener("change", () =>
        store.set("maSelectors", {
          file: $("lpFileSel").value,
          ship: $("lpShipSel").value,
          wait: $("lpWait").value,
          count: $("lpCount").value
        })
      )
    );
    await refreshTemplates();
    log("Messo Automation ready");
  })();
})();
