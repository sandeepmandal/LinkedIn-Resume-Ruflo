import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import { getDashboardData, updateApplicationStatus, getAllApplications } from '../mcp/tools/tracker.js';
import { getDb, insertApplication } from '../db/database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = parseInt(process.env.DASHBOARD_PORT ?? '3001');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/dashboard', (_req, res) => {
  res.json(getDashboardData());
});

app.post('/api/applications', (req, res) => {
  const { company, role, platform, job_url, job_description, match_score, status, resume_version, cover_letter, notes } = req.body;
  const id = insertApplication({
    company, role,
    platform: platform ?? 'LinkedIn',
    job_url: job_url ?? null,
    job_description: job_description ?? null,
    match_score: match_score ?? null,
    status: status ?? 'applied',
    resume_version: resume_version ?? null,
    cover_letter: cover_letter ?? null,
    applied_at: (status === 'applied' || !status) ? new Date().toISOString() : undefined,
    notes: notes ?? null
  });
  res.json({ success: true, id });
});

app.patch('/api/applications/:id/status', (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  updateApplicationStatus(parseInt(id), status);
  res.json({ success: true });
});

app.delete('/api/applications/:id', (req, res) => {
  const { id } = req.params;
  getDb().prepare('DELETE FROM applications WHERE id = ?').run(parseInt(id));
  res.json({ success: true });
});

app.get('/api/reminders', (_req, res) => {
  const reminders = getDb().prepare(`
    SELECT r.*, a.company, a.role FROM reminders r
    JOIN applications a ON r.application_id = a.id
    ORDER BY r.remind_at ASC
  `).all();
  res.json(reminders);
});

app.listen(PORT, () => {
  console.log(`🚀 LinkedIn Agent Dashboard running at http://localhost:${PORT}`);
});
