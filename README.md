# EasyFlow

**Learn smarter. Flow easier.**

EasyFlow is a Next.js educational workspace that turns authorized YouTube transcripts, text and PDFs into structured courses, study plans, quizzes, notes and flashcards. The dashboard opens at `/`; the marketing site is at `/landing`.

## Quick start (macOS)

1. Install Node.js 22.13 or newer (Node 22 LTS recommended): `brew install node@22`.
2. Clone this repository and run `npm install`.
3. Copy `.env.example` to `.env.local` (optional for local mode).
4. Run `npm run dev` and open `http://localhost:3000`.

No API keys or paid subscriptions are required for local development. SQLite uses Node’s built-in `node:sqlite` module; the database is created at `.data/easyflow.sqlite`. Node 22 may print an experimental SQLite warning. The folder is ignored by Git. Back it up before deleting it.

## What works without credentials

- Real local email/password authentication with salted scrypt hashes and HTTP-only sessions.
- Isolated guest workspaces with three clearly labeled, original starter courses.
- Course generation from supplied authorized text, transcripts and text-based PDFs (local heading/paragraph organization, not simulated AI).
- Persistent modules, lessons, progress, study sessions, notes, flashcards, quiz attempts and certificates.
- Spaced repetition, quiz scoring, learning analytics, course management and data export.
- Source-based tutor retrieval. It explicitly identifies itself as source mode when no AI provider is configured.

## External integrations

| Service | Variables | Notes |
| --- | --- | --- |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Apply `supabase/migrations/001_easyflow.sql`. Enable email/password and Google providers in Supabase Auth. |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional; free-tier quotas and availability vary. |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_MODEL`, `AI_PROVIDER=openai` | Optional; billing may apply. |
| YouTube Data API | `YOUTUBE_API_KEY` | Metadata and playlist access; API quota applies. Official oEmbed is attempted for individual videos without a key. |
| Authorized transcript provider | `TRANSCRIPT_API_URL`, `TRANSCRIPT_API_KEY` | Optional POST endpoint receiving `{url}` and returning `{text,segments?}`. No scraping or unauthorized downloads. |
| Email delivery | `RESEND_API_KEY`, `EMAIL_FROM` | Local password recovery email. Supabase handles recovery when configured. |

Never put secret keys in `NEXT_PUBLIC_*` variables. Only the Supabase URL and anon key are public. Keep service-role keys on the server.

## Supabase setup

1. Create a Supabase project (free tier where eligible).
2. Run `supabase/migrations/001_easyflow.sql` in the SQL editor, or `supabase db push` with the Supabase CLI. Existing databases should also apply `002_harden_user_role.sql` and `003_guest_provisioning.sql`.
3. Configure email/password and Google OAuth in Supabase Auth. Add your app’s `/auth/callback` URL to allowed redirects.
4. Set the three Supabase environment variables and `APP_URL`.
5. Create a `learning-materials` storage bucket if not already created by the migration; it is private and owner-scoped.

All private tables have RLS policies. The application uses server-side service-role access with explicit user filters; private client queries must use authenticated Supabase sessions. When Supabase is configured, guest workspaces are persisted in PostgreSQL behind an HTTP-only cookie; they are not shared across devices. Registering from a guest workspace transfers its data when the account has no courses.

## Commands

- `npm run dev` — development server, binds to `0.0.0.0`.
- `npm run build` — production build.
- `npm start` — production server.
- `npm run lint` — TypeScript checking.
- `npm test` — unit tests (integration test skips unless a server URL is supplied).
- `EASYFLOW_TEST_URL=http://localhost:3000 npm test` — API integration tests against a running server.
- `npm run test:e2e` — Playwright end-to-end tests (start the server first).
- `npm run worker` — durable local generation-job worker.
- `npm run db:migrate` — print the Supabase migration instructions.

## Deployment

Vercel supports the Next.js application. Configure all environment variables and Supabase before deploying. SQLite is for local development only: Vercel’s filesystem is ephemeral. Use Supabase for persistent production storage. Set `APP_URL` to the public HTTPS origin. For long-running AI generation, use the worker process or a durable queue; the API also resumes queued jobs on polling.

## Security and content permissions

- No fake authentication or fabricated analytics.
- No invented transcripts or video timestamps. Only explicitly supplied timestamp maps are used.
- YouTube videos use the official iframe player; no video downloading.
- Markdown is sanitized; uploads are limited to 10 MB and validated as PDFs.
- Rate limits, origin checks, input validation and owner-filtered database queries are enforced.
- AI prompts treat course material as untrusted data and distinguish source-derived explanations from additional knowledge.

## Project structure

See `docs/ARCHITECTURE.md` and `docs/API.md`. Core folders: `src/app` (App Router pages and routes), `src/components` (UI), `src/lib` (data, auth, AI, jobs), `supabase/migrations` (PostgreSQL/RLS), `tests` (unit and E2E), `public` (assets/PWA).
