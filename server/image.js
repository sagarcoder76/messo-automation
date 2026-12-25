'use strict';
/**
 * Image generation for Messo.
 *
 * Two modes:
 *  1. Real GPT image model — if OPENAI_API_KEY is set, the prompt is sent to
 *     the OpenAI Images API (OPENAI_IMAGE_MODEL, default "gpt-image-1") and
 *     the generated picture is returned. This is the "like ChatGPT, make an
 *     image" path.
 *  2. Built-in art engine (default, works offline) — a seeded generative
 *     poster engine: the same prompt always produces the same artwork, and
 *     prompt words (ocean, mountain, robot, sunset, city, space, coffee...)
 *     change the palette, shapes and central symbol. So the site can make
 *     images instantly even with no API key.
 */

function hashString(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTES = [
  ['#0f2027', '#203a43', '#2c5364', '#00c2ff', '#ffd166'],
  ['#41295a', '#2f0743', '#6d4aff', '#ff7a45', '#ffe8d6'],
  ['#134e5e', '#71b280', '#f1f2b5', '#ff9a8b', '#ffffff'],
  ['#232526', '#414345', '#f7971e', '#ffd200', '#ffffff'],
  ['#141e30', '#243b55', '#4e54c8', '#8f94fb', '#ff8fab'],
  ['#3a1c71', '#d76d77', '#ffaf7b', '#ffe3a3', '#ffffff'],
  ['#0ba360', '#3cba92', '#fffbd5', '#ffb347', '#ffffff'],
  ['#8e2de2', '#4a00e0', '#00c9ff', '#92fe9d', '#ffffff'],
  ['#cb2d3e', '#ef473a', '#f9d423', '#ffffff', '#2b1055'],
  ['#16222a', '#3a6073', '#a8ff78', '#78ffd6', '#ffffff'],
];

const SCENES = [
  { words: ['ocean', 'sea', 'beach', 'wave', 'underwater', 'island'], icon: '🌊', kind: 'sea' },
  { words: ['mountain', 'himalaya', 'hill', 'peak', 'alpine'], icon: '🏔️', kind: 'mountains' },
  { words: ['sunset', 'sunrise', 'dusk', 'golden hour'], icon: '🌅', kind: 'sunset' },
  { words: ['forest', 'jungle', 'tree', 'nature', 'garden', 'plant'], icon: '🌲', kind: 'forest' },
  { words: ['city', 'town', 'market', 'street', 'panipat', 'delhi'], icon: '🏙️', kind: 'city' },
  { words: ['space', 'galaxy', 'planet', 'star', 'moon', 'astronaut', 'rocket'], icon: '🚀', kind: 'space' },
  { words: ['robot', 'ai', 'cyborg', 'android'], icon: '🤖', kind: 'robot' },
  { words: ['cat', 'kitten'], icon: '🐱', kind: 'cat' },
  { words: ['dog', 'puppy'], icon: '🐶', kind: 'dog' },
  { words: ['coffee', 'cafe', 'tea', 'chai'], icon: '☕', kind: 'coffee' },
  { words: ['car', 'bike', 'road', 'travel', 'journey'], icon: '🚗', kind: 'travel' },
  { words: ['flower', 'rose', 'lotus'], icon: '🌸', kind: 'flower' },
  { words: ['bird', 'eagle', 'peacock', 'parrot'], icon: '🦚', kind: 'bird' },
  { words: ['food', 'burger', 'pizza', 'biryani', 'samosa'], icon: '🍔', kind: 'food' },
  { words: ['rain', 'monsoon', 'cloud', 'storm'], icon: '🌧️', kind: 'rain' },
  { words: ['winter', 'snow', 'ice'], icon: '❄️', kind: 'snow' },
  { words: ['desert', 'rajasthan', 'camel'], icon: '🏜️', kind: 'desert' },
  { words: ['temple', 'mandir', 'taj', 'fort', 'palace', 'india'], icon: '🏛️', kind: 'india' },
  { words: ['lion', 'tiger', 'animal', 'elephant'], icon: '🦁', kind: 'animal' },
  { words: ['music', 'song', 'guitar', 'dance'], icon: '🎵', kind: 'music' },
  { words: ['school', 'book', 'study', 'student', 'exam'], icon: '📚', kind: 'study' },
  { words: ['phone', 'computer', 'laptop', 'code', 'coding'], icon: '💻', kind: 'tech' },
];

const SUBJECT_FIRST = new Set(['robot', 'cat', 'dog', 'coffee', 'bird', 'space', 'food', 'animal', 'flower', 'music', 'study', 'tech']);

function detectScene(prompt) {
  const raw = String(prompt || '').toLowerCase();
  const p = ' ' + raw + ' ';
  const tokens = new Set(raw.match(/[a-z]+/g) || []);
  const matches = SCENES.filter((scene) => scene.words.some((w) =>
    w.includes(' ') ? p.includes(' ' + w + ' ') || p.includes(w) : tokens.has(w)));
  if (!matches.length) return { icon: '✨', kind: 'abstract' };
  // Prefer a concrete subject (robot, cat, coffee...) over lighting words
  // like "sunset" when both appear in the prompt.
  return matches.find((s) => SUBJECT_FIRST.has(s.kind)) || matches[0];
}

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function wrapText(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > maxChars && current) { lines.push(current); current = w; }
    else current = (current + ' ' + w).trim();
    if (lines.length >= 2) break;
  }
  if (current && lines.length < 3) lines.push(current);
  return lines.slice(0, 3);
}

