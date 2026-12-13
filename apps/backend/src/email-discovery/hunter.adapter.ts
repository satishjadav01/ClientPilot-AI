import { env } from '../config/env.js';
import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { AppError } from '../utils/app-error.js';
import { classifyEmailType, type DiscoveredEmailCandidate, type EmailVerificationState } from './types.js';

interface HunterDomainResponse {
  data?: {
    domain?: string;
    emails?: Array<{
      value?: string;
      first_name?: string;
      last_name?: string;
      position?: string;
      verification?: { status?: string };
      sources?: Array<{ uri?: string }>;
    }>;
  };
}

function mapHunterVerification(status?: string): EmailVerificationState {
  if (status === 'valid') return 'VERIFIED';
  if (status === 'invalid') return 'INVALID';
  if (status === 'accept_all') return 'RISKY';
  return 'PENDING';
}

export async function discoverEmailsViaHunter(domain: string): Promise<DiscoveredEmailCandidate[]> {
  if (!env.HUNTER_API_KEY) {
    throw AppError.serviceUnavailable(
      'Hunter.io API key (HUNTER_API_KEY) is not configured.'
    );
  }

  checkProviderRateLimit('hunter', 15, 60_000);

  const url = new URL('https://api.hunter.io/v2/domain-search');
  url.searchParams.set('domain', domain);
  url.searchParams.set('api_key', env.HUNTER_API_KEY);

  const res = await fetch(url.toString(), { method: 'GET' });
  if (res.status === 429) {
    throw new AppError('Hunter.io API rate limit exceeded.', 429, 'RATE_LIMITED');
  }
  if (!res.ok) {
    throw AppError.serviceUnavailable(`Hunter.io API returned HTTP ${res.status}`);
  }

  const body = (await res.json()) as HunterDomainResponse;
  const emails = body.data?.emails ?? [];

  return emails
    .filter((e) => Boolean(e.value))
    .map((e) => {
      const address = e.value!.trim().toLowerCase();
      const fullName = [e.first_name, e.last_name].filter(Boolean).join(' ').trim();
      return {
        email: address,
        displayName: fullName || address.split('@')[0] || domain,
        jobTitle: e.position || undefined,
        emailType: classifyEmailType(address, e.position),
        verificationStatus: mapHunterVerification(e.verification?.status),
        sourceUrl: e.sources?.[0]?.uri ?? `https://${domain}`,
        providerCode: 'hunter',
      };
    });
}
