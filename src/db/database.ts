import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '../../data/applications.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    initSchema(db);
  }
  return db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL,
      role TEXT NOT NULL,
      platform TEXT NOT NULL,
      job_url TEXT,
      job_description TEXT,
      match_score INTEGER,
      status TEXT DEFAULT 'pending_review',
      resume_version TEXT,
      cover_letter TEXT,
      applied_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER REFERENCES applications(id),
      remind_at TEXT NOT NULL,
      message TEXT,
      sent INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS profile_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      section TEXT NOT NULL,
      original TEXT,
      optimized TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

export type Application = {
  id?: number;
  company: string;
  role: string;
  platform: string;
  job_url?: string;
  job_description?: string;
  match_score?: number;
  status?: string;
  resume_version?: string;
  cover_letter?: string;
  applied_at?: string;
  notes?: string;
};

export function insertApplication(app: Application): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO applications (company, role, platform, job_url, job_description, match_score, status, resume_version, cover_letter, applied_at, notes)
    VALUES (@company, @role, @platform, @job_url, @job_description, @match_score, @status, @resume_version, @cover_letter, @applied_at, @notes)
  `);
  const result = stmt.run(app);
  return result.lastInsertRowid as number;
}

export function updateApplicationStatus(id: number, status: string, appliedAt?: string) {
  const db = getDb();
  db.prepare(`UPDATE applications SET status = ?, applied_at = COALESCE(?, applied_at) WHERE id = ?`)
    .run(status, appliedAt ?? null, id);
}

export function getAllApplications(): Application[] {
  return getDb().prepare(`SELECT * FROM applications ORDER BY created_at DESC`).all() as Application[];
}

export function getApplicationById(id: number): Application | undefined {
  return getDb().prepare(`SELECT * FROM applications WHERE id = ?`).get(id) as Application | undefined;
}

export function insertReminder(applicationId: number, remindAt: string, message: string) {
  getDb().prepare(`INSERT INTO reminders (application_id, remind_at, message) VALUES (?, ?, ?)`)
    .run(applicationId, remindAt, message);
}

export function getPendingReminders(): any[] {
  return getDb().prepare(`
    SELECT r.*, a.company, a.role, a.job_url
    FROM reminders r JOIN applications a ON r.application_id = a.id
    WHERE r.sent = 0 AND r.remind_at <= datetime('now')
  `).all();
}

export function markReminderSent(id: number) {
  getDb().prepare(`UPDATE reminders SET sent = 1 WHERE id = ?`).run(id);
}
