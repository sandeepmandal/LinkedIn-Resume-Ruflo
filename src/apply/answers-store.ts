/**
 * Persistent store for portal application Q&A answers.
 * Keyed by normalized question text so answers are reused across companies.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = path.join(__dirname, '../../data/portal-answers.json');

export type AnswerStore = Record<string, string>; // question → answer

function load(): AnswerStore {
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
  } catch {
    return {};
  }
}

function save(store: AnswerStore): void {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
}

function normalize(q: string): string {
  return q.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

export function getAnswer(question: string): string | undefined {
  return load()[normalize(question)];
}

export function saveAnswer(question: string, answer: string): void {
  const store = load();
  store[normalize(question)] = answer;
  save(store);
}

export function getAllAnswers(): AnswerStore {
  return load();
}

// Standard answers always available without asking
export const STANDARD_ANSWERS: AnswerStore = {
  'are you authorized to work in the united states': 'Yes',
  'do you require visa sponsorship': 'No',
  'are you comfortable working remotely': 'Yes',
  'are you comfortable with full time': 'Yes',
  'are you willing to relocate': 'No',
  'have you previously worked at this company': 'No',
  'how did you hear about this position': 'LinkedIn',
  'what is your desired salary': '120000',
  'what is your expected hourly rate': '85',
  'years of experience with sap': '6',
  'years of sap experience': '6',
  'are you on h1b': 'Yes',
  'work authorization status': 'H1B',
  'need usc gc or gcead': 'No',
  'gender': 'Decline to self-identify',
  'race ethnicity': 'Decline to self-identify',
  'veteran status': 'I am not a veteran',
  'disability status': "I don't wish to answer",
};

export function resolveAnswer(question: string): string | undefined {
  const key = normalize(question);
  // Check standard first, then persisted store
  for (const [k, v] of Object.entries(STANDARD_ANSWERS)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return load()[key];
}
