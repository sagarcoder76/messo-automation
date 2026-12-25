'use strict';
/**
 * Messo local AI engine.
 *
 * Two modes:
 *  1. External model — if OPENAI_API_KEY is set on the server, requests are
 *     sent to the OpenAI Chat Completions API with the uploaded files' text
 *     as context, and the model's answer is displayed on the site.
 *  2. Built-in engine (default, works offline) — a document-understanding
 *     engine that reads every uploaded file and answers the prompt from the
 *     material: extractive summaries, question answering over the files,
 *     task extraction, code overviews, keyword analysis, and structured
 *     drafts built from the source documents.
 */

const STOPWORDS = new Set(`a an the and or but if then else when while of at by for with about against between into through during before after above below to from up down in out on off over under again further once here there all any both each few more most other some such no nor not only own same so than too very can will just should now is are was were be been being have has had having do does did doing would shall should can could may might must i you he she it we they me him her us them my your his its our their mine yours hers ours theirs this that these those am an as`.split(/\s+/));

function tokenize(text) {
  return (String(text || '').toLowerCase().match(/[a-z0-9][a-z0-9'\-]*/g) || []);
}

function contentWords(text) {
  return tokenize(text).filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

function splitSentences(text) {
  const clean = String(text || '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/\n\s*(?:[-*•]|\d+[.)])\s+/g, '\n')
    .replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const parts = clean.match(/[^.!?\n]+[.!?]+["')\]]*\s*|[^.!?\n]+$/g) || [clean];
  return parts.map((s) => s.trim()).filter((s) => s.length > 15);
}

function splitLines(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3);
}

function frequencyMap(words) {
  const map = new Map();
  for (const w of words) map.set(w, (map.get(w) || 0) + 1);
  return map;
}

function topKeywords(allText, n = 12) {
  const freq = frequencyMap(contentWords(allText));
  return [...freq.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([w]) => w);
}

function scoreSentences(sentences, freq, queryTerms = new Set()) {
  return sentences.map((sentence, idx) => {
    const words = contentWords(sentence);
    if (!words.length) return { sentence, idx, score: 0 };
    let score = 0;
    for (const w of words) score += freq.get(w) || 0;
    score /= Math.sqrt(words.length);
    // Boost sentences overlapping the user's question/prompt.
    let overlap = 0;
    for (const w of words) if (queryTerms.has(w)) overlap++;
    score += overlap * 6;
    // Slight preference for earlier sentences (often topic sentences).
    score += Math.max(0, 3 - idx * 0.05);
    return { sentence, idx, score };
  });
}

function pickTop(scored, count) {
  return [...scored].sort((a, b) => b.score - a.score).slice(0, count)
    .sort((a, b) => a.idx - b.idx);
}

function detectIntent(prompt) {
  const p = (prompt || '').toLowerCase();
  if (/\b(summar\w*|shorten\w*|tldr|brief\w*|gist)\b/.test(p)) return 'summarize';
  if (/\b(todo|to-do|tasks?|action items?|checklist|follow.?up|next steps?)\b/.test(p)) return 'tasks';
  if (/\b(code|bug|debug\w*|fix\w*|functions?|errors?|scripts?|programs?|develop\w*)\b/.test(p)) return 'code';
  if (/\b(write|draft\w*|create\w*|generate\w*|compose\w*|prepare\w*|make (a|an|me))\b/.test(p)) return 'write';
  if (/\b(explain\w*|what is|what are|define\w*|meaning of|describe\w*|how does)\b/.test(p)) return 'explain';
  if (/\?/.test(p) || /^\s*(how|why|when|where|who|which|what|can|could|do|does|is|are)\b/.test(p)) return 'question';
  return 'general';
}

function tasksSection(prompt, docs) {
  const p = (prompt || '').toLowerCase();
  if (!/\b(task|todo|to-do|deadline|action|list)\b/.test(p)) return [];
  const tasks = extractTasks(docs);
  if (!tasks.length) return [];
  return ['', '### Tasks & deadlines found in your files', ...tasks.slice(0, 10).map((t) => `- ${t.text} _(${t.source})_`)];
}

function perFileStats(docs) {
  return docs.map((d) => {
    const words = contentWords(d.text).length + tokenize(d.text).length;
    const sentences = splitSentences(d.text);
    return {
      name: d.name,
      size: d.size,
      type: d.type,
      words: (d.text.match(/\S+/g) || []).length,
      sentences: sentences.length,
      lines: splitLines(d.text).length,
      chars: d.text.length,
      truncated: !!d.truncated,
    };
  });
}

function relevantExcerpts(prompt, docs, freq, count = 5) {
  const queryTerms = new Set(contentWords(prompt));
  const hits = [];
  for (const doc of docs) {
    const sentences = splitSentences(doc.text);
    const scored = scoreSentences(sentences, freq, queryTerms)
      .filter((s) => {
        if (!queryTerms.size) return s.score > 0;
        const w = new Set(contentWords(s.sentence));
        return [...queryTerms].some((q) => w.has(q));
      });
    for (const s of pickTop(scored, 2)) {
      hits.push({ source: doc.name, text: s.sentence, score: s.score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, count)
    .map(({ source, text }) => ({ source, text }));
}

function extractTasks(docs) {
  const tasks = [];
  const seen = new Set();
  const push = (t, source) => {
    const clean = t.replace(/^[-*•\d.)\s]+/, '').replace(/\[[ xX]\]\s*/, '').trim();
    if (clean.length < 8 || clean.length > 240) return;
    const key = clean.toLowerCase().slice(0, 80);
    if (seen.has(key)) return;
    seen.add(key);
    tasks.push({ text: clean, source });
  };
  for (const doc of docs) {
    for (const line of splitLines(doc.text)) {
      if (/^\s*[-*•]\s/.test(line) || /^\s*\d+[.)]\s/.test(line) || /\[[ xX]\]/.test(line)) push(line, doc.name);
      else if (/\b(todo|tbd|action|need to|must|should|please|deadline|follow up|remember to)\b/i.test(line) && line.length < 200) push(line, doc.name);
    }
  }
  return tasks.slice(0, 30);
}

function codeOverview(docs) {
  const notes = [];
  for (const doc of docs) {
    if (!/\.(js|ts|tsx|jsx|py|java|c|cpp|go|rs|rb|php|cs|swift|kt)$/i.test(doc.name)) continue;
    const fns = [...doc.text.matchAll(/(?:function\s+|def\s+|func\s+|const\s+\w+\s*=\s*(?:\(|async)|class\s+)(\w+)/g)].map((m) => m[1]);
    const todos = splitLines(doc.text).filter((l) => /TODO|FIXME|XXX|HACK/.test(l));
    notes.push(`**${doc.name}** — ${fns.length ? `defines: ${[...new Set(fns)].slice(0, 12).join(', ')}` : 'no obvious function/class definitions found'}${todos.length ? `\n  - ⚠ Markers found: ${todos.slice(0, 5).join(' · ')}` : ''}`);
  }
  return notes;
}

function buildLocalOutput(prompt, docs) {
  const intent = detectIntent(prompt);
  const allText = docs.map((d) => d.text).join('\n\n');
  const freq = frequencyMap(contentWords(allText));
  const keywords = topKeywords(allText);
  const totalWords = (allText.match(/\S+/g) || []).length;
  const stats = {
    files: docs.length,
    totalWords,
    sentences: splitSentences(allText).length,
    readingMinutes: Math.max(1, Math.round(totalWords / 200)),
    keywords,
  };
  const fileStats = perFileStats(docs);
  const queryTerms = new Set(contentWords(prompt));
  const suggestions = [
    'Ask a specific question about the files, e.g. "What are the deadlines mentioned?"',
    'Try "Summarize this in short" or "List all tasks with owners".',
    'Try "Write a draft based on these files" to turn the material into a document.',
  ];

  let title = 'AI Output';
  let answer = '';
  let bullets = [];
  let excerpts = relevantExcerpts(prompt, docs, freq);

  if (!docs.length) {
    title = 'AI Plan for Your Prompt';
    const topic = (prompt || 'your request').trim().replace(/\.*$/, '');
    answer = [
      `## Plan: ${topic}`,
      '',
      `You asked: **"${topic}"**`,
      '',
      'No files were attached to this request, so here is a structured plan you can act on right away. **Tip:** upload your files (or a whole folder) and the AI will answer using your actual material.',
      '',
      '### Suggested approach',
      '1. **Clarify the goal** — write down the one outcome you want and who it is for.',
      '2. **Gather material** — add the notes, documents or data this depends on (use the folder upload above).',
      '3. **Draft** — turn the material into a first draft, then refine tone and length.',
      '4. **Review** — check facts, names, dates and numbers against the sources.',
      '5. **Deliver** — copy the output below, or download it as a file.',
      '',
      '### Checklist',
      '- [ ] Goal and audience are clear',
      '- [ ] Source files uploaded',
      '- [ ] First draft produced',
      '- [ ] Reviewed against sources',
    ].join('\n');
    bullets = ['Add files/folders for an answer based on your real documents', 'Ask a question, request a summary, tasks, or a draft'];
    excerpts = [];
  } else if (intent === 'summarize') {
    title = 'Summary';
    const paragraphs = [];
    const keyPoints = [];
    for (const doc of docs) {
      const sentences = splitSentences(doc.text);
      const scored = scoreSentences(sentences, freq, queryTerms);
      const top = pickTop(scored, Math.min(6, Math.max(2, Math.ceil(sentences.length / 8))));
      if (top.length) paragraphs.push(`### ${doc.name}\n${top.map((s) => s.sentence).join(' ')}`);
      for (const s of pickTop(scored, 3)) keyPoints.push(s.sentence);
    }
    bullets = [...new Set(keyPoints)].slice(0, 8);
    answer = [
      prompt ? `> ${prompt}` : '',
      '',
      '## Summary',
      paragraphs.join('\n\n') || 'The uploaded material contained no readable sentences to summarize.',
      '',
      '### Key points',
      ...bullets.map((b) => `- ${b}`),
      ...tasksSection(prompt, docs),
    ].filter(Boolean).join('\n');
  } else if (intent === 'tasks') {
    title = 'Tasks & Action Items';
    const tasks = extractTasks(docs);
    bullets = tasks.map((t) => t.text);
    answer = [
      prompt ? `> ${prompt}` : '',
      '',
      '## Tasks & Action Items',
      '',
      ...(tasks.length
        ? tasks.map((t, i) => `${i + 1}. ${t.text}  \n   _(${t.source})_`)
        : ['No explicit task/to-do lines were found in the files. Try asking for a summary instead — tasks are often written as plain sentences.']),
    ].join('\n');
  } else if (intent === 'code') {
    title = 'Code Review';
    const notes = codeOverview(docs);
    answer = [
      prompt ? `> ${prompt}` : '',
      '',
      '## Code Overview',
      '',
      ...(notes.length ? notes : ['No recognised source-code files were uploaded. Upload code files (or a folder) and ask again.']),
      '',
      '### Top keywords in the uploaded material',
      keywords.length ? keywords.join(', ') : '—',
    ].join('\n');
    bullets = notes.map((n) => n.replace(/\*\*/g, ''));
  } else if (intent === 'question' || intent === 'explain') {
    title = intent === 'explain' ? 'Explanation' : 'Answer';
    const hits = excerpts;
    answer = [
      prompt ? `> ${prompt}` : '',
      '',
      `## ${title}`,
      '',
      hits.length
        ? hits.map((h) => `${h.text}  \n  _— from "${h.source}"_`).join('\n\n')
        : 'I could not find sentences in the uploaded files that directly answer this. Try rephrasing, or ask for a summary of the files.',
      '',
      keywords.length ? `### Related topics\n${keywords.slice(0, 8).join(', ')}` : '',
    ].filter(Boolean).join('\n');
    bullets = hits.map((h) => h.text);
  } else if (intent === 'write') {
    title = 'Draft';
    const sections = docs.slice(0, 6).map((doc) => {
      const sentences = splitSentences(doc.text);
      const top = pickTop(scoreSentences(sentences, freq, queryTerms), 4);
      return `## ${doc.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')}\n${top.map((s) => s.sentence).join(' ') || doc.text.slice(0, 400)}`;
    });
    answer = [
      prompt ? `> ${prompt}` : '',
      '',
      `# Draft — ${docs[0] ? docs[0].name.replace(/\.[^.]+$/, '') : 'Untitled'}`,
      '',
      keywords.length ? `Built from your uploaded material. Main topics: ${keywords.slice(0, 8).join(', ')}.` : '',
      '',
      ...sections,
      '',
      '## Conclusion',
      'Review the draft above and tell the AI what to change — for example: "Make it shorter", "Add an introduction", or "Rewrite point 2 for a client".',
    ].join('\n');
    bullets = docs.map((d) => d.name);
  } else {
    title = 'AI Output';
    const paragraphs = [];
    const keyPoints = [];
    for (const doc of docs) {
      const sentences = splitSentences(doc.text);
      const scored = scoreSentences(sentences, freq, queryTerms);
      const top = pickTop(scored, Math.min(4, Math.max(1, Math.ceil(sentences.length / 10))));
      if (top.length) paragraphs.push(`### ${doc.name}\n${top.map((s) => s.sentence).join(' ')}`);
      for (const s of pickTop(scored, 2)) keyPoints.push(s.sentence);
    }
    bullets = [...new Set(keyPoints)].slice(0, 8);
    answer = [
      prompt ? `> ${prompt}` : '',
      '',
      '## Overview',
      paragraphs.join('\n\n') || 'The uploaded files were registered, but contained no readable text to analyse.',
      '',
      '### Key points',
      ...bullets.map((b) => `- ${b}`),
      ...tasksSection(prompt, docs),
    ].filter(Boolean).join('\n');
  }

  return {
    title,
    intent,
    mode: 'builtin',
    answer,
    bullets,
    keywords,
    stats,
    fileStats,
    excerpts,
    suggestions,
  };
}

async function externalOutput(prompt, docs) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const context = docs
    .map((d) => `--- FILE: ${d.name} ---\n${d.text.slice(0, 9000)}`)
    .join('\n\n')
    .slice(0, 24000);
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        { role: 'system', content: 'You are Messo AI, embedded in a website. Answer the user prompt using the uploaded file contents when provided. Use clear Markdown headings and bullets. Cite filenames for claims taken from files.' },
        { role: 'user', content: `${prompt || 'Summarize the uploaded files.'}\n\nUPLOADED FILES:\n${context || '(no files)'}` },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content || '';
  if (!text.trim()) throw new Error('Empty response from model');
  return text;
}

async function processRequest(prompt, docs) {
  // Prefer a real model when OPENAI_API_KEY is configured; otherwise use the
  // built-in engine so the site always produces output instantly.
  try {
    const external = await externalOutput(prompt, docs);
    if (external) {
      const local = buildLocalOutput(prompt, docs);
      return { ...local, title: 'AI Answer', mode: 'openai', answer: external, bullets: [] };
    }
  } catch (e) {
    console.error('External AI failed, falling back to built-in engine:', e.message);
  }
  return buildLocalOutput(prompt, docs);
}

module.exports = { processRequest, buildLocalOutput, detectIntent };
