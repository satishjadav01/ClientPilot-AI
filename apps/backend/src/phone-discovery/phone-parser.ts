import type { EmailType } from '@clientpilot/shared';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

export type PhoneVerificationState = 'PENDING' | 'PROVIDER_SUPPLIED' | 'VERIFIED';

export interface ParsedPhone {
  e164: string;
  international: string;
  countryCode: string | null;
  callingCode: string | null;
}

export interface DiscoveredPhoneCandidate {
  e164: string;
  international: string;
  countryCode: string | null;
  contactType: EmailType;
  verificationStatus: PhoneVerificationState;
  sourceUrl: string;
  providerCode: string;
}

export function parseAndFormatPhone(
  rawPhone: string,
  defaultCountryCode?: string | null
): ParsedPhone | null {
  const cleaned = rawPhone.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned || cleaned.length < 7) return null;

  const countryHint =
    defaultCountryCode && defaultCountryCode.length === 2
      ? (defaultCountryCode.toUpperCase() as CountryCode)
      : undefined;

  const parsed = parsePhoneNumberFromString(cleaned, countryHint);
  if (!parsed || !parsed.isValid()) {
    return null;
  }

  return {
    e164: parsed.number,
    international: parsed.formatInternational(),
    countryCode: parsed.country ?? countryHint ?? null,
    callingCode: parsed.countryCallingCode ? `+${parsed.countryCallingCode}` : null,
  };
}

export function classifyPhoneContactType(context: string): EmailType {
  const lower = context.toLowerCase();
  if (/sales|inquiry|enquiries|demo|quote/.test(lower)) return 'SALES';
  if (/support|help|service|care|emergency/.test(lower)) return 'SUPPORT';
  if (/business|office|corporate|hq|partnerships/.test(lower)) return 'BUSINESS';
  return 'GENERAL';
}
