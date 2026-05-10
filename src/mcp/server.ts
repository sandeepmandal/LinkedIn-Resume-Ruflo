import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import 'dotenv/config';

import { optimizeLinkedInSection, generateOptimizedProfile } from './tools/profile.js';
import { searchAllPlatforms, searchLinkedInJobs, searchIndeedJobs, searchGlassdoorJobs, scrapeJobDescription, scoreJobMatch } from './tools/jobs.js';
import { tailorResumeForJob, generateCoverLetter, generateCV, saveDocument } from './tools/resume.js';
import { saveApplication, markApplied, getDashboardData, scheduleFollowUpReminders, startReminderWatcher, updateApplicationStatus } from './tools/tracker.js';
import { runApplyPipeline } from '../apply/pipeline.js';
import { applyViaPortal } from '../apply/portal-apply.js';

const server = new McpServer({
  name: 'linkedin-agent',
  version: '1.0.0'
});

// ─── LinkedIn Profile Tools ────────────────────────────────────────────────

server.tool(
  'optimize_linkedin_section',
  'Optimize a specific LinkedIn profile section (headline, summary, experience, skills)',
  {
    section: z.string().describe('Section to optimize: headline, summary, experience, skills'),
    current_content: z.string().describe('Current content of the section'),
    target_role: z.string().optional().describe('Target job role to optimize for')
  },
  async ({ section, current_content, target_role }) => {
    const optimized = await optimizeLinkedInSection(section, current_content, target_role);
    return { content: [{ type: 'text', text: `✅ Optimized ${section}:\n\n${optimized}` }] };
  }
);

server.tool(
  'generate_full_linkedin_profile',
  'Generate a fully optimized LinkedIn profile based on resume data',
  {},
  async () => {
    const profile = await generateOptimizedProfile();
    const output = Object.entries(profile)
      .map(([k, v]) => `### ${k.toUpperCase().replace('_', ' ')}\n${v}`)
      .join('\n\n---\n\n');
    return { content: [{ type: 'text', text: output }] };
  }
);

// ─── Job Search Tools ─────────────────────────────────────────────────────

server.tool(
  'search_jobs',
  'Search for jobs across LinkedIn, Indeed, and Glassdoor',
  {
    query: z.string().describe('Job search query e.g. "SAP SCM Consultant"'),
    location: z.string().describe('Location e.g. "Bangalore" or "Chicago"'),
    platform: z.enum(['all', 'linkedin', 'indeed', 'glassdoor']).default('all'),
    limit: z.number().default(10).describe('Max jobs per platform')
  },
  async ({ query, location, platform, limit }) => {
    let jobs;
    if (platform === 'linkedin') jobs = await searchLinkedInJobs(query, location, limit);
    else if (platform === 'indeed') jobs = await searchIndeedJobs(query, location, limit);
    else if (platform === 'glassdoor') jobs = await searchGlassdoorJobs(query, location, limit);
    else jobs = await searchAllPlatforms(query, location, limit);

    const output = jobs.map((j, i) =>
      `${i + 1}. **${j.title}** @ ${j.company} (${j.platform})\n   📍 ${j.location}\n   🔗 ${j.url}`
    ).join('\n\n');

    return { content: [{ type: 'text', text: `Found ${jobs.length} jobs:\n\n${output}` }] };
  }
);

server.tool(
  'score_job_match',
  'Score how well a job matches your profile',
  {
    title: z.string(),
    company: z.string(),
    platform: z.string(),
    url: z.string(),
    description: z.string().optional()
  },
  async ({ title, company, platform, url, description }) => {
    let desc = description ?? '';
    if (!desc && url) {
      desc = await scrapeJobDescription(url, platform).catch(() => '');
    }
    const result = await scoreJobMatch({ title, company, platform, url, description: desc, location: '' });
    const emoji = result.score >= 80 ? '🟢' : result.score >= 60 ? '🟡' : '🔴';
    return {
      content: [{
        type: 'text',
        text: `${emoji} Match Score: **${result.score}/100** (${result.recommendation.toUpperCase()})\n\n${result.reason}`
      }]
    };
  }
);

