import dns from 'node:dns/promises';
import { env } from '../config/env.js';
import { executeWithRetry, RetryableVerificationError } from './retry.js';
import {
  VERIFICATION_DISCLAIMERS,
  type EmailProviderAdapter,
  type EmailProviderVerificationResult,
  type EmailVerificationResult,
  type EngineVerificationStatus,
} from './types.js';

export const DISPOSABLE_EMAIL_DOMAINS = new Set<string>([
  '10minutemail.com',
  '10minutemail.net',
  'burnermail.io',
  'dispostable.com',
  'emailondeck.com',
  'fakeinbox.com',
  'getairmail.com',
  'getnada.com',
  'guerrillamail.biz',
  'guerrillamail.com',
  'guerrillamail.de',
  'guerrillamail.net',
  'guerrillamail.org',
  'harakirimail.com',
  'inboxkitten.com',
  'mailcatch.com',
  'maildrop.cc',
  'mailinator.com',
  'mailnesia.com',
  'mintemail.com',
  'mohmal.com',
  'mytemp.email',
  'sharklasers.com',
  'spam4.me',
  'temp-mail.io',
  'temp-mail.org',
  'tempail.com',
  'tempmail.com',
  'tempmail.net',
  'throwaway.email',
  'throwawaymail.com',
  'trashmail.com',
  'trashmail.net',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
]);

export const ROLE_BASED_PREFIXES = new Set<string>([
  'abuse',
  'admin',
  'administrator',
  'billing',
  'careers',
  'contact',
  'enquiries',
  'feedback',
  'hello',
  'help',
  'helpdesk',
  'hr',
  'info',
  'inquiries',
  'jobs',
  'legal',
  'marketing',
  'media',
  'no-reply',
  'noreply',
  'office',
  'postmaster',
  'press',
  'privacy',
  'sales',
  'security',
  'support',
  'team',
  'webmaster',
]);

export type MxResolver = (domain: string) => Promise<Array<{ exchange: string; priority: number }>>;

export function validateEmailSyntax(email: string): {
  valid: boolean;
  normalized: string;
  localPart: string;
  domain: string;
  reason?: string;
} {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, localPart: '', domain: '', reason: 'Email is empty' };
  }
  if (normalized.length > 254) {
    return {
      valid: false,
      normalized,
      localPart: '',
      domain: '',
      reason: 'Email exceeds maximum length of 254 characters',
    };
  }

  const atIndex = normalized.indexOf('@');
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf('@')) {
    return {
      valid: false,
      normalized,
      localPart: '',
      domain: '',
      reason: 'Email must contain a single @ separator',
    };
  }

  const localPart = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);

  if (localPart.length > 64) {
    return {
      valid: false,
      normalized,
      localPart,
      domain,
      reason: 'Local part exceeds 64 characters',
    };
  }
  if (localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) {
    return {
      valid: false,
      normalized,
      localPart,
      domain,
      reason: 'Local part has invalid dot placement',
    };
  }

  const localRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;
  if (!localRegex.test(localPart)) {
    return {
      valid: false,
      normalized,
      localPart,
      domain,
      reason: 'Local part contains invalid characters',
    };
  }

  return {
    valid: true,
    normalized,
    localPart,
    domain,
  };
}

export function validateEmailDomain(domain: string): { valid: boolean; reason?: string } {
  if (!domain || domain.length > 253) {
    return { valid: false, reason: 'Domain is empty or exceeds 253 characters' };
  }
  if (!domain.includes('.')) {
    return { valid: false, reason: 'Domain must contain at least one dot' };
  }
  const labels = domain.split('.');
  for (const label of labels) {
    if (!label || label.length > 63) {
      return { valid: false, reason: 'Domain label has invalid length' };
    }
    if (label.startsWith('-') || label.endsWith('-')) {
      return { valid: false, reason: 'Domain label cannot start or end with hyphen' };
    }
    if (!/^[a-z0-9-]+$/i.test(label)) {
      return { valid: false, reason: 'Domain contains invalid characters' };
    }
  }
  const tld = labels[labels.length - 1] ?? '';
  if (!/^[a-z]{2,}$/i.test(tld)) {
    return { valid: false, reason: 'Domain top-level domain is invalid' };
  }
  return { valid: true };
}

