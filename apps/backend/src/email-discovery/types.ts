import type { EmailType } from '@clientpilot/shared';

export type EmailVerificationState = 'PENDING' | 'VERIFIED' | 'RISKY' | 'INVALID';

export interface DiscoveredEmailCandidate {
  email: string;
  displayName: string;
  jobTitle?: string;
  emailType: EmailType;
  verificationStatus: EmailVerificationState;
  sourceUrl: string;
  providerCode: string;
}

export function classifyEmailType(email: string, jobTitle?: string | null): EmailType {
  const local = email.split('@')[0]?.toLowerCase() ?? '';
  if (/^(sales|bd|bizdev|growth|partnerships|deals)$/.test(local)) {
    return 'SALES';
  }
  if (/^(support|help|helpdesk|care|service|tickets)$/.test(local)) {
    return 'SUPPORT';
  }
  if (/^(business|inquiries|enquiry|projects|rfp|consulting|work)$/.test(local)) {
    return 'BUSINESS';
  }
  if (/^(info|hello|contact|office|team|admin|hi|mail)$/.test(local)) {
    return 'GENERAL';
  }
  if (jobTitle || /^[a-z0-9._-]+$/.test(local)) {
    return 'PROFESSIONAL';
  }
  return 'GENERAL';
}
