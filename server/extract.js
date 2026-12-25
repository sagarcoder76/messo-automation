'use strict';
/**
 * Extract readable text from an uploaded file buffer.
 * Supports: plain text & code, PDF, DOCX, JSON, CSV, Markdown.
 * Other binaries return a short note (name/size) instead of garbage.
 */
const path = require('path');

const TEXT_EXTS = new Set([
  '.txt', '.md', '.markdown', '.json', '.csv', '.tsv', '.xml', '.html', '.htm',
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.java', '.c', '.cpp', '.h',
  '.cs', '.go', '.rs', '.rb', '.php', '.sh', '.css', '.scss', '.sql', '.yaml',
  '.yml', '.toml', '.ini', '.log', '.tex', '.r', '.swift', '.kt', '.pl', '.lua',
]);

function looksBinary(buffer) {
  const sample = buffer.subarray(0, 4096);
  let nul = 0;
  for (const b of sample) if (b === 0) nul++;
  return nul > 0;
}

async function extractText(buffer, filename = '', mimetype = '') {
  const ext = path.extname(filename).toLowerCase();
  try {
    if (ext === '.pdf' || mimetype === 'application/pdf') {
      try {
        const pdf = require('pdf-parse');
        const data = await pdf(buffer);
        const text = (data.text || '').trim();
        return text || `[PDF "${filename}" contained no extractable text — it may be a scanned image PDF.]`;
      } catch (e) {
        return `[Could not read PDF "${filename}": ${e.message}]`;
      }
    }
    if (ext === '.docx' || mimetype.includes('wordprocessingml')) {
      try {
        const mammoth = require('mammoth');
        const { value } = await mammoth.extractRawText({ buffer });
        return (value || '').trim() || `[DOCX "${filename}" appears empty.]`;
      } catch (e) {
        return `[Could not read DOCX "${filename}": ${e.message}]`;
      }
    }
    if (TEXT_EXTS.has(ext) || (mimetype || '').startsWith('text/') || frie(mimetype)) {
      return buffer.toString('utf8');
    }
    if ((mimetype || '').startsWith('image/')) {
      return `[Image file "${filename}" (${mimetype}, ${buffer.length} bytes). Image content is registered with the request; OCR/text extraction is not enabled on this server.]`;
    }
    if (!looksBinary(buffer)) return buffer.toString('utf8');
    return `[Binary file "${filename}" (${mimetype || ext || 'unknown type'}, ${buffer.length} bytes) — registered with the request, but no text could be extracted on the server.]`;
  } catch (e) {
    return `[Error reading "${filename}": ${e.message}]`;
  }
}

function frie(mimetype) {
  return ['application/json', 'application/xml', 'application/javascript']
    .includes(mimetype || '');
}

module.exports = { extractText, TEXT_EXTS };
