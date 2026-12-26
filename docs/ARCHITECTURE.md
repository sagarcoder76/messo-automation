# EasyFlow architecture

## Runtime

Next.js 15 App Router, React 19, TypeScript, Node.js 22. The UI uses Tailwind CSS, Radix Dialog, Lucide, Framer Motion and Recharts. Inter is bundled locally. The app shell is client-rendered for interactive data; page shells and metadata are server-rendered.

## Data adapter

`src/lib/db.ts` exposes normalized CRUD operations. Local mode uses Node SQLite with WAL and parameterized statements. Supabase mode uses the server-only service-role client with explicit owner filters. PostgreSQL RLS policies protect direct authenticated access. Cloud guest workspaces use isolated, cookie-bound Supabase identities and persist in PostgreSQL; they are not shared across devices.

## Authentication

Local mode: salted scrypt hashes, random 48-byte session tokens, HTTP-only SameSite cookies, password reset tokens with expiry. Supabase mode: Supabase Auth email/password, Google OAuth and email verification. The admin role is never accepted from a client request.

## Course pipeline

URL validation → metadata retrieval → authorized transcript ingestion → chunking → concept organization → schema validation → normalized module/lesson storage → quizzes → study schedule → notification. Jobs persist their status and errors; the API resumes queued jobs and `npm run worker` provides a durable local worker. Local organization is explicitly labeled and does not simulate AI. Gemini and OpenAI are configurable providers; AI output is schema-validated and timestamp claims are checked against supplied maps.

## Retrieval and tutoring

Lessons are retrieved with lexical relevance in local mode. When configured, AI responses are grounded in retrieved course material and clearly distinguish source-derived content from additional knowledge. The PostgreSQL migration includes pgvector and a semantic matching function for embeddings. Tutor history persists; the streaming endpoint emits SSE chunks. The UI renders sanitized Markdown, syntax highlighting and KaTeX math.

## Scheduling and revision

Study sessions are persisted with dates, durations and completion state. Missed sessions can be shifted without deleting progress. Flashcards use a deterministic SM-2-style interval update. Quiz submissions are scored server-side, with results and weak concepts stored for analytics.

## Security boundaries

No secret keys in browser bundles. Owner filters on all user data operations. RLS on private tables. Rate limiting, origin checks, input validation, PDF signature checks and upload limits. Markdown sanitization. No code execution in the browser playground; code examples are displayed as text.

## Performance

Small route-level bundles, dynamic PDF export imports, lazy images, local fonts, indexed queries, pagination-ready adapter and lightweight SQLite. The dashboard uses real data; starter content is labeled and no analytics are fabricated.