function buildLocalSvg(prompt, options = {}) {
  const size = options.size || '1024x1024';
  const [W, H] = size === '1792x1024' ? [1024, 576] : size === '1024x1792' ? [576, 1024] : [1024, 1024];
  const rand = mulberry32(hashString(prompt + '|' + size));
  const palette = PALETTES[Math.floor(rand() * PALETTES.length)];
  const [bg1, bg2, bg3, accent, light] = palette;
  const scene = detectScene(prompt);

  let shapes = '';

  // stars / sparkles
  const starCount = scene.kind === 'space' || scene.kind === 'sunset' ? 90 : 36;
  for (let i = 0; i < starCount; i++) {
    const x = Math.round(rand() * W), y = Math.round(rand() * H * 0.62);
    const r = (rand() * 2.2 + 0.7).toFixed(1);
    shapes += `<circle cx="${x}" cy="${y}" r="${r}" fill="${light}" opacity="${(0.35 + rand() * 0.6).toFixed(2)}"/>`;
  }

  // soft blobs
  for (let i = 0; i < 7; i++) {
    const x = Math.round(rand() * W), y = Math.round(rand() * H);
    const r = Math.round(60 + rand() * 200);
    shapes += `<circle cx="${x}" cy="${y}" r="${r}" fill="${accent}" opacity="0.10"/>`;
  }

  // sun / moon
  const sunX = Math.round(W * (0.22 + rand() * 0.56));
  const sunY = Math.round(H * 0.30);
  const sunR = Math.round(Math.min(W, H) * (0.11 + rand() * 0.05));
  shapes += `<circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="${light}" opacity="0.95"/>`;
  shapes += `<circle cx="${sunX}" cy="${sunY}" r="${sunR + 26}" fill="none" stroke="${light}" stroke-width="3" opacity="0.45"/>`;
  shapes += `<circle cx="${sunX}" cy="${sunY}" r="${sunR + 58}" fill="none" stroke="${light}" stroke-width="2" opacity="0.22"/>`;

  // ground layers by scene kind
  if (scene.kind === 'mountains' || scene.kind === 'sunset' || scene.kind === 'india' || scene.kind === 'travel') {
    let pts1 = '0,' + H;
    for (let x = 0; x <= W; x += 90) pts1 += ` ${x},${Math.round(H * (0.58 + rand() * 0.14))}`;
    shapes += `<polygon points="${pts1} ${W},${H}" fill="${bg3}" opacity="0.85"/>`;
    let pts2 = '0,' + H;
    for (let x = 0; x <= W; x += 110) pts2 += ` ${x},${Math.round(H * (0.72 + rand() * 0.12))}`;
    shapes += `<polygon points="${pts2} ${W},${H}" fill="${bg2}"/>`;
  } else if (scene.kind === 'sea' || scene.kind === 'rain') {
    for (let i = 0; i < 4; i++) {
      const y = H * (0.62 + i * 0.09);
      let d = `M0,${y}`;
      for (let x = 0; x <= W; x += 64) d += ` Q${x + 32},${y + (rand() * 36 - 18)} ${x + 64},${y}`;
      shapes += `<path d="${d}" fill="none" stroke="${i % 2 ? light : accent}" stroke-width="${5 - i}" opacity="${0.75 - i * 0.12}"/>`;
    }
  } else if (scene.kind === 'city') {
    let x = -10;
    while (x < W) {
      const bw = 52 + rand() * 76, bh = H * (0.22 + rand() * 0.34);
      shapes += `<rect x="${x}" y="${H - bh}" width="${bw}" height="${bh}" rx="6" fill="${bg2}"/>`;
      for (let wy = H - bh + 22; wy < H - 26; wy += 34) {
        for (let wx = x + 12; wx < x + bw - 12; wx += 24) {
          if (rand() > 0.45) shapes += `<rect x="${wx}" y="${wy}" width="10" height="14" rx="2" fill="${light}" opacity="${(0.5 + rand() * 0.5).toFixed(2)}"/>`;
        }
      }
      x += bw + 10;
    }
  } else if (scene.kind === 'forest' || scene.kind === 'desert' || scene.kind === 'snow') {
    let pts = `0,${H}`;
    for (let x = 0; x <= W; x += 120) pts += ` ${x},${Math.round(H * (0.68 + rand() * 0.10))}`;
    shapes += `<polygon points="${pts} ${W},${H}" fill="${bg2}"/>`;
    // trees / dunes markers
    for (let i = 0; i < 9; i++) {
      const tx = 40 + rand() * (W - 80), ty = H * (0.66 + rand() * 0.16);
      if (scene.kind === 'forest') {
        shapes += `<polygon points="${tx},${ty - 84} ${tx - 30},${ty} ${tx + 30},${ty}" fill="${bg3}"/>`;
        shapes += `<rect x="${tx - 5}" y="${ty}" width="10" height="26" fill="${bg1}"/>`;
      } else {
        shapes += `<circle cx="${tx}" cy="${ty}" r="${10 + rand() * 14}" fill="${accent}" opacity="0.8"/>`;
      }
    }
  } else {
    shapes += `<rect x="0" y="${H * 0.78}" width="${W}" height="${H * 0.22}" fill="${bg2}"/>`;
    shapes += `<rect x="0" y="${H * 0.78}" width="${W}" height="6" fill="${accent}" opacity="0.9"/>`;
  }

  // floating shapes
  for (let i = 0; i < 10; i++) {
    const x = Math.round(rand() * W), y = Math.round(rand() * H * 0.55);
    const c = rand() > 0.5 ? accent : light;
    if (rand() > 0.5) shapes += `<circle cx="${x}" cy="${y}" r="${(6 + rand() * 14).toFixed(0)}" fill="none" stroke="${c}" stroke-width="4" opacity="0.55"/>`;
    else shapes += `<rect x="${x}" y="${y}" width="${(14 + rand() * 22).toFixed(0)}" height="${(14 + rand() * 22).toFixed(0)}" rx="6" fill="${c}" opacity="0.35" transform="rotate(20 ${x} ${y})"/>`;
  }

  // prompt caption (like a poster)
  const lines = wrapText(prompt, 34);
  const fontSize = W < 700 ? 30 : 40;
  const captionY = H - 92 - (lines.length - 1) * (fontSize + 10);
  const caption = lines.map((l, i) =>
    `<text x="${W / 2}" y="${captionY + i * (fontSize + 10)}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff">${esc(l)}</text>`
  ).join('');

  const midIconSize = Math.round(Math.min(W, H) * 0.30);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="${bg1}"/><stop offset="0.55" stop-color="${bg2}"/><stop offset="1" stop-color="${bg3}"/>
</linearGradient>
<radialGradient id="glow" cx="0.5" cy="0.38" r="0.55">
<stop offset="0" stop-color="${accent}" stop-opacity="0.45"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="100%" height="100%" fill="url(#bg)"/>
<rect width="100%" height="100%" fill="url(#glow)"/>
${shapes}
<text x="${W / 2}" y="${H * 0.50}" text-anchor="middle" dominant-baseline="middle" font-size="${midIconSize}">${scene.icon}</text>
<rect x="0" y="${H - 150 - (lines.length - 1) * (fontSize + 10)}" width="${W}" height="${150 + (lines.length - 1) * (fontSize + 10)}" fill="#000000" opacity="0.28"/>
${caption}
<text x="18" y="34" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="700" fill="#ffffff" opacity="0.85">⚡ MESSO AI</text>
</svg>`;
  return { svg, scene };
}

async function externalImage(prompt, options = {}) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1';
  const size = options.size || '1024x1024';
  const body = { model, prompt, n: 1 };
  if (model === 'gpt-image-1') {
    body.size = ['1024x1024', '1536x1024', '1024x1536'].includes(size)
      ? (size === '1792x1024' ? '1536x1024' : size === '1024x1792' ? '1024x1536' : size) : '1024x1024';
  } else {
    body.size = ['1024x1024', '1792x1024', '1024x1792'].includes(size) ? size : '1024x1024';
    body.response_format = 'b64_json';
  }
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Image API error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const item = data?.data?.[0] || {};
  if (item.b64_json) {
    return { buffer: Buffer.from(item.b64_json, 'base64'), mime: 'image/png', ext: 'png', revisedPrompt: item.revised_prompt || prompt, model };
  }
  if (item.url) {
    const imgRes = await fetch(item.url);
    if (!imgRes.ok) throw new Error('Could not download generated image');
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    return { buffer, mime: 'image/png', ext: 'png', revisedPrompt: item.revised_prompt || prompt, model };
  }
  throw new Error('Empty response from image model');
}

/**
 * Main entry: returns { buffer, mime, ext, mode, model, revisedPrompt, description }
 */
async function generateImage(prompt, options = {}) {
  const cleanPrompt = String(prompt || '').trim().slice(0, 1000);
  if (!cleanPrompt) throw new Error('Write what image you want first.');
  try {
    const external = await externalImage(cleanPrompt, options);
    if (external) {
      return {
        ...external,
        mode: 'openai',
        description: `Generated with ${external.model} from your prompt.`,
      };
    }
  } catch (e) {
    console.error('External image generation failed, using built-in art engine:', e.message);
  }
  const { svg, scene } = buildLocalSvg(cleanPrompt, options);
  return {
    buffer: Buffer.from(svg, 'utf8'),
    mime: 'image/svg+xml',
    ext: 'svg',
    mode: 'builtin',
    model: 'Messo built-in art engine',
    revisedPrompt: cleanPrompt,
    description: `Created instantly by Messo's built-in art engine (scene: ${scene.kind}). Add OPENAI_API_KEY on the server for real GPT photo-style images like ChatGPT.`,
  };
}

module.exports = { generateImage, buildLocalSvg, detectScene };
