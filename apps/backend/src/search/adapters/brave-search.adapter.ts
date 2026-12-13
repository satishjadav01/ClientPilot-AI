import { env } from '../../config/env.js';
import { AppError } from '../../utils/app-error.js';
import { RetryableSearchError } from '../rate-limiter.js';
import { extractDomain, type NormalizedSearchResult, type ProviderSearchParams, type SearchProviderAdapter } from '../types.js';

interface BraveSearchResponse {
  web?: {
    results?: Array<{
      title?: string;
      description?: string;
      url?: string;
    }>;
  };
}

export class BraveSearchAdapter implements SearchProviderAdapter {
  readonly code = 'brave_search';
  readonly name = 'Brave Search API';

  isConfigured(): boolean {
    return Boolean(env.BRAVE_SEARCH_API_KEY);
  }

  async search(params: ProviderSearchParams): Promise<NormalizedSearchResult[]> {
    if (!this.isConfigured()) {
      throw AppError.serviceUnavailable(
        'Brave Search API key (BRAVE_SEARCH_API_KEY) is not configured.'
      );
    }

    const url = new URL('https://api.search.brave.com/res/v1/web/search');
    url.searchParams.set('q', params.query);
    url.searchParams.set('count', String(Math.min(20, Math.max(1, params.limit))));
    if (params.country && params.country.length === 2) {
      url.searchParams.set('country', params.country.toUpperCase());
    }

    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'X-Subscription-Token': env.BRAVE_SEARCH_API_KEY!,
      },
    });

    if (res.status === 429 || res.status >= 500) {
      throw new RetryableSearchError(`Brave Search returned HTTP ${res.status}`, res.status);
    }
    if (!res.ok) {
      throw AppError.serviceUnavailable(`Brave Search error: HTTP ${res.status}`);
    }

    const body = (await res.json()) as BraveSearchResponse;
    return (body.web?.results ?? [])
      .filter((item) => Boolean(item.url))
      .map((item) => ({
        title: item.title ?? item.url!,
        snippet: item.description ?? null,
        sourceUrl: item.url!,
        domain: extractDomain(item.url!),
        rawMetadata: { provider: this.code },
      }));
  }
}
