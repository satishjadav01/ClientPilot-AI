import { checkProviderRateLimit } from '../search/rate-limiter.js';
import {
  classifyPhoneContactType,
  parseAndFormatPhone,
  type DiscoveredPhoneCandidate,
} from './phone-parser.js';

const TEL_HREF_REGEX = /href=["']tel:([^"']+)["']/gi;
const PHONE_TEXT_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}/g;
const CONTACT_PATHS = ['', '/contact', '/contact-us', '/about'];

export function extractPhonesFromHtml(
  html: string,
  pageUrl: string,
  defaultCountryCode?: string | null
): DiscoveredPhoneCandidate[] {
  const seenE164 = new Set<string>();
  const results: DiscoveredPhoneCandidate[] = [];

  const pushCandidate = (raw: string, context: string) => {
    const parsed = parseAndFormatPhone(raw, defaultCountryCode);
    if (!parsed || seenE164.has(parsed.e164)) return;
    seenE164.add(parsed.e164);

    results.push({
      e164: parsed.e164,
      international: parsed.international,
      countryCode: parsed.countryCode,
      contactType: classifyPhoneContactType(context),
      verificationStatus: 'PENDING', // Unverified public website extraction
      sourceUrl: pageUrl,
      providerCode: 'contact_page',
    });
  };

  let telMatch: RegExpExecArray | null;
  while ((telMatch = TEL_HREF_REGEX.exec(html)) !== null) {
    if (telMatch[1]) {
      pushCandidate(telMatch[1], html.slice(Math.max(0, telMatch.index - 80), telMatch.index + 80));
    }
  }

  const textOnly = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');

  let textMatch: RegExpExecArray | null;
  while ((textMatch = PHONE_TEXT_REGEX.exec(textOnly)) !== null) {
    pushCandidate(
      textMatch[0],
      textOnly.slice(Math.max(0, textMatch.index - 60), textMatch.index + 60)
    );
  }

  return results;
}

export async function discoverPhonesFromWebsite(
  websiteUrl: string,
  defaultCountryCode?: string | null
): Promise<DiscoveredPhoneCandidate[]> {
  checkProviderRateLimit('contact_page_phone', 30, 60_000);

  const base = websiteUrl.replace(/\/+$/, '');
  const found = new Map<string, DiscoveredPhoneCandidate>();

  for (const suffix of CONTACT_PATHS) {
    const targetUrl = `${base}${suffix}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(targetUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'ClientPilotAI-PhoneDiscovery/0.1' },
      });
      clearTimeout(timeout);

      if (!res.ok) continue;
      const html = (await res.text()).slice(0, 200_000);
      for (const candidate of extractPhonesFromHtml(html, res.url || targetUrl, defaultCountryCode)) {
        if (!found.has(candidate.e164)) {
          found.set(candidate.e164, candidate);
        }
      }
    } catch {
      // Ignore unreachable paths
    }
  }

  return Array.from(found.values());
}
