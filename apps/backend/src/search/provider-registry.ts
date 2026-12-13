import type { SearchProviderInfo } from '@clientpilot/shared';
import { AppError } from '../utils/app-error.js';
import { BingSearchAdapter } from './adapters/bing-search.adapter.js';
import { BraveSearchAdapter } from './adapters/brave-search.adapter.js';
import { GoogleCseAdapter } from './adapters/google-cse.adapter.js';
import type { SearchProviderAdapter } from './types.js';

export class SearchProviderRegistry {
  private readonly adapters = new Map<string, SearchProviderAdapter>();

  constructor(adapters?: SearchProviderAdapter[]) {
    const defaults = adapters ?? [
      new GoogleCseAdapter(),
      new BingSearchAdapter(),
      new BraveSearchAdapter(),
    ];
    for (const adapter of defaults) {
      this.adapters.set(adapter.code, adapter);
    }
  }

  listProviders(): SearchProviderInfo[] {
    return Array.from(this.adapters.values()).map((a) => ({
      code: a.code,
      name: a.name,
      configured: a.isConfigured(),
    }));
  }

  getAdapter(code?: string): SearchProviderAdapter {
    if (code) {
      const adapter = this.adapters.get(code);
      if (!adapter) {
        throw AppError.badRequest(`Unknown search provider: "${code}".`);
      }
      return adapter;
    }

    const configured = Array.from(this.adapters.values()).find((a) => a.isConfigured());
    if (configured) return configured;

    const first = Array.from(this.adapters.values())[0];
    if (!first) {
      throw AppError.serviceUnavailable('No search providers are registered.');
    }
    return first;
  }
}

export const searchProviderRegistry = new SearchProviderRegistry();
