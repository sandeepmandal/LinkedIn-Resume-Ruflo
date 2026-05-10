# LinkedIn Job Agent

An AI-powered MCP (Model Context Protocol) server that automates job searching, resume tailoring, and job applications — built to work with Claude AI.

## What it does

- **Searches jobs** across LinkedIn, Indeed, and Glassdoor
- **Analyzes job descriptions** for red flags (visa restrictions, W2-only, etc.) using Claude
- **Scores match** between your profile and the JD using Gemini
- **Tailors your resume** per job using Claude (ATS-optimized, keywords from JD)
- **Applies via LinkedIn Easy Apply** using browser automation
- **Applies via company portals** (Greenhouse, Lever, Workday, iCIMS, Taleo, SmartRecruiters, Jobvite)
- **Tracks all applications** in a local SQLite database with a web dashboard

## Architecture

```
Every application runs through a mandatory pipeline:
  JD scrape → red-flag analysis (Claude) → match score (Gemini)
            → resume tailoring (Claude) → PDF → apply

AI routing:
  Claude  → resume tailoring, JD analysis       (deep reasoning)
  Gemini  → job scoring, cover letters, profile  (fast/cheap)
```

## Setup

### 1. Clone and install

```bash
git clone https://github.com/yourusername/linkedin-agent
cd linkedin-agent
npm install
npx playwright install chromium
```

### 2. Configure API keys

```bash
cp .env.example .env
# Edit .env — add your Anthropic and Gemini API keys
```

### 3. Set up your personal data (no code editing needed)

```bash
# Profile — name, email, skills, work authorization
cp examples/profile.example.json data/profile.json
# edit data/profile.json with your details

# Credentials — LinkedIn login + portal account password
cp examples/accounts.example.json data/accounts.json
# edit data/accounts.json with your credentials

# Resume — your base resume in markdown (Claude tailors this per job)
cp examples/resume.example.md data/resume.md
# edit data/resume.md — paste your full resume
```

All files in `data/` are gitignored — **your personal data never leaves your machine**.

### 5. Start the MCP server

```bash
npx tsx src/mcp/server.ts
```

### 6. (Optional) Start the dashboard

```bash
npx tsx src/dashboard/server.ts
# Open http://localhost:3001
```

## MCP Tools

| Tool | Description |
|------|-------------|
| `prepare_application` | **Always call first.** Scrapes JD, scores match, tailors resume, returns package |
| `apply_via_portal` | Fills and submits company portal (Greenhouse, Lever, Workday, etc.) |
| `search_jobs` | Search LinkedIn / Indeed / Glassdoor |
| `score_job_match` | Score a job against your profile |
| `tailor_resume` | Tailor your resume for a specific JD |
| `generate_cover_letter` | Generate a tailored cover letter |
| `generate_cv` | Generate a comprehensive CV |
| `save_application` | Save to tracker + schedule follow-up reminders |
| `mark_applied` | Mark application as submitted |
| `update_application_status` | Update status (interviewing, offered, rejected) |
| `get_dashboard` | Get stats and recent applications |
| `optimize_linkedin_section` | Optimize a LinkedIn profile section |
| `generate_full_linkedin_profile` | Generate a complete optimized LinkedIn profile |

## Apply workflow

```
1. prepare_application(job_url)     ← mandatory first step
2a. Easy Apply detected  → apply via LinkedIn UI
2b. Portal detected      → apply_via_portal(portal_url, resume_path)
3. save_application(...)            ← log to dashboard
```

## What is gitignored (personal data)

| File | Contains |
|------|----------|
| `.env` | API keys |
| `data/profile.json` | Name, email, phone, skills, work authorization |
| `data/accounts.json` | LinkedIn login, portal password |
| `data/resume.md` | Your base resume |
| `data/resumes/` | Tailored PDFs (auto-generated per job) |
| `data/*.db` | Application history (SQLite) |
| `data/portal-answers.json` | Saved portal Q&A answers |

## Requirements

- Node.js 18+
- [Anthropic API key](https://console.anthropic.com)
- [Google Gemini API key](https://aistudio.google.com)
- Playwright (`npx playwright install chromium`)

## Claude Desktop / MCP config

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "linkedin-agent": {
      "command": "npx",
      "args": ["tsx", "/path/to/linkedin-agent/src/mcp/server.ts"],
      "env": {
        "ANTHROPIC_API_KEY": "your-key",
        "GEMINI_API_KEY": "your-key"
      }
    }
  }
}
```
