
export interface GeminiConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export const DEFAULT_GEMINI_TIMEOUT_MS = 15_000;
export const MIN_GEMINI_TIMEOUT_MS = 1_000;
export const MAX_GEMINI_TIMEOUT_MS = 60_000;
export const VERIFIED_GEMINI_MODEL = "gemini-3.5-flash-lite";

export interface GeminiConfigOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
}

/**
 * Resolves and validates Gemini configuration.
 * Does not read or initialize resources at module import time.
 * @param {GeminiConfigOptions} [options] Optional explicit overrides.
 * @return {GeminiConfig} Validated Gemini configuration.
 */
export function resolveGeminiConfig(
  options?: GeminiConfigOptions
): GeminiConfig {
  const apiKey = (options?.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing Gemini API key. Set GEMINI_API_KEY or provide apiKey."
    );
  }

  const model = (options?.model ?? process.env.GEMINI_MODEL)?.trim();
  if (!model) {
    throw new Error(
      "Missing Gemini model. Set GEMINI_MODEL or provide model explicitly."
    );
  }

  const timeoutMs = options?.timeoutMs !== undefined ?
    options.timeoutMs :
    (process.env.GEMINI_TIMEOUT_MS ?
      Number(process.env.GEMINI_TIMEOUT_MS) :
      DEFAULT_GEMINI_TIMEOUT_MS);

  if (
    typeof timeoutMs !== "number" ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < MIN_GEMINI_TIMEOUT_MS ||
    timeoutMs > MAX_GEMINI_TIMEOUT_MS
  ) {
    throw new Error(
      "Invalid Gemini timeoutMs: must be an integer between " +
      MIN_GEMINI_TIMEOUT_MS +
      " and " +
      MAX_GEMINI_TIMEOUT_MS +
      "."
    );
  }

  return {
    apiKey,
    model,
    timeoutMs,
  };
}
