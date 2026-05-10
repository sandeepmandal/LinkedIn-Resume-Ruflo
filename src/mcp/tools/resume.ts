import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getProfile, getResumePath } from '../../config/loader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
import { generate as gemini } from '../../ai/client.js';      // Gemini: cover letters, CV
import { generate as claude } from '../../ai/claude-client.js'; // Claude: resume tailoring (ATS)

const SANDEEP_PROFILE = getProfile();

function loadBaseResume(): string {
  const mdPath = getResumePath();
  return fs.existsSync(mdPath) ? fs.readFileSync(mdPath, 'utf-8') : '';
}

export async function tailorResumeForJob(jobTitle: string, company: string, jobDescription: string): Promise<string> {
  // Claude handles resume tailoring — superior ATS keyword reasoning vs Gemini
  return claude(
    `You are an elite ATS resume writer for SAP consulting. Your resumes pass Applicant Tracking Systems and impress technical recruiters. Rules:
- Mirror exact keywords from the JD naturally (do not stuff)
- Lead with the most relevant skills for THIS specific role
- Quantify every achievement (%, $, team size, ticket volume)
- Keep all facts 100% truthful — reorder and reword only
- Use clean standard headers: SUMMARY, EXPERIENCE, SKILLS, CERTIFICATIONS, EDUCATION
- Return complete tailored resume in clean text, no commentary`,
    `Tailor this resume for maximum ATS match.

TARGET JOB: ${jobTitle} at ${company}

JOB DESCRIPTION:
${jobDescription}

BASE RESUME:
${loadBaseResume()}

Return the complete tailored resume.`,
    3000
  );
}

export async function generateCoverLetter(jobTitle: string, company: string, jobDescription: string): Promise<string> {
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  return gemini(
    `You are an expert cover letter writer for SAP consulting professionals. Write compelling, personalized cover letters that connect the candidate's specific experience to the role's requirements. Be confident, specific, and professional. Avoid generic phrases.`,
    `Write a cover letter for ${SANDEEP_PROFILE.name} applying to the role below.

TARGET ROLE:
Title: ${jobTitle}
Company: ${company}
Description: ${jobDescription.slice(0, 1500)}

CANDIDATE PROFILE:
${JSON.stringify(SANDEEP_PROFILE, null, 2)}

Date: ${today}

Write a 3-paragraph cover letter:
1. Opening: Why this company/role specifically, strong hook
2. Body: 2-3 most relevant achievements with specifics mapped to job requirements
3. Closing: Call to action, enthusiasm

Format as a proper business letter. Do not use placeholders.`,
    1024
  );
}

export async function generateCV(targetRole?: string): Promise<string> {
  return gemini(
    `You are an expert CV writer for SAP consulting professionals. Create comprehensive, achievement-focused CVs that emphasize technical depth, project impact, and consulting expertise.`,
    `Create a comprehensive CV for ${SANDEEP_PROFILE.name}${targetRole ? ` targeting ${targetRole} roles` : ''}.

BASE RESUME DATA:
${loadBaseResume()}

Create a detailed CV that:
1. Expands on technical achievements with more detail than a resume
2. Includes a comprehensive skills matrix
3. Details project scope, team size, and business impact
4. Highlights certifications prominently
5. Uses a professional CV format (longer and more detailed than a resume)
6. Adds a "Key Projects" section with notable implementations`,
    2048
  );
}

export function saveDocument(filename: string, content: string): string {
  const outputDir = path.join(__dirname, '../../../data/generated');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  const filepath = path.join(outputDir, filename);
  fs.writeFileSync(filepath, content, 'utf-8');
  return filepath;
}
