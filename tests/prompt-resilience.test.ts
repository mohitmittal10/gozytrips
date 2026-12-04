import { describe, expect, it, vi } from 'vitest';

vi.mock('@genkit-ai/google-genai', () => ({
  googleAI: {
    model: (name: string) => ({ name }),
  },
}));

import {
  FALLBACK_GEMINI_MODELS,
  PRIMARY_GEMINI_MODEL,
  callPromptWithResilience,
  formatGeminiUserError,
  isTransientGeminiError,
} from '@/ai/prompt-resilience';

describe('prompt-resilience', () => {
  const noSleep = async () => {};
  const noJitter = () => 0;
  const fakeModelResolver = (name: string) => ({ name });

  it('does not include deprecated gemini-2.5-flash in fallback models', () => {
    expect(FALLBACK_GEMINI_MODELS).not.toContain('gemini-2.5-flash');
    expect(FALLBACK_GEMINI_MODELS.length).toBeGreaterThanOrEqual(2);
  });

  it('returns primary result immediately when first attempt succeeds', async () => {
    const promptFn = vi.fn().mockResolvedValue({
      output: { ok: true },
      usage: { inputTokens: 10, outputTokens: 20 },
    });

    const result = await callPromptWithResilience(
      promptFn,
      { query: 'Jaipur' },
      { sleepFn: noSleep, jitterFn: noJitter, modelResolver: fakeModelResolver }
    );

    expect(result.output).toEqual({ ok: true });
    expect(result.modelUsed).toBe(PRIMARY_GEMINI_MODEL);
    expect(promptFn).toHaveBeenCalledTimes(1);
    expect(promptFn).toHaveBeenCalledWith({ query: 'Jaipur' });
  });

  it('retries primary model once on transient 503 error and succeeds', async () => {
    const sleepFn = vi.fn().mockResolvedValue(undefined);
    const err503 = Object.assign(
      new Error(
        'UNAVAILABLE: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent: [503 Service Unavailable] This model is currently experiencing high demand.'
      ),
      { status: 'UNAVAILABLE', code: 503 }
    );

    const promptFn = vi
      .fn()
      .mockRejectedValueOnce(err503)
      .mockResolvedValueOnce({ output: { ok: 'retried' }, usage: { inputTokens: 5, outputTokens: 5 } });

    const result = await callPromptWithResilience(
      promptFn,
      { query: 'Goa' },
      { sleepFn, jitterFn: noJitter, modelResolver: fakeModelResolver }
    );

    expect(result.output).toEqual({ ok: 'retried' });
    expect(result.modelUsed).toBe(PRIMARY_GEMINI_MODEL);
    expect(promptFn).toHaveBeenCalledTimes(2);
    expect(sleepFn).toHaveBeenCalledTimes(1);
  });

  it('falls back through active Gemini models when primary stays 503 UNAVAILABLE', async () => {
    const err503 = Object.assign(new Error('[503 Service Unavailable] high demand'), {
      status: 'UNAVAILABLE',
      code: 503,
    });
    const err429 = Object.assign(new Error('[429 Too Many Requests] RESOURCE_EXHAUSTED'), {
      status: 'RESOURCE_EXHAUSTED',
      code: 429,
    });

    const promptFn = vi
      .fn()
      .mockRejectedValueOnce(err503) // primary attempt 1
      .mockRejectedValueOnce(err503) // primary attempt 2
      .mockRejectedValueOnce(err429) // fallback 1: gemini-3.1-flash-lite
      .mockResolvedValueOnce({
        output: { ok: 'fallback-2' },
        usage: { inputTokens: 12, outputTokens: 34 },
      }); // fallback 2: gemini-3.8-flash

    const result = await callPromptWithResilience(
      promptFn,
      { query: 'Kerala' },
      { sleepFn: noSleep, jitterFn: noJitter, modelResolver: fakeModelResolver }
    );

    expect(result.output).toEqual({ ok: 'fallback-2' });
    expect(result.modelUsed).toBe(FALLBACK_GEMINI_MODELS[1]);
    expect(promptFn).toHaveBeenCalledTimes(4);
    expect(promptFn).toHaveBeenNthCalledWith(3, { query: 'Kerala' }, {
      model: { name: FALLBACK_GEMINI_MODELS[0] },
    });
    expect(promptFn).toHaveBeenNthCalledWith(4, { query: 'Kerala' }, {
      model: { name: FALLBACK_GEMINI_MODELS[1] },
    });
  });

  it('fails fast on non-transient errors like INVALID_ARGUMENT', async () => {
    const badInputErr = Object.assign(new Error('INVALID_ARGUMENT: Invalid JSON schema'), {
      status: 'INVALID_ARGUMENT',
      code: 400,
    });

    const promptFn = vi.fn().mockRejectedValue(badInputErr);

    await expect(
      callPromptWithResilience(
        promptFn,
        { query: 'Bad' },
        { sleepFn: noSleep, jitterFn: noJitter, modelResolver: fakeModelResolver }
      )
    ).rejects.toThrow('INVALID_ARGUMENT');

    expect(promptFn).toHaveBeenCalledTimes(1);
    expect(isTransientGeminiError(badInputErr)).toBe(false);
  });

  it('formats 503 and 429 errors into clean user-facing messages', () => {
    const err503 = Object.assign(
      new Error(
        'UNAVAILABLE: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent: [503 Service Unavailable]'
      ),
      { status: 'UNAVAILABLE', code: 503 }
    );
    const formatted503 = formatGeminiUserError(err503);
    expect(formatted503.code).toBe('SERVICE_UNAVAILABLE');
    expect(formatted503.message).not.toContain('https://');

    const err429 = Object.assign(new Error('RESOURCE_EXHAUSTED: Quota exceeded'), {
      status: 'RESOURCE_EXHAUSTED',
      code: 429,
    });
    const formatted429 = formatGeminiUserError(err429);
    expect(formatted429.code).toBe('RATE_LIMITED');
  });
});
