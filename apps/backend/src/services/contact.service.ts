import type { EmailType, Prisma, VerificationStatus } from '@prisma/client';
import type { ContactDashboardMetrics } from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { contactRepository } from '../repositories/contact.repository.js';
import { AppError } from '../utils/app-error.js';
import { toCsv } from '../utils/csv.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

const ALLOWED_SORT = ['createdAt', 'displayName', 'verificationStatus'] as const;

export interface ContactListFilters {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  verificationStatus?: VerificationStatus;
  companyId?: string;
  hasEmail?: boolean;
  emailType?: EmailType;
  hasPhone?: boolean;
  country?: string;
}

export function buildContactWhere(query: ContactListFilters, search?: string): Prisma.ContactWhereInput {
  const andConditions: Prisma.ContactWhereInput[] = [{ deletedAt: null }];

  if (query.verificationStatus) {
    andConditions.push({ verificationStatus: query.verificationStatus });
  }
  if (query.companyId) {
    andConditions.push({ companyId: query.companyId });
  }
  if (query.hasEmail === true) {
    andConditions.push({ businessEmail: { not: null } });
  } else if (query.hasEmail === false) {
    andConditions.push({ businessEmail: null });
  }
  if (query.emailType) {
    andConditions.push({ emailType: query.emailType });
  }
  if (query.hasPhone === true) {
    andConditions.push({ workPhone: { not: null } });
  } else if (query.hasPhone === false) {
    andConditions.push({ workPhone: null });
  }
  if (query.country) {
    const country = query.country.trim();
    andConditions.push({
      OR: [
        { company: { country: { equals: country, mode: 'insensitive' } } },
        { company: { countryCode: { equals: country, mode: 'insensitive' } } },
        { phoneCountryCode: { equals: country, mode: 'insensitive' } },
      ],
    });
  }
  if (search) {
    andConditions.push({
      OR: [
        { displayName: { contains: search, mode: 'insensitive' } },
        { businessEmail: { contains: search, mode: 'insensitive' } },
        { workPhone: { contains: search, mode: 'insensitive' } },
        { phoneFormatted: { contains: search, mode: 'insensitive' } },
        { jobTitle: { contains: search, mode: 'insensitive' } },
        { company: { name: { contains: search, mode: 'insensitive' } } },
        { company: { domain: { contains: search, mode: 'insensitive' } } },
      ],
    });
  }

  return andConditions.length === 1 ? andConditions[0]! : { AND: andConditions };
}

