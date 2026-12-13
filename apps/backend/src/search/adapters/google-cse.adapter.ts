import { env } from '../../config/env.js';
import { AppError } from '../../utils/app-error.js';
import { RetryableSearchError } from '../rate-limiter.js';
import { extractDomain, type NormalizedSearchResult, type ProviderSearchParams, type SearchProviderAdapter } from '../types.js';

interface GoogleCseResponse {
  items?: Array<{
    title?: string;
    snippet?: string;
    link?: string;
    displayLink?: string;
  }>;
}

export class GoogleCseAdapter implements SearchProviderAdapter {
  readonly code = 'google_cse';
  readonly name = 'Google Custom Search JSON API';

  isConfigured(): boolean {
    return Boolean(env.GOOGLE_CSE_API_KEY && env.GOOGLE_CSE_CX);
  }

  async search(params: ProviderSearchParams): Promise<NormalizedSearchResult[]> {
    if (!this.isConfigured()) {
      throw AppError.serviceUnavailable(
        'Google Custom Search API credentials (GOOGLE_CSE_API_KEY, GOOGLE_CSE_CX) are not configured.'
      );
    }

    const url = new URL('https://www.googleapis.com/customsearch/v1');
    url.searchParams.set('key', env.GOOGLE_CSE_API_KEY!);
    url.searchParams.set('cx', env.GOOGLE_CSE_CX!);
    url.searchParams.set('q', params.query);
    url.searchParams.set('num', String(Math.min(10, Math.max(1, params.limit))));
    if (params.country && params.country.length === 2) {
      url.searchParams.set('gl', params.country.toLowerCase());
    }

    const res = await fetch(url.toString(), { method: 'GET' });
    if (res.status === 429 || res.status >= 500) {
      throw new RetryableSearchError(`Google CSE returned HTTP ${res.status}`, res.status);
    }
    if (!res.ok) {
      throw AppError.serviceUnavailable(`Google CSE error: HTTP ${res.status}`);
    }

    const body = (await res.json()) as GoogleCseResponse;
    return (body.items ?? [])
      .filter((item) => Boolean(item.link))
      .map((item) => ({
        title: item.title ?? item.link!,
        snippet: item.snippet ?? null,
        sourceUrl: item.link!,
        domain: extractDomain(item.link!),
        rawMetadata: { provider: this.code, displayLink: item.displayLink ?? null },
      }));
  }
}