export function isDisposableEmailDomain(domain: string): boolean {
  const lower = domain.trim().toLowerCase();
  if (DISPOSABLE_EMAIL_DOMAINS.has(lower)) return true;
  const parts = lower.split('.');
  if (parts.length > 2) {
    const rootDomain = parts.slice(-2).join('.');
    if (DISPOSABLE_EMAIL_DOMAINS.has(rootDomain)) return true;
  }
  return false;
}

export function isRoleBasedEmail(localPart: string): boolean {
  const normalized = localPart.trim().toLowerCase().split('+')[0] ?? '';
  return ROLE_BASED_PREFIXES.has(normalized);
}

function mapHunterEmailStatus(status?: string): EngineVerificationStatus {
  if (status === 'valid') return 'VERIFIED';
  if (status === 'invalid') return 'INVALID';
  if (status === 'accept_all' || status === 'webmail') return 'RISKY';
  return 'UNKNOWN';
}

export function getConfiguredEmailProvider(): EmailProviderAdapter | null {
  if (env.EMAIL_VERIFICATION_PROVIDER_URL) {
    const endpoint = env.EMAIL_VERIFICATION_PROVIDER_URL;
    const apiKey = env.EMAIL_VERIFICATION_API_KEY;
    return {
      name: 'custom_email_verifier',
      async verify(email: string): Promise<EmailProviderVerificationResult> {
        const url = new URL(endpoint);
        url.searchParams.set('email', email);
        const res = await fetch(url.toString(), {
          method: 'GET',
          headers: apiKey ? { Authorization: `Bearer ${apiKey}`, 'x-api-key': apiKey } : undefined,
        });
        if (res.status === 429 || res.status >= 500) {
          throw new RetryableVerificationError(
            `Email verification provider returned HTTP ${res.status}`,
            res.status
          );
        }
        if (!res.ok) {
          return {
            status: 'UNKNOWN',
            smtpValid: false,
            source: 'custom_email_verifier',
            reason: `Provider returned HTTP ${res.status}`,
          };
        }
        const body = (await res.json()) as {
          status?: string;
          smtp_valid?: boolean;
          smtpValid?: boolean;
          disposable?: boolean;
          role_based?: boolean;
          roleBased?: boolean;
          reason?: string;
        };
        const rawStatus = (body.status ?? 'unknown').toUpperCase();
        const status: EngineVerificationStatus =
          rawStatus === 'VERIFIED' || rawStatus === 'VALID' || rawStatus === 'DELIVERABLE'
            ? 'VERIFIED'
            : rawStatus === 'INVALID' || rawStatus === 'UNDELIVERABLE'
              ? 'INVALID'
              : rawStatus === 'RISKY' || rawStatus === 'ACCEPT_ALL' || rawStatus === 'DISPOSABLE'
                ? 'RISKY'
                : 'UNKNOWN';

        return {
          status,
          smtpValid: Boolean(body.smtp_valid ?? body.smtpValid),
          disposable: body.disposable,
          roleBased: body.role_based ?? body.roleBased,
          source: 'custom_email_verifier',
          reason: body.reason ?? `Provider status: ${rawStatus}`,
          raw: body as Record<string, unknown>,
        };
      },
    };
  }

  if (env.HUNTER_API_KEY) {
    const apiKey = env.HUNTER_API_KEY;
    return {
      name: 'hunter_verifier',
      async verify(email: string): Promise<EmailProviderVerificationResult> {
        const url = new URL('https://api.hunter.io/v2/email-verifier');
        url.searchParams.set('email', email);
        url.searchParams.set('api_key', apiKey);
        const res = await fetch(url.toString(), { method: 'GET' });
        if (res.status === 429 || res.status >= 500) {
          throw new RetryableVerificationError(
            `Hunter verifier returned HTTP ${res.status}`,
            res.status
          );
        }
        if (!res.ok) {
          return {
            status: 'UNKNOWN',
            smtpValid: false,
            source: 'hunter_verifier',
            reason: `Hunter verifier returned HTTP ${res.status}`,
          };
        }
        const body = (await res.json()) as {
          data?: {
            status?: string;
            smtp_check?: boolean;
            disposable?: boolean;
            webmail?: boolean;
          };
        };
        const data = body.data;
        return {
          status: mapHunterEmailStatus(data?.status),
          smtpValid: Boolean(data?.smtp_check),
          disposable: Boolean(data?.disposable),
          source: 'hunter_verifier',
          reason: `Hunter status: ${data?.status ?? 'unknown'}`,
          raw: (data ?? {}) as Record<string, unknown>,
        };
      },
    };
  }

  return null;
}

