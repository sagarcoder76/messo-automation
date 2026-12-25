'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { extractText } = require('./server/extract');
const { processRequest } = require('./server/ai');
const { generateImage } = require('./server/image');

const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';
const MAX_FILE_BYTES = 30 * 1024 * 1024; // 30 MB per file
const MAX_FILES = 100;
const MAX_TEXT_PER_FILE = 120000; // chars fed to the AI per file

const DATA_DIR = path.join(__dirname, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const IMAGE_DIR = path.join(DATA_DIR, 'images');
const STORE_PATH = path.join(DATA_DIR, 'requests.json');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(IMAGE_DIR, { recursive: true });

function loadStore() {
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveStore(store) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}
let store = loadStore();

const app = express();
app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES },
});

function safeName(name) {
  return path.basename(name || 'file').replace(/[^\w.\- ]+/g, '_').slice(0, 160) || 'file';
}

async function notifyWebhook(payload) {
  const url = process.env.WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    console.error('Webhook failed:', e.message);
  }
}

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'messo-automation',
    aiMode: process.env.OPENAI_API_KEY ? 'openai' : 'builtin',
    imageMode: process.env.OPENAI_API_KEY ? 'openai' : 'builtin',
    imageModel: process.env.OPENAI_API_KEY ? (process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1') : 'messo-builtin-art',
    requests: store.length,
    time: new Date().toISOString(),
  });
});

// Serve generated images (saved under data/images)
app.use('/generated', express.static(IMAGE_DIR, { maxAge: '7d' }));

app.post('/api/generate-image', async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || '').trim().slice(0, 1000);
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const size = String(req.body?.size || '1024x1024');
    if (!prompt) return res.status(400).json({ error: 'Write what image you want first — e.g. "a sunset over mountains".' });

    const image = await generateImage(prompt, { size });
    const id = Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
    const fileName = `${id}.${image.ext}`;
    fs.writeFileSync(path.join(IMAGE_DIR, fileName), image.buffer);

    const record = {
      id,
      kind: 'image',
      createdAt: new Date().toISOString(),
      name: name || 'Anonymous',
      title: title || 'AI Image',
      prompt,
      files: [],
      output: {
        title: 'AI Image',
        intent: 'image',
        mode: image.mode,
        model: image.model,
        answer: image.description,
        imageUrl: `/generated/${fileName}`,
        imageMime: image.mime,
        revisedPrompt: image.revisedPrompt,
        size,
        bullets: [],
        keywords: [],
        stats: { files: 0, totalWords: 0, sentences: 0, readingMinutes: 0, keywords: [] },
        excerpts: [],
        suggestions: [],
      },
      status: 'done',
    };
    store.unshift(record);
    if (store.length > 200) store = store.slice(0, 200);
    saveStore(store);

    notifyWebhook({
      event: 'messo.image.created',
      id, name: record.name, title: record.title, prompt,
      imageUrl: record.output.imageUrl, mode: image.mode,
      createdAt: record.createdAt,
    });

    res.json(record);
  } catch (err) {
    console.error('Image generation failed:', err);
    res.status(500).json({ error: err.message || 'Could not generate the image. Try again.' });
  }
});

app.get('/api/requests', (req, res) => {
  res.json(store.map(({ docs, ...rest }) => rest));
});

app.get('/api/requests/:id', (req, res) => {
  const found = store.find((r) => r.id === req.params.id);
  if (!found) return res.status(404).json({ error: 'Request not found' });
  res.json(found);
});

app.delete('/api/requests/:id', (req, res) => {
  const idx = store.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Request not found' });
  store.splice(idx, 1);
  saveStore(store);
  res.json({ ok: true });
});

app.post('/api/submit', upload.array('files', MAX_FILES), async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || '').trim();
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const files = req.files || [];

    if (!prompt && !files.length) {
      return res.status(400).json({ error: 'Add a prompt and/or at least one file.' });
    }

    const id = Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
    const reqDir = path.join(UPLOAD_DIR, id);
    fs.mkdirSync(reqDir, { recursive: true });

    const docs = [];
    const fileMeta = [];
    for (const f of files) {
      const origName = f.originalname || 'file';
      const relPath = safeName(req.body?.[`path_${docs.length}`] || origName);
      const displayName = relPath.includes('/') ? relPath : origName;
      try { fs.writeFileSync(path.join(reqDir, safeName(displayName)), f.buffer); } catch { /* best effort */ }
      const rawText = await extractText(f.buffer, displayName, f.mimetype);
      const text = String(rawText || '').slice(0, MAX_TEXT_PER_FILE);
      docs.push({
        name: displayName,
        size: f.size,
        type: f.mimetype || path.extname(displayName).replace('.', ''),
        text,
        truncated: String(rawText || '').length > MAX_TEXT_PER_FILE,
      });
      fileMeta.push({ name: displayName, size: f.size, type: f.mimetype || '' });
    }

    const output = await processRequest(prompt, docs);

    const record = {
      id,
      kind: 'text',
      createdAt: new Date().toISOString(),
      name: name || 'Anonymous',
      title: title || output.title || 'Untitled request',
      prompt,
      files: fileMeta,
      output,
      status: 'done',
    };
    store.unshift(record);
    if (store.length > 200) store = store.slice(0, 200);
    saveStore(store);

    // Optional: forward every request to an owner/agent webhook so a human
    // or an AI agent (e.g. this chat, Zapier, Make) can follow up.
    notifyWebhook({
      event: 'messo.request.created',
      id, name: record.name, title: record.title, prompt,
      files: fileMeta.map((f) => f.name),
      outputPreview: (output.answer || '').slice(0, 500),
      createdAt: record.createdAt,
    });

    res.json(record);
  } catch (err) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: `A file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.` });
    }
    console.error('Submit failed:', err);
    res.status(500).json({ error: 'Something went wrong while processing your request.' });
  }
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, HOST, () => {
  console.log(`Messo Automation running at http://0.0.0.0:${PORT}`);
  console.log(`AI mode: ${process.env.OPENAI_API_KEY ? 'OpenAI (' + (process.env.OPENAI_MODEL || 'gpt-4o-mini') + ')' : 'built-in engine (set OPENAI_API_KEY for GPT)'}`);
  console.log(`Image mode: ${process.env.OPENAI_API_KEY ? 'OpenAI Images (' + (process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1') + ')' : 'built-in art engine (set OPENAI_API_KEY for GPT images)'}`);
});
