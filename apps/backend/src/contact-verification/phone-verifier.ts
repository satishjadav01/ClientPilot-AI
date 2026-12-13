import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import { env } from '../config/env.js';
import { executeWithRetry, RetryableVerificationError } from './retry.js';
import {
  VERIFICATION_DISCLAIMERS,
  type EngineVerificationStatus,
  type PhoneProviderAdapter,
  type PhoneProviderVerificationResult,
  type PhoneVerificationResult,
} from './types.js';

export function getConfiguredPhoneProvider(): PhoneProviderAdapter | null {
  if (!env.PHONE_VERIFICATION_PROVIDER_URL) {
    return null;
  }
  const endpoint = env.PHONE_VERIFICATION_PROVIDER_URL;
  const apiKey = env.PHONE_VERIFICATION_API_KEY;

  return {
    name: 'custom_phone_verifier',
    async verify(e164Phone: string, countryCode?: string | null): Promise<PhoneProviderVerificationResult> {
      const url = new URL(endpoint);
      url.searchParams.set('phone', e164Phone);
      if (countryCode) {
        url.searchParams.set('countryCode', countryCode);
      }
      const res = await fetch(url.toString(), {
        method: 'GET',
        headers: apiKey ? { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey } : undefined,
      });

      if (res.status === 429 || res.status >= 500) {
        throw new RetryableVerificationError(
          `Phone verification provider returned HTTP ${res.status}`,
          res.status
        );
      }
      if (!res.ok) {
        return {
          status: 'UNKNOWN',
          valid: false,
          source: 'custom_phone_verifier',
          reason: `Provider returned HTTP ${res.status}`,
        };
      }

      const body = (await res.json()) as {
        valid?: boolean;
        status?: string;
        countryCode?: string;
        country_code?: string;
        carrier?: string;
        lineType?: string;
        line_type?: string;
        reason?: string;
      };

      const rawStatus = (body.status ?? (body.valid ? 'VERIFIED' : 'INVALID')).toUpperCase();
      const status: EngineVerificationStatus =
        rawStatus === 'VERIFIED' || rawStatus === 'VALID'
          ? 'VERIFIED'
          : rawStatus === 'INVALID'
            ? 'INVALID'
            : rawStatus === 'RISKY' || rawStatus === 'VOIP'
              ? 'RISKY'
              : 'UNKNOWN';

      return {
        status,
        valid: Boolean(body.valid ?? status === 'VERIFIED'),
        countryCode: body.countryCode ?? body.country_code ?? countryCode ?? null,
        carrier: body.carrier ?? null,
        lineType: body.lineType ?? body.line_type ?? null,
        source: 'custom_phone_verifier',
        reason: body.reason ?? `Provider status: ${rawStatus}`,
        raw: body as Record<string, unknown>,
      };
    },
  };
}

