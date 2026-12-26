# EasyFlow API

All endpoints are under `/api`. Requests use JSON unless uploading a PDF. Mutations require same-origin requests. Responses are JSON `{...}` or `{error:string}` with 400/401/404/429 status codes. User data is owner-filtered.

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Health and database mode |
| GET | `/bootstrap` | User, courses, sessions, notifications, stats and integrations |
| POST | `/auth/register` | `{email,password,name}` |
| POST | `/auth/login` | `{email,password}` |
| POST | `/auth/logout` | Clear session |
| POST | `/auth/google` | Supabase OAuth URL |
| POST | `/auth/forgot` | `{email}` |
| POST | `/auth/reset` | `{token,password}` |
| PATCH | `/profile` | `{name,timezone,daily_goal,language,theme}` |
| DELETE | `/account` | Delete workspace and account data |
| GET | `/export` | Export user data as JSON |
| GET | `/youtube?url=` | Validate URL and retrieve metadata |
| POST | `/upload` | Multipart PDF field `file` (10 MB max) |
| GET | `/courses` | List owned courses |
| POST | `/courses` | `{sourceType,url,text,title,authorized,preferences}`; returns generation job |
| GET | `/courses/:id` | Course with modules and lessons |
| PATCH | `/courses/:id` | `{title,status,description}` |
| DELETE | `/courses/:id` | Delete owned course |
| POST | `/courses/:id/duplicate` | Duplicate course |
| POST | `/courses/:id/share` | Export authorized material |
| GET | `/jobs/:id` | Job status; resumes queued jobs |
| POST | `/jobs/:id` | Retry failed job |
| PATCH | `/lessons/:id` | `{completed,position}` |
| GET/POST | `/notes` | List or create note |
| POST | `/notes/generate` | `{course_id,lesson_id?,mode}` source-derived notes |
| PATCH/DELETE | `/notes/:id` | Edit or delete note |
| GET/POST | `/flashcards` | List or create flashcard |
| POST | `/flashcards/generate` | Generate source-grounded cards from course quizzes |
| PATCH | `/flashcards/:id` | `{rating:again|hard|good|easy}` |
| GET | `/quizzes` | List quizzes |
| POST | `/quizzes/custom` | `{course_id,count,kind}` custom or weekly assessment |
| GET | `/quizzes/:id` | Quiz without answers |
| POST | `/quizzes/:id/submit` | `{answers:{questionId:answer}}` |
| GET | `/tutor` | Conversation list |
| GET | `/tutor/:id` | Conversation messages |
| POST | `/tutor/stream` | `{message,courseId?,conversationId?}`; SSE stream |
| GET/POST | `/calendar` | List or create sessions |
| PATCH/DELETE | `/calendar/:id` | Update or remove session |
| POST | `/calendar/reschedule` | Shift missed sessions |
| GET | `/analytics` | Real activity, attempts and weak topics |
| GET/PATCH | `/notifications` | List or mark read |
| GET/POST | `/exam` | List or generate preparation plans |
| GET/POST | `/certificates` | List or issue certificate |
| GET/POST | `/bookmarks` | List or create bookmarks |
| GET | `/search?q=&course=` | Course-specific lexical retrieval |
| POST | `/feedback` | `{message}` |
| GET | `/admin` | Admin-only platform data |
| PATCH | `/admin/settings` | `{allow_guest?,ai_generation?}` feature flags |

## Generation preferences

`level`: beginner/intermediate/advanced. `language`: text. `dailyMinutes`: 5–720. `targetDate`: ISO date. `studyDays`: day abbreviations. `quizDifficulty`: easy/medium/hard/adaptive. `objectives`: text. `revisionFrequency`: daily/weekly/biweekly.
