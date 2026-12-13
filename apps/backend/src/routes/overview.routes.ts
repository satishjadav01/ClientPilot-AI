import { Router, type Request, type Response } from 'express';
import { JobStatus, LeadStatus, VerificationStatus } from '@prisma/client';
import type {
  ChartPoint,
  DistributionEntry,
  OverviewMetricsResponse,
  RecentLeadSummary,
} from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';

export const overviewRouter = Router();

function toDistribution(
  rows: Array<{ label: string; count: number }>,
  total: number
): DistributionEntry[] {
  if (total === 0) return [];
  return rows.map((row) => ({
    label: row.label,
    count: row.count,
    percentage: Math.round((row.count / total) * 100),
  }));
}

overviewRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalDiscoveredLeads,
      newLeadsToday,
      qualifiedLeads,
      availableBusinessEmails,
      verifiedEmails,
      availablePhoneNumbers,
      companiesAnalyzed,
      activeDiscoveryJobs,
      countryGroups,
      industryGroups,
      recentLeadRows,
      recentCreatedDates,
    ] = await Promise.all([
      prisma.clientLead.count({ where: { deletedAt: null } }),
      prisma.clientLead.count({
        where: { deletedAt: null, createdAt: { gte: startOfToday } },
      }),
      prisma.clientLead.count({
        where: { deletedAt: null, status: LeadStatus.QUALIFIED },
      }),
      prisma.contact.count({
        where: { deletedAt: null, businessEmail: { not: null } },
      }),
      prisma.contact.count({
        where: { deletedAt: null, verificationStatus: VerificationStatus.VERIFIED },
      }),
      prisma.contact.count({
        where: { deletedAt: null, workPhone: { not: null } },
      }),
      prisma.websiteAudit.groupBy({ by: ['companyId'] }).then((r) => r.length),
      prisma.discoveryJob.count({
        where: { status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] } },
      }),
      prisma.clientLead.groupBy({
        by: ['country'],
        where: { deletedAt: null },
        _count: { _all: true },
        orderBy: { _count: { country: 'desc' } },
        take: 6,
      }),
      prisma.clientLead.groupBy({
        by: ['industry'],
        where: { deletedAt: null },
        _count: { _all: true },
        orderBy: { _count: { industry: 'desc' } },
        take: 6,
      }),
      prisma.clientLead.findMany({
        where: { deletedAt: null },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 8,
        include: {
          company: { select: { name: true, domain: true } },
          contacts: {
            where: { deletedAt: null },
            take: 1,
            select: { businessEmail: true },
          },
          leadScores: {
            orderBy: { scoredAt: 'desc' },
            take: 1,
            select: { overallScore: true },
          },
        },
      }),
      prisma.clientLead.findMany({
        where: { deletedAt: null, createdAt: { gte: fourteenDaysAgo } },
        select: { createdAt: true },
      }),
    ]);

    const discoveryChart: ChartPoint[] = [];
    if (recentCreatedDates.length > 0) {
      const countsByDay = new Map<string, number>();
      for (let i = 0; i < 14; i += 1) {
        const d = new Date(fourteenDaysAgo);
        d.setDate(fourteenDaysAgo.getDate() + i);
        const key = d.toISOString().slice(5, 10);
        countsByDay.set(key, 0);
      }
      for (const row of recentCreatedDates) {
        const key = row.createdAt.toISOString().slice(5, 10);
        countsByDay.set(key, (countsByDay.get(key) ?? 0) + 1);
      }
      for (const [label, count] of countsByDay.entries()) {
        discoveryChart.push({ label, count });
      }
    }

    const recentLeads: RecentLeadSummary[] = recentLeadRows.map((lead) => ({
      id: lead.id,
      companyName: lead.company.name,
      domain: lead.company.domain,
      industry: lead.industry,
      country: lead.country,
      city: lead.city,
      email: lead.contacts[0]?.businessEmail ?? null,
      score: lead.leadScores[0]?.overallScore ?? null,
      status: lead.status,
      createdAt: lead.createdAt.toISOString(),
    }));

    const payload: OverviewMetricsResponse = {
      kpis: {
        totalDiscoveredLeads,
        newLeadsToday,
        qualifiedLeads,
        availableBusinessEmails,
        verifiedEmails,
        availablePhoneNumbers,
        companiesAnalyzed,
        activeDiscoveryJobs,
      },
      discoveryChart,
      countryDistribution: toDistribution(
        countryGroups.map((g) => ({ label: g.country, count: g._count._all })),
        totalDiscoveredLeads
      ),
      industryDistribution: toDistribution(
        industryGroups.map((g) => ({ label: g.industry, count: g._count._all })),
        totalDiscoveredLeads
      ),
      recentLeads,
    };

    res.json({ success: true, data: payload });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});
