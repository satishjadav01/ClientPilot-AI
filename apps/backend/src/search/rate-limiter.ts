import { AppError } from '../utils/app-error.js';

interface Bucket {
  timestamps: number[];
}

const providerBuckets = new Map<string, Bucket>();

export function checkProviderRateLimit(
  providerCode: string,
  maxRequests = 30,
  windowMs = 60_000
): void {
  const now = Date.now();
  const bucket = providerBuckets.get(providerCode) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

  if (bucket.timestamps.length >= maxRequests) {
    throw new AppError(
      `Rate limit exceeded for search provider "${providerCode}". Try again shortly.`,
      429,
      'SEARCH_RATE_LIMITED'
    );
  }

  bucket.timestamps.push(now);
  providerBuckets.set(providerCode, bucket);
}

export function resetProviderRateLimits(): void {
  providerBuckets.clear();
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 250;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const isRetryable =
        err instanceof RetryableSearchError ||
        (err instanceof Error && /timeout|network|fetch/i.test(err.message));

      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }

      const delay = baseDelayMs * 2 ** (attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw lastError;
}

export class RetryableSearchError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
    this.name = 'RetryableSearchError';
  }
}