// ─── Resume / CV / Cover Letter Tools ────────────────────────────────────

server.tool(
  'tailor_resume',
  'Tailor your resume for a specific job',
  {
    job_title: z.string(),
    company: z.string(),
    job_description: z.string()
  },
  async ({ job_title, company, job_description }) => {
    const resume = await tailorResumeForJob(job_title, company, job_description);
    const filename = `resume_${company.replace(/\s+/g, '_')}_${Date.now()}.txt`;
    const filepath = saveDocument(filename, resume);
    return {
      content: [{
        type: 'text',
        text: `✅ Tailored resume saved to: ${filepath}\n\n---\n\n${resume}`
      }]
    };
  }
);

server.tool(
  'generate_cover_letter',
  'Generate a tailored cover letter for a job application',
  {
    job_title: z.string(),
    company: z.string(),
    job_description: z.string()
  },
  async ({ job_title, company, job_description }) => {
    const letter = await generateCoverLetter(job_title, company, job_description);
    const filename = `cover_letter_${company.replace(/\s+/g, '_')}_${Date.now()}.txt`;
    const filepath = saveDocument(filename, letter);
    return {
      content: [{
        type: 'text',
        text: `✅ Cover letter saved to: ${filepath}\n\n---\n\n${letter}`
      }]
    };
  }
);

server.tool(
  'generate_cv',
  'Generate a comprehensive CV, optionally targeted at a role',
  {
    target_role: z.string().optional()
  },
  async ({ target_role }) => {
    const cv = await generateCV(target_role);
    const filename = `cv_${target_role ? target_role.replace(/\s+/g, '_') + '_' : ''}${Date.now()}.txt`;
    const filepath = saveDocument(filename, cv);
    return {
      content: [{
        type: 'text',
        text: `✅ CV saved to: ${filepath}\n\n---\n\n${cv}`
      }]
    };
  }
);

// ─── Application Tracking Tools ───────────────────────────────────────────

server.tool(
  'save_application',
  'Save a job to the application tracker and schedule follow-up reminders',
  {
    company: z.string(),
    role: z.string(),
    platform: z.string(),
    job_url: z.string().optional(),
    job_description: z.string().optional(),
    match_score: z.number().optional(),
    notes: z.string().optional()
  },
  async ({ company, role, platform, job_url, job_description, match_score, notes }) => {
    const id = saveApplication({ company, role, platform, job_url, job_description, match_score, notes });
    scheduleFollowUpReminders(id, company, role);
    return {
      content: [{
        type: 'text',
        text: `✅ Saved application #${id} for **${role}** at **${company}**\n📅 5 follow-up reminders scheduled (days 3, 5, 7, 10, 14)\n🔗 View dashboard: http://localhost:3001`
      }]
    };
  }
);

server.tool(
  'mark_applied',
  'Mark a saved application as applied',
  {
    application_id: z.number()
  },
  async ({ application_id }) => {
    markApplied(application_id);
    return {
      content: [{
        type: 'text',
        text: `✅ Application #${application_id} marked as APPLIED on ${new Date().toLocaleDateString()}`
      }]
    };
  }
);

server.tool(
  'update_application_status',
  'Update the status of an application (applied, interviewing, rejected, offered)',
  {
    application_id: z.number(),
    status: z.enum(['pending_review', 'applied', 'interviewing', 'rejected', 'offered'])
  },
  async ({ application_id, status }) => {
    updateApplicationStatus(application_id, status);
    return {
      content: [{
        type: 'text',
        text: `✅ Application #${application_id} status updated to **${status.toUpperCase()}**`
      }]
    };
  }
);

