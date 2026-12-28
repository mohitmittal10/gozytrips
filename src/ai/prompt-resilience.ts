import { googleAI } from '@genkit-ai/google-genai';

/** Primary model used across interactive travel flows (env-overridable). */
export const PRIMARY_GEMINI_MODEL =
  process.env.GEMINI_PRIMARY_MODEL?.trim() || 'gemini-3.5-flash-lite';

const DEFAULT_FALLBACK_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
] as const;

/**
 * Ordered fallback models used when the primary model returns transient
 * capacity/rate errors (503/429) or availability errors.
 */
export const FALLBACK_GEMINI_MODELS: readonly string[] = process.env.GEMINI_FALLBACK_MODELS
  ? process.env.GEMINI_FALLBACK_MODELS.split(',').map((m) => m.trim()).filter(Boolean)
  : DEFAULT_FALLBACK_GEMINI_MODELS;

export interface PromptCallResult<O> {
  output: O | null;
  usage: any;
  modelUsed: string;
}

export interface PromptResilienceOptions {
  primaryModel?: string;
  fallbackModels?: readonly string[];
  maxPrimaryAttempts?: number;
  retryBaseDelayMs?: number;
  fallbackDelayMs?: number;
  callTimeoutMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
  jitterFn?: () => number;
  modelResolver?: (modelName: string) => unknown;
}

const DEFAULT_AI_CALL_TIMEOUT_MS = Number(process.env.AI_CALL_TIMEOUT_MS || 45_000);

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const defaultJitter = () => Math.floor(Math.random() * 350);

function extractErrorDetails(error: unknown): {
  status: string;
  code: string | number | undefined;
  rawMessage: string;
  upperMessage: string;
} {
  const errObj = error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
  const status = String(errObj?.status ?? '').toUpperCase();
  const code =
    typeof errObj?.code === 'string' || typeof errObj?.code === 'number'
      ? errObj.code
      : undefined;
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : String(error || 'Unknown AI error');
  return {
    status,
    code,
    rawMessage,
    upperMessage: rawMessage.toUpperCase(),
  };
}

/**
 * Returns true if the error represents a transient Gemini API failure
 * (e.g. 503 high demand, 429 rate limit/quota, 5xx gateway/server error, or timeout).
 */
export function isTransientGeminiError(error: unknown): boolean {
  const { status, code, upperMessage } = extractErrorDetails(error);

  const transientCodes = new Set([408, 429, 500, 502, 503, 504, '408', '429', '500', '502', '503', '504']);
  if (code !== undefined && transientCodes.has(code)) {
    return true;
  }

  const transientStatuses = new Set([
    'UNAVAILABLE',
    'RESOURCE_EXHAUSTED',
    'INTERNAL',
    'DEADLINE_EXCEEDED',
    'ABORTED',
  ]);
  if (transientStatuses.has(status)) {
    return true;
  }

  const transientSubstrings = [
    '503',
    '502',
    '504',
    '429',
    'UNAVAILABLE',
    'SERVICE UNAVAILABLE',
    'HIGH DEMAND',
    'OVERLOADED',
    'RESOURCE_EXHAUSTED',
    'RATE LIMIT',
    'QUOTA',
    'TRY AGAIN LATER',
    'DEADLINE_EXCEEDED',
    'TIMEOUT',
    'TIMED OUT',
    'FETCH FAILED',
    'ECONNRESET',
    'ETIMEDOUT',
  ];

  return transientSubstrings.some((token) => upperMessage.includes(token));
}

/**
 * Returns true when it makes sense to try the next fallback model.
 * Includes transient capacity/rate errors as well as model-unavailable/404 errors,
 * while failing fast on auth, schema, or invalid-argument errors.
 */
export function shouldFallbackToNextModel(error: unknown): boolean {
  if (isTransientGeminiError(error)) {
    return true;
  }

  const { status, code, upperMessage } = extractErrorDetails(error);
  if (code === 404 || code === '404' || status === 'NOT_FOUND') {
    return true;
  }

  return (
    upperMessage.includes('404') ||
    upperMessage.includes('NOT_FOUND') ||
    upperMessage.includes('NO LONGER AVAILABLE') ||
    upperMessage.includes('DEPRECATED')
  );
}

/**
 * Executes a Genkit prompt with retry + backoff on the primary model, followed by
 * ordered fallback across healthy Gemini models when transient capacity errors occur.
 */
