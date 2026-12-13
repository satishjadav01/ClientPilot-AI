import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { parseAndFormatPhone, type DiscoveredPhoneCandidate } from './phone-parser.js';

interface OsmPlace {
  osm_type: string;
  osm_id: number;
  extratags?: {
    phone?: string;
    'contact:phone'?: string;
  };
}

export async function discoverPhonesViaOsm(params: {
  companyName: string;
  country: string;
  countryCode?: string | null;
}): Promise<DiscoveredPhoneCandidate[]> {
  checkProviderRateLimit('osm_phone', 15, 60_000);

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('q', `${params.companyName}, ${params.country}`);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('extratags', '1');
  url.searchParams.set('limit', '5');

  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'ClientPilotAI-PhoneDiscovery/0.1 (contact@clientpilot.local)',
      Accept: 'application/json',
    },
  });

  if (!res.ok) return [];
  const places = (await res.json()) as OsmPlace[];
  const results: DiscoveredPhoneCandidate[] = [];

  for (const place of places) {
    const raw = place.extratags?.phone ?? place.extratags?.['contact:phone'];
    if (!raw) continue;
    const parsed = parseAndFormatPhone(raw, params.countryCode);
    if (!parsed) continue;

    results.push({
      e164: parsed.e164,
      international: parsed.international,
      countryCode: parsed.countryCode,
      contactType: 'GENERAL',
      verificationStatus: 'PROVIDER_SUPPLIED',
      sourceUrl: `https://www.openstreetmap.org/${place.osm_type}/${place.osm_id}`,
      providerCode: 'osm',
    });
  }

  return results;
}
