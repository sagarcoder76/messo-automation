'use strict';
const $ = (s) => document.querySelector(s);

const state = { files: [], currentId: null, mode: 'chat' };
let toastTimer = null;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

function fmtSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

function fileIcon(name, type = '') {
  const n = (name || '').toLowerCase();
  if (type.startsWith('image/') || /\.(png|jpg|jpeg|gif|webp|svg)$/.test(n)) return '🖼️';
  if (n.endsWith('.pdf')) return '📕';
  if (/\.(doc|docx)$/.test(n)) return '📘';
  if (/\.(xls|xlsx|csv)$/.test(n)) return '📊';
  if (/\.(ppt|pptx)$/.test(n)) return '📙';
  if (/\.(zip|rar|7z)$/.test(n)) return '🗜️';
  if (/\.(js|ts|py|java|c|cpp|go|rs|rb|php|html|css|json)$/.test(n)) return '💻';
  if (/\.(mp3|wav)$/.test(n)) return '🎵';
  if (/\.(mp4|mov|webm)$/.test(n)) return '🎬';
  if (/\.(md|txt)$/.test(n)) return '📄';
  return '📎';
}

/* ---------- file picking / drag & drop (files + folders) ---------- */
function addFiles(list) {
  let added = 0, skipped = 0;
  for (const f of list) {
    const rel = f.webkitRelativePath || f.name;
    const dupe = state.files.some((x) => (x.file.webkitRelativePath || x.file.name) === rel && x.file.size === f.size);
    if (dupe) { skipped++; continue; }
    if (f.size > 30 * 1024 * 1024) { skipped++; continue; }
    state.files.push({ file: f, id: Math.random().toString(36).slice(2) });
    added++;
  }
  renderFileList();
  if (added) toast(`Added ${added} file${added > 1 ? 's' : ''} 📁`);
  if (skipped) toast(`Skipped ${skipped} file${skipped > 1 ? 's' : ''} (duplicate or over 30 MB)`);
}

function renderFileList() {
  const ul = $('#fileList');
  ul.innerHTML = '';
  let total = 0;
  for (const item of state.files) {
    const f = item.file;
    total += f.size;
    const rel = f.webkitRelativePath || f.name;
    const li = document.createElement('li');
    li.innerHTML = `<span class="fi">${fileIcon(rel, f.type)}</span>
      <span style="min-width:0"><span class="fn">${escapeHtml(rel)}</span><br><span class="fs">${fmtSize(f.size)} • ${escapeHtml(f.type || 'file')}</span></span>
      <button type="button" class="rm" title="Remove">×</button>`;
    li.querySelector('.rm').addEventListener('click', () => {
      state.files = state.files.filter((x) => x.id !== item.id);
      renderFileList();
    });
    ul.appendChild(li);
  }
  $('#fileHint').textContent = state.files.length
    ? `${state.files.length} file(s) • ${fmtSize(total)} total — ready to submit.`
    : 'No files added yet.';
}

async function filesFromDataTransfer(dt) {
  const out = [];
  const items = [...(dt.items || [])];
  const entries = items.filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry());
  async function walk(entry, pathPrefix) {
    if (!entry) return;
    if (entry.isFile) {
      await new Promise((res) => entry.file((f) => {
        try { Object.defineProperty(f, 'webkitRelativePath', { value: pathPrefix + entry.name }); } catch (e) {}
        out.push(f); res();
      }, res));
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      const children = await new Promise((res) => reader.readEntries(res, () => res([])));
      for (const child of children) await walk(child, pathPrefix + entry.name + '/');
    }
  }
  if (entries.some(Boolean)) {
    for (const e of entries) await walk(e, '');
  } else {
    out.push(...[...(dt.files || [])]);
  }
  return out;
}

