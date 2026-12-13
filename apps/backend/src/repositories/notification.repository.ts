import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export const notificationRepository = {
  async findMany(params: {
    where: Prisma.NotificationWhereInput;
    skip: number;
    take: number;
  }) {
    const [total, items] = await Promise.all([
      prisma.notification.count({ where: params.where }),
      prisma.notification.findMany({
        where: params.where,
        skip: params.skip,
        take: params.take,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);
    return { total, items };
  },

  markRead(id: string, userId: string) {
    return prisma.notification.updateMany({
      where: { id, userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  },

  markAllRead(userId: string) {
    return prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  },
};
