import { generate } from '../../ai/client.js';
import { getProfile } from '../../config/loader.js';

export const SANDEEP_PROFILE = getProfile();

export async function optimizeLinkedInSection(section: string, currentContent: string, targetRole?: string): Promise<string> {
  const p = getProfile();
  const systemPrompt = `You are an expert LinkedIn profile optimizer and career coach specializing in ${p.domain} and enterprise technology roles.
Your goal is to rewrite LinkedIn profile sections to maximize visibility, keyword optimization, and professional impact.
Always write in first person for summaries, third person is fine for titles. Be specific, quantify achievements where possible, use strong action verbs, and include relevant keywords for ATS optimization.`;

  const userPrompt = `Optimize the following LinkedIn ${section} for ${p.name}, a ${p.domain} professional with ${p.yearsOfExperience} years of experience.
${targetRole ? `Target role: ${targetRole}` : ''}

Current ${section}:
${currentContent}

Profile context:
- Skills: ${p.skills.join(', ')}
- Certifications: ${p.certifications.join(', ')}
- Companies: ${p.companies.map(c => `${c.name} (${c.role})`).join(', ')}

Rewrite the ${section} to:
1. Lead with the most impactful keywords
2. Quantify achievements and scope (team size, project scale, cost savings)
3. Include ATS-friendly keywords naturally
4. Show business impact, not just tasks
5. Keep it concise and compelling

Return ONLY the optimized content, no explanations.`;

  return generate(systemPrompt, userPrompt, 1024);
}

export async function generateOptimizedProfile(): Promise<Record<string, string>> {
  const p = getProfile();
  const sections: Record<string, string> = {
    headline: `${p.currentTitle} at ${p.currentCompany}`,
    summary: `${p.domain} professional with ${p.yearsOfExperience} years of experience. Skills: ${p.skills.slice(0, 6).join(', ')}.`,
    experience: p.companies.map(c => `${c.role} at ${c.name} (${c.period})`).join('\n'),
  };

  const optimized: Record<string, string> = {};
  for (const [key, content] of Object.entries(sections)) {
    optimized[key] = await optimizeLinkedInSection(key.replace('_', ' '), content);
  }
  return optimized;
}
