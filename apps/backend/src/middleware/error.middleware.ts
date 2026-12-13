import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { sendError } from '../utils/api-response.js';
import { AppError } from '../utils/app-error.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  void _next;

  if (err instanceof AppError) {
    sendError(res, err.message, err.statusCode, err.code, err.details);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      sendError(res, 'A record with this unique value already exists.', 409, 'UNIQUE_CONFLICT');
      return;
    }
    if (err.code === 'P2025') {
      sendError(res, 'Requested record was not found.', 404, 'NOT_FOUND');
      return;
    }
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    sendError(res, 'Database connection unavailable.', 503, 'DATABASE_UNAVAILABLE');
    return;
  }

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred.'
      : err instanceof Error
        ? err.message
        : 'Internal server error';

  if (env.NODE_ENV !== 'test') {
    console.error('[Error]', err);
  }

  sendError(res, message, 500, 'INTERNAL_ERROR');
}
