import type { Prisma } from '@prisma/client';
import { notificationRepository } from '../repositories/notification.repository.js';
import { AppError } from '../utils/app-error.js';
import { buildPaginationMeta, normalizePagination } from '../utils/pagination.js';

export const notificationService = {
  async list(userId: string, query: { page?: number; limit?: number; isRead?: string }) {
    const { page, limit, skip } = normalizePagination(query, ['createdAt']);
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(query.isRead === 'true' ? { isRead: true } : query.isRead === 'false' ? { isRead: false } : {}),
    };

    const { total, items } = await notificationRepository.findMany({
      where,
      skip,
      take: limit,
    });

    return { items, meta: buildPaginationMeta(total, page, limit) };
  },

  async markRead(id: string, userId: string) {
    const res = await notificationRepository.markRead(id, userId);
    if (res.count === 0) throw AppError.notFound('Unread notification not found.');
    return { message: 'Notification marked as read.' };
  },

  async markAllRead(userId: string) {
    const res = await notificationRepository.markAllRead(userId);
    return { updatedCount: res.count };
  },
};
