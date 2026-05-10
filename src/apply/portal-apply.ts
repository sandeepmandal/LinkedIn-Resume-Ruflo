/**
 * Company Portal Apply — handles ATS portals when LinkedIn Easy Apply is absent.
 *
 * Flow:
 *   1. Navigate to portal URL (redirect from LinkedIn "Apply")
 *   2. Detect ATS type (Greenhouse, Lever, Workday, iCIMS, Taleo, SmartRecruiters)
 *   3. If account creation required → use resume email + standard password
 *   4. Fill all form fields from profile + answers store
 *   5. Upload resume PDF
 *   6. Ask user for any unknown required fields (then remember answers)
 */
import { chromium, type Page, type Browser } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveAnswer, saveAnswer, STANDARD_ANSWERS } from './answers-store.js';
import { USER_PROFILE } from '../config/user-profile.js';
import { getAccounts } from '../config/loader.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORTAL_EMAIL = getAccounts().portal.email;
const PORTAL_PASSWORD = getAccounts().portal.password;

export type AtsType = 'greenhouse' | 'lever' | 'workday' | 'icims' | 'taleo' | 'smartrecruiters' | 'jobvite' | 'unknown';

// Profile data used to fill portal forms — sourced from user-profile.ts
const PROFILE_MAP: Record<string, string> = {
  'first name': USER_PROFILE.firstName,
  'last name': USER_PROFILE.lastName,
  'full name': USER_PROFILE.name,
  'legal name': USER_PROFILE.name,
  'email': PORTAL_EMAIL,
  'phone': USER_PROFILE.phone,
  'mobile': USER_PROFILE.phone,
  'city': USER_PROFILE.city,
  'state': USER_PROFILE.state,
  'zip': USER_PROFILE.zip,
  'country': USER_PROFILE.country,
  'linkedin': USER_PROFILE.linkedin,
  'website': '',
  'current company': USER_PROFILE.currentCompany,
  'current title': USER_PROFILE.currentTitle,
  'years of experience': String(USER_PROFILE.yearsOfExperience),
  'highest degree': USER_PROFILE.standardAnswers.highestDegree,
  'university': USER_PROFILE.standardAnswers.university,
  'graduation year': USER_PROFILE.standardAnswers.graduationYear,
};

// ─── ATS Detection ──────────────────────────────────────────────────────────

export function detectAts(url: string): AtsType {
  if (url.includes('greenhouse.io') || url.includes('boards.greenhouse')) return 'greenhouse';
  if (url.includes('jobs.lever.co')) return 'lever';
  if (url.includes('myworkdayjobs.com') || url.includes('workday.com')) return 'workday';
  if (url.includes('icims.com')) return 'icims';
  if (url.includes('taleo.net')) return 'taleo';
  if (url.includes('smartrecruiters.com')) return 'smartrecruiters';
  if (url.includes('jobvite.com')) return 'jobvite';
  return 'unknown';
}

// ─── Account Creation ───────────────────────────────────────────────────────

async function handleAccountCreation(page: Page, ats: AtsType): Promise<void> {
  // Look for sign-up / create account forms
  const emailField = await page.$('input[type="email"], input[name="email"], input[placeholder*="email" i]').catch(() => null);
  const passwordField = await page.$('input[type="password"]').catch(() => null);

  if (!emailField) return; // no login/signup found

  await emailField.fill(PORTAL_EMAIL);
  if (passwordField) await passwordField.fill(PORTAL_PASSWORD);

  // Look for "Sign up" vs "Sign in" — try sign in first
  const signIn = await page.$('button[type="submit"], [data-test*="sign-in"], [value*="Sign In"]').catch(() => null);
  if (signIn) {
    await signIn.click();
    await page.waitForTimeout(2000);

    // If still on auth page, try creating account
    const stillOnAuth = await page.$('input[type="password"]').catch(() => null);
    if (stillOnAuth) {
      // Try to find "Create account" link
      const createLink = await page.$('a:has-text("Create"), button:has-text("Sign up"), a:has-text("Register")').catch(() => null);
      if (createLink) {
        await createLink.click();
        await page.waitForTimeout(1500);
        const newEmail = await page.$('input[type="email"]').catch(() => null);
        const newPass = await page.$('input[type="password"]').catch(() => null);
        if (newEmail) await newEmail.fill(PORTAL_EMAIL);
        if (newPass) await newPass.fill(PORTAL_PASSWORD);
        const submit = await page.$('button[type="submit"]').catch(() => null);
        if (submit) await submit.click();
        await page.waitForTimeout(2000);
      }
    }
  }
}