export async function verifyEmailAddress(
  rawEmail: string,
  options: {
    mxResolver?: MxResolver;
    providerAdapter?: EmailProviderAdapter | null;
    maxAttempts?: number;
    baseDelayMs?: number;
  } = {}
): Promise<EmailVerificationResult> {
  const syntax = validateEmailSyntax(rawEmail);
  if (!syntax.valid) {
    return {
      email: syntax.normalized,
      status: 'INVALID',
      method: 'SYNTAX',
      source: 'syntax_validator',
      syntaxValid: false,
      domainValid: false,
      mxValid: false,
      smtpValid: false,
      disposable: false,
      roleBased: false,
      providerVerified: false,
      attempts: 1,
      reason: syntax.reason ?? 'Invalid email syntax',
      mxRecords: [],
      disclaimer: VERIFICATION_DISCLAIMERS.smtp,
    };
  }

  const domainCheck = validateEmailDomain(syntax.domain);
  if (!domainCheck.valid) {
    return {
      email: syntax.normalized,
      status: 'INVALID',
      method: 'DOMAIN',
      source: 'domain_validator',
      syntaxValid: true,
      domainValid: false,
      mxValid: false,
      smtpValid: false,
      disposable: false,
      roleBased: false,
      providerVerified: false,
      attempts: 1,
      reason: domainCheck.reason ?? 'Invalid email domain',
      mxRecords: [],
      disclaimer: VERIFICATION_DISCLAIMERS.smtp,
    };
  }

  const disposable = isDisposableEmailDomain(syntax.domain);
  const roleBased = isRoleBasedEmail(syntax.localPart);

  if (disposable) {
    return {
      email: syntax.normalized,
      status: 'RISKY',
      method: 'DISPOSABLE_CHECK',
      source: 'disposable_list',
      syntaxValid: true,
      domainValid: true,
      mxValid: false,
      smtpValid: false,
      disposable: true,
      roleBased,
      providerVerified: false,
      attempts: 1,
      reason: 'Disposable email domain detected',
      mxRecords: [],
      disclaimer: VERIFICATION_DISCLAIMERS.smtp,
    };
  }

  const resolver: MxResolver = options.mxResolver ?? ((d) => dns.resolveMx(d));
  let mxRecords: string[] = [];
  let attempts = 1;

  try {
    const mxLookup = await executeWithRetry(
      () => resolver(syntax.domain),
      {
        maxAttempts: options.maxAttempts ?? 3,
        baseDelayMs: options.baseDelayMs ?? 150,
      }
    );
    attempts = mxLookup.attempts;
    mxRecords = mxLookup.result
      .slice()
      .sort((a, b) => a.priority - b.priority)
      .map((r) => r.exchange)
      .filter(Boolean);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    const errAttempts =
      err && typeof err === 'object' && 'attempts' in err
        ? Number((err as { attempts?: unknown }).attempts ?? 1)
        : 1;

    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'ENOTIMP') {
      return {
        email: syntax.normalized,
        status: 'INVALID',
        method: 'DNS_MX',
        source: 'dns_mx',
        syntaxValid: true,
        domainValid: true,
        mxValid: false,
        smtpValid: false,
        disposable: false,
        roleBased,
        providerVerified: false,
        attempts: errAttempts,
        reason: `No MX records found for domain (${code})`,
        mxRecords: [],
        disclaimer: VERIFICATION_DISCLAIMERS.smtp,
      };
    }

    return {
      email: syntax.normalized,
      status: 'UNKNOWN',
      method: 'DNS_MX',
      source: 'dns_mx',
      syntaxValid: true,
      domainValid: true,
      mxValid: false,
      smtpValid: false,
      disposable: false,
      roleBased,
      providerVerified: false,
      attempts: errAttempts,
      reason:
        err instanceof Error
          ? `MX lookup unavailable after retries: ${err.message}`
          : 'MX lookup unavailable after retries',
      mxRecords: [],
      disclaimer: VERIFICATION_DISCLAIMERS.smtp,
    };
  }

  if (mxRecords.length === 0) {
    return {
      email: syntax.normalized,
      status: 'INVALID',
      method: 'DNS_MX',
      source: 'dns_mx',
      syntaxValid: true,
      domainValid: true,
      mxValid: false,
      smtpValid: false,
      disposable: false,
      roleBased,
      providerVerified: false,
      attempts,
      reason: 'Domain has no MX records',
      mxRecords: [],
      disclaimer: VERIFICATION_DISCLAIMERS.smtp,
    };
  }

  const provider =
    options.providerAdapter !== undefined ? options.providerAdapter : getConfiguredEmailProvider();

  if (provider) {
    try {
      const providerExec = await executeWithRetry(() => provider.verify(syntax.normalized), {
        maxAttempts: options.maxAttempts ?? 3,
        baseDelayMs: options.baseDelayMs ?? 150,
      });
      attempts = Math.max(attempts, providerExec.attempts);
      const pRes = providerExec.result;
      const isDisposable = Boolean(pRes.disposable) || disposable;
      const isRoleBased = Boolean(pRes.roleBased) || roleBased;

      let finalStatus = pRes.status;
      if (isDisposable && finalStatus === 'VERIFIED') {
        finalStatus = 'RISKY';
      } else if (isRoleBased && finalStatus === 'VERIFIED') {
        finalStatus = 'RISKY';
      }

      return {
        email: syntax.normalized,
        status: finalStatus,
        method: 'PROVIDER_API',
        source: pRes.source,
        syntaxValid: true,
        domainValid: true,
        mxValid: true,
        smtpValid: pRes.smtpValid,
        disposable: isDisposable,
        roleBased: isRoleBased,
        providerVerified: finalStatus === 'VERIFIED' || finalStatus === 'RISKY',
        attempts,
        reason:
          isRoleBased && pRes.status === 'VERIFIED'
            ? 'Provider check passed, but role-based email address detected'
            : (pRes.reason ?? `Verified via ${pRes.source}`),
        mxRecords,
        disclaimer: VERIFICATION_DISCLAIMERS.smtp,
      };
    } catch (err) {
      const errAttempts =
        err && typeof err === 'object' && 'attempts' in err
          ? Number((err as { attempts?: unknown }).attempts ?? 1)
          : 1;
      return {
        email: syntax.normalized,
        status: 'UNKNOWN',
        method: 'PROVIDER_API',
        source: provider.name,
        syntaxValid: true,
        domainValid: true,
        mxValid: true,
        smtpValid: false,
        disposable: false,
        roleBased,
        providerVerified: false,
        attempts: Math.max(attempts, errAttempts),
        reason:
          err instanceof Error
            ? `Provider verification failed after retries: ${err.message}`
            : 'Provider verification failed after retries',
        mxRecords,
        disclaimer: VERIFICATION_DISCLAIMERS.smtp,
      };
    }
  }

  if (roleBased) {
    return {
      email: syntax.normalized,
      status: 'RISKY',
      method: 'DNS_MX',
      source: 'dns_mx',
      syntaxValid: true,
      domainValid: true,
      mxValid: true,
      smtpValid: false,
      disposable: false,
      roleBased: true,
      providerVerified: false,
      attempts,
      reason: 'Valid MX records found, but email is role-based (e.g. info@, sales@)',
      mxRecords,
      disclaimer: VERIFICATION_DISCLAIMERS.smtp,
    };
  }

  return {
    email: syntax.normalized,
    status: 'VERIFIED',
    method: 'DNS_MX',
    source: 'dns_mx',
    syntaxValid: true,
    domainValid: true,
    mxValid: true,
    smtpValid: false,
    disposable: false,
    roleBased: false,
    providerVerified: false,
    attempts,
    reason: 'Syntax, domain, and MX records validated',
    mxRecords,
    disclaimer: VERIFICATION_DISCLAIMERS.smtp,
  };
}
