/**
 * Loads user profile and account credentials from data/*.json at runtime.
 * These files are gitignored — personal data never leaves your machine.
 *
 * Setup:
 *   cp examples/profile.example.json  data/profile.json   # fill in your details
 *   cp examples/accounts.example.json data/accounts.json  # fill in credentials
 *   cp examples/resume.example.md     data/resume.md      # paste your resume
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../');
const DATA_DIR = path.join(ROOT, 'data');

function load<T>(filename: string, exampleName: string): T {
  const filepath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filepath)) {
    throw new Error(
      `\n\n❌ Missing: data/${filename}\n` +
      `   Copy the example and fill it in:\n` +
      `   cp examples/${exampleName} data/${filename}\n`
    );
  }
  const raw = JSON.parse(fs.readFileSync(filepath, 'utf-8'));
  // Strip comment keys (prefixed with _)
  return Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith('_'))) as T;
}

export interface UserProfile {
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  linkedin: string;
  workAuthorization: string;
  requiresSponsorship: boolean;
  requiresGcOrUsc: boolean;
  currentTitle: string;
  currentCompany: string;
  yearsOfExperience: number;
  domain: string;
  skills: string[];
  certifications: string[];
  companies: Array<{ name: string; role: string; period: string }>;
  education: string;
  standardAnswers: {
    highestDegree: string;
    university: string;
    graduationYear: string;
    fullTimeComfortable: string;
  };
}

export interface Accounts {
  linkedin: { email: string; password: string };
  portal: { email: string; password: string };
}

let _profile: UserProfile | null = null;
let _accounts: Accounts | null = null;

export function getProfile(): UserProfile {
  if (!_profile) _profile = load<UserProfile>('profile.json', 'profile.example.json');
  return _profile;
}

export function getAccounts(): Accounts {
  if (!_accounts) _accounts = load<Accounts>('accounts.json', 'accounts.example.json');
  return _accounts;
}

export function getResumePath(): string {
  return path.join(DATA_DIR, 'resume.md');
}
