'use server';

/**
 * @fileOverview Generates brief one-sentence AI summaries for each day of an
 * itinerary, called lazily when the PDF preview dialog opens so the summaries
 * always reflect the latest (possibly manually-edited) itinerary state.
 */

import { ai } from '@/ai/genkit';
import { PRIMARY_GEMINI_MODEL, callPromptWithResilience } from '@/ai/prompt-resilience';
import { googleAI } from '@genkit-ai/google-genai';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/security/rate-limiter';
import { assertNoInjection } from '@/lib/security/prompt-guard';
import { sanitizeText } from '@/lib/security/input-sanitizer';
import { logTokenUsage } from '@/lib/token-tracker';


const DayInputSchema = z.object({
  day: z.coerce.number().min(1).max(60),
  date: z.string().max(20),
  areaFocus: z.string().max(200),
  stayCity: z.string().max(100).optional(),
  meals: z.string().max(200).optional(),
  timeline: z.array(
    z.object({
      time: z.string().max(20),
      details: z.string().max(2000),
    })
  ).max(20),
});

const GenerateDaySummariesInputSchema = z.object({
  days: z.array(DayInputSchema).max(60),
  destination: z.string().max(300).optional(),
});


export type GenerateDaySummariesInput = z.infer<typeof GenerateDaySummariesInputSchema>;

const GenerateDaySummariesOutputSchema = z.object({
  summaries: z.array(z.string()),
  aboutPlace: z.object({
    title: z.string(),
    description: z.string(),
    highlights: z.array(z.string()),
  }).optional(),
});

export type GenerateDaySummariesOutput = z.infer<typeof GenerateDaySummariesOutputSchema>;

const daySummariesPrompt = ai.definePrompt({
  name: 'daySummariesPromptV1',
  model: googleAI.model(PRIMARY_GEMINI_MODEL),
  input: { schema: GenerateDaySummariesInputSchema },
  output: { schema: GenerateDaySummariesOutputSchema },
  prompt: `
You are a travel copywriter writing a brief index for a trip itinerary PDF.

1. For EACH day listed below, write exactly ONE punchy sentence (maximum 20 words) that
captures the spirit and highlights of that day. The sentence should feel exciting and
descriptive — not generic.

2. If destination information is provided, write an "aboutPlace" section describing the main destination. Include a catchy title, a 2-3 sentence evocative description, and 3-5 short bullet-point highlights (key experiences or landmarks).

Return your answer as a JSON object with a "summaries" array of strings, and an optional "aboutPlace" object with "title", "description", and "highlights" array of strings. No explanations, no markdown.

Context:
Destination: {{destination}}

Days:
{{#each days}}
Day {{day}} — {{areaFocus}} ({{date}}):
  Activities: {{#each timeline}}{{details}}{{#unless @last}}; {{/unless}}{{/each}}
{{/each}}
`,
});

const generateDaySummariesFlow = ai.defineFlow(
  {
    name: 'generateDaySummariesFlowV1',
    inputSchema: GenerateDaySummariesInputSchema,
    outputSchema: GenerateDaySummariesOutputSchema,
  },
  async (input) => {
    try {
      const { output, usage, modelUsed } = await callPromptWithResilience<
        GenerateDaySummariesInput,
        GenerateDaySummariesOutput
      >(daySummariesPrompt, input);
      if (usage) {
        await logTokenUsage(
          'generateDaySummariesFlowV1',
          modelUsed,
          usage.inputTokens || 0,
          usage.outputTokens || 0
        );
      }
      if (!output || !Array.isArray(output.summaries)) {
        // Return empty strings as fallback — the UI has its own fallback chain
        return { summaries: input.days.map(() => '') };
      }
      // Ensure the count matches — pad or trim if the model returned wrong count
      const summaries = input.days.map((_, i) => output.summaries[i] ?? '');
      return { summaries, aboutPlace: output.aboutPlace };
    } catch (err) {
      console.error('[generateDaySummaries] failed:', err);
      // Graceful degradation — return empty strings
      return { summaries: input.days.map(() => '') };
    }
  }
);

/**
 * Public server action. Auth-guarded to prevent quota abuse.
 */
export async function generateDaySummaries(
  input: GenerateDaySummariesInput
): Promise<GenerateDaySummariesOutput> {
  if (!input.days || input.days.length === 0) {
    return { summaries: [] };
  }

  // ── Security: Auth guard (previously missing!) ────────────────────────────
  const { createServerComponentClient } = await import('@/lib/supabase/server');
  const supabase = await createServerComponentClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Unauthorized: You must be logged in.');

  // ── Security: Injection & sanitization checks ─────────────────────────────
  assertNoInjection({
    Destination: input.destination,
    ...Object.fromEntries(
      input.days.slice(0, 60).flatMap((d) => [
        [`Day ${d.day} Area`, d.areaFocus],
        [`Day ${d.day} Stay`, d.stayCity],
        [`Day ${d.day} Meals`, d.meals],
        ...d.timeline.slice(0, 20).map((t, idx) => [`Day ${d.day} Step ${idx + 1}`, t.details] as const),
      ])
    ),
  });

  // ── Security: Rate limiting ────────────────────────────────────────────────
  await checkRateLimit(user.id, 'day_summaries');

  const sanitizedInput: GenerateDaySummariesInput = {
    destination: input.destination ? sanitizeText(input.destination, 300) : undefined,
    days: input.days.slice(0, 60).map((d) => ({
      ...d,
      date: sanitizeText(d.date, 20),
      areaFocus: sanitizeText(d.areaFocus, 200),
      stayCity: d.stayCity ? sanitizeText(d.stayCity, 100) : undefined,
      meals: d.meals ? sanitizeText(d.meals, 200) : undefined,
      timeline: d.timeline.slice(0, 20).map((t) => ({
        time: sanitizeText(t.time, 20),
        details: sanitizeText(t.details, 2000),
      })),
    })),
  };

  return generateDaySummariesFlow(sanitizedInput);
}
