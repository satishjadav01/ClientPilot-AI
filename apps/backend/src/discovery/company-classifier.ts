import type { BusinessCategory, ClientLabel } from '@clientpilot/shared';

const CATEGORY_KEYWORDS: Array<{ category: BusinessCategory; pattern: RegExp }> = [
  { category: 'HEALTHCARE', pattern: /health|clinic|medical|dental|pharma|hospital/i },
  { category: 'EDUCATION', pattern: /edu|school|university|academy|college|tutor/i },
  { category: 'REAL_ESTATE', pattern: /real estate|property|realtor|housing|broker/i },
  { category: 'RESTAURANT_HOSPITALITY', pattern: /restaurant|hotel|cafe|bistro|hospitality|resort/i },
  { category: 'ECOMMERCE', pattern: /ecommerce|e-commerce|shop|store|retail|shopify/i },
  { category: 'DIGITAL_AGENCY', pattern: /agency|marketing|creative|branding|studio/i },
  { category: 'STARTUP', pattern: /startup|seed|series a|ventures|founded/i },
  { category: 'TECHNOLOGY', pattern: /tech|software|saas|cloud|ai|data|cyber/i },
];

export function classifyBusinessCategory(
  input: string,
  fallback: BusinessCategory = 'SMALL_BUSINESS'
): BusinessCategory {
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.pattern.test(input)) {
      return rule.category;
    }
  }
  return fallback;
}

export function determineClientLabel(evidenceSummary?: string | null): ClientLabel {
  if (evidenceSummary && evidenceSummary.trim().length > 0) {
    return 'CONFIRMED_NEED';
  }
  return 'POTENTIAL_CLIENT';
}
