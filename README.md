# ReqWise AI

ReqWise AI is a full-stack requirements engineering workspace for turning natural-language project briefs into reviewable software artifacts. It provides private project workspaces, requirements management, AI-assisted generators, user stories, structured use cases, Mermaid diagrams, quality checks, basic traceability, and Markdown/PDF exports.

> AI output is always presented as a suggestion. A human must review and approve generated requirements before using them as a specification.

## Technology

- Next.js App Router, React, TypeScript (strict), Tailwind CSS, Lucide, Recharts
- PostgreSQL with Prisma ORM and UUID records
- Cookie-based authenticated sessions with bcrypt password hashing
- Gemini via the official `@google/genai` SDK, behind a provider layer
- Mermaid, PDFKit, Zod, Vitest

## Start locally

1. Create a PostgreSQL database named `reqwise_ai` using your local PostgreSQL installation.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` plus a fresh random `SESSION_SECRET` of at least 32 bytes in all environments.
3. Install packages with `npm install`.
4. Apply the checked-in migration with `npx prisma migrate dev`.
5. For a local demo database only, set DEMO_PASSWORD to a unique value of at least 16 characters and run `npm run db:seed`. Log in as demo@example.invalid.
6. Run `npm run dev` and open `http://localhost:3000`.

## AI configuration

The application deliberately works without paid API credentials. Set `AI_PROVIDER="mock"` (or leave `GEMINI_API_KEY` blank) for clearly labelled deterministic local suggestions.

For Gemini, set `AI_PROVIDER="gemini"`, `GEMINI_API_KEY`, and optionally `GEMINI_MODEL` in `.env`. The key is never sent to the browser. The server validates every returned JSON payload with Zod, tracks each generation, limits expensive requests per process, and reports safe retryable errors.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the local application |
| `npm run typecheck` | Run strict TypeScript checking |
| `npm run lint` | Lint the project |
| `npm test` | Run unit tests without calling Gemini |
| `npm run build` | Build the production application |
| `npx prisma migrate dev` | Apply the database migration |
| `npm run db:seed` | Seed the optional demo account |

## Notes and known limits

- The in-process rate limiter is appropriate for a single local instance. Use a shared store such as Redis before horizontally scaling.
- Mermaid source export is included in Markdown/PDF. PNG/SVG file download can be added by saving the Mermaid renderer output if required for deployment.
- The Prisma migration is checked in but cannot be applied until your local database credentials are configured.

### Submission environment

Set `SESSION_SECRET` to a privately generated random secret of at least 32 bytes for production. Use the same value across application instances. Replacing it invalidates existing sessions.

Arabic and bilingual specifications use local headless Chromium for bidirectional text layout and font embedding. Install Chrome, Edge or Chromium with an Arabic-capable font such as Arial or DejaVu Sans on the application host. For a nonstandard installation, set `PDF_CHROMIUM_PATH` to its executable. The application account needs permission to launch the browser with its sandbox enabled and to write isolated temporary files. Mermaid is exported as source in both formats.

The export regression tests also require `pdftotext` on the test machine. Git for Windows' bundled Xpdf executable is detected automatically. To include the PostgreSQL integration tests, configure a test database with the existing schema, set `REQWISE_DB_TEST=1`, and run `npm test`. The export test rolls back its synthetic records. The concurrent generation test needs permission to create a schema. It applies the existing migrations to a new, randomly named schema and removes that schema after the test.

### Project creation and story editing

Send a fresh UUID in the `Idempotency-Key` header for each intended `POST /api/projects`. Reuse the key and the same project details after a timeout. The first creation returns 201 and a replay returns the same project with 200. A changed payload using the same key returns 409. Each signed-in user has a separate key namespace. Apply the included additive migration before deploying this version.

The saved story sentence is authoritative in the workspace and in working and reviewed exports. Editing the sentence preserves it verbatim. Changing role, feature or benefit recomposes a structured story, while independent wording is retained and marked as a wording override. Exports keep the structured fields as reference information. Existing editions retain their captured wording.
