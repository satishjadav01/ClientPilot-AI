export type EngineVerificationStatus =
  | 'VERIFIED'
  | 'UNVERIFIED'
  | 'INVALID'
  | 'RISKY'
  | 'UNKNOWN';

export const VERIFICATION_DISCLAIMERS = {
  smtp: 'SMTP and provider checks do not guarantee email deliverability.',
  phone: 'Phone format and country code validation do not prove number ownership.',
} as const;

export interface EmailProviderVerificationResult {
  status: EngineVerificationStatus;
  smtpValid: boolean;
  disposable?: boolean;
  roleBased?: boolean;
  source: string;
  reason?: string;
  raw?: Record<string, unknown>;
}

export interface EmailProviderAdapter {
  name: string;
  verify(email: string): Promise<EmailProviderVerificationResult>;
}

export interface EmailVerificationResult {
  email: string;
  status: EngineVerificationStatus;
  method: string;
  source: string;
  syntaxValid: boolean;
  domainValid: boolean;
  mxValid: boolean;
  smtpValid: boolean;
  disposable: boolean;
  roleBased: boolean;
  providerVerified: boolean;
  attempts: number;
  reason: string;
  mxRecords: string[];
  disclaimer: string;
}

export interface PhoneProviderVerificationResult {
  status: EngineVerificationStatus;
  valid: boolean;
  countryCode?: string | null;
  carrier?: string | null;
  lineType?: string | null;
  source: string;
  reason?: string;
  raw?: Record<string, unknown>;
}

export interface PhoneProviderAdapter {
  name: string;
  verify(e164Phone: string, countryCode?: string | null): Promise<PhoneProviderVerificationResult>;
}

export interface PhoneVerificationResult {
  rawPhone: string;
  e164: string | null;
  international: string | null;
  countryCode: string | null;
  callingCode: string | null;
  status: EngineVerificationStatus;
  method: string;
  source: string;
  phoneFormatValid: boolean;
  phoneCountryValid: boolean;
  providerVerified: boolean;
  attempts: number;
  reason: string;
  disclaimer: string;
}
