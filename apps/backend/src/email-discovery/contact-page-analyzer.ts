import { checkProviderRateLimit } from '../search/rate-limiter.js';
import { classifyEmailType, type DiscoveredEmailCandidate } from './types.js';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const IGNORED_EXTENSIONS = /\.(png|jpg|jpeg|gif|svg|webp|css|js|woff2?)$/i;
const CONTACT_PATHS = ['', '/contact', '/contact-us', '/about'];

export function extractEmailsFromHtml(
  html: string,
  pageUrl: string,
  officialDomain: string
): DiscoveredEmailCandidate[] {
  const matches = html.match(EMAIL_REGEX) ?? [];
  const unique = new Set<string>();
  const results: DiscoveredEmailCandidate[] = [];

  for (const raw of matches) {
    const email = raw.trim().toLowerCase();
    if (IGNORED_EXTENSIONS.test(email)) continue;
    if (email.includes('example.com') || email.includes('sentry.io')) continue;
    if (unique.has(email)) continue;

    // Prefer emails on the official domain or explicitly in mailto: links
    const emailDomain = email.split('@')[1] ?? '';
    const isSameDomain =
      emailDomain === officialDomain || emailDomain.endsWith(`.${officialDomain}`);
    const isMailto = html.toLowerCase().includes(`mailto:${email}`);

    if (!isSameDomain && !isMailto) continue;

    unique.add(email);
    results.push({
      email,
      displayName: email.split('@')[0] || officialDomain,
      emailType: classifyEmailType(email),
      // Publicly scraped contact-page emails are NEVER marked VERIFIED without SMTP/provider verification
      verificationStatus: 'PENDING',
      sourceUrl: pageUrl,
      providerCode: 'contact_page',
    });
  }

  return results;
}

export async function analyzeCompanyContactPages(
  websiteUrl: string,
  domain: string
): Promise<DiscoveredEmailCandidate[]> {
  checkProviderRateLimit('contact_page', 30, 60_000);

  const base = websiteUrl.replace(/\/+$/, '');
  const found = new Map<string, DiscoveredEmailCandidate>();

  for (const suffix of CONTACT_PATHS) {
    const targetUrl = `${base}${suffix}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'ClientPilotAI-ContactAnalyzer/0.1' },
      });
      clearTimeout(timeout);

      if (!res.ok) continue;
      const html = (await res.text()).slice(0, 200_000);
      for (const candidate of extractEmailsFromHtml(html, res.url || targetUrl, domain)) {
        if (!found.has(candidate.email)) {
          found.set(candidate.email, candidate);
        }
      }
    } catch {
      // Ignore unreachable sub-paths
    }
  }

  return Array.from(found.values());
}