const dropZone = $('#dropZone');
;['dragenter', 'dragover'].forEach((ev) => dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.add('over'); }));
;['dragleave', 'drop'].forEach((ev) => dropZone.addEventListener(ev, (e) => { e.preventDefault(); dropZone.classList.remove('over'); }));
dropZone.addEventListener('drop', async (e) => {
  const files = await filesFromDataTransfer(e.dataTransfer);
  if (files.length) addFiles(files);
  else toast('No files found in that drop.');
});
dropZone.addEventListener('click', () => $('#fileInput').click());
dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#fileInput').click(); } });

$('#pickFilesBtn').addEventListener('click', () => $('#fileInput').click());
$('#pickFolderBtn').addEventListener('click', () => $('#folderInput').click());
$('#fileInput').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
$('#folderInput').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });

/* ---------- sample ---------- */
$('#sampleBtn').addEventListener('click', () => {
  const notes = new File([`Project Falcon - Launch Plan
Kickoff date: 10 January 2027
Budget approved: Rs 4,50,000 for the first quarter.
The landing page must be ready before the launch announcement.
Deadline for design mockups: 28 December 2026.
Deadline for final content: 5 January 2027.
TODO: Sagar to confirm the hosting provider this week.
TODO: Priya to prepare the product screenshots.
Action required: Book the venue for the launch event before 2 January.
Marketing owner is Rahul. Support owner is Ananya.
The main risk is delayed payment approvals from finance.
Weekly review meeting every Monday at 11 AM.`], 'project-falcon-notes.txt', { type: 'text/plain' });

  const ideas = new File([`Falcon launch ideas
- Announce on social media two days before launch
- Send early-access invites to the first 500 users
- Publish a short demo video on the homepage
- Offer a 20 percent launch discount for the first month
The announcement message should mention the new dashboard and faster reports.`], 'launch-ideas.md', { type: 'text/markdown' });

  state.files = state.files.filter((x) => !/project-falcon|launch-ideas/.test(x.file.name));
  state.files.push({ file: notes, id: 'sample1' }, { file: ideas, id: 'sample2' });
  $('#fTitle').value = 'Project Falcon launch';
  $('#fPrompt').value = 'Summarize these files, list all tasks, deadlines and owners.';
  updateCharCount();
  renderFileList();
  toast('Sample files added 🧪 — now press Submit!');
});

function updateCharCount() { $('#charCount').textContent = $('#fPrompt').value.length; }
$('#fPrompt').addEventListener('input', updateCharCount);

function chipHandler(e) {
  if (!e.target.classList.contains('chip')) return;
  const ta = $('#fPrompt');
  ta.value = e.target.textContent.trim();
  updateCharCount();
  ta.focus();
}
$('#promptChips').addEventListener('click', chipHandler);
$('#imageChips').addEventListener('click', chipHandler);

/* ---------- Chat / Make Image mode toggle ---------- */
function setMode(mode) {
  state.mode = mode;
  const isImage = mode === 'image';
  $('#modeChat').classList.toggle('active', !isImage);
  $('#modeImage').classList.toggle('active', isImage);
  $('#fileSection').hidden = isImage;
  $('#imageOptions').hidden = !isImage;
  $('#promptChips').hidden = isImage;
  $('#imageChips').hidden = !isImage;
  $('#fPrompt').placeholder = isImage
    ? 'Describe the image you want… e.g.\n• A robot drinking coffee in a busy market at sunset\n• Himalayan mountains at sunrise with a lake\n• A cute cat astronaut floating in space'
    : 'Write what you want… e.g.\n• Summarize these documents in short\n• What are the important dates and tasks?\n• Explain this topic in simple words\n• Write a draft / message based on these files';
  $('#promptHint').textContent = isImage
    ? 'Describe any picture — the AI will make it and show it on the right.'
    : 'You can submit with only a prompt, only files, or both.';
  $('#modeHint').innerHTML = isImage
    ? '🎨 <b>Make Image mode:</b> describe a picture, pick a size, and press Generate — the image appears on the right and in the feed.'
    : '💬 <b>Chat mode:</b> upload files/folders or ask anything — output shows on the right.';
  $('#submitBtn').textContent = isImage ? '🎨 Generate Image' : '🚀 Submit & Get AI Output';
  $('#outputSub').textContent = isImage
    ? 'Describe an image on the left and press Generate — it will appear here instantly.'
    : 'Your result will be displayed here the moment you submit.';
}
$('#modeChat').addEventListener('click', () => setMode('chat'));
$('#modeImage').addEventListener('click', () => setMode('image'));

