import { Router, type Request, type Response } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import type { AuthRole, AuthUserDTO } from '@clientpilot/shared';
import { env } from '../config/env.js';
import {
  clearRefreshCookie,
  generateRandomToken,
  hashPassword,
  hashToken,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../lib/auth.js';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/rate-limit.middleware.js';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email('Valid email is required').max(160),
  displayName: z.string().min(2, 'Display name must be at least 2 characters').max(80),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Valid email is required'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Valid reset token is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
});

const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(80).optional(),
  currentPassword: z.string().min(1).optional(),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[0-9]/)
    .optional(),
});

function toUserDTO(user: {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}): AuthUserDTO {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role as AuthRole,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

function getClientMeta(req: Request) {
  return {
    userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
    ipAddress: req.ip ?? null,
  };
}

authRouter.post('/register', authRateLimiter, async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  try {
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      res.status(409).json({
        success: false,
        error: 'An account with this email already exists.',
      });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        displayName: parsed.data.displayName.trim(),
        passwordHash,
        role: UserRole.USER,
        isActive: true,
        lastLoginAt: new Date(),
      },
    });

    const accessToken = signAccessToken({
      id: user.id,
      email: user.email,
      role: user.role as AuthRole,
    });
    const refresh = signRefreshToken(user.id);
    const meta = getClientMeta(req);

    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refresh.token),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: refresh.expiresAt,
      },
    });

    setRefreshCookie(res, refresh.token, refresh.expiresAt);
    res.status(201).json({
      success: true,
      data: {
        user: toUserDTO(user),
        accessToken,
        refreshToken: refresh.token,
      },
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Registration failed',
    });
  }
});

authRouter.post('/login', authRateLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  try {
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || user.deletedAt !== null || !user.isActive) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password.',
      });
      return;
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({
        success: false,
        error: 'Invalid email or password.',
      });
      return;
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = signAccessToken({
      id: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role as AuthRole,
    });
    const refresh = signRefreshToken(updatedUser.id);
    const meta = getClientMeta(req);

    await prisma.session.create({
      data: {
        userId: updatedUser.id,
        tokenHash: hashToken(refresh.token),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: refresh.expiresAt,
      },
    });

    setRefreshCookie(res, refresh.token, refresh.expiresAt);
    res.json({
      success: true,
      data: {
        user: toUserDTO(updatedUser),
        accessToken,
        refreshToken: refresh.token,
      },
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Login failed',
    });
  }
});

authRouter.post('/refresh', async (req: Request, res: Response) => {
  const rawToken =
    (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ??
    (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);

  if (!rawToken) {
    res.status(401).json({
      success: false,
      error: 'Refresh token is missing.',
    });
    return;
  }

  let decoded: { sub: string };
  try {
    decoded = verifyRefreshToken(rawToken);
  } catch (err) {
    clearRefreshCookie(res);
    const isExpired = err instanceof Error && err.name === 'TokenExpiredError';
    res.status(401).json({
      success: false,
      error: isExpired ? 'Refresh token has expired.' : 'Invalid refresh token.',
      code: isExpired ? 'REFRESH_EXPIRED' : 'INVALID_REFRESH',
    });
    return;
  }

  try {
    const tokenHash = hashToken(rawToken);
    const existingSession = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existingSession) {
      clearRefreshCookie(res);
      res.status(401).json({
        success: false,
        error: 'Session not found.',
      });
      return;
    }

    // Reuse detection: if a rotated/revoked refresh token is presented again, revoke all user sessions
    if (existingSession.revokedAt !== null) {
      await prisma.session.updateMany({
        where: { userId: existingSession.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      clearRefreshCookie(res);
      res.status(401).json({
        success: false,
        error: 'Refresh token reuse detected. All sessions have been revoked.',
        code: 'TOKEN_REUSE_DETECTED',
      });
      return;
    }

    if (existingSession.expiresAt <= new Date()) {
      clearRefreshCookie(res);
      res.status(401).json({
        success: false,
        error: 'Refresh session has expired.',
        code: 'SESSION_EXPIRED',
      });
      return;
    }

    const user = existingSession.user;
    if (!user || user.deletedAt !== null || !user.isActive || user.id !== decoded.sub) {
      clearRefreshCookie(res);
      res.status(401).json({
        success: false,
        error: 'User account is inactive.',
      });
      return;
    }

    // Rotate refresh token
    const nextRefresh = signRefreshToken(user.id);
    const meta = getClientMeta(req);

    const newSession = await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(nextRefresh.token),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: nextRefresh.expiresAt,
      },
    });

    await prisma.session.update({
      where: { id: existingSession.id },
      data: {
        revokedAt: new Date(),
        replacedBySessionId: newSession.id,
      },
    });

    const accessToken = signAccessToken({
      id: user.id,
      email: user.email,
      role: user.role as AuthRole,
    });

    setRefreshCookie(res, nextRefresh.token, nextRefresh.expiresAt);
    res.json({
      success: true,
      data: {
        user: toUserDTO(user),
        accessToken,
        refreshToken: nextRefresh.token,
      },
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Token refresh failed',
    });
  }
});

