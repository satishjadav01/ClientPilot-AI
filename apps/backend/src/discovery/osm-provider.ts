import { extractDomain } from '../search/types.js';

export interface DiscoveredBusinessCandidate {
  name: string;
  websiteUrl: string;
  domain: string;
  country: string;
  countryCode?: string;
  state?: string;
  city?: string;
  industry: string;
  description?: string;
  sourceUrl: string;
  providerCode?: string;
  externalPlaceId?: string;
  evidenceSummary?: string;
}

interface NominatimPlace {
  place_id: number;
  osm_type: string;
  osm_id: number;
  display_name: string;
  name?: string;
  type?: string;
  class?: string;
  extratags?: {
    website?: string;
    'contact:website'?: string;
    description?: string;
  };
  address?: {
    city?: string;
    town?: string;
    village?: string;
    country?: string;
  };
}

export async function discoverBusinessesViaOsm(params: {
  query: string;
  country?: string;
  city?: string;
  industry: string;
  limit?: number;
}): Promise<DiscoveredBusinessCandidate[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  const qParts = [params.query, params.city, params.country].filter(Boolean);
  url.searchParams.set('q', qParts.join(', '));
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('extratags', '1');
  url.searchParams.set('limit', String(Math.min(20, Math.max(1, params.limit ?? 10))));

  const res = await fetch(url.toString(), {
    headers: {
      'User-Agent': 'ClientPilotAI-DiscoveryEngine/0.1 (contact@clientpilot.local)',
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`OpenStreetMap Nominatim returned HTTP ${res.status}`);
  }

  const places = (await res.json()) as NominatimPlace[];
  const results: DiscoveredBusinessCandidate[] = [];

  for (const place of places) {
    const rawWebsite = place.extratags?.website ?? place.extratags?.['contact:website'];
    if (!rawWebsite) continue;

    const normalizedUrl = rawWebsite.startsWith('http') ? rawWebsite : `https://${rawWebsite}`;
    const domain = extractDomain(normalizedUrl);
    if (!domain) continue;

    const companyName =
      place.name?.trim() || place.display_name.split(',')[0]?.trim() || domain;

    results.push({
      name: companyName,
      websiteUrl: normalizedUrl,
      domain,
      country: place.address?.country ?? params.country ?? 'Unknown',
      city:
        place.address?.city ??
        place.address?.town ??
        place.address?.village ??
        params.city,
      industry: params.industry,
      description: place.extratags?.description ?? `${place.class ?? 'Business'}: ${place.type ?? params.industry}`,
      sourceUrl: `https://www.openstreetmap.org/${place.osm_type}/${place.osm_id}`,
      providerCode: 'osm',
      externalPlaceId: `${place.osm_type}:${place.osm_id}`,
    });
  }

  return results;
}
