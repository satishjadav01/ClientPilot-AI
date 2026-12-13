import { env } from '../config/env.js';
import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { AppError } from '../utils/app-error.js';
import { parseAndFormatPhone, type DiscoveredPhoneCandidate } from './phone-parser.js';

interface GooglePlacesPhoneResponse {
  places?: Array<{
    internationalPhoneNumber?: string;
    nationalPhoneNumber?: string;
    googleMapsUri?: string;
  }>;
}

export async function discoverPhonesViaGooglePlaces(params: {
  companyName: string;
  country: string;
  countryCode?: string | null;
}): Promise<DiscoveredPhoneCandidate[]> {
  if (!env.GOOGLE_PLACES_API_KEY) {
    throw AppError.serviceUnavailable(
      'Google Places API key (GOOGLE_PLACES_API_KEY) is not configured.'
    );
  }

  checkProviderRateLimit('google_places_phone', 20, 60_000);

  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY,
      'X-Goog-FieldMask':
        'places.internationalPhoneNumber,places.nationalPhoneNumber,places.googleMapsUri',
    },
    body: JSON.stringify({
      textQuery: `${params.companyName} ${params.country}`,
      ...(params.countryCode ? { regionCode: params.countryCode } : {}),
      maxResultCount: 3,
    }),
  });

  if (res.status === 429) {
    throw new AppError('Google Places API quota exceeded.', 429, 'QUOTA_EXCEEDED');
  }
  if (!res.ok) {
    throw AppError.serviceUnavailable(`Google Places API returned HTTP ${res.status}`);
  }

  const body = (await res.json()) as GooglePlacesPhoneResponse;
  const results: DiscoveredPhoneCandidate[] = [];

  for (const place of body.places ?? []) {
    const raw = place.internationalPhoneNumber ?? place.nationalPhoneNumber;
    if (!raw) continue;
    const parsed = parseAndFormatPhone(raw, params.countryCode);
    if (!parsed) continue;

    results.push({
      e164: parsed.e164,
      international: parsed.international,
      countryCode: parsed.countryCode,
      contactType: 'BUSINESS',
      verificationStatus: 'PROVIDER_SUPPLIED',
      sourceUrl: place.googleMapsUri ?? 'https://maps.google.com',
      providerCode: 'google_places',
    });
  }

  return results;
}
