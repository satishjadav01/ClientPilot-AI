export class RetryableVerificationError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'RetryableVerificationError';
  }
}

const TRANSIENT_DNS_CODES = new Set([
  'EAI_AGAIN',
  'ETIMEOUT',
  'ECONNREFUSED',
  'ECONNRESET',
  'ESERVFAIL',
]);

export function isRetryableError(err: unknown): boolean {
  if (err instanceof RetryableVerificationError) {
    return true;
  }
  if (err && typeof err === 'object') {
    const code = 'code' in err ? String((err as { code?: unknown }).code ?? '') : '';
    if (TRANSIENT_DNS_CODES.has(code)) {
      return true;
    }
    const status = 'statusCode' in err ? Number((err as { statusCode?: unknown }).statusCode) : NaN;
    if (status === 429 || (status >= 500 && status < 600)) {
      return true;
    }
  }
  if (err instanceof Error) {
    return /timeout|network|fetch|econnreset|etimedout|eai_again|rate limit/i.test(err.message);
  }
  return false;
}

export async function executeWithRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number } = {}
): Promise<{ result: T; attempts: number }> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 150);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const result = await fn(attempt);
      return { result, attempts: attempt };
    } catch (err) {
      lastError = err;
      if (!isRetryableError(err) || attempt === maxAttempts) {
        throw Object.assign(err instanceof Error ? err : new Error(String(err)), {
          attempts: attempt,
        });
      }
      if (baseDelayMs > 0) {
        const delay = baseDelayMs * 2 ** (attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError;
}