server.tool(
  'get_dashboard',
  'Get the application dashboard data with stats and all applications',
  {},
  async () => {
    const { applications, stats } = getDashboardData();
    const statsText = `📊 **Dashboard Stats**
- Total: ${stats.total}
- Pending Review: ${stats.pending_review}
- Applied: ${stats.applied}
- Interviewing: ${stats.interviewing}
- Offered: ${stats.offered}
- Rejected: ${stats.rejected}
- Avg Match Score: ${stats.avg_match_score}%`;

    const appsText = applications.slice(0, 20).map(a =>
      `• [#${a.id}] **${a.role}** @ ${a.company} | ${a.platform} | Score: ${a.match_score ?? 'N/A'}% | Status: ${a.status} | ${a.applied_at ?? a.notes ?? ''}`
    ).join('\n');

    return {
      content: [{
        type: 'text',
        text: `${statsText}\n\n📋 **Recent Applications**\n${appsText || 'No applications yet'}`
      }]
    };
  }
);

// ─── Apply Pipeline Tools ─────────────────────────────────────────────────

server.tool(
  'prepare_application',
  'ALWAYS call this before applying to any job. Scrapes JD, scores match, tailors resume with Claude (ATS-optimized), detects Easy Apply vs portal.',
  {
    job_url: z.string().describe('LinkedIn job URL'),
  },
  async ({ job_url }) => {
    const result = await runApplyPipeline(job_url);

    const flagText = result.redFlags.length
      ? `\n⚠️  RED FLAGS:\n${result.redFlags.map(f => `  • ${f}`).join('\n')}`
      : '';

    const scoreEmoji = result.matchScore >= 80 ? '🟢' : result.matchScore >= 60 ? '🟡' : '🔴';
    const methodText = result.applyMethod === 'easy_apply'
      ? '✅ LinkedIn Easy Apply available'
      : `🌐 Company portal — URL: ${result.portalUrl ?? 'see job page'}`;

    return {
      content: [{
        type: 'text',
        text: `📋 Application Package Ready
${scoreEmoji} Match Score: ${result.matchScore}/100 (${result.recommendation.toUpperCase()})
🏢 ${result.jobTitle} @ ${result.company}
📝 JD Summary: ${result.jdSummary}
${flagText}

📄 Tailored Resume (Claude ATS): ${result.resumePath}

${methodText}

Next step:
${result.applyMethod === 'easy_apply'
  ? '→ Use LinkedIn Easy Apply with the resume above'
  : '→ Call apply_via_portal with the portalUrl and resumePath above'}`,
      }]
    };
  }
);

server.tool(
  'apply_via_portal',
  'Apply to a job through a company portal (Greenhouse, Lever, Workday, etc.). Handles account creation, fills form from profile, remembers answers.',
  {
    portal_url: z.string().describe('Company portal URL to apply at'),
    resume_pdf_path: z.string().describe('Path to the tailored resume PDF from prepare_application'),
    job_title: z.string().optional(),
    company: z.string().optional(),
  },
  async ({ portal_url, resume_pdf_path, job_title, company }) => {
    const result = await applyViaPortal(portal_url, resume_pdf_path);

    if (result.missingFields.length > 0) {
      return {
        content: [{
          type: 'text',
          text: `⏸️  Portal form partially filled (${result.ats}).
Browser is open for review.

❓ NEEDS MANUAL INPUT — please provide values for:
${result.missingFields.map(f => `  • ${f}`).join('\n')}

Reply with the values and I will fill them in and remember them for future applications.`
        }]
      };
    }

    return {
      content: [{
        type: 'text',
        text: `✅ Portal form filled (${result.ats})
${result.message}

Review the form in the browser, then click Submit when ready.
After submitting, call save_application to log it to the dashboard.`
      }]
    };
  }
);

// ─── Start server ─────────────────────────────────────────────────────────

startReminderWatcher((msg, app) => {
  process.stderr.write(`\n🔔 REMINDER: ${msg}\n🔗 ${app.url ?? ''}\n`);
});

const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write('LinkedIn Agent MCP server running\n');
