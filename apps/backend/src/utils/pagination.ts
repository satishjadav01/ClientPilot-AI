import type { PaginationMeta } from './api-response.js';

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  search: string;
}

export function normalizePagination(
  query: {
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    search?: string;
  },
  allowedSortFields: readonly string[],
  defaultSortField = 'createdAt'
): PaginationParams {
  const page = Math.max(1, Number(query.page ?? 1));
  const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
  const skip = (page - 1) * limit;
  const sortBy =
    query.sortBy && allowedSortFields.includes(query.sortBy)
      ? query.sortBy
      : defaultSortField;
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
  const search = (query.search ?? '').trim();

  return { page, limit, skip, sortBy, sortOrder, search };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  limit: number
): PaginationMeta {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
