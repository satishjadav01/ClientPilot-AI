import type { LeadStatus, Prisma } from '@prisma/client';
import { activityRepository } from '../repositories/activity.repository.js';
import { companyRepository } from '../repositories/company.repository.js';
import { AppError } from '../utils/app-error.js';
import { toCsv } from '../utils/csv.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

const ALLOWED_SORT = ['createdAt', 'name', 'country', 'industry'] as const;

export interface CompanyListQuery {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  country?: string;
  state?: string;
  city?: string;
  industry?: string;
  businessCategory?: string;
  status?: LeadStatus;
}

function buildWhere(query: CompanyListQuery): Prisma.CompanyWhereInput {
  const search = (query.search ?? '').trim();
  return {
    deletedAt: null,
    ...(query.country ? { country: { equals: query.country, mode: 'insensitive' } } : {}),
    ...(query.state ? { state: { equals: query.state, mode: 'insensitive' } } : {}),
    ...(query.city ? { city: { equals: query.city, mode: 'insensitive' } } : {}),
    ...(query.industry ? { industry: { contains: query.industry, mode: 'insensitive' } } : {}),
    ...(query.businessCategory
      ? { businessCategory: query.businessCategory as Prisma.EnumBusinessCategoryFilter }
      : {}),
    ...(query.status
      ? { leads: { some: { status: query.status, deletedAt: null } } }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { domain: { contains: search, mode: 'insensitive' } },
            { industry: { contains: search, mode: 'insensitive' } },
            { country: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

export const companyService = {
  async list(query: CompanyListQuery) {
    const { page, limit, skip, sortBy, sortOrder } = normalizePagination(query, ALLOWED_SORT);
    const where = buildWhere(query);

    const { total, items } = await companyRepository.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
    });

    return {
      items: items.map((c) => ({
        id: c.id,
        name: c.name,
        domain: c.domain,
        websiteUrl: c.websiteUrl,
        industry: c.industry,
        businessCategory: c.businessCategory,
        country: c.country,
        countryCode: c.countryCode,
        state: c.state,
        city: c.city,
        employeeRange: c.employeeRange,
        description: c.description,
        publicEmail: c.publicEmail,
        publicPhone: c.publicPhone,
        linkedinUrl: c.linkedinUrl,
        socialLinks: c.socialLinks as Record<string, string> | null,
        developmentOpportunities: c.developmentOpportunities,
        sourceUrl: c.sourceUrl,
        providerCode: c.providerCode,
        discoveredAt: c.discoveredAt.toISOString(),
        createdAt: c.createdAt.toISOString(),
        _count: c._count,
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  },

  async exportCsv(query: CompanyListQuery): Promise<string> {
    const where = buildWhere(query);
    const { items } = await companyRepository.findMany({
      where,
      skip: 0,
      take: 1000,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });

    return toCsv(
      [
        'Name',
        'Domain',
        'Website',
        'Industry',
        'Category',
        'Country',
        'State',
        'City',
        'Company Size',
        'Public Email',
        'Public Phone',
        'LinkedIn',
        'Source Provider',
        'Discovered At',
      ],
      items.map((c) => [
        c.name,
        c.domain,
        c.websiteUrl,
        c.industry,
        c.businessCategory,
        c.country,
        c.state ?? '',
        c.city ?? '',
        c.employeeRange ?? '',
        c.publicEmail ?? '',
        c.publicPhone ?? '',
        c.linkedinUrl ?? '',
        c.providerCode ?? '',
        c.discoveredAt.toISOString(),
      ])
    );
  },

  async getById(id: string) {
    const company = await companyRepository.findById(id);
    if (!company) throw AppError.notFound('Company not found.');
    return company;
  },

  async create(
    data: {
      name: string;
      domain: string;
      websiteUrl: string;
      industry: string;
      subIndustry?: string;
      country: string;
      state?: string;
      city?: string;
      employeeRange?: string;
      description?: string;
      publicEmail?: string;
      publicPhone?: string;
      linkedinUrl?: string;
      socialLinks?: Record<string, string>;
      developmentOpportunities?: string[];
    },
    userId?: string
  ) {
    const company = await companyRepository.create({
      ...data,
      domain: data.domain.toLowerCase().trim(),
      publicEmail: data.publicEmail || null,
      linkedinUrl: data.linkedinUrl || null,
      socialLinks: data.socialLinks as Prisma.InputJsonValue | undefined,
    });

    await activityRepository.create({
      entityType: 'Company',
      entityId: company.id,
      action: 'CREATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return company;
  },

  async update(id: string, data: Prisma.CompanyUpdateInput, userId?: string) {
    await this.getById(id);
    const updated = await companyRepository.update(id, data);
    await activityRepository.create({
      entityType: 'Company',
      entityId: id,
      action: 'UPDATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });
    return updated;
  },

  async remove(id: string, userId?: string) {
    await this.getById(id);
    await companyRepository.softDelete(id);
    await activityRepository.create({
      entityType: 'Company',
      entityId: id,
      action: 'DELETED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });
  },
};
