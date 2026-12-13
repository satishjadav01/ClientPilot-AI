import type {
  AuditComparisonDTO,
  StructuredAuditReportDTO,
  WebsiteAuditIssue,
  WebsiteAuditOpportunity,
} from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/app-error.js';
import { buildWebsiteAuditPdf } from '../utils/pdf.js';

export const websiteAuditReportService = {
  async buildStructuredReport(auditId: string): Promise<StructuredAuditReportDTO> {
    const audit = await prisma.websiteAudit.findUnique({
      where: { id: auditId },
      include: {
        company: {
          include: {
            technologies: { orderBy: [{ confidenceScore: 'desc' }, { detectedAt: 'desc' }] },
          },
        },
      },
    });

    if (!audit) {
      throw AppError.notFound('Website audit not found.');
    }

    const findings = (audit.findings ?? {}) as Record<string, Record<string, unknown>>;
    const availability = findings.availability ?? {};
    const pageStructure = findings.pageStructure ?? {};
    const navigation = findings.navigation ?? {};
    const visibleContent = findings.visibleContent ?? {};
    const mobileResp = findings.mobileResponsiveness ?? {};
    const loadingBehavior = findings.loadingBehavior ?? {};
    const seoBasics = findings.seoBasics ?? {};
    const a11yBasics = findings.accessibilityBasics ?? {};
    const forms = findings.forms ?? {};
    const contactInfo = findings.contactInformation ?? {};
    const ecommerce = findings.ecommerce ?? {};
    const lighthouse = findings.lighthouse ?? {};

    const lighthouseMeasured = Boolean(lighthouse.measured);
    const lighthouseScores = lighthouseMeasured
      ? {
          performance: (lighthouse.performance as number | undefined) ?? null,
          accessibility: (lighthouse.accessibility as number | undefined) ?? null,
          seo: (lighthouse.seo as number | undefined) ?? null,
          bestPractices: (lighthouse.bestPractices as number | undefined) ?? null,
        }
      : null;

    const performanceDisclaimer = lighthouseMeasured
      ? 'Lighthouse metrics were measured via authorized PageSpeed Insights API.'
      : 'Lighthouse/PageSpeed scores were not measured; only actual Playwright navigation timings are reported.';

    const techList =
      audit.company.technologies.length > 0
        ? audit.company.technologies.map((t) => ({
            id: t.id,
            name: t.name,
            category: t.category,
            source: t.source,
            confidence: t.confidence,
            confidenceScore: t.confidenceScore,
            indicatorOnly: t.indicatorOnly,
            note: t.note,
            detectedAt: t.detectedAt.toISOString(),
          }))
        : ((audit.techStack as string[] | null) ?? []).map((name) => ({
            name,
            category: 'Detected',
            source: 'website_audit',
            confidence: 'MEDIUM',
            confidenceScore: 70,
            indicatorOnly: false,
            detectedAt: audit.auditedAt.toISOString(),
          }));

    const techCategories = new Set(techList.map((t) => t.category.toLowerCase()));
    const missingFunctionality: string[] = [];
    if (!audit.sslValid) missingFunctionality.push('HTTPS / TLS encryption');
    if (forms.hasContactForm === false) missingFunctionality.push('Interactive contact / lead-capture form');
    if (contactInfo.hasPublicContactInfo === false) missingFunctionality.push('Visible public email or phone');
    if (!techCategories.has('analytics')) missingFunctionality.push('Web analytics / conversion tracking');
    if (!techCategories.has('cdn')) missingFunctionality.push('Edge CDN caching');
    if (ecommerce.hasEcommerce === false) missingFunctionality.push('Online store / checkout functionality (if applicable)');

    const issues = (Array.isArray(audit.issues) ? audit.issues : []) as unknown as WebsiteAuditIssue[];
    const opportunities = (
      Array.isArray(audit.opportunities) ? audit.opportunities : []
    ) as unknown as WebsiteAuditOpportunity[];

    const suggestedImprovements = [
      ...opportunities.map((o) => ({
        priority: o.impact || 'MEDIUM',
        title: o.title,
        recommendation: o.recommendation,
      })),
      ...issues
        .filter((i) => !opportunities.some((o) => o.title === i.title))
        .map((i) => ({
          priority: i.severity || 'MEDIUM',
          title: `Resolve: ${i.title}`,
          recommendation: i.description,
        })),
    ];

    const citedUrls = Array.from(
      new Set(
        [audit.url, audit.company.websiteUrl, audit.company.sourceUrl].filter(
          (u): u is string => Boolean(u)
        )
      )
    );

    return {
      auditId: audit.id,
      companyId: audit.companyId,
      companyName: audit.company.name,
      url: audit.url,
      auditedAt: audit.auditedAt.toISOString(),
      status: audit.status,
      citedUrls,
      lighthouseMeasured,
      lighthouseScores,
      performanceDisclaimer,
      sections: {
        websiteOverview: {
          url: audit.url,
          httpStatus: audit.httpStatus,
          sslValid: audit.sslValid,
          reachable: availability.reachable ?? (audit.httpStatus !== null && audit.httpStatus < 400),
          auditedAt: audit.auditedAt.toISOString(),
        },
        designObservations: {
          semanticLandmarks: pageStructure.semanticLandmarks ?? null,
          hasHeader: pageStructure.hasHeader ?? null,
          hasMain: pageStructure.hasMain ?? null,
          hasFooter: pageStructure.hasFooter ?? null,
          navCount: navigation.navCount ?? null,
          navLinkCount: navigation.navLinkCount ?? null,
          wordCount: visibleContent.wordCount ?? null,
        },
        mobileResponsiveness: {
          mobileFriendly: audit.mobileFriendly,
          hasViewportMeta: mobileResp.hasViewportMeta ?? null,
          mobileHorizontalOverflow: mobileResp.mobileHorizontalOverflow ?? null,
        },
        performanceObservations: {
          loadTimeMs: audit.loadTimeMs,
          domContentLoadedMs: loadingBehavior.domContentLoadedMs ?? null,
          redirectCount: loadingBehavior.redirectCount ?? null,
          resourceErrorCount: loadingBehavior.resourceErrorCount ?? null,
          lighthouseMeasured,
          lighthouseScores,
          note: performanceDisclaimer,
        },
        seoObservations: {
          seoScore: audit.seoScore,
          title: seoBasics.title ?? visibleContent.title ?? null,
          hasMetaDescription: seoBasics.hasMetaDescription ?? null,
          hasCanonical: seoBasics.hasCanonical ?? null,
          hasOpenGraph: seoBasics.hasOpenGraph ?? null,
          h1Count: seoBasics.h1Count ?? pageStructure.h1Count ?? null,
        },
        accessibilityObservations: {
          accessibilityScore: a11yBasics.accessibilityScore ?? null,
          hasLangAttr: a11yBasics.hasLangAttr ?? null,
          imagesTotal: a11yBasics.imagesTotal ?? null,
          imagesMissingAlt: a11yBasics.imagesMissingAlt ?? null,
          inputsWithoutLabel: a11yBasics.inputsWithoutLabel ?? null,
          buttonsWithoutLabel: a11yBasics.buttonsWithoutLabel ?? null,
        },
        technologyDetection: techList,
        missingFunctionality,
        potentialDevelopmentOpportunities: opportunities,
        suggestedImprovements,
      },
    };
  },

  async compareAudits(baseId: string, targetId: string): Promise<AuditComparisonDTO> {
    const [base, target] = await Promise.all([
      prisma.websiteAudit.findUnique({ where: { id: baseId } }),
      prisma.websiteAudit.findUnique({ where: { id: targetId } }),
    ]);

    if (!base || !target) {
      throw AppError.notFound('One or both website audits were not found.');
    }

    const baseIssues = (Array.isArray(base.issues) ? base.issues : []) as unknown as WebsiteAuditIssue[];
    const targetIssues = (Array.isArray(target.issues) ? target.issues : []) as unknown as WebsiteAuditIssue[];
    const baseIssueTitles = new Set(baseIssues.map((i) => i.title));
    const targetIssueTitles = new Set(targetIssues.map((i) => i.title));

    const baseTech = new Set((Array.isArray(base.techStack) ? base.techStack : []) as string[]);
    const targetTech = new Set((Array.isArray(target.techStack) ? target.techStack : []) as string[]);

    return {
      baseAudit: {
        id: base.id,
        url: base.url,
        auditedAt: base.auditedAt.toISOString(),
        status: base.status,
        seoScore: base.seoScore,
        loadTimeMs: base.loadTimeMs,
        mobileFriendly: base.mobileFriendly,
        sslValid: base.sslValid,
      },
      targetAudit: {
        id: target.id,
        url: target.url,
        auditedAt: target.auditedAt.toISOString(),
        status: target.status,
        seoScore: target.seoScore,
        loadTimeMs: target.loadTimeMs,
        mobileFriendly: target.mobileFriendly,
        sslValid: target.sslValid,
      },
      deltas: {
        seoScoreDelta:
          base.seoScore !== null && target.seoScore !== null
            ? target.seoScore - base.seoScore
            : null,
        loadTimeMsDelta:
          base.loadTimeMs !== null && target.loadTimeMs !== null
            ? target.loadTimeMs - base.loadTimeMs
            : null,
        mobileFriendlyChanged: base.mobileFriendly !== target.mobileFriendly,
        sslValidChanged: base.sslValid !== target.sslValid,
      },
      resolvedIssues: baseIssues.filter((i) => !targetIssueTitles.has(i.title)),
      newIssues: targetIssues.filter((i) => !baseIssueTitles.has(i.title)),
      addedTechnologies: Array.from(targetTech).filter((t) => !baseTech.has(t)),
      removedTechnologies: Array.from(baseTech).filter((t) => !targetTech.has(t)),
    };
  },

  async exportAuditPdf(auditId: string): Promise<{ filename: string; buffer: Buffer }> {
    const report = await this.buildStructuredReport(auditId);
    const buffer = buildWebsiteAuditPdf(report);
    return {
      filename: `website-audit-${auditId}.pdf`,
      buffer,
    };
  },
};
