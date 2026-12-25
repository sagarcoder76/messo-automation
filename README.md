# ⚡ Messo Automation Studio

A website where **anyone can add files or a whole folder, or write a prompt** —
the request is processed automatically and **the AI output is displayed right
on the site** (and saved in a public feed on the page).

```
📁 Upload files / folder  ─┐
                           ├─►  🚀 Submit  ─►  🤖 AI reads the material
✍️  Write a prompt        ─┘                    │
                                                ▼
                              ✨ Output displayed on the site + in the feed
```

## Run it

```bash
npm install
npm start          # http://localhost:3000
```

Open http://localhost:3000, drop files/folders (or use **Add Folder**), write a
prompt, and press **Submit & Get AI Output**. Try the **🧪 Try a sample**
button for a one-click demo.

## What visitors can do

- **Add files** — drag & drop, multi-select, or pick a whole **folder**
  (folder structure is preserved in file names). Up to 30 MB per file.
- **Write a prompt** — e.g. *"Summarize this"*, *"List all tasks and
  deadlines"*, *"What are the key points?"*, *"Explain this in simple
  words"*, *"Write a draft based on these files"*, or any question.
- **See the output on the site instantly** — summary/answer/draft with source
  files, keywords and stats. Copy it or download it as `.md`.
- **Browse the Output Feed** — every request + output stays on the site;
  click any card to view it again, or delete it.
- **🎨 Make Image (ChatGPT-style)** — switch the toggle at the top of the form
  to *Make Image*, describe any picture, pick a size/style, and press
  **Generate Image**. The picture appears on the site and in the feed
  (with a thumbnail), ready to download.

## 🎨 Image generation — an honest note about "coming to Arena"

Requests from your public website **cannot** be routed into a chat session on
Arena.ai (or ChatGPT) — those chats aren't public APIs that a website can
call. Instead, image generation is built **into this site's own server**:

1. **Real GPT images (like ChatGPT)** — set `OPENAI_API_KEY` and the site uses
   the OpenAI Images API (`OPENAI_IMAGE_MODEL`, default `gpt-image-1`) to
   create photo/illustration-style pictures from the prompt.
2. **Built-in art engine (no key needed)** — a seeded generative poster engine
   that turns prompt words (robot, ocean, mountain, city, space, coffee…)
   into artwork instantly and offline. Same prompt → same picture.

## Supported files

Text & code (`.txt .md .json .csv .js .py …`), **PDF**, **DOCX**, images
(registered with the request). Scanned/image PDFs have no embedded text, so
they are noted instead of guessed.

## How the AI works

1. **Built-in engine (default, no key needed)** — reads every uploaded file
   and answers from the material: extractive summaries, question answering
   over the files, task/deadline extraction, code overviews, keyword
   analysis, and structured drafts built from your documents.
2. **GPT mode (optional)** — set `OPENAI_API_KEY` on the server and requests
   are answered by a real model (`OPENAI_MODEL`, default `gpt-4o-mini`) with
   the uploaded files as context; it falls back to the built-in engine if the
   API is unreachable.

## Configuration (environment variables)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port the site listens on |
| `OPENAI_API_KEY` | _(unset)_ | Enables GPT answers **and GPT images** when set |
| `OPENAI_MODEL` | `gpt-4o-mini` | Chat model used in GPT mode |
| `OPENAI_IMAGE_MODEL` | `gpt-image-1` | Image model used in GPT mode (e.g. `dall-e-3`) |
| `WEBHOOK_URL` | _(unset)_ | POSTs every new request (prompt + file names + output preview) to this URL — handy to forward requests to the owner, an agent, Zapier/Make, etc. |

## Deploy

This is a plain Node server (`npm start`), so it runs anywhere Node runs:
Render / Railway / a VPS with `npm install && npm start`, or any PM2/nginx
setup. Add `OPENAI_API_KEY` in the host's environment variables to enable
GPT mode. Uploaded files and the feed are stored under `data/` (gitignored) —
on ephemeral hosts, attach a persistent disk for `data/` if you want the
feed and uploads to survive restarts.

## API

| Endpoint | Description |
|---|---|
| `POST /api/submit` | multipart form: `prompt`, `name`, `title`, `files[]` → returns the request with its AI `output` |
| `POST /api/generate-image` | JSON `{prompt, name, title, size}` → returns a record with `output.imageUrl`; the picture is served at that URL (`/generated/…`) |
| `GET /api/requests` | Feed (all past requests + outputs) |
| `GET /api/requests/:id` | One request with full output |
| `DELETE /api/requests/:id` | Remove a request from the site |
| `GET /api/health` | Health + AI mode |

## Project layout

```
server.js            HTTP server + API + storage (data/requests.json)
server/extract.js    Text extraction from PDF / DOCX / text / code files
server/ai.js         Built-in AI engine (+ optional OpenAI mode)
server/image.js      Image generation: GPT images API (+ built-in art engine)
public/index.html    The site
public/app.js        Upload (files + folders + drag&drop), submit, feed
public/style.css
```
