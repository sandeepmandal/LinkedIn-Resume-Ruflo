import cron from 'node-cron';
import {
  insertApplication, updateApplicationStatus, getAllApplications,
  getApplicationById, insertReminder, getPendingReminders, markReminderSent,
  type Application
} from '../../db/database.js';

export function saveApplication(app: Application): number {
  return insertApplication({ ...app, status: 'pending_review' });
}

export function markApplied(id: number): void {
  updateApplicationStatus(id, 'applied', new Date().toISOString());
}

export function getDashboardData() {
  const apps = getAllApplications();
  const stats = {
    total: apps.length,
    pending_review: apps.filter(a => a.status === 'pending_review').length,
    applied: apps.filter(a => a.status === 'applied').length,
    interviewing: apps.filter(a => a.status === 'interviewing').length,
    rejected: apps.filter(a => a.status === 'rejected').length,
    offered: apps.filter(a => a.status === 'offered').length,
    avg_match_score: Math.round(
      apps.filter(a => a.match_score).reduce((s, a) => s + (a.match_score ?? 0), 0) /
      Math.max(apps.filter(a => a.match_score).length, 1)
    )
  };
  return { applications: apps, stats };
}

// Schedule 4-5 follow-up reminders spaced over 2 weeks
export function scheduleFollowUpReminders(applicationId: number, company: string, role: string): void {
  const intervals = [3, 5, 7, 10, 14]; // days after saving
  const now = new Date();

  intervals.forEach((days, i) => {
    const remindAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const messages = [
      `Reminder ${i + 1}/5: Review and apply to ${role} at ${company}`,
      `Follow-up ${i + 1}/5: Don't miss ${role} at ${company} — deadline approaching`,
      `Nudge ${i + 1}/5: ${role} at ${company} still pending your application`,
      `Urgent reminder: ${role} at ${company} — apply today`,
      `Final reminder: Last chance to apply to ${role} at ${company}`
    ];
    insertReminder(applicationId, remindAt.toISOString(), messages[i]);
  });
}

// Check and fire pending reminders every minute
export function startReminderWatcher(onReminder: (msg: string, app: any) => void): void {
  cron.schedule('* * * * *', () => {
    const pending = getPendingReminders();
    for (const r of pending) {
      onReminder(r.message, { id: r.application_id, company: r.company, role: r.role, url: r.job_url });
      markReminderSent(r.id);
    }
  });
}

export { getAllApplications, getApplicationById, updateApplicationStatus };
