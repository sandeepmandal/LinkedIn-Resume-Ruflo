#!/usr/bin/env tsx
/**
 * Log a job application to the dashboard after applying on LinkedIn.
 * Usage: npx tsx scripts/log-application.ts <company> <role> <job_url> <resume_file> [match_score] [notes]
 */
import { config } from 'dotenv';
config();

const [,, company, role, jobUrl, resumeFile, matchScore, ...noteParts] = process.argv;

if (!company || !role) {
  console.error('Usage: npx tsx scripts/log-application.ts <company> <role> <job_url> <resume_file> [match_score] [notes]');
  process.exit(1);
}

const PORT = process.env.DASHBOARD_PORT ?? '3001';
const notes = noteParts.join(' ') || null;

const payload = {
  company,
  role,
  platform: 'LinkedIn',
  job_url: jobUrl ?? null,
  resume_version: resumeFile ?? null,
  match_score: matchScore ? parseInt(matchScore) : null,
  status: 'applied',
  notes
};

try {
  const res = await fetch(`http://localhost:${PORT}/api/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const text = await res.text();
    console.error('❌ Failed to log application:', text);
    process.exit(1);
  }

  const data = await res.json() as { success: boolean; id: number };
  console.log(`✅ Application logged to dashboard (ID: ${data.id})`);
  console.log(`   Company: ${company}`);
  console.log(`   Role: ${role}`);
  console.log(`   Resume: ${resumeFile ?? 'not specified'}`);
  console.log(`   Dashboard: http://localhost:${PORT}`);
} catch (err: any) {
  console.error('❌ Dashboard server not reachable. Start it with: npx tsx src/dashboard/server.ts');
  console.error(err.message);
}
