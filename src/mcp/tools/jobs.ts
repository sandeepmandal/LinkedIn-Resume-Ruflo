import { chromium } from 'playwright';
import { generate } from '../../ai/client.js';
import { SANDEEP_PROFILE } from './profile.js';

export type Job = {
  title: string;
  company: string;
  location: string;
  platform: string;
  url: string;
  description: string;
  matchScore?: number;
  matchReason?: string;
  postedAt?: string;
};

export async function searchLinkedInJobs(query: string, location: string, limit = 10): Promise<Job[]> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const jobs: Job[] = [];

  try {
    const searchUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(query)}&location=${encodeURIComponent(location)}&f_TPR=r604800`;
    await page.goto(searchUrl, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(2000);

    const cards = await page.$$('.job-search-card, .base-card');
    for (const card of cards.slice(0, limit)) {
      try {
        const title = await card.$eval('.base-search-card__title, h3', el => el.textContent?.trim() ?? '').catch(() => '');
        const company = await card.$eval('.base-search-card__subtitle, h4', el => el.textContent?.trim() ?? '').catch(() => '');
        const loc = await card.$eval('.job-search-card__location, .base-search-card__metadata', el => el.textContent?.trim() ?? '').catch(() => '');
        const url = await card.$eval('a', el => el.href).catch(() => '');
        if (title && company) {
          jobs.push({ title, company, location: loc, platform: 'LinkedIn', url, description: '' });
        }
      } catch {}
    }
  } finally {
    await browser.close();
  }
  return jobs;
}

export async function searchIndeedJobs(query: string, location: string, limit = 10): Promise<Job[]> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const jobs: Job[] = [];

  try {
    await page.setExtraHTTPHeaders({ 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' });
    const url = `https://www.indeed.com/jobs?q=${encodeURIComponent(query)}&l=${encodeURIComponent(location)}&fromage=7`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);

    const cards = await page.$$('[data-jk], .job_seen_beacon');
    for (const card of cards.slice(0, limit)) {
      try {
        const title = await card.$eval('h2 span, .jobTitle', el => el.textContent?.trim() ?? '').catch(() => '');
        const company = await card.$eval('[data-testid="company-name"], .companyName', el => el.textContent?.trim() ?? '').catch(() => '');
        const loc = await card.$eval('[data-testid="text-location"], .companyLocation', el => el.textContent?.trim() ?? '').catch(() => '');
        const jk = await card.getAttribute('data-jk').catch(() => null);
        const jobUrl = jk ? `https://www.indeed.com/viewjob?jk=${jk}` : '';
        if (title && company) {
          jobs.push({ title, company, location: loc, platform: 'Indeed', url: jobUrl, description: '' });
        }
      } catch {}
    }
  } finally {
    await browser.close();
  }
  return jobs;
}

export async function searchGlassdoorJobs(query: string, location: string, limit = 10): Promise<Job[]> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const jobs: Job[] = [];

  try {
    await page.setExtraHTTPHeaders({ 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' });
    const url = `https://www.glassdoor.com/Job/jobs.htm?sc.keyword=${encodeURIComponent(query)}&locT=C&locId=1147401`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(3000);

    const cards = await page.$$('[data-test="jobListing"], .react-job-listing');
    for (const card of cards.slice(0, limit)) {
      try {
        const title = await card.$eval('[data-test="job-title"], .jobLink', el => el.textContent?.trim() ?? '').catch(() => '');
        const company = await card.$eval('[data-test="employer-name"], .css-l2wjgv', el => el.textContent?.trim() ?? '').catch(() => '');
        const loc = await card.$eval('[data-test="emp-location"], .subtle', el => el.textContent?.trim() ?? '').catch(() => '');
        const anchor = await card.$('a').catch(() => null);
        const href = anchor ? await anchor.getAttribute('href') ?? '' : '';
        const jobUrl = href.startsWith('http') ? href : `https://www.glassdoor.com${href}`;
        if (title && company) {
          jobs.push({ title, company, location: loc, platform: 'Glassdoor', url: jobUrl, description: '' });
        }
      } catch {}
    }
  } finally {
    await browser.close();
  }
  return jobs;
}

export async function scrapeJobDescription(url: string, platform: string): Promise<string> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);

    let description = '';
    if (platform === 'LinkedIn') {
      description = await page.$eval('.description__text, .show-more-less-html', el => el.textContent?.trim() ?? '').catch(() => '');
    } else if (platform === 'Indeed') {
      description = await page.$eval('#jobDescriptionText, .jobsearch-jobDescriptionText', el => el.textContent?.trim() ?? '').catch(() => '');
    } else if (platform === 'Glassdoor') {
      description = await page.$eval('[data-test="jobDescriptionContent"], .jobDescriptionContent', el => el.textContent?.trim() ?? '').catch(() => '');
    }
    return description.slice(0, 3000);
  } finally {
    await browser.close();
  }
}

export async function scoreJobMatch(job: Job): Promise<{ score: number; reason: string; recommendation: string }> {
  const prompt = `You are a career advisor. Score how well this job matches the candidate's profile.

CANDIDATE PROFILE:
- Name: ${SANDEEP_PROFILE.name}
- Experience: ${SANDEEP_PROFILE.yearsOfExperience} years
- Core Skills: ${SANDEEP_PROFILE.skills.join(', ')}
- Certifications: ${SANDEEP_PROFILE.certifications.join(', ')}
- Background: SAP MM/SCM/S4HANA consultant, worked at Infosys and Accenture

JOB:
- Title: ${job.title}
- Company: ${job.company}
- Platform: ${job.platform}
- Description: ${job.description || 'Not available'}

Respond in JSON format:
{
  "score": <0-100>,
  "reason": "<2-3 sentence explanation of the match>",
  "recommendation": "<apply|consider|skip>",
  "key_matches": ["skill1", "skill2"],
  "gaps": ["gap1", "gap2"]
}`;

  try {
    const text = await generate('You are a career advisor. Always respond with valid JSON only, no markdown.', prompt, 512);
    const json = JSON.parse(text.replace(/```json\n?|\n?```/g, '').trim());
    return { score: json.score, reason: json.reason, recommendation: json.recommendation };
  } catch {
    return { score: 50, reason: 'Could not parse match score', recommendation: 'consider' };
  }
}

export async function searchAllPlatforms(query: string, location: string, limit = 8): Promise<Job[]> {
  const [linkedin, indeed, glassdoor] = await Promise.allSettled([
    searchLinkedInJobs(query, location, limit),
    searchIndeedJobs(query, location, limit),
    searchGlassdoorJobs(query, location, limit)
  ]);

  const all: Job[] = [
    ...(linkedin.status === 'fulfilled' ? linkedin.value : []),
    ...(indeed.status === 'fulfilled' ? indeed.value : []),
    ...(glassdoor.status === 'fulfilled' ? glassdoor.value : [])
  ];
  return all;
}