/* ---------- markdown (minimal, escaped) ---------- */
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderMarkdown(md) {
  const lines = String(md || '').split(/\r?\n/);
  let html = '', inList = null;
  const inline = (s) => escapeHtml(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  const closeList = () => { if (inList) { html += inList === 'ul' ? '</ul>' : '</ol>'; inList = null; } };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { closeList(); continue; }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      closeList();
      const lvl = Math.min(m[1].length + 1, 4);
      html += `<h${lvl}>${inline(m[2])}</h${lvl}>`;
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      closeList(); html += '<hr>';
    } else if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) {
      if (inList !== 'ul') { closeList(); html += '<ul>'; inList = 'ul'; }
      html += `<li>${inline(m[1])}</li>`;
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (inList !== 'ol') { closeList(); html += '<ol>'; inList = 'ol'; }
      html += `<li>${inline(m[1])}</li>`;
    } else if ((m = line.match(/^\s*>\s?(.*)$/))) {
      closeList(); html += `<blockquote>${inline(m[1])}</blockquote>`;
    } else {
      closeList();
      html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

/* ---------- output rendering ---------- */
function recordToMarkdown(rec) {
  const o = rec.output || {};
  return o.answer || '';
}

function isImageRecord(rec) {
  return rec.kind === 'image' || !!(rec.output && rec.output.imageUrl);
}

function showRecord(rec, scroll = true) {
  state.currentId = rec.id;
  const o = rec.output || {};
  $('#outputSub').textContent = `${rec.title || 'AI Output'} • by ${rec.name || 'Anonymous'} • ${new Date(rec.createdAt).toLocaleString()}`;

  /* ----- image output: show the generated picture ----- */
  if (isImageRecord(rec) && o.imageUrl) {
    const tags = [
      `<span class="tag img">🎨 AI Image</span>`,
      `<span class="tag">${o.mode === 'openai' ? '🤖 GPT image model (' + escapeHtml(o.model || '') + ')' : '🤖 Messo built-in art engine'}</span>`,
      o.size ? `<span class="tag">${escapeHtml(o.size)}</span>` : '',
    ].filter(Boolean).join('');
    $('#outputBody').innerHTML = `
      <div class="out-actions">
        <a class="btn btn-ghost" href="${escapeHtml(o.imageUrl)}" download target="_blank" rel="noopener">⬇️ Download image</a>
        <button class="btn btn-ghost" id="copyImgPromptBtn">📋 Copy prompt</button>
        <button class="btn btn-accent" id="newBtn">✨ New request</button>
      </div>
      <div class="meta">${tags}</div>
      <img class="gen-img${o.size === '1024x1792' ? ' portrait' : ''}" src="${escapeHtml(o.imageUrl)}" alt="${escapeHtml(rec.prompt || 'Generated image')}">
      <div class="gen-caption">
        <b>Prompt:</b> ${escapeHtml(rec.prompt || '')}<br>
        ${o.revisedPrompt && o.revisedPrompt !== rec.prompt ? `<b>Used by model:</b> ${escapeHtml(o.revisedPrompt)}<br>` : ''}
        ${escapeHtml(o.answer || '')}
      </div>`;
    const copyBtn = $('#copyImgPromptBtn');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(rec.prompt || ''); toast('Prompt copied 📋'); }
      catch { toast('Copy failed — select the text manually.'); }
    });
    $('#newBtn').addEventListener('click', resetComposer);
    document.querySelectorAll('.req').forEach((el) => el.classList.toggle('active', el.dataset.id === rec.id));
    if (scroll) $('#outputCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const tags = [];
  if (o.stats) {
    tags.push(`<span class="tag">📄 ${o.stats.files ?? (rec.files || []).length} file(s)</span>`);
    if (o.stats.totalWords) tags.push(`<span class="tag">🔤 ${o.stats.totalWords.toLocaleString()} words read</span>`);
    if (o.stats.readingMinutes) tags.push(`<span class="tag">⏱️ ~${o.stats.readingMinutes} min read</span>`);
  }
  tags.push(`<span class="tag">${o.mode === 'openai' ? '🤖 GPT model' : '🤖 Messo AI engine'}</span>`);
  for (const f of rec.files || []) tags.push(`<span class="tag file">${fileIcon(f.name, f.type)} ${escapeHtml(f.name)}</span>`);
  for (const k of (o.keywords || []).slice(0, 10)) tags.push(`<span class="tag kw">#${escapeHtml(k)}</span>`);

  $('#outputBody').innerHTML = `
    <div class="out-actions">
      <button class="btn btn-ghost" id="copyOutBtn">📋 Copy output</button>
      <button class="btn btn-ghost" id="dlOutBtn">⬇️ Download .md</button>
      <button class="btn btn-accent" id="newBtn">✨ New request</button>
    </div>
    <div class="meta">${tags.join('')}</div>
    <div class="md">${renderMarkdown(recordToMarkdown(rec))}</div>`;

  $('#copyOutBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(recordToMarkdown(rec)); toast('Output copied 📋'); }
    catch { toast('Copy failed — select the text manually.'); }
  });
  $('#dlOutBtn').addEventListener('click', () => {
    const blob = new Blob([`# ${rec.title}\n\nPrompt: ${rec.prompt || '(files only)'}\n\n${recordToMarkdown(rec)}`], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (rec.title || 'messo-output').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('#newBtn').addEventListener('click', resetComposer);
  document.querySelectorAll('.req').forEach((el) => el.classList.toggle('active', el.dataset.id === rec.id));
  if (scroll) $('#outputCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetComposer() {
  state.files = [];
  renderFileList();
  $('#fPrompt').value = '';
  $('#fTitle').value = '';
  updateCharCount();
  $('#outputBody').innerHTML = `<div class="output-empty"><div class="ic">🤖</div><h4>Ready for a new request</h4><p>Add files/folders or write a prompt, then submit.</p></div>`;
  $('#outputSub').textContent = 'Your result will be displayed here the moment you submit.';
  $('#studio').scrollIntoView({ behavior: 'smooth' });
}

/* ---------- submit ---------- */
$('#submitBtn').addEventListener('click', submitRequest);

const STYLE_WORDS = {
  vivid: 'vivid colors, dramatic poster style, highly detailed',
  natural: 'photorealistic, natural light, detailed photograph',
  cartoon: 'cute cartoon illustration style, bold outlines',
  '3d': 'beautiful 3D render, Pixar-style lighting',
};

async function submitRequest() {
  const prompt = $('#fPrompt').value.trim();
  const isImage = state.mode === 'image';
  if (!isImage && !prompt && !state.files.length) {
    toast('Add a file/folder or write a prompt first ✍️');
    $('#fPrompt').focus();
    return;
  }
  if (isImage && !prompt) {
    toast('Describe the image you want first 🎨');
    $('#fPrompt').focus();
    return;
  }
  const btn = $('#submitBtn');
  btn.disabled = true;
  btn.textContent = isImage ? '🎨 AI is painting your image…' : '⏳ AI is reading your files…';
  $('#outputBody').innerHTML = `<div style="text-align:center;padding:30px 0"><div class="spinner"></div><p style="color:var(--muted);font-weight:600">${isImage ? 'Painting your image from the prompt…' : `Reading ${state.files.length} file(s) and generating output…`}</p></div>`;
  $('#outputCard').scrollIntoView({ behavior: 'smooth', block: 'start' });

  try {
    let data;
    if (isImage) {
      const styleWord = STYLE_WORDS[$('#imgStyle').value] || '';
      const fullPrompt = styleWord ? `${prompt}, ${styleWord}` : prompt;
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: fullPrompt,
          name: $('#fName').value.trim(),
          title: $('#fTitle').value.trim() || 'AI Image',
          size: $('#imgSize').value,
        }),
      });
      data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);
      // Keep the user's own words visible (style words are extra detail for the model)
      data.prompt = prompt;
    } else {
      const fd = new FormData();
      fd.append('prompt', prompt);
      fd.append('name', $('#fName').value.trim());
      fd.append('title', $('#fTitle').value.trim());
      state.files.forEach((item) => {
        const rel = item.file.webkitRelativePath || item.file.name;
        fd.append('files', item.file, rel);
      });
      const res = await fetch('/api/submit', { method: 'POST', body: fd });
      data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Server error (${res.status})`);
    }
    showRecord(data);
    await loadFeed();
    toast(isImage ? 'Your image is ready! 🎨🎉' : 'Done! 🎉 Your AI output is displayed above and in the feed.');
  } catch (err) {
    $('#outputBody').innerHTML = `<div class="err">⚠️ ${escapeHtml(err.message)}<br><small>${isImage ? 'Try a different prompt.' : 'Please check the file size (max 30 MB each) and try again.'}</small></div>`;
    toast('Something went wrong — see the output panel.');
  } finally {
    btn.disabled = false;
    btn.textContent = state.mode === 'image' ? '🎨 Generate Image' : '🚀 Submit & Get AI Output';
  }
}

/* ---------- feed ---------- */
async function loadFeed() {
  const list = $('#feedList');
  try {
    const res = await fetch('/api/requests');
    const items = await res.json();
    if (!Array.isArray(items) || !items.length) {
      list.innerHTML = '<div class="empty-feed">No requests yet — be the first! Submit a file or a prompt above. 🚀</div>';
      return;
    }
    list.innerHTML = '';
    for (const rec of items) {
      const card = document.createElement('article');
      card.className = 'req' + (rec.id === state.currentId ? ' active' : '');
      card.dataset.id = rec.id;
      const filesTxt = (rec.files || []).slice(0, 3).map((f) => escapeHtml(f.name)).join(', ') + ((rec.files || []).length > 3 ? ` +${rec.files.length - 3} more` : '');
      const isImg = isImageRecord(rec);
      const thumb = isImg && rec.output?.imageUrl
        ? `<img class="thumb" src="${escapeHtml(rec.output.imageUrl)}" alt="${escapeHtml(rec.prompt || 'AI image')}" loading="lazy">`
        : '';
      card.innerHTML = `
        ${thumb}
        <p class="rt">${isImg ? '🎨 ' : ''}${escapeHtml(rec.title || 'AI Output')}</p>
        <p class="rp">${escapeHtml(rec.prompt || (recordToMarkdown(rec) || '').slice(0, 220))}</p>
        <div class="rm2">
          <span>👤 ${escapeHtml(rec.name || 'Anonymous')}</span>•
          <span>🕒 ${new Date(rec.createdAt).toLocaleString()}</span>
          ${filesTxt ? `• <span>📎 ${filesTxt}</span>` : ''}
          <button type="button" class="del">Delete</button>
        </div>`;
      card.addEventListener('click', async (e) => {
        if (e.target.classList.contains('del')) return;
        try {
          const r = await fetch('/api/requests/' + encodeURIComponent(rec.id));
          if (!r.ok) throw new Error('Not found');
          showRecord(await r.json());
        } catch { toast('Could not load that output.'); }
      });
      card.querySelector('.del').addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!confirm('Delete this request and its output from the site?')) return;
        const r = await fetch('/api/requests/' + encodeURIComponent(rec.id), { method: 'DELETE' });
        if (r.ok) { toast('Deleted 🗑️'); loadFeed(); }
      });
      list.appendChild(card);
    }
  } catch {
    list.innerHTML = '<div class="empty-feed">Could not load the feed. Is the server running?</div>';
  }
}
$('#refreshBtn').addEventListener('click', loadFeed);

/* init */
updateCharCount();
renderFileList();
loadFeed();
