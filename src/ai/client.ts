import { GoogleGenerativeAI } from '@google/generative-ai';

// Cheapest first; escalate on rate limit or model unavailability
const MODELS = ['gemini-2.0-flash-lite', 'gemini-2.0-flash', 'gemini-2.5-flash', 'gemini-1.5-flash'];

async function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function generate(systemPrompt: string, userPrompt: string, maxTokens = 2048): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  const genAI = new GoogleGenerativeAI(apiKey);

  for (const modelName of MODELS) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          systemInstruction: systemPrompt,
          generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 }
        });
        const result = await model.generateContent(userPrompt);
        return result.response.text();
      } catch (err: any) {
        const is429 = err?.status === 429;
        const is404 = err?.status === 404;
        const retryMs = is429 ? (parseInt(err?.errorDetails?.find((d: any) => d.retryDelay)?.retryDelay ?? '20') * 1000) : 0;
        if (is429 && attempt < 2) {
          process.stderr.write(`Rate limit on ${modelName}, retrying in ${retryMs / 1000}s...\n`);
          await sleep(retryMs + 1000);
          continue;
        }
        if (is404) {
          process.stderr.write(`Model ${modelName} not found (404), skipping...\n`);
          break; // skip to next model
        }
        if (!is429) throw err;
      }
    }
    process.stderr.write(`Switching from ${modelName} to next model...\n`);
  }
  throw new Error('All Gemini models exhausted');
}