authRouter.post('/logout', async (req: Request, res: Response) => {
  const rawToken =
    (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ??
    (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);

  if (rawToken) {
    try {
      await prisma.session.updateMany({
        where: { tokenHash: hashToken(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch {
      // Proceed to clear cookie regardless
    }
  }

  clearRefreshCookie(res);
  res.json({ success: true, data: { message: 'Logged out successfully.' } });
});

authRouter.post('/logout-all', authenticate, async (req: Request, res: Response) => {
  try {
    await prisma.session.updateMany({
      where: { userId: req.user!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    clearRefreshCookie(res);
    res.json({ success: true, data: { message: 'All active sessions revoked.' } });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to revoke sessions',
    });
  }
});

authRouter.post('/forgot-password', authRateLimiter, async (req: Request, res: Response) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Valid email is required.',
    });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  try {
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    let devResetToken: string | undefined;

    if (user && user.deletedAt === null && user.isActive) {
      const rawToken = generateRandomToken();
      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      if (env.NODE_ENV !== 'production') {
        devResetToken = rawToken;
      }
    }

    res.json({
      success: true,
      data: {
        message: 'If an account exists for that email, password reset instructions have been issued.',
        ...(devResetToken ? { devResetToken } : {}),
      },
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to initiate password reset',
    });
  }
});

authRouter.post('/reset-password', authRateLimiter, async (req: Request, res: Response) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const tokenRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(parsed.data.token) },
    });

    if (!tokenRecord || tokenRecord.usedAt !== null || tokenRecord.expiresAt <= new Date()) {
      res.status(400).json({
        success: false,
        error: 'Reset token is invalid or has expired.',
      });
      return;
    }

    const newHash = await hashPassword(parsed.data.newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: tokenRecord.userId },
        data: { passwordHash: newHash },
      }),
      prisma.passwordResetToken.update({
        where: { id: tokenRecord.id },
        data: { usedAt: new Date() },
      }),
      prisma.session.updateMany({
        where: { userId: tokenRecord.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    clearRefreshCookie(res);
    res.json({
      success: true,
      data: { message: 'Password has been reset successfully. Please sign in.' },
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Password reset failed',
    });
  }
});

authRouter.get('/me', authenticate, async (req: Request, res: Response) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || user.deletedAt !== null) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }
    res.json({ success: true, data: toUserDTO(user) });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to load profile',
    });
  }
});

authRouter.patch('/me', authenticate, async (req: Request, res: Response) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || user.deletedAt !== null) {
      res.status(404).json({ success: false, error: 'User not found.' });
      return;
    }

    const updateData: { displayName?: string; passwordHash?: string } = {};
    if (parsed.data.displayName) {
      updateData.displayName = parsed.data.displayName.trim();
    }

    if (parsed.data.newPassword) {
      if (!parsed.data.currentPassword) {
        res.status(400).json({
          success: false,
          error: 'Current password is required to set a new password.',
        });
        return;
      }
      const matches = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
      if (!matches) {
        res.status(401).json({
          success: false,
          error: 'Current password is incorrect.',
        });
        return;
      }
      updateData.passwordHash = await hashPassword(parsed.data.newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
    });

    res.json({ success: true, data: toUserDTO(updated) });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Profile update failed',
    });
  }
});

authRouter.get('/sessions', authenticate, async (req: Request, res: Response) => {
  try {
    const rawCookie = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const currentHash = rawCookie ? hashToken(rawCookie) : null;

    const sessions = await prisma.session.findMany({
      where: {
        userId: req.user!.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: sessions.map((s) => ({
        id: s.id,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        expiresAt: s.expiresAt.toISOString(),
        createdAt: s.createdAt.toISOString(),
        isCurrent: currentHash === s.tokenHash,
      })),
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to list sessions',
    });
  }
});

authRouter.delete('/sessions/:id', authenticate, async (req: Request, res: Response) => {
  try {
    const sessionId = String(req.params.id);
    const result = await prisma.session.updateMany({
      where: { id: sessionId, userId: req.user!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    if (result.count === 0) {
      res.status(404).json({ success: false, error: 'Active session not found.' });
      return;
    }

    res.json({ success: true, data: { message: 'Session revoked.' } });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to revoke session',
    });
  }
});

authRouter.get(
  '/admin/users',
  authenticate,
  requireRole('SUPER_ADMIN', 'ADMIN'),
  async (_req: Request, res: Response) => {
    try {
      const users = await prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      res.json({ success: true, data: users.map(toUserDTO) });
    } catch (err) {
      res.status(503).json({
        success: false,
        error: err instanceof Error ? err.message : 'Failed to fetch users',
      });
    }
  }
);
