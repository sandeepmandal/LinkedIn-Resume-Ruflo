/**
 * Apply Pipeline — enforced sequence for every application:
 *   1. Scrape full JD
 *   2. Analyze JD for red flags (visa, W2-only, etc.)
 *   3. Score match against profile
 *   4. Tailor resume with Claude (ATS-optimized)
 *   5. Convert to PDF
 *   6. Return ready-to-apply package
 *
 * Claude handles steps 2 + 4. Gemini handles step 3.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { chromium } from 'playwright';
import { route } from '../ai/router.js';
import { getProfile, getResumePath } from '../config/loader.js';
const USER_PROFILE = getProfile();
const SANDEEP_PROFILE = USER_PROFILE;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RESUMES_DIR = path.join(__dirname, '../../data/resumes');

export type PipelineResult = {
  jobTitle: string;
  company: string;
  matchScore: number;
  recommendation: 'apply' | 'consider' | 'skip';
  redFlags: string[];
  resumePath: string;      // path to tailored PDF
  resumeMd: string;        // tailored resume markdown
  jdSummary: string;       // key requirements extracted
  applyMethod: 'easy_apply' | 'portal' | 'unknown';
  portalUrl?: string;
};

// ─── 1. Scrape JD ──────────────────────────────────────────────────────────

export async function scrapeLinkedInJD(jobUrl: string): Promise<{ title: string; company: string; description: string; hasEasyApply: boolean; applyUrl: string }> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  try {
    await page.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);

    const title = await page.$eval('h1', el => el.textContent?.trim() ?? '').catch(() => '');
    const company = await page.$eval('.topcard__org-name-link, .job-details-jobs-unified-top-card__company-name', el => el.textContent?.trim() ?? '').catch(() => '');
    const description = await page.$eval('.description__text, .jobs-description__content', el => el.textContent?.trim() ?? '').catch(() => '');
    const hasEasyApply = await page.$('.jobs-apply-button--top-card').then(el => !!el).catch(() => false);
    const applyBtn = await page.$('a[href*="/apply/"], .jobs-apply-button--top-card').catch(() => null);
    const applyUrl = applyBtn ? await applyBtn.getAttribute('href') ?? jobUrl : jobUrl;

    return { title, company, description: description.slice(0, 4000), hasEasyApply, applyUrl };
  } finally {
    await browser.close();
  }
}

// ─── 2. Analyze JD with Claude ─────────────────────────────────────────────

export async function analyzeJD(title: string, company: string, description: string): Promise<{
  redFlags: string[];
  keyRequirements: string[];
  preferredSkills: string[];
  visaFriendly: boolean;
  workType: string;
  summary: string;
}> {
  const text = await route(
    'analyze_jd',
    'You are a job description analyst. Extract structured information and identify red flags for an H1B visa holder. Respond with valid JSON only.',
    `Analyze this job description for ${USER_PROFILE.name} (${USER_PROFILE.workAuthorization} visa holder, ${USER_PROFILE.yearsOfExperience} years ${USER_PROFILE.domain} experience).

JOB: ${title} at ${company}

DESCRIPTION:
${description}

Return JSON:
{
  "redFlags": ["list any: W2-only, USC/GC required, no sponsorship, background check issues"],
  "keyRequirements": ["top 5 must-have skills/experience"],
  "preferredSkills": ["nice-to-have skills"],
  "visaFriendly": true/false,
  "workType": "remote|hybrid|onsite",
  "summary": "2 sentence summary of what they need"
}`,
    1024
  );

  try {
    return JSON.parse(text.replace(/```json\n?|\n?```/g, '').trim());
  } catch {
    return { redFlags: [], keyRequirements: [], preferredSkills: [], visaFriendly: true, workType: 'remote', summary: description.slice(0, 200) };
  }
}

// ─── 3. Score match with Gemini ────────────────────────────────────────────

export async function scoreMatch(title: string, company: string, description: string): Promise<{ score: number; reason: string; recommendation: 'apply' | 'consider' | 'skip' }> {
  const text = await route(
    'score_match',
    'You are a career advisor. Score job matches. Respond with valid JSON only.',
    `Score this job match for ${USER_PROFILE.name}.

CANDIDATE:
- 6 years SAP MM/SCM/S4HANA/MDM/WM experience
- Skills: ${SANDEEP_PROFILE.skills.join(', ')}
- Certifications: ${SANDEEP_PROFILE.certifications.join(', ')}
- Companies: Infosys (SAP SCM Consultant), Accenture (SAP MM/SRM)

JOB: ${title} at ${company}
${description.slice(0, 1500)}

JSON response:
{"score": 0-100, "reason": "2 sentences", "recommendation": "apply|consider|skip"}`,
    512
  );
  try {
    return JSON.parse(text.replace(/```json\n?|\n?```/g, '').trim());
  } catch {
    return { score: 60, reason: 'Could not score', recommendation: 'consider' };
  }
}

// ─── 4. Tailor resume with Claude ──────────────────────────────────────────

export async function tailorWithClaude(title: string, company: string, description: string): Promise<string> {
  const resumePath = getResumePath();
  const baseResume = fs.existsSync(resumePath) ? fs.readFileSync(resumePath, 'utf-8') : '';

  return route(
    'tailor_resume',
    `You are an expert ATS resume writer for SAP consulting roles. You optimize resumes to pass ATS screening and impress technical recruiters. Rules:
- Mirror exact keywords from the JD naturally
- Lead with the most relevant experience
- Quantify every achievement possible
- Keep all facts 100% truthful — only reorder and reword
- Use standard section headers (SUMMARY, EXPERIENCE, SKILLS, CERTIFICATIONS, EDUCATION)
- Return clean markdown, no commentary`,
    `Tailor this resume for maximum ATS match.

TARGET JOB: ${title} at ${company}

JOB DESCRIPTION:
${description.slice(0, 3000)}

CANDIDATE BASE RESUME:
${baseResume}

Return the complete tailored resume in clean markdown.`,
    3000
  );
}

// ─── 5. Save tailored resume as PDF ────────────────────────────────────────

export async function saveTailoredResume(company: string, title: string, markdown: string): Promise<string> {
  const slug = `${company.replace(/[^a-zA-Z0-9]/g, '_')}_${title.replace(/[^a-zA-Z0-9]/g, '_')}_${new Date().toISOString().slice(0, 10)}`;
  const mdPath = path.join(RESUMES_DIR, `Resume_${slug}.md`);
  const pdfPath = path.join(RESUMES_DIR, `Resume_${slug}.pdf`);

  fs.mkdirSync(RESUMES_DIR, { recursive: true });
  fs.writeFileSync(mdPath, markdown);

  // Convert to PDF using python script
  try {
    execSync(`python3 "${path.join(__dirname, '../../scripts/md_to_pdf.py')}" "${mdPath}" "${pdfPath}"`, { timeout: 30000 });
  } catch {
    // PDF conversion failed — md still saved
  }

  return fs.existsSync(pdfPath) ? pdfPath : mdPath;
}

// ─── Main Pipeline Entry ────────────────────────────────────────────────────

export async function runApplyPipeline(jobUrl: string): Promise<PipelineResult> {
  // 1. Scrape JD
  const { title, company, description, hasEasyApply, applyUrl } = await scrapeLinkedInJD(jobUrl);

  // 2 + 3. Analyze and score in parallel
  const [analysis, matchResult] = await Promise.all([
    analyzeJD(title, company, description),
    scoreMatch(title, company, description),
  ]);

  // 4. Tailor resume with Claude
  const tailoredMd = await tailorWithClaude(title, company, description);

  // 5. Save to PDF
  const resumePath = await saveTailoredResume(company, title, tailoredMd);

  return {
    jobTitle: title,
    company,
    matchScore: matchResult.score,
    recommendation: matchResult.recommendation,
    redFlags: analysis.redFlags,
    resumePath,
    resumeMd: tailoredMd,
    jdSummary: analysis.summary,
    applyMethod: hasEasyApply ? 'easy_apply' : 'portal',
    portalUrl: hasEasyApply ? undefined : applyUrl,
  };
}
