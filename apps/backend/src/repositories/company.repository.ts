import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const companyRepository = {
  async findMany(params: {
    where: Prisma.CompanyWhereInput;
    skip: number;
    take: number;
    orderBy: Prisma.CompanyOrderByWithRelationInput[];
  }) {
    const [total, items] = await Promise.all([
      prisma.company.count({ where: params.where }),
      prisma.company.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: params.orderBy,
        include: {
          _count: { select: { leads: true, contacts: true, websiteAudits: true } },
        },
      }),
    ]);
    return { total, items };
  },

  findById(id: string) {
    return prisma.company.findFirst({
      where: { id, deletedAt: null },
      include: {
        leads: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            clientLabel: true,
            evidenceSummary: true,
            notes: true,
            source: { select: { name: true, code: true } },
            createdAt: true,
          },
        },
        contacts: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            displayName: true,
            jobTitle: true,
            businessEmail: true,
            workPhone: true,
            phoneCountryCode: true,
            phoneFormatted: true,
            emailType: true,
            sourceUrl: true,
            providerCode: true,
            verificationStatus: true,
            discoveredAt: true,
          },
        },
        websiteAudits: {
          orderBy: { auditedAt: 'desc' },
          take: 5,
          select: {
            id: true,
            url: true,
            httpStatus: true,
            sslValid: true,
            mobileFriendly: true,
            seoScore: true,
            techStack: true,
            auditedAt: true,
          },
        },
        leadScores: {
          orderBy: { scoredAt: 'desc' },
          take: 5,
          select: {
            id: true,
            overallScore: true,
            icpFitScore: true,
            intentScore: true,
            contactabilityScore: true,
            rationale: true,
            scoredByModel: true,
            scoredAt: true,
          },
        },
        technologies: {
          orderBy: [{ confidenceScore: 'desc' }, { detectedAt: 'desc' }],
          select: {
            id: true,
            name: true,
            category: true,
            source: true,
            confidence: true,
            confidenceScore: true,
            indicatorOnly: true,
            note: true,
            detectedAt: true,
          },
        },
        detectedRequirements: {
          orderBy: [{ confidenceScore: 'desc' }, { detectedAt: 'desc' }],
          select: {
            id: true,
            companyId: true,
            category: true,
            title: true,
            observedFacts: true,
            evidenceSummary: true,
            sourceUrl: true,
            potentialService: true,
            confidenceScore: true,
            hypothesisReason: true,
            detectedByModel: true,
            detectedAt: true,
          },
        },
        researchReports: {
          orderBy: { researchedAt: 'desc' },
          take: 5,
        },
        _count: { select: { leads: true, contacts: true, websiteAudits: true } },
      },
    });
  },

  create(data: Prisma.CompanyCreateInput) {
    return prisma.company.create({ data });
  },

  update(id: string, data: Prisma.CompanyUpdateInput) {
    return prisma.company.update({ where: { id }, data });
  },

  softDelete(id: string) {
    return prisma.company.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  },
};
