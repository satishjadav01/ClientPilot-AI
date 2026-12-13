export interface ProviderSearchParams {
  query: string;
  country?: string;
  city?: string;
  limit: number;
}

export interface NormalizedSearchResult {
  title: string;
  snippet: string | null;
  sourceUrl: string;
  domain: string | null;
  rawMetadata: Record<string, unknown>;
}

export interface SearchProviderAdapter {
  readonly code: string;
  readonly name: string;
  isConfigured(): boolean;
  search(params: ProviderSearchParams): Promise<NormalizedSearchResult[]>;
}

export function extractDomain(urlString: string): string | null {
  try {
    const parsed = new URL(urlString);
    return parsed.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return null;
  }
}