// ─── Field Filling ───────────────────────────────────────────────────────────

function matchFieldValue(label: string): string | undefined {
  const normalized = label.toLowerCase().replace(/[^a-z ]/g, '').trim();

  // Check profile map
  for (const [key, val] of Object.entries(PROFILE_MAP)) {
    if (normalized.includes(key) || key.includes(normalized)) return val;
  }

  // Check answers store
  return resolveAnswer(label);
}

async function fillFormFields(page: Page, resumePdfPath: string, unknownFields: Array<{ label: string; element: string }> = []): Promise<string[]> {
  const missing: string[] = [];

  // Get all visible form fields
  const fields = await page.$$('input:visible, select:visible, textarea:visible').catch(() => []);

  for (const field of fields) {
    try {
      const type = await field.getAttribute('type') ?? 'text';
      const name = await field.getAttribute('name') ?? '';
      const placeholder = await field.getAttribute('placeholder') ?? '';
      const ariaLabel = await field.getAttribute('aria-label') ?? '';

      // Skip hidden, submit, file fields
      if (['hidden', 'submit', 'button', 'checkbox', 'radio'].includes(type)) continue;

      // Resume upload
      if (type === 'file') {
        await field.setInputFiles(resumePdfPath).catch(() => {});
        continue;
      }

      // Determine label
      const label = ariaLabel || placeholder || name;
      const value = matchFieldValue(label);

      if (value !== undefined && value !== '') {
        await field.fill(value).catch(() => {});
      } else if (label) {
        missing.push(label);
      }
    } catch {
      // skip unfillable field
    }
  }

  // Handle select dropdowns
  const selects = await page.$$('select:visible').catch(() => []);
  for (const select of selects) {
    try {
      const name = await select.getAttribute('name') ?? '';
      const ariaLabel = await select.getAttribute('aria-label') ?? '';
      const label = ariaLabel || name;
      const value = matchFieldValue(label);
      if (value) {
        // Try to select by value or text
        await select.selectOption({ label: value }).catch(async () => {
          await select.selectOption({ value }).catch(() => {});
        });
      }
    } catch {}
  }

  return missing;
}

// ─── Main Portal Apply ───────────────────────────────────────────────────────

export type PortalApplyResult = {
  success: boolean;
  ats: AtsType;
  missingFields: string[];  // fields that need manual input
  message: string;
};

export async function applyViaPortal(
  portalUrl: string,
  resumePdfPath: string,
  onMissingField?: (label: string) => Promise<string>
): Promise<PortalApplyResult> {
  const browser: Browser = await chromium.launch({ headless: false }); // visible so user can assist
  const page = await browser.newPage();
  const missingFields: string[] = [];

  try {
    const ats = detectAts(portalUrl);
    await page.goto(portalUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);

    // Handle account creation / login if needed
    await handleAccountCreation(page, ats);
    await page.waitForTimeout(1500);

    // Find and click "Apply" button if still on job listing page
    const applyBtn = await page.$('a:has-text("Apply"), button:has-text("Apply Now"), button:has-text("Apply for this job")').catch(() => null);
    if (applyBtn) {
      await applyBtn.click();
      await page.waitForTimeout(2000);
    }

    // Fill form fields
    const missing = await fillFormFields(page, resumePdfPath);

    // For any missing required fields, ask user or save for later
    for (const label of missing) {
      if (onMissingField) {
        const answer = await onMissingField(label);
        if (answer) {
          saveAnswer(label, answer);
          const field = await page.$(`input[placeholder*="${label}" i], input[aria-label*="${label}" i]`).catch(() => null);
          if (field) await field.fill(answer).catch(() => {});
        } else {
          missingFields.push(label);
        }
      } else {
        missingFields.push(label);
      }
    }

    if (missingFields.length > 0) {
      return {
        success: false,
        ats,
        missingFields,
        message: `Paused — needs manual input for: ${missingFields.join(', ')}. Browser left open.`,
      };
    }

    // Do NOT auto-submit — leave for user review
    return {
      success: true,
      ats,
      missingFields: [],
      message: `Form filled on ${ats} portal. Browser left open for review before submitting.`,
    };
  } catch (err: any) {
    await browser.close();
    return { success: false, ats: detectAts(portalUrl), missingFields, message: `Error: ${err.message}` };
  }
  // Browser intentionally left open for user review
}
