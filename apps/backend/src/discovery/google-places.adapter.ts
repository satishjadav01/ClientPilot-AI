import { findCountryByNameOrCode } from '@clientpilot/shared';
import { env } from '../config/env.js';
import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { extractDomain } from '../search/types.js';
import { AppError } from '../utils/app-error.js';
import type { DiscoveredBusinessCandidate } from './osm-provider.js';

interface GooglePlacesTextResponse {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    websiteUri?: string;
    googleMapsUri?: string;
    primaryTypeDisplayName?: { text?: string };
  }>;
}

export async function discoverBusinessesViaGooglePlaces(params: {
  query: string;
  country: string;
  state?: string;
  city?: string;
  industry: string;
  limit?: number;
}): Promise<DiscoveredBusinessCandidate[]> {
  if (!env.GOOGLE_PLACES_API_KEY) {
    throw AppError.serviceUnavailable(
      'Google Places API key (GOOGLE_PLACES_API_KEY) is not configured.'
    );
  }

  // Enforce per-provider API quota
  checkProviderRateLimit('google_places', 20, 60_000);

  const market = findCountryByNameOrCode(params.country);
  if (!market) {
    throw AppError.badRequest(
      `Country "${params.country}" is not in the supported geographic coverage list.`
    );
  }

  const textQuery = [params.query, params.city, params.state, market.name]
    .filter(Boolean)
    .join(', ');

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY,
      'X-Goog-FieldMask':
        'places.id,places.displayName,places.formattedAddress,places.websiteUri,places.googleMapsUri,places.primaryTypeDisplayName',
    },
    body: JSON.stringify({
      textQuery,
      regionCode: market.code,
      maxResultCount: Math.min(20, Math.max(1, params.limit ?? 10)),
    }),
  });

  if (res.status === 429) {
    throw new AppError('Google Places API quota exceeded.', 429, 'QUOTA_EXCEEDED');
  }
  if (!res.ok) {
    throw AppError.serviceUnavailable(`Google Places API returned HTTP ${res.status}`);
  }

  const body = (await res.json()) as GooglePlacesTextResponse;
  const results: DiscoveredBusinessCandidate[] = [];

  for (const place of body.places ?? []) {
    if (!place.websiteUri) continue;
    const domain = extractDomain(place.websiteUri);
    if (!domain) continue;

    results.push({
      name: place.displayName?.text ?? domain,
      websiteUrl: place.websiteUri,
      domain,
      country: market.name,
      countryCode: market.code,
      state: params.state,
      city: params.city,
      industry: params.industry,
      description: place.primaryTypeDisplayName?.text ?? place.formattedAddress,
      sourceUrl: place.googleMapsUri ?? place.websiteUri,
      externalPlaceId: place.id,
      providerCode: 'google_places',
    });
  }

  return results;
}
