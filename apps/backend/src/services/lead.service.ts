import { findCountryByNameOrCode } from '@clientpilot/shared';
import { ClientLabel, LeadSourceType, LeadStatus, type Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { leadRepository } from '../repositories/lead.repository.js';
import { extractDomain } from '../search/types.js';
import { AppError } from '../utils/app-error.js';
import { toCsv } from '../utils/csv.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

const ALLOWED_SORT = ['createdAt', 'status', 'country', 'industry'] as const;

export interface LeadListQuery {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  status?: LeadStatus;
  sourceType?: LeadSourceType;
  country?: string;
  industry?: string;
  minScore?: number;
  maxScore?: number;
  priorityCategory?: string;
}

function buildWhere(query: LeadListQuery): Prisma.ClientLeadWhereInput {
  const search = (query.search ?? '').trim();
  const hasScoreFilter =
    query.minScore !== undefined ||
    query.maxScore !== undefined ||
    Boolean(query.priorityCategory);

  return {
    deletedAt: null,
    ...(query.status ? { status: query.status } : {}),
    ...(query.sourceType ? { sourceType: query.sourceType } : {}),
    ...(query.country ? { country: { equals: query.country, mode: 'insensitive' } } : {}),
    ...(query.industry ? { industry: { contains: query.industry, mode: 'insensitive' } } : {}),
    ...(hasScoreFilter
      ? {
          leadScores: {
            some: {
              ...(query.priorityCategory ? { priorityCategory: query.priorityCategory } : {}),
              ...(query.minScore !== undefined || query.maxScore !== undefined
                ? {
                    overallScore: {
                      ...(query.minScore !== undefined ? { gte: query.minScore } : {}),
                      ...(query.maxScore !== undefined ? { lte: query.maxScore } : {}),
                    },
                  }
                : {}),
            },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { company: { name: { contains: search, mode: 'insensitive' } } },
            { company: { domain: { contains: search, mode: 'insensitive' } } },
            { industry: { contains: search, mode: 'insensitive' } },
            { country: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

export const leadService = {
  async list(query: LeadListQuery) {
    const { page, limit, skip, sortBy, sortOrder } = normalizePagination(query, ALLOWED_SORT);
    const where = buildWhere(query);

    const { total, items } = await leadRepository.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
    });

    return {
      items: items.map((lead) => ({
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
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  },

  async exportCsv(query: LeadListQuery): Promise<string> {
    const where = buildWhere(query);
    const { items } = await leadRepository.findMany({
      where,
      skip: 0,
      take: 1000,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return toCsv(
      ['Company', 'Domain', 'Industry', 'Country', 'City', 'Email', 'Score', 'Status', 'Created At'],
      items.map((l) => [
        l.company.name,
        l.company.domain,
        l.industry,
        l.country,
        l.city ?? '',
        l.contacts[0]?.businessEmail ?? '',
        l.leadScores[0]?.overallScore ?? '',
        l.status,
        l.createdAt.toISOString(),
      ])
    );
  },

  async getById(id: string) {
    const lead = await leadRepository.findById(id);
    if (!lead) throw AppError.notFound('Lead not found.');
    return lead;
  },

  async create(
    data: {
      companyId: string;
      sourceId: string;
      sourceType: LeadSourceType;
      country: string;
      city?: string;
      industry: string;
      notes?: string;
    },
    ownerId?: string
  ) {
    const dedupeKey = `${data.companyId}:${data.sourceId}`;
    const lead = await leadRepository.create({
      company: { connect: { id: data.companyId } },
      source: { connect: { id: data.sourceId } },
      ...(ownerId ? { owner: { connect: { id: ownerId } } } : {}),
      sourceType: data.sourceType,
      country: data.country,
      city: data.city,
      industry: data.industry,
      notes: data.notes,
      dedupeKey,
    });

    await activityRepository.create({
      entityType: 'ClientLead',
      entityId: lead.id,
      action: 'CREATED',
      ...(ownerId ? { user: { connect: { id: ownerId } } } : {}),
    });

    return lead;
  },

  async createManualLead(
    data: {
      companyName: string;
      websiteUrl: string;
      industry: string;
      country: string;
      state?: string;
      city?: string;
      employeeRange?: string;
      description?: string;
      publicEmail?: string;
      publicPhone?: string;
      linkedinUrl?: string;
      contactName?: string;
      contactEmail?: string;
      notes?: string;
    },
    userId: string
  ) {
    const domain = extractDomain(data.websiteUrl);
    if (!domain) throw AppError.badRequest('Invalid website URL.');

    const market = findCountryByNameOrCode(data.country);
    const canonicalCountry = market?.name ?? data.country.trim();
    const countryCode = market?.code ?? null;

    const source = await prisma.leadSource.upsert({
      where: { code: 'manual_import' },
      update: {},
      create: {
        code: 'manual_import',
        name: 'Manual Entry',
        sourceType: LeadSourceType.MANUAL_IMPORT,
        isActive: true,
      },
    });

    const company = await prisma.company.upsert({
      where: { domain },
      update: {
        name: data.companyName.trim(),
        industry: data.industry.trim(),
        country: canonicalCountry,
        countryCode,
        state: data.state?.trim() || null,
        city: data.city?.trim() || null,
        employeeRange: data.employeeRange?.trim() || null,
        description: data.description?.trim() || null,
        publicEmail: data.publicEmail?.trim() || null,
        publicPhone: data.publicPhone?.trim() || null,
        linkedinUrl: data.linkedinUrl?.trim() || null,
      },
      create: {
        name: data.companyName.trim(),
        domain,
        websiteUrl: data.websiteUrl.trim(),
        industry: data.industry.trim(),
        country: canonicalCountry,
        countryCode,
        state: data.state?.trim() || null,
        city: data.city?.trim() || null,
        employeeRange: data.employeeRange?.trim() || null,
        description: data.description?.trim() || null,
        publicEmail: data.publicEmail?.trim() || null,
        publicPhone: data.publicPhone?.trim() || null,
        linkedinUrl: data.linkedinUrl?.trim() || null,
        providerCode: 'manual_import',
        sourceUrl: data.websiteUrl.trim(),
      },
    });

    const dedupeKey = `${company.id}:${source.id}`;
    const lead = await prisma.clientLead.upsert({
      where: { dedupeKey },
      update: {
        notes: data.notes?.trim() || null,
        deletedAt: null,
      },
      create: {
        companyId: company.id,
        sourceId: source.id,
        ownerId: userId,
        status: LeadStatus.NEW,
        clientLabel: ClientLabel.POTENTIAL_CLIENT,
        sourceType: LeadSourceType.MANUAL_IMPORT,
        country: canonicalCountry,
        countryCode,
        state: data.state?.trim() || null,
        city: data.city?.trim() || null,
        industry: data.industry.trim(),
        notes: data.notes?.trim() || null,
        dedupeKey,
      },
    });

    if (data.contactName?.trim()) {
      await prisma.contact.create({
        data: {
          companyId: company.id,
          leadId: lead.id,
          displayName: data.contactName.trim(),
          businessEmail: data.contactEmail?.trim().toLowerCase() || null,
        },
      });
    }

    await activityRepository.create({
      entityType: 'ClientLead',
      entityId: lead.id,
      action: 'MANUAL_CREATED',
      user: { connect: { id: userId } },
    });

    return { company, lead };
  },

  async update(id: string, data: Prisma.ClientLeadUpdateInput, userId?: string) {
    await this.getById(id);
    const updated = await leadRepository.update(id, data);
    await activityRepository.create({
      entityType: 'ClientLead',
      entityId: id,
      action: 'UPDATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });
    return updated;
  },

  async remove(id: string, userId?: string) {
    await this.getById(id);
    await leadRepository.softDelete(id);
    await activityRepository.create({
      entityType: 'ClientLead',
      entityId: id,
      action: 'DELETED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });
  },
};
