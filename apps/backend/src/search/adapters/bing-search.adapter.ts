import { env } from '../../config/env.js';
import { AppError } from '../../utils/app-error.js';
import { RetryableSearchError } from '../rate-limiter.js';
import { extractDomain, type NormalizedSearchResult, type ProviderSearchParams, type SearchProviderAdapter } from '../types.js';

interface BingSearchResponse {
  webPages?: {
    value?: Array<{
      name?: string;
      snippet?: string;
      url?: string;
      displayUrl?: string;
    }>;
  };
}

export class BingSearchAdapter implements SearchProviderAdapter {
  readonly code = 'bing_search';
  readonly name = 'Bing Web Search API';

  isConfigured(): boolean {
    return Boolean(env.BING_SEARCH_API_KEY);
  }

  async search(params: ProviderSearchParams): Promise<NormalizedSearchResult[]> {
    if (!this.isConfigured()) {
      throw AppError.serviceUnavailable(
        'Bing Web Search API key (BING_SEARCH_API_KEY) is not configured.'
      );
    }

    const url = new URL('https://api.bing.microsoft.com/v7.0/search');
    url.searchParams.set('q', params.query);
    url.searchParams.set('count', String(Math.min(20, Math.max(1, params.limit))));

    const res = await fetch(url.toString(), {
      headers: {
        'Ocp-Apim-Subscription-Key': env.BING_SEARCH_API_KEY!,
      },
    });

    if (res.status === 429 || res.status >= 500) {
      throw new RetryableSearchError(`Bing Search returned HTTP ${res.status}`, res.status);
    }
    if (!res.ok) {
      throw AppError.serviceUnavailable(`Bing Search error: HTTP ${res.status}`);
    }

    const body = (await res.json()) as BingSearchResponse;
    return (body.webPages?.value ?? [])
      .filter((item) => Boolean(item.url))
      .map((item) => ({
        title: item.name ?? item.url!,
        snippet: item.snippet ?? null,
        sourceUrl: item.url!,
        domain: extractDomain(item.url!),
        rawMetadata: { provider: this.code, displayUrl: item.displayUrl ?? null },
      }));
  }
}
