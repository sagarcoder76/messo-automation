/*
 * Messo Automation — content script
 * Runs on supplier.meesho.com (capture + autofill + least-price-image tester)
 * and on meesho.com product pages (research lens).
 *
 * Design rules (same safety line as the tools it is modelled on):
 *  - NEVER clicks Submit/Publish. You review the filled form and submit yourself.
 *  - NEVER changes declared weight, dimensions or category.
 *  - Templates live in chrome.storage.local on YOUR computer. Nothing is uploaded.
 */
(function () {
  "use strict";
  if (window.__messoAutomationInstalled) return;
  window.__messoAutomationInstalled = true;

  const IS_SUPPLIER = location.hostname.includes("supplier");
  const IS_PRODUCT_SITE = !IS_SUPPLIER && location.hostname.includes("meesho");
  const STORE_KEY = "messo_templates_v1";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  const keyOf = (s) => norm(s).replace(/ /g, "_");

  /* ---------------------------------------------------------- storage */
  const store = {
    async get() {
      const o = await chrome.storage.local.get(STORE_KEY);
      return o[STORE_KEY] || {};
    },
    async set(v) {
      await chrome.storage.local.set({ [STORE_KEY]: v });
    },
  };

  /* ---------------------------------------------------------- logging */
  let logEl = null;
  function log(msg) {
    if (!logEl) return;
    const t = new Date().toLocaleTimeString("en-IN", { hour12: false });
    logEl.textContent += `[${t}] ${msg}\n`;
    logEl.scrollTop = logEl.scrollHeight;
  }

  /* ------------------------------------------------- field fingerprinting
   * Meesho forms are React + custom dropdowns. A field is identified by
   * several hints (label/id/name/placeholder/row-header) so the same field
   * can be found again on the next catalog even if one hint changes.       */
  function isVisible(el) {
    if (!el || el.disabled) return false;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none";
  }

  function rowHeader(el) {
    // Size-price grids: first cell of the row (e.g. "M") disambiguates
    // repeated "Price" inputs, one per size.
    const tr = el.closest("tr");
    if (tr) {
      const first = tr.querySelector("th,td");
      const t = first ? norm(first.textContent).slice(0, 24) : "";
      if (t && !/^(price|mrp|inventory|sku|size)$/.test(t)) return t;
    }
    return "";
  }

  function labelOf(el) {
    const aria = el.getAttribute("aria-label");
    if (aria && aria.trim()) return aria.trim();
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const t = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id))
        .filter(Boolean)
        .map((n) => n.textContent)
        .join(" ")
        .trim();
      if (t) return t;
    }
    if (el.id) {
      const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lab && norm(lab.textContent)) return lab.textContent.trim();
    }
    const wrapLab = el.closest("label");
    if (wrapLab && norm(wrapLab.textContent)) {
      // closest label often wraps the control plus its caption
      const clone = wrapLab.cloneNode(true);
      clone.querySelectorAll("input,select,textarea,button").forEach((n) => n.remove());
      const t = clone.textContent.trim();
      if (t) return t;
    }
    // Walk up a few ancestors looking for a short label-like sibling text.
    let node = el.parentElement;
    for (let i = 0; i < 4 && node; i++, node = node.parentElement) {
      const lab = node.querySelector(":scope > label, :scope > span, :scope > div > label");
      if (lab && norm(lab.textContent) && lab.textContent.length < 80 && !lab.contains(el)) {
        return lab.textContent.trim();
      }
    }
    if (el.placeholder && el.placeholder.trim()) return el.placeholder.trim();
    if (el.name) return el.name;
    if (el.id) return el.id;
    return "";
  }

  function kindOf(el) {
    if (el.tagName === "SELECT") return "select";
    if (el.getAttribute("role") === "combobox") return "combobox";
    if (el.tagName === "TEXTAREA") return "textarea";
    const t = (el.getAttribute("type") || "text").toLowerCase();
    if (t === "checkbox") return "checkbox";
    if (t === "radio") return "radio";
    if (t === "number") return "number";
    return "text";
  }

  function collectFields() {
    const els = $$("input, textarea, select, [role='combobox']")
      .filter((el) => {
        if (!isVisible(el)) return false;
        const t = (el.getAttribute("type") || "").toLowerCase();
        return !["hidden", "password", "file", "submit", "button", "search"].includes(t);
      })
      .filter((el) => !(el.closest("#ma-panel") || el.closest("#ma-lens")));

    return els.map((el) => {
      const kind = kindOf(el);
      let value = "";
      let options = null;
      if (kind === "select") {
        value = el.options[el.selectedIndex] ? el.options[el.selectedIndex].text.trim() : "";
        options = Array.from(el.options).map((o) => o.text.trim()).filter(Boolean);
      } else if (kind === "combobox") {
        value = (el.textContent || "").trim();
      } else if (kind === "checkbox" || kind === "radio") {
        value = el.checked ? el.value || "true" : "";
      } else {
        value = el.value || "";
      }
      const lab = labelOf(el);
      const row = rowHeader(el);
      const fullLabel = row && kind !== "checkbox" && kind !== "radio" ? `${lab} (${row})` : lab;
      return {
        key: keyOf(fullLabel || el.name || el.id || kind),
        label: fullLabel,
        kind,
        value: String(value),
        options,
        id: el.id || "",
        name: el.name || "",
        placeholder: el.placeholder || "",
        ariaLabel: el.getAttribute("aria-label") || "",
        tag: el.tagName.toLowerCase(),
      };
    });
  }

  /* ---------------------------------------------------------- capture */
  async function captureTemplate(name) {
    const all = collectFields();
    const fields = all.filter((f) => f.value !== "" && norm(f.label));
    if (!fields.length) {
      log("Capture: no filled fields found. Fill the form first, then capture.");
      return null;
    }
    const templates = await store.get();
    const id = keyOf(name) || `template_${Date.now()}`;
    templates[id] = {
      id,
      name: name || id,
      createdAt: new Date().toISOString(),
      sourceUrl: location.origin + location.pathname,
      fields,
    };
    await store.set(templates);
    log(`Captured template "${templates[id].name}" — ${fields.length} field(s) saved on this computer.`);
    return templates[id];
  }

  /* ------------------------------------------------------------- fill */
  function findElementFor(field) {
    const pool = $$("input, textarea, select, [role='combobox']").filter(
      (el) =>
        isVisible(el) &&
        !el.closest("#ma-panel") &&
        !["hidden", "password", "file", "submit", "button", "search"].includes(
          (el.getAttribute("type") || "").toLowerCase()
        )
    );
    const wantKind = field.kind;
    const compatible = (el) => {
      const k = kindOf(el);
      if (wantKind === "text" || wantKind === "number" || wantKind === "textarea") {
        return ["text", "number", "textarea"].includes(k) || (k === "combobox" && wantKind === "text" && !field.options);
      }
      if (wantKind === "select") return k === "select";
      if (wantKind === "combobox") return k === "combobox" || k === "select";
      if (wantKind === "checkbox") return k === "checkbox";
      if (wantKind === "radio") return k === "radio";
      return true;
    };
    const cands = pool.filter(compatible);
    // 1) exact id/name
    let hit =
      cands.find((el) => field.id && el.id === field.id) ||
      cands.find((el) => field.name && el.name === field.name && norm(labelOf(el)) === norm(field.label));
    // 2) exact label
    if (!hit) hit = cands.find((el) => norm(labelOf(el)) === norm(field.label));
    // 3) label + row header (size grids)
    if (!hit) {
      hit = cands.find((el) => {
        const l = norm(labelOf(el));
        const r = norm(rowHeader(el));
        return norm(field.label).includes(l) && r && norm(field.label).includes(r);
      });
    }
    // 4) includes either way
    if (!hit) {
      hit = cands.find((el) => {
        const l = norm(labelOf(el));
        return l && (norm(field.label).includes(l) || l.includes(norm(field.label)));
      });
    }
    return hit || null;
  }

  function setNativeValue(el, value) {
    // React-safe setter: plain el.value = x does not update React state.
    const proto =
      el.tagName === "TEXTAREA"
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
  }

  function fireEvents(el, kind) {
    const opts = { bubbles: true, cancelable: true };
    if (kind === "select" || kind === "checkbox" || kind === "radio") {
      el.dispatchEvent(new Event("input", opts));
      el.dispatchEvent(new Event("change", opts));
    } else {
      el.dispatchEvent(new InputEvent("input", { ...opts, data: el.value, inputType: "insertText" }));
      el.dispatchEvent(new Event("change", opts));
    }
    el.dispatchEvent(new FocusEvent("blur", opts));
    el.dispatchEvent(new FocusEvent("focusout", opts));
  }

  function flash(el) {
    el.classList.add("ma-flash");
    setTimeout(() => el.classList.remove("ma-flash"), 1600);
    try {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
    } catch (e) {
      /* noop */
    }
  }

  async function fillCombobox(el, field) {
    el.focus();
    el.click();
    await sleep(450);
    const want = norm(field.value);
    const opts = $$("[role='option'], [role='listbox'] *, [data-value]").filter(
      (o) => isVisible(o) && norm(o.textContent) === want && o.textContent.length < 80
    );
    const target = opts[0] || $$("[role='option']").find((o) => isVisible(o) && norm(o.textContent).includes(want));
    if (!target) return false;
    target.click();
    await sleep(200);
    return true;
  }

  async function fillFromTemplate(tpl) {
    if (!tpl) return;
    let filled = 0;
    const missed = [];
    log(`Autofill "${tpl.name}": ${tpl.fields.length} field(s)… (Submit NOT pressed)`);
    for (const field of tpl.fields) {
      const el = findElementFor(field);
      if (!el) {
        missed.push(`${field.label} — element not found on this form`);
        continue;
      }
      try {
        if (field.kind === "select") {
          const opt = Array.from(el.options).find(
            (o) => norm(o.text) === norm(field.value) || String(o.value) === String(field.value)
          );
          if (!opt) {
            missed.push(`${field.label} — option "${field.value}" not in Meesho's list`);
            continue;
          }
          el.value = opt.value;
          fireEvents(el, "select");
        } else if (field.kind === "combobox") {
          const ok = await fillCombobox(el, field);
          if (!ok) {
            missed.push(`${field.label} — dropdown option "${field.value}" not clicked`);
            continue;
          }
        } else if (field.kind === "checkbox" || field.kind === "radio") {
          const should = field.value !== "";
          if (el.checked !== should) el.click();
          fireEvents(el, field.kind);
        } else {
          setNativeValue(el, field.value);
          fireEvents(el, "text");
        }
        flash(el);
        filled++;
      } catch (e) {
        missed.push(`${field.label} — ${e.message}`);
      }
      await sleep(60);
    }
    log(`Done: ${filled} filled${missed.length ? `, ${missed.length} missed (see below)` : ""}. Review every field, upload photos, then press Meesho's Submit yourself.`);
    missed.forEach((m) => log("  ✗ " + m));
    return { filled, missed };
  }

  /* ------------------------------------------- least-price-image tester
   * Generates variants of the front photo (same photo, framing only),
   * applies each to the real file input, and reads the shipping figure
   * the panel shows. Weight/category are never touched.                 */
  const tester = {
    variants: [], // {id,label,blob,url,shipping}
    originalShipping: null,
  };

  function frontFileInput() {
    const inputs = $$("input[type='file']").filter((el) => !el.closest("#ma-panel"));
    return inputs.find((el) => isVisible(el)) || inputs[0] || null;
  }

  function readShippingFromPage() {
    // Leaf elements mentioning shipping + a ₹ amount, e.g.
    // "Shipping (added separately) ₹92". Best (closest) match wins.
    const leaves = $$("body *").filter(
      (el) =>
        el.children.length === 0 &&
        isVisible(el) &&
        /shipping/i.test(el.textContent || "") &&
        /₹\s*[\d,]+/.test(el.textContent || "")
    );
    const scored = leaves
      .map((el) => {
        const m = (el.textContent || "").match(/₹\s*([\d][\d,]*)/);
        const amount = m ? parseInt(m[1].replace(/,/g, ""), 10) : null;
        const nearPrice = /added separately|customer price|breakdown/i.test(el.textContent || "") ? 0 : 1;
        return { amount, text: el.textContent.trim().slice(0, 120), nearPrice };
      })
      .filter((x) => x.amount !== null)
      .sort((a, b) => a.nearPrice - b.nearPrice);
    return scored[0] || null;
  }

  function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  function canvasToBlob(canvas, type) {
    return new Promise((resolve) => canvas.toBlob(resolve, type || "image/jpeg", 0.92));
  }

  async function generateVariants() {
    const input = frontFileInput();
    const file = input && input.files && input.files[0];
    if (!file) {
      log("Image tester: upload your front photo in the Meesho form first, then click Generate variants.");
      return;
    }
    if (/^messo-/.test(file.name)) {
      log(`Heads-up: current front image "${file.name}" looks like a generated variant. For a clean baseline, re-upload your ORIGINAL photo first, read its shipping, then generate.`);
    }
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    const img = await loadImage(dataUrl);
    const W = img.naturalWidth || img.width;
    const H = img.naturalHeight || img.height;

    const specs = [
      { id: "original", label: "Original (baseline)", make: (c) => { c.width = W; c.height = H; c.getContext("2d").drawImage(img, 0, 0); } },
      { id: "crop8", label: "Tight crop 8%", make: (c) => { c.width = Math.round(W * 0.84); c.height = Math.round(H * 0.84); c.getContext("2d").drawImage(img, -W * 0.08, -H * 0.08); } },
      { id: "pad-white-16", label: "White pad 16px", pad: 16, bg: "#ffffff" },
      { id: "pad-white-32", label: "White pad 32px", pad: 32, bg: "#ffffff" },
      { id: "pad-white-64", label: "White pad 64px", pad: 64, bg: "#ffffff" },
      { id: "pad-grey-32", label: "Light-grey pad 32px", pad: 32, bg: "#f1f5f9" },
      { id: "square-1x1", label: "Padded to 1:1 square", square: true, bg: "#ffffff" },
    ];

    tester.variants = [];
    for (const spec of specs) {
      const c = document.createElement("canvas");
      if (spec.make) {
        spec.make(c);
      } else {
        const pad = spec.pad || 0;
        if (spec.square) {
          const s = Math.max(W, H);
          c.width = s; c.height = s;
          const ctx = c.getContext("2d");
          ctx.fillStyle = spec.bg; ctx.fillRect(0, 0, s, s);
          ctx.drawImage(img, (s - W) / 2, (s - H) / 2);
        } else {
          c.width = W + pad * 2; c.height = H + pad * 2;
          const ctx = c.getContext("2d");
          ctx.fillStyle = spec.bg; ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, pad, pad);
        }
      }
      const blob = await canvasToBlob(c, "image/jpeg");
      if (blob) {
        tester.variants.push({
          id: spec.id,
          label: spec.label,
          blob,
          url: URL.createObjectURL(blob),
          filename: `messo-${spec.id}.jpg`,
          shipping: spec.id === "original" ? tester.originalShipping : null,
        });
      }
    }
    renderVariants();
    log(`Tester: ${tester.variants.length} variant(s) ready. For each: click "Use in form" (or Download + upload manually), wait for the panel to update, then "Read shipping & record".`);
  }

  async function applyVariant(variant) {
    const input = frontFileInput();
    if (!input) {
      log("Tester: no front-image upload control found on this page.");
      return;
    }
    try {
      const file = new File([variant.blob], variant.filename, { type: "image/jpeg" });
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      log(`Applied "${variant.label}" via the real upload control. Wait ~2s for Meesho to recalculate, then click Read shipping.`);
    } catch (e) {
      log(`Could not set the upload control directly (${e.message}). Use Download on the variant, then upload it manually in the form.`);
    }
  }

  function recordShipping(variant) {
    const seen = readShippingFromPage();
    if (!seen) {
      log("Tester: could not find a shipping ₹ figure on the page. Make sure the price-breakdown section is visible, then retry.");
      return;
    }
    variant.shipping = seen.amount;
    if (variant.id === "original") tester.originalShipping = seen.amount;
    log(`"${variant.label}" → panel shipping ${seen.text}`);
    renderVariants();
  }

  function bestVariant() {
    const priced = tester.variants.filter((v) => typeof v.shipping === "number");
    if (!priced.length) return null;
    return priced.reduce((a, b) => (b.shipping < a.shipping ? b : a));
  }

  /* ----------------------------------------------------- sidebar UI */
  let panelEl = null;
  let variantListEl = null;

  function el(html) {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  async function renderTemplateList(listEl, selectEl) {
    const templates = await store.get();
    const entries = Object.values(templates).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    listEl.innerHTML = "";
    selectEl.innerHTML = `<option value="">— choose a template —</option>`;
    entries.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.id;
      opt.textContent = `${t.name} (${t.fields.length} fields)`;
      selectEl.appendChild(opt);
      const li = document.createElement("li");
      li.innerHTML = `<div style="flex:1;min-width:0"><b></b><small></small></div>`;
      li.querySelector("b").textContent = t.name;
      li.querySelector("small").textContent = `${t.fields.length} fields · ${new Date(t.createdAt).toLocaleDateString("en-IN")}`;
      const fillBtn = document.createElement("button");
      fillBtn.className = "ma-btn ma-primary";
      fillBtn.textContent = "Fill";
      fillBtn.onclick = () => fillFromTemplate(t);
      const delBtn = document.createElement("button");
      delBtn.className = "ma-btn ma-danger";
      delBtn.textContent = "Delete";
      delBtn.onclick = async () => {
        const all = await store.get();
        delete all[t.id];
        await store.set(all);
        renderTemplateList(listEl, selectEl);
        log(`Deleted template "${t.name}".`);
      };
      li.append(fillBtn, delBtn);
      listEl.appendChild(li);
    });
    if (!entries.length) {
      listEl.innerHTML = `<li style="border-style:dashed;color:#64748b">No templates yet. Fill a catalog once, name it, click Capture.</li>`;
    }
  }

  function renderVariants() {
    if (!variantListEl) return;
    const best = bestVariant();
    variantListEl.innerHTML = "";
    tester.variants.forEach((v) => {
      const row = el(`<div class="ma-variant ${best && v.id === best.id ? "ma-best" : ""}">
        <img alt="">
        <div class="ma-vmeta"><b></b><small></small></div>
      </div>`);
      row.querySelector("img").src = v.url;
      row.querySelector("b").innerHTML = "";
      row.querySelector("b").textContent = v.label + (best && v.id === best.id ? "" : "");
      row.querySelector("small").textContent =
        typeof v.shipping === "number" ? `Panel shipping: ₹${v.shipping}` : "Not measured yet";
      if (best && v.id === best.id) {
        const badge = document.createElement("span");
        badge.className = "ma-badge";
        badge.textContent = "LOWEST";
        row.querySelector("b").appendChild(badge);
      }
      const btns = document.createElement("div");
      btns.className = "ma-row";
      btns.style.marginTop = "6px";
      const useBtn = document.createElement("button");
      useBtn.className = "ma-btn ma-primary";
      useBtn.textContent = "Use in form";
      useBtn.onclick = () => applyVariant(v);
      const readBtn = document.createElement("button");
      readBtn.className = "ma-btn";
      readBtn.textContent = "Read shipping & record";
      readBtn.onclick = () => recordShipping(v);
      const dl = document.createElement("a");
      dl.className = "ma-btn";
      dl.href = v.url;
      dl.download = v.filename;
      dl.textContent = "Download";
      btns.append(useBtn, readBtn, dl);
      row.querySelector(".ma-vmeta").appendChild(btns);
      variantListEl.appendChild(row);
    });
    if (best && typeof tester.originalShipping === "number" && best.id !== "original") {
      const saved = tester.originalShipping - best.shipping;
      log(`Lowest so far: "${best.label}" at ₹${best.shipping} (original ₹${tester.originalShipping}${saved > 0 ? `, saving ₹${saved}/order on the panel figure` : ""}). Final charge is Meesho/courier's decision — keep weight honest.`);
    }
  }

  function buildSidebar() {
    if ($("#ma-panel")) return;
    const tab = el(`<button id="ma-tab" title="Messo Automation">⚡ MESSO AUTO</button>`);
    tab.onclick = () => panelEl && panelEl.classList.toggle("ma-open");
    document.body.appendChild(tab);

    panelEl = el(`<aside id="ma-panel" aria-label="Messo Automation panel">
      <div class="ma-head">
        <div class="ma-logo">M</div>
        <div><h1>Messo Automation<small>Capture · Autofill · Least-price image</small></h1></div>
        <button class="ma-btn ma-primary" id="ma-open-dash" title="Open the combined dashboard (listing, photo studio, profit, bulk, lens)">🎛 Dashboard</button>
        <button class="ma-btn" id="ma-close">✕</button>
      </div>
      <section class="ma-sec" id="ma-sec-templates">
        <h2>1 · Capture &amp; Autofill</h2>
        <p>Fill a catalog once by hand → Capture saves it as a template (per category). On the next product, one-click Fill replays it. Stored only on this computer.</p>
        <label for="ma-tpl-name">Template name (e.g. Printed Kurti — Cotton)</label>
        <input class="ma-input" id="ma-tpl-name" placeholder="Printed Kurti — Cotton">
        <div class="ma-row" style="margin-top:9px">
          <button class="ma-btn ma-primary" id="ma-capture">📥 Capture this form</button>
          <button class="ma-btn" id="ma-scan">🔍 Scan fields (preview)</button>
        </div>
        <label for="ma-tpl-select">Saved templates</label>
        <select class="ma-select" id="ma-tpl-select"></select>
        <ul class="ma-list" id="ma-tpl-list"></ul>
        <div class="ma-row" style="margin-top:10px">
          <button class="ma-btn" id="ma-export">⬇ Export JSON</button>
          <label class="ma-btn" for="ma-import" style="display:inline-block;margin:0">⬆ Import JSON</label>
          <input type="file" id="ma-import" accept=".json,application/json" hidden>
        </div>
        <div class="ma-warn">Autofill never presses Submit and never uploads photos by itself (except the image tester below, only when you click “Use in form”). Review every field — title, price, sizes — before submitting.</div>
      </section>
      <section class="ma-sec" id="ma-sec-tester">
        <h2>2 · Least-Price Image Tester</h2>
        <p>Tests framing variants of your front photo against the panel's own shipping figure. Same photo, same weight, same category — only the image changes.</p>
        <div class="ma-row">
          <button class="ma-btn ma-primary" id="ma-gen">Generate variants</button>
          <button class="ma-btn" id="ma-read-orig">Read current shipping</button>
        </div>
        <div id="ma-variants"></div>
        <div class="ma-warn">⚠️ Panel shipping is an estimate at listing time. Final charge = courier's measured slab (dead vs volumetric weight). Never lower the declared weight. Borders/pads on image 1 can fail Meesho image QC — if a variant looks wrong, keep the original.</div>
      </section>
      <section class="ma-sec">
        <h2>Log</h2>
        <div class="ma-log" id="ma-log">Ready. Tip: on a fresh catalog, fill one product by hand, then Capture.</div>
      </section>
    </aside>`);
    document.body.appendChild(panelEl);
    logEl = $("#ma-log");
    variantListEl = $("#ma-variants");

    $("#ma-close").onclick = () => panelEl.classList.remove("ma-open");
    $("#ma-open-dash").onclick = () => {
      try {
        window.open(chrome.runtime.getURL("dashboard.html"), "_blank");
      } catch (e) {
        log("Could not open dashboard from here — click the Messo toolbar icon → Open Combined Dashboard.");
      }
    };
    const listEl = $("#ma-tpl-list");
    const selectEl = $("#ma-tpl-select");
    renderTemplateList(listEl, selectEl);

    $("#ma-capture").onclick = async () => {
      const name = $("#ma-tpl-name").value.trim();
      await captureTemplate(name);
      renderTemplateList(listEl, selectEl);
    };
    $("#ma-scan").onclick = () => {
      const fields = collectFields();
      log(`Scan found ${fields.length} visible field(s):`);
      fields.slice(0, 40).forEach((f) => log(`  • ${f.label || f.key} [${f.kind}] = ${JSON.stringify(f.value).slice(0, 60)}`));
      if (fields.length > 40) log(`  …and ${fields.length - 40} more`);
    };
    $("#ma-export").onclick = async () => {
      const templates = await store.get();
      const blob = new Blob([JSON.stringify(templates, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "messo-templates.json";
      a.click();
      log("Templates exported as JSON (contains your GST/HSN/prices — keep the file private).");
    };
    $("#ma-import").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const current = await store.get();
        const incoming = data.fields ? { [data.id || keyOf(data.name)]: data } : data;
        Object.assign(current, incoming);
        await store.set(current);
        renderTemplateList(listEl, selectEl);
        log(`Imported ${Object.keys(incoming).length} template(s).`);
      } catch (err) {
        log(`Import failed: ${err.message}`);
      }
    };
    $("#ma-gen").onclick = generateVariants;
    $("#ma-read-orig").onclick = () => {
      const seen = readShippingFromPage();
      if (!seen) {
        log("No shipping ₹ figure found on the page yet. Open/expand the price-breakdown section after uploading the front image.");
        return;
      }
      tester.originalShipping = seen.amount;
      log(`Current panel shipping: ${seen.text}`);
      const orig = tester.variants.find((v) => v.id === "original");
      if (orig) recordShipping(orig);
    };

    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "messo-toggle") panelEl.classList.toggle("ma-open");
    });
  }

  /* ------------------------------------------------- product-page lens
   * Shows only what the page actually shows, labelled by source.
   * Orders/revenue estimates are NOT invented: if Meesho's page data
   * does not contain them, we say "Unavailable".                        */
  function parseJsonLd() {
    const out = {};
    $$('script[type="application/ld+json"]').forEach((s) => {
      try {
        const j = JSON.parse(s.textContent);
        const item = Array.isArray(j) ? j[0] : j;
        if (item && item.offers) out.price = item.offers.price;
        if (item && item.aggregateRating) {
          out.rating = item.aggregateRating.ratingValue;
          out.reviewCount = item.aggregateRating.reviewCount;
        }
        if (item && item.name) out.title = item.name;
      } catch (e) {
        /* ignore */
      }
    });
    return out;
  }

  function deepFind(obj, keys, depth) {
    if (!obj || depth > 6 || typeof obj !== "object") return undefined;
    for (const k of keys) {
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") return obj[k];
    }
    for (const v of Object.values(obj)) {
      const hit = deepFind(v, keys, depth + 1);
      if (hit !== undefined) return hit;
    }
    return undefined;
  }

  function buildLens() {
    if (!IS_PRODUCT_SITE || $("#ma-lens")) return;
    const ld = parseJsonLd();
    let nextData = null;
    const nd = $("#__NEXT_DATA__");
    if (nd) {
      try {
        nextData = JSON.parse(nd.textContent);
      } catch (e) {
        /* ignore */
      }
    }
    const title =
      ld.title ||
      ($("h1") ? $("h1").textContent.trim() : "") ||
      document.title.replace(/\s*\|\s*Meesho.*$/i, "").trim();

    let price = ld.price || (nextData && deepFind(nextData, ["price", "discountedPrice", "offerPrice"], 0));
    if (!price) {
      const m = document.body.innerText.match(/₹\s*([\d][\d,]*)/);
      price = m ? m[1] : null;
    }
    let rating = ld.rating || null;
    let reviews = ld.reviewCount || null;
    if (!rating) {
      const leaf = $$("body *").find(
        (e) => e.children.length === 0 && /^\d\.\d$/.test((e.textContent || "").trim())
      );
      if (leaf) rating = leaf.textContent.trim();
    }
    const orders =
      (nextData && deepFind(nextData, ["soldBySellerCount", "totalOrders", "ordersCount", "soldCount"], 0)) || null;

    const images = Array.from(
      new Set(
        $$("img")
          .map((i) => i.currentSrc || i.src)
          .filter((s) => s && !s.startsWith("data:") && /meesho|product|image/i.test(s))
      )
    ).slice(0, 8);

    const fmt = (v) => (v === null || v === undefined || v === "" ? "—" : v);
    const row = (label, value, src, srcClass) =>
      `<tr><td>${label}</td><td>${fmt(value)}<span class="ma-src ${srcClass}">${src}</span></td></tr>`;

    const lens = el(`<div id="ma-lens">
      <h3>🔎 Messo Automation Lens <small style="color:#64748b;font-weight:400">(estimates labelled — not official Meesho data)</small></h3>
      <table>
        ${row("Title", title, title ? "Shown" : "Unavailable", title ? "shown" : "unavail")}
        ${row("Listing price", price ? `₹${String(price).replace(/^₹/, "")}` : null, price ? "Shown" : "Unavailable", price ? "shown" : "unavail")}
        ${row("Average rating", rating, rating ? "Shown" : "Unavailable", rating ? "shown" : "unavail")}
        ${row("Rating / review count", reviews ? `${reviews} ratings` : null, reviews ? "Shown" : "Unavailable", reviews ? "shown" : "unavail")}
        ${row("Orders (page data)", orders, orders ? "Shown" : "Unavailable", orders ? "shown" : "unavail")}
        ${row("Est. orders/day & revenue", null, "Unavailable — not invented", "unavail")}
      </table>
      <div class="ma-imggrid"></div>
      <div class="ma-row">
        <button class="ma-btn ma-primary" id="ma-lens-copy">Copy listing info</button>
        <button class="ma-btn" id="ma-lens-seed">Save title/price as template seed</button>
      </div>
      <p style="margin:8px 0 0;color:#64748b;font-size:11px">Competitor clones of this panel estimate orders from hidden signals + review multipliers. We show "Unavailable" instead of a guessed number.</p>
    </div>`);

    const grid = lens.querySelector(".ma-imggrid");
    images.forEach((src, i) => {
      const fig = document.createElement("figure");
      const img = document.createElement("img");
      img.src = src;
      img.alt = `Product photo ${i + 1}`;
      const cap = document.createElement("figcaption");
      const a = document.createElement("a");
      a.href = src;
      a.target = "_blank";
      a.rel = "noopener";
      a.download = "";
      a.textContent = `photo ${i + 1} ⬇`;
      cap.appendChild(a);
      fig.append(img, cap);
      grid.appendChild(fig);
    });

    lens.querySelector("#ma-lens-copy").onclick = async () => {
      const text = `${title}\nPrice: ${price ? "₹" + price : "—"}\nRating: ${rating || "—"} (${reviews || "?"} ratings)\nPhotos:\n${images.join("\n")}`;
      try {
        await navigator.clipboard.writeText(text);
        lens.querySelector("#ma-lens-copy").textContent = "Copied ✓";
      } catch (e) {
        /* clipboard unavailable */
      }
    };
    lens.querySelector("#ma-lens-seed").onclick = async () => {
      const templates = await store.get();
      const id = `lens_seed_${Date.now()}`;
      templates[id] = {
        id,
        name: `Lens seed: ${String(title).slice(0, 36)}`,
        createdAt: new Date().toISOString(),
        sourceUrl: location.href,
        fields: [
          { key: "product_name", label: "Product Name", kind: "text", value: String(title || ""), id: "", name: "", placeholder: "", ariaLabel: "", tag: "input" },
          ...(price ? [{ key: "price", label: "Price", kind: "number", value: String(price), id: "", name: "", placeholder: "", ariaLabel: "", tag: "input" }] : []),
        ],
      };
      await store.set(templates);
      lens.querySelector("#ma-lens-seed").textContent = "Saved ✓ (open supplier panel to fill)";
    };

    const anchor = $("h1") || $("main") || document.body.firstElementChild;
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(lens, anchor.nextSibling);
    else document.body.prepend(lens);
  }

  /* ------------------------------------------------------------ init */
  function init() {
    buildSidebar();
    if (IS_SUPPLIER) {
      panelEl.classList.add("ma-open");
      log("Supplier panel detected. Fill one catalog by hand → Capture → reuse with Fill on every next product.");
    } else {
      panelEl.classList.remove("ma-open");
      const sec = $("#ma-sec-tester");
      if (sec) sec.style.display = "none";
      const secTpl = $("#ma-sec-templates");
      if (secTpl) {
        secTpl.querySelector("p").textContent =
          "On product pages the Lens card (below the price) shows listing data. Capture/Autofill works on the supplier panel — templates saved here are shared with that panel.";
      }
      buildLens();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
