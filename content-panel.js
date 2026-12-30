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
    .review{border:1px solid #d1d5db;border-radius:8px;padding:8px;margin:8px 0}
    .fieldrow{display:flex;gap:6px;align-items:flex-start;padding:4px 0;border-bottom:1px solid #f3f4f6;font-size:12px;cursor:pointer}
    .fieldrow input{margin-top:2px}
    .fl{font-weight:600}
    .fv{color:#6b7280;word-break:break-all}
    .tplrow{display:flex;gap:6px;align-items:center;border:1px solid #e5e7eb;border-radius:8px;padding:6px;margin-bottom:6px}
    .tplrow .body{flex:1;min-width:0}
    .plan{font-size:12px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:6px;margin-top:6px;max-height:220px;overflow:auto}
    .plan .line{padding:2px 0}
  </style>
  <button class="toggle" id="toggle">Messo ◂</button>
  <div class="panel" id="panel">
    <div class="tabs">
      <button data-tab="capture" class="on">Autolist</button>
      <button data-tab="least">Shipping check</button>
      <button data-tab="log">Log</button>
    </div>

    <div class="tab on" id="tab-capture">
      <h3>Autolist</h3>
      <div class="muted">Ek catalog bharkar template banayein, phir agle catalog mein Fill karein. Submit hum nahi karte. Pehle Preview se check karein.</div>
      <div class="row" style="margin-top:8px">
        <div><button class="act" id="btnAuto" style="width:100%">⚡ Auto capture<br><small>Whole form</small></button></div>
        <div><button class="act alt" id="btnManual" style="width:100%">✋ Manual capture<br><small>Tap fields</small></button></div>
      </div>
      <div class="warn" id="manualBar" style="display:none">Manual mode: form ke fields par tap karke select/unselect karein. Is mode mein form ke controls abhi activate nahi honge.
        <div style="margin-top:6px"><button class="act" id="btnManualDone">Done</button> <button class="act alt" id="btnManualCancel">Cancel</button></div>
      </div>
      <div id="capPanel" class="review" style="display:none">
        <label class="small">Template name</label>
        <input type="text" id="tplName" placeholder="Ladies watch">
        <div class="muted" id="capCount"></div>
        <div id="capList"></div>
        <button class="act" id="btnSaveTpl">Save template</button>
        <button class="act alt" id="btnCancelCap">Cancel</button>
      </div>
      <h3>Saved templates (<span id="tplCount">0</span>)</h3>
      <label class="small"><input type="checkbox" id="capOverwrite"> Pehle se bhare fields bhi overwrite karein</label>
      <div id="tplList"></div>
      <div id="planBox" class="plan" style="display:none"></div>
      <div class="row" style="margin-top:6px">
        <div><button class="act alt" id="btnExport">Export JSON</button></div>
        <div><button class="act alt" id="btnImport">Import JSON</button></div>
      </div>
      <input type="file" id="importFile" accept="application/json" style="display:none">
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
  // 1. AUTOLIST (auto capture, manual capture, preview, fill, templates)
  // =========================================================
  const SKIP_TYPES = ["file", "password", "hidden", "submit", "button", "checkbox", "radio", "search"];
  const norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);
  // These differ per product, so they are OFF by default when capturing.
  const OFF_BY_DEFAULT = /price|sku|stock|quantity|qty|mrp|weight|dimension|length|width|breadth|height|image|photo|size/i;
  const setCap = (t) => ($("capMsg").textContent = t);

  function labelOf(el) {
    const fromLabel = el.labels && el.labels[0] && el.labels[0].innerText;
    return (fromLabel || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || el.id || "").trim();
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
  const readValue = (el) => (el.tagName === "SELECT" ? (el.options[el.selectedIndex] || {}).text || "" : el.value || "");
  const hasValue = (el) => (el.tagName === "SELECT" ? el.selectedIndex > 0 : (el.value || "").trim() !== "");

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

  // ----- review (used by auto, manual and edit) -----
  let reviewItems = [];
  let editingName = null;

  function updateCount() {
    const on = reviewItems.filter((i) => i.checked).length;
    $("capCount").textContent = `${on} / ${reviewItems.length} field select. Price, SKU, stock, weight, dimensions, size aur photo default mein off hain, kyunki ye har product par alag hote hain.`;
  }
  function renderReview() {
    const box = $("capList");
    box.textContent = "";
    reviewItems.forEach((it) => {
      const row = document.createElement("label");
      row.className = "fieldrow";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = it.checked;
      cb.addEventListener("change", () => { it.checked = cb.checked; updateCount(); });
      const txt = document.createElement("div");
      const a = document.createElement("div"); a.className = "fl"; a.textContent = it.label;
      const b = document.createElement("div"); b.className = "fv"; b.textContent = it.value || "(khali)";
      txt.append(a, b);
      row.append(cb, txt);
      box.appendChild(row);
    });
    updateCount();
  }
  function openReview(items, name, editing = null) {
    reviewItems = items;
    editingName = editing;
    $("tplName").value = name || "";
    renderReview();
    $("capPanel").style.display = "block";
  }
  function closeReview() {
    reviewItems = [];
    editingName = null;
    $("capPanel").style.display = "none";
  }

  $("btnCancelCap").addEventListener("click", () => { closeReview(); setCap("Cancel hua."); });

  $("btnSaveTpl").addEventListener("click", async () => {
    const name = $("tplName").value.trim();
    if (!name) return setCap("Template ka naam dein.");
    const chosen = reviewItems.filter((i) => i.checked);
    if (!chosen.length) return setCap("Kam se kam ek field select karein.");
    const all = await store.get("maTemplates", {});
    if (all[name] && name !== editingName && !confirm(`"${name}" pehle se hai. Overwrite karein?`)) return;
    if (editingName && editingName !== name) delete all[editingName];
    const fields = {}, labels = {};
    chosen.forEach((i) => { fields[i.key] = i.value; labels[i.key] = i.label; });
    all[name] = { savedAt: Date.now(), fields, labels };
    await store.set("maTemplates", all);
    closeReview();
    await renderTemplates();
    setCap(`"${name}" save hua (${chosen.length} fields).`);
    log(`Saved template "${name}" (${chosen.length} fields)`);
  });

  // ----- auto capture -----
  $("btnAuto").addEventListener("click", () => {
    const items = [];
    const seen = new Set();
    visibleFields().forEach((el) => {
      const label = labelOf(el);
      const key = norm(label);
      if (!key || seen.has(key) || !hasValue(el)) return;
      seen.add(key);
      items.push({ key, label, value: readValue(el), checked: !OFF_BY_DEFAULT.test(label) });
    });
    if (!items.length) return setCap("Form mein bhara hua koi field nahi mila. Pehle form bharein.");
    openReview(items, "", null);
    setCap(`${items.length} fields mile. Select karke Save karein.`);
  });

  // ----- manual capture (tap fields) -----
  let manualOn = false;
  const picked = new Set();
  const pickStyle = document.createElement("style");
  pickStyle.textContent = ".ma-picked{outline:3px solid #15803d !important;outline-offset:2px !important}";
  document.documentElement.appendChild(pickStyle);
  const MANUAL_EVENTS = ["pointerdown", "mousedown", "mouseup"];

  const fieldAt = (e) => {
    const t = e.target;
    if (!t || !t.closest || t.closest("#ma-host")) return null;
    return t.closest("input, select, textarea");
  };
  function blockEvent(e) {
    if (manualOn && fieldAt(e)) { e.preventDefault(); e.stopPropagation(); }
  }
  function onManualClick(e) {
    if (!manualOn) return;
    const el = fieldAt(e);
    if (!el || SKIP_TYPES.includes((el.type || "").toLowerCase())) return;
    e.preventDefault(); e.stopPropagation();
    if (picked.has(el)) { picked.delete(el); el.classList.remove("ma-picked"); }
    else { picked.add(el); el.classList.add("ma-picked"); }
    setCap(`${picked.size} field select hue. Done dabayein.`);
  }
  function startManual() {
    closeReview();
    manualOn = true;
    picked.clear();
    MANUAL_EVENTS.forEach((t) => document.addEventListener(t, blockEvent, true));
    document.addEventListener("click", onManualClick, true);
    $("manualBar").style.display = "block";
    setCap("Manual mode on. Fields par click karke select karein.");
  }
  function stopManual() {
    manualOn = false;
    MANUAL_EVENTS.forEach((t) => document.removeEventListener(t, blockEvent, true));
    document.removeEventListener("click", onManualClick, true);
    $("manualBar").style.display = "none";
    picked.forEach((el) => el.classList.remove("ma-picked"));
    picked.clear();
  }
  $("btnManual").addEventListener("click", startManual);
  $("btnManualCancel").addEventListener("click", () => { stopManual(); setCap("Manual capture cancel hua."); });
  $("btnManualDone").addEventListener("click", () => {
    const items = [];
    const seen = new Set();
    picked.forEach((el) => {
      const label = labelOf(el);
      const key = norm(label);
      if (!key || seen.has(key)) return;
      seen.add(key);
      items.push({ key, label, value: readValue(el), checked: true });
    });
    stopManual();
    if (!items.length) return setCap("Koi field select nahi hua.");
    openReview(items, "", null);
    setCap(`${items.length} fields select hue. Save karein.`);
  });

  // ----- plan (what Fill will do) -----
  function planFor(fields, labels, overwrite) {
    const plan = [];
    const used = new Set();
    visibleFields().forEach((el) => {
      const key = norm(labelOf(el));
      if (!key || !(key in fields) || used.has(key)) return;
      used.add(key);
      const want = String(fields[key] == null ? "" : fields[key]);
      const current = readValue(el);
      const label = labels[key] || key;
      let status;
      if (!want.trim()) status = "empty";
      else if (norm(current) === norm(want)) status = "same";
      else if (hasValue(el) && !overwrite) status = "skip-has-value";
      else if (el.tagName === "SELECT" && ![...el.options].some((o) => norm(o.text) === norm(want))) status = "no-option";
      else status = "fill";
      plan.push({ el, key, label, want, status });
    });
    const missing = Object.keys(fields).filter((k) => !used.has(k)).map((k) => labels[k] || k);
    return { plan, missing };
  }

  const STATUS_TEXT = {
    fill: "bharega",
    filled: "✓ bhar gaya",
    same: "✓ pehle se same",
    "skip-has-value": "↷ pehle se bhara, skip",
    "no-option": "✗ dropdown mein option nahi mila",
    empty: "– template mein value khali",
    missing: "✗ form par ye field nahi mila"
  };

  function showPlan(plan, missing, headline) {
    const box = $("planBox");
    box.textContent = "";
    box.style.display = "block";
    const h = document.createElement("div");
    h.style.fontWeight = "600";
    h.textContent = headline;
    box.appendChild(h);
    plan.forEach((p) => {
      const line = document.createElement("div");
      line.className = "line";
      line.textContent = `${p.label}: ${p.want || "(khali)"}  →  ${STATUS_TEXT[p.status] || p.status}`;
      box.appendChild(line);
    });
    missing.forEach((lbl) => {
      const line = document.createElement("div");
      line.className = "line";
      line.textContent = `${lbl}  →  ${STATUS_TEXT.missing}`;
      box.appendChild(line);
    });
  }

  // ----- template actions -----
  async function previewTemplate(name) {
    const all = await store.get("maTemplates", {});
    const t = all[name];
    if (!t) return;
    const { plan, missing } = planFor(t.fields, t.labels || {}, $("capOverwrite").checked);
    showPlan(plan, missing, `Preview "${name}": abhi kuch change nahi hua.`);
    setCap("Preview ready. Fill dabayein to apply hoga.");
  }

  async function fillTemplate(name) {
    const all = await store.get("maTemplates", {});
    const t = all[name];
    if (!t) return;
    const { plan, missing } = planFor(t.fields, t.labels || {}, $("capOverwrite").checked);
    let filled = 0;
    plan.forEach((p) => {
      if (p.status !== "fill") return;
      if (setValue(p.el, p.want)) { p.status = "filled"; filled++; }
      else p.status = "no-option";
    });
    const notFound = missing.length;
    const skipped = plan.filter((p) => p.status === "skip-has-value").length;
    showPlan(plan, missing, `"${name}" se ${filled} fields bhare, ${skipped} pehle se bhare the (skip), ${notFound} form par nahi mile. Submit se pehle check karein.`);
    setCap("Fill ho gaya. Form check karke hi Submit karein.");
    log(`Fill "${name}": filled ${filled}, skipped ${skipped}, missing ${notFound}`);
  }

  async function editTemplate(name) {
    const all = await store.get("maTemplates", {});
    const t = all[name];
    if (!t) return;
    const items = Object.keys(t.fields).map((k) => ({
      key: k,
      label: (t.labels || {})[k] || k,
      value: t.fields[k],
      checked: true
    }));
    openReview(items, name, name);
    setCap(`"${name}" edit karein, phir Save karein.`);
  }

  async function deleteTemplate(name) {
    if (!confirm(`"${name}" delete karein?`)) return;
    const all = await store.get("maTemplates", {});
    delete all[name];
    await store.set("maTemplates", all);
    await renderTemplates();
    setCap(`"${name}" delete hua.`);
    log(`Deleted template "${name}"`);
  }

  function btn(label, fn, cls) {
    const b = document.createElement("button");
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener("click", fn);
    return b;
  }

  async function renderTemplates() {
    const all = await store.get("maTemplates", {});
    const names = Object.keys(all).sort((a, b) => (all[b].savedAt || 0) - (all[a].savedAt || 0));
    $("tplCount").textContent = String(names.length);
    const box = $("tplList");
    box.textContent = "";
    if (!names.length) {
      const m = document.createElement("div");
      m.className = "muted";
      m.textContent = "Abhi koi template nahi hai. Auto ya Manual capture se banayein.";
      box.appendChild(m);
      return;
    }
    names.forEach((name) => {
      const t = all[name];
      const n = Object.keys(t.fields || {}).length;
      const row = document.createElement("div");
      row.className = "tplrow";
      const body = document.createElement("div");
      body.className = "body";
      const title = document.createElement("div");
      title.className = "title";
      title.textContent = name;
      const sub = document.createElement("div");
      sub.className = "sub";
      sub.textContent = `${n} fields · ${new Date(t.savedAt || 0).toLocaleDateString("en-IN")}`;
      body.append(title, sub);
      const btns = document.createElement("div");
      btns.className = "btns";
      btns.append(
        btn("Fill", () => fillTemplate(name), "apply"),
        btn("Preview", () => previewTemplate(name)),
        btn("Edit", () => editTemplate(name)),
        btn("✕", () => deleteTemplate(name))
      );
      row.append(body, btns);
      box.appendChild(row);
    });
  }

  // ----- export / import -----
  $("btnExport").addEventListener("click", async () => {
    const all = await store.get("maTemplates", {});
    const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "messo-autolist-templates.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    setCap("Templates export ho gaye.");
  });
  $("btnImport").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const incoming = JSON.parse(await f.text());
      if (!incoming || typeof incoming !== "object") throw new Error("bad");
      const all = await store.get("maTemplates", {});
      let n = 0;
      Object.entries(incoming).forEach(([name, t]) => {
        if (t && t.fields && typeof t.fields === "object") { all[name] = t; n++; }
      });
      await store.set("maTemplates", all);
      await renderTemplates();
      setCap(`${n} templates import hue.`);
    } catch (_) {
      setCap("Ye file sahi templates JSON nahi hai.");
    }
    e.target.value = "";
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
    await renderTemplates();
    log("Messo Automation ready");
  })();
})();
