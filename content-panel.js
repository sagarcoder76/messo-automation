/*
 * Messo Automation: floating panel on supplier.meesho.com.
 * - Capture a filled catalog form as a reusable template, then Autofill the next one.
 * - Least-Price Image tester: uploads each framing of the front photo through the
 *   real file input, reads the panel's shipping figure, and ranks the results.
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

  // ---------- shadow-DOM UI (isolates our CSS from Meesho's) ----------
  const host = document.createElement("div");
  host.id = "ma-host";
  host.style.cssText = "all:initial;position:fixed;top:90px;right:0;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
  <style>
    *{box-sizing:border-box;font-family:system-ui,Segoe UI,Roboto,sans-serif;font-size:13px}
    .toggle{background:#15803d;color:#fff;border:0;border-radius:8px 0 0 8px;padding:10px 12px;cursor:pointer;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.2)}
    .panel{width:380px;max-height:80vh;overflow:auto;background:#fff;color:#111;border:1px solid #d1d5db;border-radius:10px 0 0 10px;box-shadow:0 6px 24px rgba(0,0,0,.2);padding:12px;display:none}
    .panel.open{display:block}
    h3{margin:4px 0 8px;font-size:14px}
    .tabs{display:flex;gap:4px;margin-bottom:10px}
    .tabs button{flex:1;padding:6px;border:1px solid #d1d5db;background:#f9fafb;border-radius:6px;cursor:pointer}
    .tabs button.on{background:#15803d;color:#fff;border-color:#15803d}
    .tab{display:none}.tab.on{display:block}
    button.act{background:#15803d;color:#fff;border:0;border-radius:6px;padding:7px 10px;cursor:pointer;margin:3px 3px 3px 0}
    button.alt{background:#374151}
    button:disabled{opacity:.5;cursor:not-allowed}
    input[type=text],input[type=number],select{width:100%;padding:6px;border:1px solid #d1d5db;border-radius:6px;margin:3px 0 8px}
    label.small{font-size:12px;color:#374151}
    table{width:100%;border-collapse:collapse;margin-top:6px}
    th,td{border-bottom:1px solid #e5e7eb;padding:4px;text-align:left;font-size:12px}
    tr.best td{background:#dcfce7;font-weight:600}
    .warn{background:#fef3c7;border:1px solid #f59e0b;border-radius:6px;padding:6px;margin:6px 0;font-size:12px}
    .log{background:#0f172a;color:#e2e8f0;border-radius:6px;padding:6px;height:140px;overflow:auto;font-family:monospace;font-size:11px;white-space:pre-wrap;margin-top:6px}
    .muted{color:#6b7280;font-size:12px}
    .thumb{width:44px;height:44px;object-fit:cover;border-radius:4px;vertical-align:middle;margin-right:6px}
  </style>
  <button class="toggle" id="toggle">Messo ◂</button>
  <div class="panel" id="panel">
    <div class="tabs">
      <button data-tab="capture" class="on">Autofill</button>
      <button data-tab="least">Least-Price Image</button>
      <button data-tab="log">Log</button>
    </div>

    <div class="tab on" id="tab-capture">
      <h3>Catalog template</h3>
      <div class="muted">1) Fill one catalog by hand, then Capture. 2) On the next catalog, pick the template and Autofill. Review everything before you press Meesho's Submit.</div>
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
      <h3>Least-Price Image tester</h3>
      <div class="warn">Shipping shown by Meesho depends mainly on declared weight, dimensions and category. Image framing rarely changes it. This tool measures the real panel figure, so trust the result only if the number actually changes between variants.</div>
      <label class="small">Front photo (your original)</label>
      <input type="file" id="lpFile" accept="image/*">
      <label class="small">Photo input on the form (leave blank = auto-detect the first file input)</label>
      <input type="text" id="lpFileSel" placeholder="e.g. input[type=file]">
      <label class="small">Shipping element (leave blank = auto-read "Shipping ... ₹ NN")</label>
      <input type="text" id="lpShipSel" placeholder="e.g. .shipping-value">
      <label class="small">Wait after each upload (ms)</label>
      <input type="number" id="lpWait" value="6000" min="2000" step="500">
      <button class="act" id="btnRun">Run test</button>
      <button class="act alt" id="btnApplyBest" disabled>Apply best to form</button>
      <div class="muted" id="lpMsg"></div>
      <table id="lpTable"><thead><tr><th></th><th>Variant</th><th>Shipping</th><th>vs orig</th><th>QC risk</th></tr></thead><tbody></tbody></table>
      <div class="muted">Risk 0 = unchanged, 3 = very tight crop (may fail Meesho image QC). When shipping is tied, the safer framing ranks first.</div>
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
    return (
      fromLabel ||
      el.getAttribute("aria-label") ||
      el.getAttribute("placeholder") ||
      el.name ||
      el.id ||
      ""
    );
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
    if (!name) return ($("capMsg").textContent = "Enter a template name first.");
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
    $("capMsg").textContent = `Saved "${name}" with ${count} fields.`;
    log(`Captured template "${name}" (${count} fields)`);
  });

  $("btnAutofill").addEventListener("click", async () => {
    const name = $("tplSelect").value;
    const all = await store.get("maTemplates", {});
    if (!name || !all[name]) return ($("capMsg").textContent = "Pick a template first.");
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
    const templateKeys = Object.keys(fields);
    const notFound = templateKeys.length - filled - missed.length;
    $("capMsg").textContent = `Filled ${filled}. Could not match ${notFound} template fields and ${missed.length} dropdown options. Review before Submit.`;
    log(`Autofill "${name}": filled ${filled}, unmatched fields ${notFound}, missed options: ${missed.join(", ") || "none"}`);
  });

  $("btnDeleteTpl").addEventListener("click", async () => {
    const name = $("tplSelect").value;
    const all = await store.get("maTemplates", {});
    if (!name) return;
    delete all[name];
    await store.set("maTemplates", all);
    await refreshTemplates();
    log(`Deleted template "${name}"`);
  });

  // =========================================================
  // 2. LEAST-PRICE IMAGE TESTER
  // =========================================================
  let lastResults = [];
  let frontBlob = null;

  $("lpFile").addEventListener("change", (e) => {
    frontBlob = e.target.files[0] || null;
    $("lpMsg").textContent = frontBlob ? `Loaded ${frontBlob.name} (${Math.round(frontBlob.size / 1024)} KB)` : "";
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
    // Auto: find "Shipping" then the first rupee amount that follows it closely.
    const text = document.body.innerText;
    const re = /shipping[\s\S]{0,80}?(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d+)?)/gi;
    const m = re.exec(text);
    return m ? parseFloat(m[1].replace(/,/g, "")) : null;
  }

  function uploadFile(input, blob, name) {
    const file = new File([blob], name, { type: "image/jpeg" });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // Wait until the shipping value changes from `before` and stays put for 1.5 s.
  // Accept a value only after a minimum settle time (so we don't read the stale
  // figure before Meesho recalculates) and once it has been stable for 1.5 s.
  async function waitForShipping(before, waitMs) {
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

  function renderTable(results, best) {
    const tb = $("lpTable").querySelector("tbody");
    tb.textContent = "";
    const baseline = (results.find((r) => r.id === "orig") || {}).shipping;
    results.forEach((r) => {
      const tr = document.createElement("tr");
      if (best && r.id === best.id) tr.className = "best";
      const td = (txt) => { const c = document.createElement("td"); c.textContent = txt; return c; };
      const thumbTd = document.createElement("td");
      if (r.url) { const img = document.createElement("img"); img.src = r.url; img.className = "thumb"; thumbTd.appendChild(img); }
      tr.appendChild(thumbTd);
      tr.appendChild(td(r.label));
      tr.appendChild(td(r.error ? "error" : r.shipping == null ? "not read" : "₹" + r.shipping));
      const d = MA.delta(r.shipping, baseline);
      tr.appendChild(td(d == null ? "-" : d === 0 ? "same" : (d > 0 ? "+" : "") + "₹" + d));
      tr.appendChild(td(String(r.risk)));
      tb.appendChild(tr);
    });
  }

  $("btnRun").addEventListener("click", async () => {
    if (!frontBlob) return ($("lpMsg").textContent = "Choose your front photo first.");
    const input = findFileInput();
    if (!input) return ($("lpMsg").textContent = "No photo input found. Open the catalog form and set the selector.");
    const waitMs = Math.max(2000, parseInt($("lpWait").value, 10) || 6000);
    $("btnRun").disabled = true;
    $("btnApplyBest").disabled = true;
    lastResults = [];
    const bmp = await MA.decode(frontBlob);
    const base = frontBlob.name.replace(/\.[^.]+$/, "") || "front";
    log(`Least-price test started with ${MA.VARIANTS.length} variants`);

    let before = readShipping();
    for (let i = 0; i < MA.VARIANTS.length; i++) {
      const v = MA.VARIANTS[i];
      $("lpMsg").textContent = `Testing ${i + 1}/${MA.VARIANTS.length}: ${v.label}`;
      const result = { id: v.id, label: v.label, risk: v.risk, shipping: null };
      try {
        const blob = await MA.render(bmp, v);
        result.url = URL.createObjectURL(blob);
        uploadFile(input, blob, `${base}-${v.id}.jpg`);
        result.shipping = await waitForShipping(before, waitMs);
        before = result.shipping;
      } catch (e) {
        result.error = String(e && e.message || e);
        log(`Error on ${v.id}: ${result.error}`);
      }
      lastResults.push(result);
      renderTable(lastResults, null);
    }

    // Restore the ORIGINAL photo so the form is never left in a test state.
    const orig = lastResults.find((r) => r.id === "orig");
    if (orig && orig.url) {
      const blob = await (await fetch(orig.url)).blob();
      uploadFile(input, blob, `${base}-original.jpg`);
    }

    const ranked = MA.rank(lastResults);
    const best = ranked[0] || null;
    const baseline = orig ? orig.shipping : null;
    // Only a framing that is STRICTLY cheaper than the original counts as a win.
    const isWin = best && baseline != null && best.shipping < baseline && best.id !== "orig";
    renderTable(lastResults, isWin ? best : null);
    $("btnRun").disabled = false;
    $("btnApplyBest").disabled = !isWin;
    if (isWin) {
      $("lpMsg").textContent = `Jeet: ${best.label} se shipping ₹${baseline} → ₹${best.shipping}. Original restored. "Apply best" se use karein, phir khud check karein.`;
      log(`Best framing: ${best.label} (₹${best.shipping}, was ₹${baseline})`);
    } else if (baseline != null) {
      $("lpMsg").textContent = `Koi framing shipping kam nahi kar payi (sab variants ~₹${baseline}). Original photo rakhein. Shipping ka asli lever weight, dimensions aur category hai.`;
      log(`No framing reduced shipping (baseline ₹${baseline}).`);
    } else {
      $("lpMsg").textContent = "No shipping figure could be read. Set the shipping selector to the element that shows it.";
      log("No shipping value read; check the selector.");
    }
    // Stop test-page links from being revoked too early.
    setTimeout(() => lastResults.forEach((r) => r.url && URL.revokeObjectURL(r.url)), 10 * 60 * 1000);
  });

  $("btnApplyBest").addEventListener("click", async () => {
    const best = MA.rank(lastResults)[0];
    const orig = lastResults.find((r) => r.id === "orig");
    if (!best || !best.url || best.id === "orig" || !orig || best.shipping >= orig.shipping) {
      return ($("lpMsg").textContent = "Koi cheap framing nahi mili, original hi rakhein.");
    }
    const input = findFileInput();
    if (!input) return ($("lpMsg").textContent = "Photo input not found.");
    const blob = await (await fetch(best.url)).blob();
    const base = frontBlob ? frontBlob.name.replace(/\.[^.]+$/, "") : "front";
    uploadFile(input, blob, `${base}-${best.id}.jpg`);
    $("lpMsg").textContent = `Applied "${best.label}". Check it visually before you submit.`;
    log(`Applied best variant: ${best.label}`);
  });

  // persist selectors between sessions
  (async () => {
    const saved = await store.get("maSelectors", {});
    if (saved.file) $("lpFileSel").value = saved.file;
    if (saved.ship) $("lpShipSel").value = saved.ship;
    if (saved.wait) $("lpWait").value = saved.wait;
    ["lpFileSel", "lpShipSel", "lpWait"].forEach((id) =>
      $(id).addEventListener("change", () =>
        store.set("maSelectors", { file: $("lpFileSel").value, ship: $("lpShipSel").value, wait: $("lpWait").value })
      )
    );
    await refreshTemplates();
    log("Messo Automation ready");
  })();
})();
