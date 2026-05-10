/**
 * AI Router — directs tasks to the right model:
 *   Claude  → resume tailoring, JD analysis, ATS optimization (high reasoning)
 *   Gemini  → job scoring, profile summaries, cover letters (fast/cheap)
 */
import { generate as gemini } from './client.js';
import { generate as claude } from './claude-client.js';

export type Task =
  | 'tailor_resume'   // Claude: needs deep ATS reasoning
  | 'analyze_jd'      // Claude: extract requirements, red flags
  | 'score_match'     // Gemini: fast scoring
  | 'cover_letter'    // Gemini: structured writing
  | 'profile_optimize'; // Gemini: LinkedIn copy

export async function route(
  task: Task,
  system: string,
  prompt: string,
  maxTokens = 2048
): Promise<string> {
  const useClaude: Task[] = ['tailor_resume', 'analyze_jd'];
  if (useClaude.includes(task)) {
    return claude(system, prompt, maxTokens);
  }
  return gemini(system, prompt, maxTokens);
}