export async function callPromptWithResilience<I, O>(
  promptFn: (input: I, options?: Record<string, unknown>) => Promise<{ output: O | null; usage?: any }>,
  input: I,
  options: PromptResilienceOptions = {}
): Promise<PromptCallResult<O>> {
  const {
    primaryModel = PRIMARY_GEMINI_MODEL,
    fallbackModels = FALLBACK_GEMINI_MODELS,
    maxPrimaryAttempts = 2,
    retryBaseDelayMs = 900,
    fallbackDelayMs = 300,
    callTimeoutMs = DEFAULT_AI_CALL_TIMEOUT_MS,
    sleepFn = defaultSleep,
    jitterFn = defaultJitter,
    modelResolver = (modelName: string) => googleAI.model(modelName),
  } = options;

  let lastError: unknown;

  // 1. Try primary model with brief jittered retry on transient errors
  for (let attempt = 0; attempt < maxPrimaryAttempts; attempt++) {
    try {
      const res = await withTimeout(promptFn(input), callTimeoutMs, `AI model ${primaryModel}`);
      return { output: res.output, usage: res.usage, modelUsed: primaryModel };
    } catch (error) {
      lastError = error;

      if (!shouldFallbackToNextModel(error)) {
        throw error;
      }

      const canRetryPrimary = isTransientGeminiError(error) && attempt < maxPrimaryAttempts - 1;
      if (canRetryPrimary) {
        const delayMs = retryBaseDelayMs * (attempt + 1) + jitterFn();
        console.warn(
          `[AI] Primary model ${primaryModel} returned transient error (attempt ${attempt + 1}/${maxPrimaryAttempts}). Retrying in ${delayMs}ms...`,
          error instanceof Error ? error.message : error
        );
        if (delayMs > 0) {
          await sleepFn(delayMs);
        }
        continue;
      }

      break;
    }
  }

  // 2. Step through independent fallback models
  for (const fallbackModel of fallbackModels) {
    if (fallbackModel === primaryModel) continue;

    const delayMs = fallbackDelayMs > 0 ? fallbackDelayMs + jitterFn() : 0;
    console.warn(
      `[AI] Primary model ${primaryModel} unavailable. Falling back to ${fallbackModel}...`
    );
    if (delayMs > 0) {
      await sleepFn(delayMs);
    }

    try {
      const res = await withTimeout(
        promptFn(input, { model: modelResolver(fallbackModel) }),
        callTimeoutMs,
        `AI fallback model ${fallbackModel}`
      );
      return { output: res.output, usage: res.usage, modelUsed: fallbackModel };
    } catch (fallbackError) {
      lastError = fallbackError;
      console.warn(
        `[AI] Fallback model ${fallbackModel} failed:`,
        fallbackError instanceof Error ? fallbackError.message : fallbackError
      );
      if (!shouldFallbackToNextModel(fallbackError)) {
        throw fallbackError;
      }
    }
  }

  throw lastError;
}

/**
 * Converts raw Gemini/Genkit errors into clear, actionable user-facing errors
 * while preserving non-transient errors.
 */
export function formatGeminiUserError(error: unknown): {
  message: string;
  code: string;
} {
  const { status, code, rawMessage, upperMessage } = extractErrorDetails(error);

  if (
    code === 429 ||
    code === '429' ||
    status === 'RESOURCE_EXHAUSTED' ||
    upperMessage.includes('429') ||
    upperMessage.includes('RESOURCE_EXHAUSTED') ||
    upperMessage.includes('QUOTA') ||
    upperMessage.includes('RATE LIMIT')
  ) {
    return {
      message:
        'AI service is currently busy due to high request volume. Please wait a moment and try again.',
      code: 'RATE_LIMITED',
    };
  }

  if (
    code === 503 ||
    code === '503' ||
    status === 'UNAVAILABLE' ||
    upperMessage.includes('503') ||
    upperMessage.includes('UNAVAILABLE') ||
    upperMessage.includes('HIGH DEMAND') ||
    upperMessage.includes('OVERLOADED')
  ) {
    return {
      message:
        'Our AI service is experiencing temporary high demand across available models. Please try again in a few moments.',
      code: 'SERVICE_UNAVAILABLE',
    };
  }

  return {
    message: rawMessage,
    code: code !== undefined ? String(code) : 'SERVER_ERROR',
  };
}
