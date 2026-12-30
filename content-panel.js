/*
 * Messo Automation: floating panel on supplier.meesho.com.
 *  - Autolist: auto + manual capture (native fields AND custom dropdowns),
 *    review with switches, preview, fill, edit/delete, export/import.
 *  - Shipping check: photo variations, read the panel's shipping figure per photo,
 *    stamp + rank, Preview/Download/Apply.
 * It NEVER clicks Submit and NEVER edits weight, dimensions, category or price.
 */
(function () {
  "use strict";
  if (window.__maPanelLoaded) return;
  window.__maPanelLoaded = true;
  const MA = window.MA;
  const VERSION = (chrome.runtime.getManifest && chrome.runtime.getManifest().version) || "?";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- storage ----------
  const store = {
    get: (key, def) => new Promise((res) => chrome.storage.local.get({ [key]: def }, (v) => res(v[key]))),
    set: (key, val) => new Promise((res) => chrome.storage.local.set({ [key]: val }, res))
  };

  // ---------- shadow DOM UI ----------
  const host = document.createElement("div");
  host.id = "ma-host";
  host.style.cssText = "all:initial;position:fixed;top:84px;right:0;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
  <style>
    *{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;font-size:13px;color:#0f172a}
    [hidden]{display:none!important}
    .toggle{all:unset;cursor:pointer;display:flex;align-items:center;gap:7px;background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;font-weight:700;padding:10px 14px 10px 12px;border-radius:12px 0 0 12px;box-shadow:0 8px 24px rgba(21,128,61,.35)}
    .toggle .dot{width:8px;height:8px;border-radius:50%;background:#bbf7d0;box-shadow:0 0 0 3px rgba(187,247,208,.35)}
    .panel{width:392px;max-height:86vh;display:none;flex-direction:column;background:#f8fafc;border-radius:16px 0 0 16px;box-shadow:0 18px 50px rgba(15,23,42,.28);overflow:hidden;position:relative}
    .panel.open{display:flex}
    header{background:linear-gradient(135deg,#16a34a,#15803d);color:#fff;padding:14px 16px;display:flex;align-items:center;justify-content:space-between}
    .brand{display:flex;gap:10px;align-items:center}
    .logo{width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,.2);display:grid;place-items:center;font-weight:800;font-size:16px}
    .name{font-weight:700;font-size:14px;color:#fff}
    .ver{font-size:11px;opacity:.9;color:#dcfce7}
    .icon{all:unset;cursor:pointer;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:rgba(255,255,255,.18);color:#fff;font-size:16px}
    .seg{display:flex;gap:4px;background:#e2e8f0;margin:12px 12px 0;padding:4px;border-radius:12px}
    .seg button{all:unset;flex:1;text-align:center;padding:7px 4px;border-radius:9px;cursor:pointer;font-weight:600;color:#475569}
    .seg button.on{background:#fff;color:#15803d;box-shadow:0 1px 3px rgba(0,0,0,.12)}
    .body{overflow:auto;padding:0 12px 14px;flex:1}
    .tab{display:none}.tab.on{display:block}
    .hero{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
    .heroBtn{all:unset;cursor:pointer;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:2px;transition:.15s}
    .heroBtn:hover{border-color:#86efac;box-shadow:0 4px 14px rgba(22,163,74,.14)}
    .heroBtn .ico{width:34px;height:34px;border-radius:10px;background:#dcfce7;display:grid;place-items:center;font-size:17px;margin-bottom:6px}
    .heroBtn b{font-size:13px}
    .heroBtn small{color:#64748b;font-size:11px}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px;margin-top:10px}
    .sec{display:flex;align-items:center;justify-content:space-between;margin:16px 2px 8px}
    .sec b{font-size:13px}
    .pill{background:#e2e8f0;color:#334155;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700}
    .pill.g{background:#dcfce7;color:#166534}
    label.small{display:block;font-size:11px;color:#64748b;margin:8px 0 4px;font-weight:600}
    input[type=text],input[type=number],select{width:100%;padding:9px 10px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;outline:none;font-size:13px}
    input[type=text]:focus,input[type=number]:focus,select:focus{border-color:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.15)}
    input[type=file]{width:100%;font-size:12px}
    .btn{all:unset;cursor:pointer;padding:9px 12px;border-radius:10px;font-weight:600;text-align:center;font-size:12px;display:inline-block}
    .primary{background:#16a34a;color:#fff}
    .primary:hover{background:#15803d}
    .ghost{background:#fff;border:1px solid #cbd5e1;color:#334155}
    .ghost:hover{background:#f8fafc}
    .danger{background:#fff;border:1px solid #fecaca;color:#b91c1c}
    .stop{background:#dc2626;color:#fff}
    .btn.sm{padding:5px 9px;font-size:11px;border-radius:8px}
    .btn[disabled]{opacity:.5;cursor:not-allowed}
    .row{display:flex;gap:8px;align-items:center}
    .row>*{flex:1}
    .between{justify-content:space-between}
    .muted{color:#64748b;font-size:12px;line-height:1.45}
    .banner{background:#fffbeb;border:1px solid #fcd34d;border-radius:12px;padding:10px;margin-top:10px;font-size:12px;color:#78350f}
    .tplcard{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:10px 12px;margin-bottom:8px}
    .tplcard .t{font-weight:700;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:6px}
    .tplcard .t span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .chips{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 8px}
    .chip{background:#f1f5f9;color:#475569;border-radius:999px;padding:2px 8px;font-size:11px}
    .acts{display:flex;gap:6px}
    .acts .btn{flex:1}
    .switch{position:relative;display:inline-block;width:36px;height:20px;flex:0 0 36px}
    .switch input{opacity:0;width:0;height:0;position:absolute}
    .switch span{position:absolute;inset:0;background:#cbd5e1;border-radius:999px;transition:.2s;cursor:pointer}
    .switch span:after{content:"";position:absolute;width:16px;height:16px;left:2px;top:2px;background:#fff;border-radius:50%;transition:.2s;box-shadow:0 1px 2px rgba(0,0,0,.2)}
    .switch input:checked+span{background:#16a34a}
    .switch input:checked+span:after{transform:translateX(16px)}
    .toolbar{display:flex;gap:8px;align-items:center;justify-content:space-between;margin:6px 0}
    .frow{display:flex;gap:10px;align-items:center;padding:8px 2px;border-bottom:1px solid #f1f5f9}
    .frow:last-child{border-bottom:0}
    .fmain{flex:1;min-width:0}
    .fl{font-weight:600;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .fv{font-size:11px;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .kind{font-size:10px;background:#eef2ff;color:#4338ca;border-radius:6px;padding:1px 5px;margin-left:4px;font-weight:600}
    .plan .ln{display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:12px}
    .plan .ln:last-child{border-bottom:0}
    .plan .lv{color:#334155;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:55%}
    .st{font-size:11px;font-weight:700;white-space:nowrap}
    .st.ok{color:#15803d}.st.skip{color:#64748b}.st.warn{color:#b45309}.st.bad{color:#b91c1c}
    .plan .head{font-weight:700;font-size:12px;margin-bottom:4px}
    .progress{height:8px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin:10px 0 6px}
    .bar{height:100%;width:0;background:linear-gradient(90deg,#22c55e,#15803d);transition:width .3s}
    .summary{font-size:12px;border-radius:12px;padding:10px;background:#f1f5f9;margin:8px 0;color:#334155}
    .summary.win{background:#dcfce7;color:#14532d}
    .scard{display:flex;gap:10px;border:1px solid #e2e8f0;border-radius:14px;padding:8px;margin-bottom:8px;background:#fff;align-items:center}
    .scard.best{border-color:#16a34a;background:#f0fdf4}
    .thumbwrap{position:relative;flex:0 0 74px}
    .thumb{width:74px;height:74px;object-fit:cover;border-radius:10px;display:block;background:#f1f5f9}
    .stamp{position:absolute;left:4px;bottom:4px;background:#0f172a;color:#fff;font-weight:700;font-size:11px;border-radius:6px;padding:2px 5px}
    .scard.best .stamp{background:#15803d}
    .body2{flex:1;min-width:0}
    .title{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sub{font-size:11px;color:#64748b;margin:3px 0 6px}
    .links{display:flex;gap:5px;flex-wrap:wrap}
    .links a,.links button{all:unset;cursor:pointer;font-size:11px;padding:4px 8px;border-radius:7px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-weight:600}
    .links button.apply{background:#16a34a;color:#fff;border-color:#16a34a}
    .log{background:#0f172a;color:#cbd5e1;border-radius:12px;padding:10px;height:300px;overflow:auto;font-family:ui-monospace,Menlo,monospace;font-size:11px;white-space:pre-wrap;margin-top:10px}
    .toast{position:absolute;left:12px;right:12px;bottom:12px;background:#0f172a;color:#fff;padding:10px 12px;border-radius:12px;font-size:12px;box-shadow:0 10px 30px rgba(0,0,0,.3);opacity:0;transform:translateY(8px);transition:.2s;pointer-events:none;z-index:2}
    .toast.show{opacity:1;transform:none}
    .toast.err{background:#991b1b}
    .toast.ok{background:#14532d}
    .foot{display:flex;align-items:center;gap:8px;margin-top:12px;justify-content:space-between;flex-wrap:wrap}
    .foot label{display:flex;gap:8px;align-items:center;font-size:12px;color:#334155}
    .empty{text-align:center;color:#64748b;padding:18px 8px;font-size:12px}
    input.search{margin-top:8px}
  </style>

  <button class="toggle" id="toggle"><span class="dot"></span><span id="toggleText">Messo</span></button>
  <div class="panel" id="panel">
    <header>
      <div class="brand">
        <div class="logo">M</div>
        <div><div class="name">Messo Automation</div><div class="ver">v${VERSION} · Meesho Supplier</div></div>
      </div>
      <button class="icon" id="btnHide" title="Hide">›</button>
    </header>
    <nav class="seg">
      <button data-tab="autolist" class="on">Autolist</button>
      <button data-tab="ship">Shipping</button>
      <button data-tab="log">Log</button>
    </nav>
    <div class="body">
      <section class="tab on" id="tab-autolist">
        <div class="hero">
          <button class="heroBtn" id="btnAuto"><span class="ico">⚡</span><b>Auto capture</b><small>Whole filled form</small></button>
          <button class="heroBtn" id="btnManual"><span class="ico">👆</span><b>Manual capture</b><small>Tap the fields</small></button>
        </div>
        <div class="banner" id="manualBar" hidden>
          Manual mode on: form ke fields par tap karke select/unselect karein. Form ke controls is mode mein paused hain.
          <div class="row" style="margin-top:8px"><button class="btn primary" id="btnManualDone">Done</button><button class="btn ghost" id="btnManualCancel">Cancel</button></div>
        </div>

        <div class="card" id="capPanel" hidden>
          <div class="toolbar"><b>Select fields</b><span class="pill g" id="capCount">0</span></div>
          <input type="text" id="capSearch" class="search" placeholder="Search fields">
          <div class="toolbar"><button class="btn sm ghost" id="btnAll">Select all</button><button class="btn sm ghost" id="btnNone">Clear</button></div>
          <div id="capList"></div>
          <label class="small">Template name</label>
          <input type="text" id="tplName" placeholder="e.g. Ladies watch">
          <div class="row" style="margin-top:10px"><button class="btn ghost" id="btnCancelCap">Cancel</button><button class="btn primary" id="btnSaveTpl">Save template</button></div>
        </div>

        <div class="sec"><b>Templates</b><span class="pill" id="tplCount">0</span></div>
        <input type="text" id="tplSearch" placeholder="Search templates">
        <div id="tplList" style="margin-top:8px"></div>
        <div class="card plan" id="planBox" hidden></div>

        <div class="foot">
          <label><span class="switch"><input type="checkbox" id="capOverwrite"><span></span></span> Overwrite filled fields</label>
          <div class="row" style="flex:0 0 auto"><button class="btn sm ghost" id="btnExport">Export</button><button class="btn sm ghost" id="btnImport">Import</button></div>
        </div>
        <input type="file" id="importFile" accept="application/json" hidden>
      </section>

      <section class="tab" id="tab-ship">
        <div class="card">
          <b>Shipping check</b>
          <div class="muted" style="margin-top:4px">Har photo variation ko Meesho panel mein check karke shipping padha jata hai. Shipping sach mein badle tabhi maanein. Agar sab same aaye, to lever packed weight, dimensions aur category hain.</div>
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
          <div class="row" style="margin-top:12px">
            <button class="btn primary" id="btnRun">Generate &amp; Check</button>
            <button class="btn stop" id="btnStop" hidden>Stop</button>
          </div>
          <div class="progress"><div class="bar" id="lpBar"></div></div>
          <div class="muted" id="lpMsg"></div>
        </div>
        <div class="summary" id="lpSummary" hidden></div>
        <div id="lpCards" style="margin-top:8px"></div>
      </section>

      <section class="tab" id="tab-log">
        <div class="row" style="justify-content:flex-end"><button class="btn sm ghost" id="btnCopyLog" style="flex:0 0 auto">Copy log</button></div>
        <div class="log" id="logBox"></div>
      </section>
    </div>
    <div class="toast" id="toast"></div>
  </div>`;
  document.documentElement.appendChild(host);

  const $ = (id) => root.getElementById(id);
  const log = (msg) => {
    const t = new Date().toLocaleTimeString();
    $("logBox").textContent += `[${t}] ${msg}\n`;
    $("logBox").scrollTop = $("logBox").scrollHeight;
  };
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (kind ? " " + kind : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.className = "toast"), 3200);
  }

  // open / hide / tabs
  const setOpen = (open) => {
    $("panel").classList.toggle("open", open);
    $("toggleText").textContent = open ? "Hide" : "Messo";
  };
  $("toggle").addEventListener("click", () => setOpen(!$("panel").classList.contains("open")));
  $("btnHide").addEventListener("click", () => setOpen(false));
  root.querySelectorAll(".seg button").forEach((b) =>
    b.addEventListener("click", () => {
      root.querySelectorAll(".seg button").forEach((x) => x.classList.toggle("on", x === b));
      root.querySelectorAll(".tab").forEach((t) => t.classList.toggle("on", t.id === "tab-" + b.dataset.tab));
    })
  );
  $("btnCopyLog").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("logBox").textContent); toast("Log copy ho gaya.", "ok"); }
    catch (_) { toast("Copy nahi ho paya.", "err"); }
  });

  // =========================================================
  // 1. AUTOLIST
  // =========================================================
  const SKIP_TYPES = ["file", "password", "hidden", "submit", "button", "checkbox", "radio", "search", "image", "reset"];
  const CAND_SEL = '[role="combobox"], [aria-haspopup="listbox"], [class*="select" i], [class*="dropdown" i]';
  const NATIVE_SEL = "input, select, textarea";
  // Per-product values: OFF by default when capturing.
  const OFF_BY_DEFAULT = /price|mrp|sku|stock|inventor|quantity|qty|weight|dimension|length|width|breadth|height|image|photo|size|product name|title|style|identifier|barcode|product id|net quantity/i;
  const PLACEHOLDER = /^(select|choose|enter|search|--|none)\b/i;

  const norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);
  const cleanLabel = (s) => (s || "").replace(/[*ⓘ]/g, "").replace(/\s+/g, " ").replace(/:$/, "").trim();
  const setCap = (t, kind) => toast(t, kind);
  const isVisible = (el) => {
    if (!el || el.closest("#ma-host")) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };

  function nativeLabel(el) {
    const fromLabel = el.labels && el.labels[0] && cleanLabel(el.labels[0].innerText);
    return fromLabel || cleanLabel(el.getAttribute("aria-label")) || "";
  }

  // Geometric label for custom dropdowns / unlabeled inputs: the text sitting
  // immediately LEFT of the control in the same row, else the closest one ABOVE.
  function geometricLabel(ctrl) {
    const cr = ctrl.getBoundingClientRect();
    const cy = cr.top + cr.height / 2;
    let root0 = ctrl;
    for (let i = 0; i < 5 && root0.parentElement; i++) root0 = root0.parentElement;
    let leftBest = null, leftRight = -1e9, aboveBest = null, aboveBottom = -1e9;
    root0.querySelectorAll("*").forEach((e) => {
      if (e === ctrl || ctrl.contains(e) || e.children.length) return;
      if (e.closest(CAND_SEL) || e.closest("#ma-host")) return;
      const t = cleanLabel(e.textContent);
      if (t.length < 2 || t.length > 45 || PLACEHOLDER.test(t)) return;
      if (!isVisible(e)) return;
      const r = e.getBoundingClientRect();
      const ey = r.top + r.height / 2;
      if (r.right <= cr.left + 6 && Math.abs(ey - cy) < Math.max(cr.height, 28)) {
        if (r.right > leftRight) { leftRight = r.right; leftBest = t; }
      } else if (r.bottom <= cr.top + 6 && r.right > cr.left - 40 && r.left < cr.right + 40) {
        if (r.bottom > aboveBottom) { aboveBottom = r.bottom; aboveBest = t; }
      }
    });
    return leftBest || aboveBest || "";
  }

  function labelFor(el) {
    return nativeLabel(el) || geometricLabel(el) || cleanLabel(el.getAttribute("placeholder")) || cleanLabel(el.name) || "";
  }

  function visibleNative() {
    return [...document.querySelectorAll(NATIVE_SEL)].filter(
      (el) =>
        !el.closest("#ma-host") &&
        !SKIP_TYPES.includes((el.type || "").toLowerCase()) &&
        isVisible(el) &&
        !el.disabled &&
        !el.readOnly
    );
  }

  // Custom dropdowns (div-based). Keep only the OUTERMOST matching control.
  function customControls() {
    const cands = [...document.querySelectorAll(CAND_SEL)].filter((el) => {
      if (el.closest("#ma-host") || el.matches(NATIVE_SEL)) return false;
      if (el.querySelector("input:not([type=hidden]), select, textarea")) return false;
      if (!isVisible(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 60 && r.height >= 20 && r.height <= 96 && (el.innerText || "").length <= 90;
    });
    return cands.filter((el) => !cands.some((o) => o !== el && o.contains(el)));
  }

  const customValue = (ctrl) => {
    const t = (ctrl.innerText || "").replace(/\s+/g, " ").trim();
    return PLACEHOLDER.test(t) ? "" : t;
  };

  function nativeValue(el) {
    return el.tagName === "SELECT" ? (el.options[el.selectedIndex] || {}).text || "" : el.value || "";
  }
  const nativeHasValue = (el) => (el.tagName === "SELECT" ? el.selectedIndex > 0 : (el.value || "").trim() !== "");

  // Unified scan: every field we can see, native or custom.
  function scanFields() {
    const out = [];
    visibleNative().forEach((el) => {
      const label = labelFor(el);
      if (!label) return;
      out.push({ el, kind: "native", label, current: nativeValue(el), filled: nativeHasValue(el) });
    });
    customControls().forEach((el) => {
      const label = labelFor(el);
      if (!label) return;
      const cur = customValue(el);
      out.push({ el, kind: "custom", label, current: cur, filled: !!cur });
    });
    return out;
  }

  function setNative(el, value) {
    if (el.tagName === "SELECT") {
      const want = norm(value);
      const opt = [...el.options].find((o) => norm(o.text) === want);
      if (!opt) return false;
      el.value = opt.value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    ["input", "change", "blur"].forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })));
    return true;
  }

  // Open a custom dropdown and click the option whose text matches.
  async function setCustom(ctrl, value) {
    const want = norm(value);
    ctrl.scrollIntoView({ block: "center" });
    await sleep(120);
    ctrl.click();
    await sleep(450);
    const opts = [...document.querySelectorAll('[role="option"], li, [class*="option" i], [class*="item" i]')].filter(
      (o) => !o.closest("#ma-host") && isVisible(o) && o.children.length <= 3 && norm(o.innerText) === want
    );
    if (opts.length) {
      opts[0].click();
      await sleep(350);
      return true;
    }
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await sleep(150);
    return false;
  }

  // ----- review -----
  let reviewItems = [];
  let editingName = null;

  function renderReview() {
    const q = norm($("capSearch").value);
    const box = $("capList");
    box.textContent = "";
    reviewItems
      .filter((it) => !q || norm(it.label).includes(q))
      .forEach((it) => {
        const row = document.createElement("div");
        row.className = "frow";
        const sw = document.createElement("label");
        sw.className = "switch";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = it.checked;
        cb.addEventListener("change", () => { it.checked = cb.checked; updateCount(); });
        const track = document.createElement("span");
        sw.append(cb, track);
        const main = document.createElement("div");
        main.className = "fmain";
        const fl = document.createElement("div");
        fl.className = "fl";
        fl.textContent = it.label;
        if (it.kind === "custom") { const k = document.createElement("span"); k.className = "kind"; k.textContent = "dropdown"; fl.appendChild(k); }
        const fv = document.createElement("div");
        fv.className = "fv";
        fv.textContent = it.value || "(khali)";
        main.append(fl, fv);
        row.append(sw, main);
        box.appendChild(row);
      });
    if (!box.children.length) box.innerHTML = '<div class="empty">Koi field nahi mila.</div>';
    updateCount();
  }
  function updateCount() {
    const on = reviewItems.filter((i) => i.checked).length;
    $("capCount").textContent = `${on} / ${reviewItems.length}`;
  }
  function openReview(items, name, editing) {
    reviewItems = items;
    editingName = editing || null;
    $("tplName").value = name || "";
    $("capSearch").value = "";
    $("capPanel").hidden = false;
    renderReview();
    $("capPanel").scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function closeReview() {
    reviewItems = [];
    editingName = null;
    $("capPanel").hidden = true;
  }

  $("capSearch").addEventListener("input", renderReview);
  $("btnAll").addEventListener("click", () => { reviewItems.forEach((i) => (i.checked = true)); renderReview(); });
  $("btnNone").addEventListener("click", () => { reviewItems.forEach((i) => (i.checked = false)); renderReview(); });
  $("btnCancelCap").addEventListener("click", () => { closeReview(); setCap("Cancel hua."); });

  $("btnSaveTpl").addEventListener("click", async () => {
    const name = $("tplName").value.trim();
    if (!name) return setCap("Template ka naam dein.", "err");
    const chosen = reviewItems.filter((i) => i.checked);
    if (!chosen.length) return setCap("Kam se kam ek field on karein.", "err");
    const all = await store.get("maTemplates", {});
    if (all[name] && name !== editingName && !confirm(`"${name}" pehle se hai. Overwrite karein?`)) return;
    if (editingName && editingName !== name) delete all[editingName];
    const fields = {}, labels = {}, kinds = {};
    chosen.forEach((i) => {
      const key = norm(i.label);
      fields[key] = i.value;
      labels[key] = i.label;
      kinds[key] = i.kind;
    });
    all[name] = { savedAt: Date.now(), fields, labels, kinds };
    await store.set("maTemplates", all);
    closeReview();
    await renderTemplates();
    setCap(`"${name}" save hua (${chosen.length} fields).`, "ok");
    log(`Saved template "${name}" (${chosen.length} fields)`);
  });

  // ----- auto capture -----
  $("btnAuto").addEventListener("click", () => {
    const found = scanFields();
    const seen = new Set();
    const items = [];
    found.forEach((f) => {
      const key = norm(f.label);
      if (!key || seen.has(key) || !f.filled) return;
      seen.add(key);
      items.push({ key, label: f.label, value: f.current, kind: f.kind, checked: !OFF_BY_DEFAULT.test(f.label) });
    });
    const customCount = found.filter((f) => f.kind === "custom").length;
    log(`Auto scan: ${found.length} labelled fields (${customCount} custom dropdowns), ${items.length} filled`);
    found.forEach((f) => log(`  [${f.kind}] ${f.label} = ${f.current || "(empty)"}`));
    if (!items.length) return setCap("Form mein bhara hua field nahi mila. Pehle kuch fields bharein.", "err");
    openReview(items, "", null);
    setCap(`${items.length} fields mile. Select karke Save karein.`, "ok");
  });

  // ----- manual capture -----
  let manualOn = false;
  const picked = new Set();
  const pickStyle = document.createElement("style");
  pickStyle.textContent = ".ma-picked{outline:3px solid #16a34a !important;outline-offset:2px !important;border-radius:6px}";
  document.documentElement.appendChild(pickStyle);
  const MANUAL_EVENTS = ["pointerdown", "mousedown", "mouseup"];
  const fieldAt = (e) => {
    const t = e.target;
    if (!t || !t.closest || t.closest("#ma-host")) return null;
    const hit = t.closest(`${NATIVE_SEL}, ${CAND_SEL}`);
    if (!hit) return null;
    if (SKIP_TYPES.includes((hit.type || "").toLowerCase())) return null;
    return hit;
  };
  function blockEvent(e) {
    if (manualOn && fieldAt(e)) { e.preventDefault(); e.stopPropagation(); }
  }
  function onManualClick(e) {
    if (!manualOn) return;
    const el = fieldAt(e);
    if (!el) return;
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
    $("manualBar").hidden = false;
    setCap("Manual mode on. Fields par tap karke select karein.");
  }
  function stopManual() {
    manualOn = false;
    MANUAL_EVENTS.forEach((t) => document.removeEventListener(t, blockEvent, true));
    document.removeEventListener("click", onManualClick, true);
    $("manualBar").hidden = true;
    picked.forEach((el) => el.classList.remove("ma-picked"));
  }
  $("btnManual").addEventListener("click", startManual);
  $("btnManualCancel").addEventListener("click", () => { stopManual(); picked.clear(); setCap("Manual capture cancel hua."); });
  $("btnManualDone").addEventListener("click", () => {
    const items = [];
    const seen = new Set();
    picked.forEach((el) => {
      const isCustom = !el.matches(NATIVE_SEL);
      const label = labelFor(el);
      const key = norm(label);
      if (!key || seen.has(key)) return;
      seen.add(key);
      items.push({
        key,
        label,
        value: isCustom ? customValue(el) : nativeValue(el),
        kind: isCustom ? "custom" : "native",
        checked: true
      });
    });
    stopManual();
    picked.clear();
    if (!items.length) return setCap("Koi field select nahi hua.", "err");
    openReview(items, "", null);
    setCap(`${items.length} fields select hue. Save karein.`, "ok");
  });

  // ----- plan (what Fill will do) -----
  function planFor(tpl, overwrite) {
    const fields = tpl.fields || {};
    const labels = tpl.labels || {};
    const scanned = scanFields();
    const plan = [];
    const used = new Set();
    scanned.forEach((f) => {
      const key = norm(f.label);
      if (!key || !(key in fields) || used.has(key)) return;
      used.add(key);
      const want = String(fields[key] == null ? "" : fields[key]);
      let status;
      if (!want.trim()) status = "empty";
      else if (norm(f.current) === norm(want)) status = "same";
      else if (f.filled && !overwrite) status = "skip-has-value";
      else if (f.kind === "native" && f.el.tagName === "SELECT" && ![...f.el.options].some((o) => norm(o.text) === norm(want))) status = "no-option";
      else status = "fill";
      plan.push({ el: f.el, kind: f.kind, key, label: labels[key] || f.label, want, status });
    });
    const missing = Object.keys(fields).filter((k) => !used.has(k)).map((k) => labels[k] || k);
    return { plan, missing };
  }

  const STATUS = {
    fill: ["will fill", "ok"],
    filled: ["✓ filled", "ok"],
    same: ["✓ same", "ok"],
    "skip-has-value": ["skipped (filled)", "skip"],
    "no-option": ["option not found", "warn"],
    failed: ["✗ could not set", "bad"],
    empty: ["empty in template", "skip"],
    missing: ["not on form", "bad"]
  };

  function showPlan(plan, missing, headline) {
    const box = $("planBox");
    box.textContent = "";
    box.hidden = false;
    const h = document.createElement("div");
    h.className = "head";
    h.textContent = headline;
    box.appendChild(h);
    plan.forEach((p) => {
      const [txt, cls] = STATUS[p.status] || [p.status, "skip"];
      const ln = document.createElement("div");
      ln.className = "ln";
      const l = document.createElement("span");
      l.textContent = p.label;
      l.style.fontWeight = "600";
      const v = document.createElement("span");
      v.className = "lv";
      v.textContent = p.want || "(khali)";
      const s = document.createElement("span");
      s.className = "st " + cls;
      s.textContent = txt;
      const mid = document.createElement("div");
      mid.style.cssText = "min-width:0;flex:1";
      mid.append(l, document.createElement("br"), v);
      ln.append(mid, s);
      box.appendChild(ln);
    });
    missing.forEach((lbl) => {
      const ln = document.createElement("div");
      ln.className = "ln";
      const l = document.createElement("span");
      l.textContent = lbl;
      const s = document.createElement("span");
      s.className = "st bad";
      s.textContent = STATUS.missing[0];
      ln.append(l, s);
      box.appendChild(ln);
    });
  }

  async function loadTemplate(name) {
    const all = await store.get("maTemplates", {});
    return all[name] || null;
  }

  async function previewTemplate(name) {
    const t = await loadTemplate(name);
    if (!t) return;
    const { plan, missing } = planFor(t, $("capOverwrite").checked);
    showPlan(plan, missing, `Preview: "${name}" (kuch change nahi hua)`);
    setCap("Preview ready. Fill se apply hoga.");
  }

  async function fillTemplate(name) {
    const t = await loadTemplate(name);
    if (!t) return;
    const { plan, missing } = planFor(t, $("capOverwrite").checked);
    let filled = 0;
    for (const p of plan) {
      if (p.status !== "fill") continue;
      let ok = false;
      try {
        ok = p.kind === "custom" ? await setCustom(p.el, p.want) : setNative(p.el, p.want);
      } catch (e) { ok = false; }
      if (ok) { p.status = "filled"; filled++; }
      else p.status = p.kind === "custom" ? "failed" : "no-option";
    }
    const skipped = plan.filter((p) => p.status === "skip-has-value").length;
    showPlan(plan, missing, `"${name}": ${filled} bhare, ${skipped} skip (pehle se bhara), ${missing.length} form par nahi`);
    setCap("Fill ho gaya. Form check karke hi Submit karein.", "ok");
    log(`Fill "${name}": filled ${filled}, skipped ${skipped}, missing ${missing.length}`);
    plan.filter((p) => p.status === "failed" || p.status === "no-option").forEach((p) => log(`  could not set: ${p.label} = ${p.want}`));
  }

  async function editTemplate(name) {
    const t = await loadTemplate(name);
    if (!t) return;
    const items = Object.keys(t.fields || {}).map((k) => ({
      key: k,
      label: (t.labels || {})[k] || k,
      value: t.fields[k],
      kind: (t.kinds || {})[k] || "native",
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

  function mkBtn(label, fn, cls) {
    const b = document.createElement("button");
    b.className = "btn " + (cls || "ghost");
    b.textContent = label;
    b.addEventListener("click", fn);
    return b;
  }

  let tplCache = {};
  async function renderTemplates() {
    tplCache = await store.get("maTemplates", {});
    const q = norm($("tplSearch").value);
    const names = Object.keys(tplCache)
      .filter((n) => !q || norm(n).includes(q))
      .sort((a, b) => (tplCache[b].savedAt || 0) - (tplCache[a].savedAt || 0));
    $("tplCount").textContent = String(Object.keys(tplCache).length);
    const box = $("tplList");
    box.textContent = "";
    if (!names.length) {
      const m = document.createElement("div");
      m.className = "empty";
      m.textContent = Object.keys(tplCache).length
        ? "Koi template match nahi hua."
        : "Abhi koi template nahi. Auto ya Manual capture se banayein.";
      box.appendChild(m);
      return;
    }
    names.forEach((name) => {
      const t = tplCache[name];
      const n = Object.keys(t.fields || {}).length;
      const dd = Object.values(t.kinds || {}).filter((k) => k === "custom").length;
      const card = document.createElement("div");
      card.className = "tplcard";
      const top = document.createElement("div");
      top.className = "t";
      const nm = document.createElement("span");
      nm.textContent = name;
      top.append(nm, mkBtn("✕", () => deleteTemplate(name), "danger sm"));
      const chips = document.createElement("div");
      chips.className = "chips";
      [`${n} fields`, dd ? `${dd} dropdowns` : null, new Date(t.savedAt || 0).toLocaleDateString("en-IN")]
        .filter(Boolean)
        .forEach((c) => { const s = document.createElement("span"); s.className = "chip"; s.textContent = c; chips.appendChild(s); });
      const acts = document.createElement("div");
      acts.className = "acts";
      acts.append(
        mkBtn("⚡ Fill", () => fillTemplate(name), "primary sm"),
        mkBtn("Preview", () => previewTemplate(name), "ghost sm"),
        mkBtn("Edit", () => editTemplate(name), "ghost sm")
      );
      card.append(top, chips, acts);
      box.appendChild(card);
    });
  }
  $("tplSearch").addEventListener("input", renderTemplates);

  // ----- export / import -----
  $("btnExport").addEventListener("click", async () => {
    const all = await store.get("maTemplates", {});
    const blob = new Blob([JSON.stringify(all, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "messo-autolist-templates.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    setCap("Templates export ho gaye.", "ok");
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
      setCap(`${n} templates import hue.`, "ok");
    } catch (_) {
      setCap("Ye file sahi templates JSON nahi hai.", "err");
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
  const baseName = () => frontName.replace(/\.[^.]+$/, "") || "front";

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

  // Accept a value only after a settle time and once stable for 1.5 s.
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
      card.className = "scard" + (idx === 0 && !r.original ? " best" : "");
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
      body.className = "body2";
      const title = document.createElement("div");
      title.className = "title";
      title.textContent = r.label;
      const sub = document.createElement("div");
      sub.className = "sub";
      const d = MA.delta(r.shipping, baseline);
      sub.textContent = `#${idx + 1} lowest` + (r.original ? " · original" : d == null ? "" : d === 0 ? " · same as original" : ` · ${d > 0 ? "+" : ""}₹${d} vs original`);
      const links = document.createElement("div");
      links.className = "links";
      const prev = document.createElement("a");
      prev.href = r.url; prev.target = "_blank"; prev.rel = "noopener"; prev.textContent = "Preview";
      const dl = document.createElement("a");
      dl.href = r.url; dl.download = `${baseName()}-${r.id}.jpg`; dl.textContent = "Download";
      const apply = document.createElement("button");
      apply.className = "apply"; apply.textContent = "Apply";
      apply.addEventListener("click", () => applyResult(r));
      links.append(prev, dl, apply);
      body.append(title, sub, links);
      card.append(wrap, body);
      box.appendChild(card);
    });
    if (!ranked.length) {
      const none = document.createElement("div");
      none.className = "empty";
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
    s.hidden = false;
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
    $("btnStop").hidden = !on;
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
        uploadFile(input, blob, `${baseName()}-${v.id}.jpg`);
        r.shipping = await waitForShipping(waitMs);
        log(`${v.id} (${v.label}): ₹${r.shipping ?? "not read"}`);
      } catch (e) {
        r.error = String((e && e.message) || e);
        log(`Error on ${v.id}: ${r.error}`);
      }
      lastResults.push(r);
      renderCards();
      renderSummary(false);

      // Early stop: first 6 identical to the original => framing has no effect here.
      const base = baselineShip();
      if (i === 5 && base != null && lastResults.every((x) => x.shipping === base)) {
        log(`Early stop: 6 variations sab ₹${base} par aaye.`);
        setMsg(`6 variations ne shipping nahi badli (₹${base}). Baaki skip kiye.`);
        break;
      }
    }

    // Always put the TRUE original photo back, even after stop or error.
    if (frontBlob) uploadFile(input, frontBlob, frontName);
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

  function applyResult(r) {
    if (!r.blob) return setMsg("Ye variation ka data nahi hai, dobara check karein.");
    const input = findFileInput();
    if (!input) return setMsg("Photo input nahi mila.");
    uploadFile(input, r.blob, `${baseName()}-${r.id}.jpg`);
    setMsg(`Applied: ${r.label}. Form check karke hi Submit karein.`);
    log(`Applied variation ${r.id} (₹${r.shipping})`);
    toast("Photo laga di gayi.", "ok");
  }

  // ---------- init ----------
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
    log(`Messo Automation v${VERSION} ready`);
  })();
})();