export async function verifyPhoneNumber(
  rawPhone: string,
  options: {
    defaultCountryCode?: string | null;
    expectedCountryCode?: string | null;
    providerAdapter?: PhoneProviderAdapter | null;
    maxAttempts?: number;
    baseDelayMs?: number;
  } = {}
): Promise<PhoneVerificationResult> {
  const cleaned = rawPhone.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned || cleaned.length < 7) {
    return {
      rawPhone,
      e164: null,
      international: null,
      countryCode: null,
      callingCode: null,
      status: 'INVALID',
      method: 'FORMAT',
      source: 'libphonenumber',
      phoneFormatValid: false,
      phoneCountryValid: false,
      providerVerified: false,
      attempts: 1,
      reason: 'Phone number is empty or too short',
      disclaimer: VERIFICATION_DISCLAIMERS.phone,
    };
  }

  const hintRaw = options.defaultCountryCode?.trim().toUpperCase();
  const countryHint = hintRaw && hintRaw.length === 2 ? (hintRaw as CountryCode) : undefined;

  const parsed = parsePhoneNumberFromString(cleaned, countryHint);
  if (!parsed || !parsed.isValid()) {
    return {
      rawPhone,
      e164: null,
      international: null,
      countryCode: parsed?.country ?? countryHint ?? null,
      callingCode: parsed?.countryCallingCode ? `+${parsed.countryCallingCode}` : null,
      status: 'INVALID',
      method: 'FORMAT',
      source: 'libphonenumber',
      phoneFormatValid: false,
      phoneCountryValid: false,
      providerVerified: false,
      attempts: 1,
      reason: 'Invalid international phone format or country code',
      disclaimer: VERIFICATION_DISCLAIMERS.phone,
    };
  }

  const detectedCountry = parsed.country ?? countryHint ?? null;
  const callingCode = parsed.countryCallingCode ? `+${parsed.countryCallingCode}` : null;
  const expectedCountry = options.expectedCountryCode?.trim().toUpperCase();
  const countryMatches = !expectedCountry || !detectedCountry || expectedCountry === detectedCountry;

  if (!countryMatches) {
    return {
      rawPhone,
      e164: parsed.number,
      international: parsed.formatInternational(),
      countryCode: detectedCountry,
      callingCode,
      status: 'RISKY',
      method: 'COUNTRY_CODE',
      source: 'libphonenumber',
      phoneFormatValid: true,
      phoneCountryValid: false,
      providerVerified: false,
      attempts: 1,
      reason: `Phone country code (${detectedCountry}) does not match expected country (${expectedCountry})`,
      disclaimer: VERIFICATION_DISCLAIMERS.phone,
    };
  }

  const provider =
    options.providerAdapter !== undefined ? options.providerAdapter : getConfiguredPhoneProvider();

  if (provider) {
    try {
      const providerExec = await executeWithRetry(
        () => provider.verify(parsed.number, detectedCountry),
        {
          maxAttempts: options.maxAttempts ?? 3,
          baseDelayMs: options.baseDelayMs ?? 150,
        }
      );
      const pRes = providerExec.result;
      return {
        rawPhone,
        e164: parsed.number,
        international: parsed.formatInternational(),
        countryCode: pRes.countryCode ?? detectedCountry,
        callingCode,
        status: pRes.status,
        method: 'PROVIDER_API',
        source: pRes.source,
        phoneFormatValid: true,
        phoneCountryValid: true,
        providerVerified: pRes.valid,
        attempts: providerExec.attempts,
        reason: pRes.reason ?? `Verified via ${pRes.source}`,
        disclaimer: VERIFICATION_DISCLAIMERS.phone,
      };
    } catch (err) {
      const errAttempts =
        err && typeof err === 'object' && 'attempts' in err
          ? Number((err as { attempts?: unknown }).attempts ?? 1)
          : 1;
      return {
        rawPhone,
        e164: parsed.number,
        international: parsed.formatInternational(),
        countryCode: detectedCountry,
        callingCode,
        status: 'UNKNOWN',
        method: 'PROVIDER_API',
        source: provider.name,
        phoneFormatValid: true,
        phoneCountryValid: true,
        providerVerified: false,
        attempts: errAttempts,
        reason:
          err instanceof Error
            ? `Phone provider verification failed after retries: ${err.message}`
            : 'Phone provider verification failed after retries',
        disclaimer: VERIFICATION_DISCLAIMERS.phone,
      };
    }
  }

  return {
    rawPhone,
    e164: parsed.number,
    international: parsed.formatInternational(),
    countryCode: detectedCountry,
    callingCode,
    status: 'VERIFIED',
    method: 'FORMAT_AND_COUNTRY',
    source: 'libphonenumber',
    phoneFormatValid: true,
    phoneCountryValid: Boolean(detectedCountry && callingCode),
    providerVerified: false,
    attempts: 1,
    reason: 'International phone format and country code validated',
    disclaimer: VERIFICATION_DISCLAIMERS.phone,
  };
}
