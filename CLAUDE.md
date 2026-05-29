# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install                  # install dependencies
npx playwright install chromium  # install browser (required for all scraping/apply tools)

npm run dev                  # run MCP server with hot reload (tsx watch)
npm run dashboard            # run web dashboard at http://localhost:3001
npm run build                # compile TypeScript → dist/
npm run start                # run compiled MCP server (requires npm run build first)
```

PDF conversion requires Python dependencies:
```bash
pip install markdown weasyprint
```

There are no test scripts in this project.

## Data Setup (required before running)

Personal data lives in `data/` (gitignored) and is never committed:

```bash
cp examples/profile.example.json  data/profile.json    # fill in your details
cp examples/accounts.example.json data/accounts.json   # LinkedIn + portal credentials
cp examples/resume.example.md     data/resume.md       # base resume (Claude tailors this per job)
cp .env.example .env                                    # add ANTHROPIC_API_KEY + GEMINI_API_KEY
```

## Architecture

This project is an MCP server (`src/mcp/server.ts`) that Claude Desktop connects to via stdio. All MCP tools are registered in that single file; each tool delegates to a module under `src/mcp/tools/` or `src/apply/`.

### AI Routing (`src/ai/router.ts`)

Two AI providers are used with a strict split:
- **Claude** (`src/ai/claude-client.ts`) — `tailor_resume` and `analyze_jd` tasks only (deep ATS reasoning)
- **Gemini** (`src/ai/client.ts`) — `score_match`, `cover_letter`, `profile_optimize` (faster/cheaper)

The Gemini client has automatic model fallback: `gemini-2.0-flash-lite` → `gemini-2.0-flash` → `gemini-2.5-flash` → `gemini-1.5-flash`, with 429 retry handling.

### Application Pipeline (`src/apply/pipeline.ts`)

`prepare_application` is the mandatory first step before any application. It enforces this sequence:
1. Scrape the LinkedIn JD via Playwright (headless Chromium)
2. Analyze JD for red flags with Claude (`analyze_jd`)
3. Score match with Gemini (`score_match`) — steps 2+3 run in parallel
4. Tailor resume with Claude (`tailor_resume`)
5. Convert tailored markdown to PDF via `scripts/md_to_pdf.py` (Python + weasyprint); falls back to `.md` if PDF fails

### Portal Apply (`src/apply/portal-apply.ts`)

Used when a job has no LinkedIn Easy Apply. The browser is launched **non-headless** so the user can review before submitting — the tool intentionally never auto-submits.

ATS type is detected from the portal URL (Greenhouse, Lever, Workday, iCIMS, Taleo, SmartRecruiters, Jobvite). Form fields are matched against a `PROFILE_MAP` (direct profile fields) and the answers store. Unknown required fields are surfaced back to the MCP caller, which asks the user.

### Answers Store (`src/apply/answers-store.ts`)

Persists portal Q&A to `data/portal-answers.json`. Questions are normalized (lowercase, punctuation stripped) before storage so answers are reused across companies. `STANDARD_ANSWERS` contains hardcoded defaults for common EEO/sponsorship questions — these are always checked first.

### Persistence

- **SQLite** (`src/db/database.ts`) — `data/applications.db`, WAL mode. Three tables: `applications`, `reminders`, `profile_versions`. The `getDb()` call is lazy and auto-creates the schema.
- **Dashboard** (`src/dashboard/server.ts`) — Express server on port 3001 (configurable via `DASHBOARD_PORT`). REST API at `/api/dashboard`, `/api/applications`, `/api/applications/:id/status`, `/api/reminders`.

### Configuration Loading (`src/config/loader.ts`)

Profile and accounts are loaded lazily (cached after first load) from `data/profile.json` and `data/accounts.json`. Keys starting with `_` in those JSON files are treated as comments and stripped. Missing files throw with a helpful setup message rather than a raw error.

`src/config/user-profile.example.ts` is a stub — it documents that the TS-based profile approach was replaced by JSON files and is no longer used.

## Key Conventions

- All imports use `.js` extensions (ESM with `"type": "module"` and `"moduleResolution": "bundler"`).
- Browser instances in `src/apply/` and `src/mcp/tools/jobs.ts` are opened and closed per-call (no shared browser state), except `portal-apply.ts` which intentionally leaves the browser open for user review.
- Scraped job descriptions are capped at 3000–4000 characters before being passed to AI to stay within token budgets.
- AI responses that should be JSON are parsed with a regex strip for triple-backtick fences before `JSON.parse`; failures return safe defaults rather than throwing.
- Follow-up reminders are scheduled at days 3, 5, 7, 10, 14 after `save_application` and are checked by `startReminderWatcher` (polled every minute via `node-cron`) which writes to stderr.