export const contactService = {
  async list(query: ContactListFilters) {
    const { page, limit, skip, sortBy, sortOrder, search } = normalizePagination(
      query,
      ALLOWED_SORT
    );

    const where = buildContactWhere(query, search);

    const { total, items } = await contactRepository.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
    });

    return {
      items: items.map((c) => ({
        id: c.id,
        displayName: c.displayName,
        jobTitle: c.jobTitle,
        businessEmail: c.businessEmail,
        workPhone: c.workPhone,
        phoneCountryCode: c.phoneCountryCode,
        phoneFormatted: c.phoneFormatted,
        emailType: c.emailType,
        sourceUrl: c.sourceUrl,
        providerCode: c.providerCode,
        verificationStatus: c.verificationStatus,
        verificationSource: c.verificationSource,
        verifiedAt: c.verifiedAt?.toISOString() ?? null,
        discoveredAt: c.discoveredAt.toISOString(),
        createdAt: c.createdAt.toISOString(),
        company: c.company,
      })),
      meta: buildPaginationMeta(total, page, limit),
    };
  },

  async getDashboardMetrics(): Promise<ContactDashboardMetrics> {
    const [
      totalDiscoveredEmails,
      verifiedBusinessEmails,
      unverifiedEmails,
      invalidEmails,
      totalDiscoveredPhones,
      verifiedPhoneRecords,
      companiesWithContacts,
      companiesWithoutContacts,
    ] = await Promise.all([
      prisma.contact.count({
        where: { deletedAt: null, businessEmail: { not: null } },
      }),
      prisma.contact.count({
        where: { deletedAt: null, businessEmail: { not: null }, verificationStatus: 'VERIFIED' },
      }),
      prisma.contact.count({
        where: {
          deletedAt: null,
          businessEmail: { not: null },
          verificationStatus: { in: ['PENDING', 'UNVERIFIED', 'PROVIDER_SUPPLIED'] },
        },
      }),
      prisma.contact.count({
        where: { deletedAt: null, businessEmail: { not: null }, verificationStatus: 'INVALID' },
      }),
      prisma.contact.count({
        where: { deletedAt: null, workPhone: { not: null } },
      }),
      prisma.contact.count({
        where: { deletedAt: null, workPhone: { not: null }, verificationStatus: 'VERIFIED' },
      }),
      prisma.company.count({
        where: { deletedAt: null, contacts: { some: { deletedAt: null } } },
      }),
      prisma.company.count({
        where: { deletedAt: null, contacts: { none: { deletedAt: null } } },
      }),
    ]);

    return {
      totalDiscoveredEmails,
      verifiedBusinessEmails,
      unverifiedEmails,
      invalidEmails,
      totalDiscoveredPhones,
      verifiedPhoneRecords,
      companiesWithContacts,
      companiesWithoutContacts,
    };
  },

  async exportCsv(query: ContactListFilters) {
    const { sortBy, sortOrder, search } = normalizePagination(query, ALLOWED_SORT);
    const where = buildContactWhere(query, search);

    const items = await contactRepository.findAllForExport({
      where,
      orderBy: [{ [sortBy]: sortOrder }, { id: sortOrder }],
    });

    const headers = [
      'Name',
      'Job Title',
      'Company',
      'Domain',
      'Country',
      'Business Email',
      'Email Type',
      'Phone',
      'Verification Status',
      'Verification Source',
      'Verified At',
      'Source URL',
      'Provider',
      'Discovered At',
    ];

    const rows = items.map((c) => [
      c.displayName,
      c.jobTitle ?? '',
      c.company.name,
      c.company.domain,
      c.company.country ?? c.phoneCountryCode ?? '',
      c.businessEmail ?? '',
      c.emailType,
      c.phoneFormatted ?? c.workPhone ?? '',
      c.verificationStatus,
      c.verificationSource ?? '',
      c.verifiedAt ? c.verifiedAt.toISOString() : '',
      c.sourceUrl ?? '',
      c.providerCode ?? '',
      c.discoveredAt.toISOString(),
    ]);

    return toCsv(headers, rows);
  },

  async getById(id: string) {
    const contact = await contactRepository.findById(id);
    if (!contact) throw AppError.notFound('Contact not found.');
    return {
      ...contact,
      verifiedAt: contact.verifiedAt?.toISOString() ?? null,
      discoveredAt: contact.discoveredAt.toISOString(),
      createdAt: contact.createdAt.toISOString(),
      updatedAt: contact.updatedAt.toISOString(),
      verifications: contact.verifications.map((v) => ({
        ...v,
        checkedAt: v.checkedAt.toISOString(),
        createdAt: v.createdAt.toISOString(),
        updatedAt: v.updatedAt.toISOString(),
      })),
    };
  },

  async create(
    data: {
      companyId: string;
      leadId?: string;
      displayName: string;
      jobTitle?: string;
      department?: string;
      businessEmail?: string;
      workPhone?: string;
      linkedinUrl?: string;
      isPrimary?: boolean;
    },
    userId?: string
  ) {
    const contact = await contactRepository.create({
      company: { connect: { id: data.companyId } },
      ...(data.leadId ? { lead: { connect: { id: data.leadId } } } : {}),
      displayName: data.displayName,
      jobTitle: data.jobTitle,
      department: data.department,
      businessEmail: data.businessEmail?.toLowerCase().trim(),
      workPhone: data.workPhone,
      linkedinUrl: data.linkedinUrl,
      isPrimary: data.isPrimary ?? false,
    });

    await activityRepository.create({
      entityType: 'Contact',
      entityId: contact.id,
      action: 'CREATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return contact;
  },

  async update(id: string, data: Prisma.ContactUpdateInput, userId?: string) {
    await this.getById(id);
    const updated = await contactRepository.update(id, data);
    await activityRepository.create({
      entityType: 'Contact',
      entityId: id,
      action: 'UPDATED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });
    return updated;
  },

  async remove(id: string, userId?: string) {
    await this.getById(id);
    await contactRepository.softDelete(id);
    await activityRepository.create({
      entityType: 'Contact',
      entityId: id,
      action: 'DELETED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });
  },
};
