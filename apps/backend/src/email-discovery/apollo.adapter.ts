import { env } from '../config/env.js';
import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { AppError } from '../utils/app-error.js';
import { classifyEmailType, type DiscoveredEmailCandidate } from './types.js';

interface ApolloSearchResponse {
  people?: Array<{
    name?: string;
    title?: string;
    email?: string;
    email_status?: string;
    linkedin_url?: string;
  }>;
}

export async function discoverEmailsViaApollo(domain: string): Promise<DiscoveredEmailCandidate[]> {
  if (!env.APOLLO_API_KEY) {
    throw AppError.serviceUnavailable(
      'Apollo.io API key (APOLLO_API_KEY) is not configured.'
    );
  }

  checkProviderRateLimit('apollo', 15, 60_000);

  const res = await fetch('https://api.apollo.io/v1/mixed_people/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': env.APOLLO_API_KEY,
    },
    body: JSON.stringify({
      q_organization_domains: domain,
      page: 1,
      per_page: 15,
    }),
  });

  if (res.status === 429) {
    throw new AppError('Apollo.io API rate limit exceeded.', 429, 'RATE_LIMITED');
  }
  if (!res.ok) {
    throw AppError.serviceUnavailable(`Apollo.io API returned HTTP ${res.status}`);
  }

  const body = (await res.json()) as ApolloSearchResponse;
  return (body.people ?? [])
    .filter((p) => Boolean(p.email && !p.email.includes('email_not_unlocked')))
    .map((p) => {
      const address = p.email!.trim().toLowerCase();
      return {
        email: address,
        displayName: p.name?.trim() || address.split('@')[0] || domain,
        jobTitle: p.title || undefined,
        emailType: classifyEmailType(address, p.title),
        verificationStatus: p.email_status === 'verified' ? 'VERIFIED' : 'PENDING',
        sourceUrl: p.linkedin_url ?? `https://${domain}`,
        providerCode: 'apollo',
      };
    });
}
