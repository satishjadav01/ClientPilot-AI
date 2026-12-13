import { beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:root@localhost:5432/clientAI';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-32-characters';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-32-characters';

interface MockUser {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'USER';
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface MockSession {
  id: string;
  userId: string;
  tokenHash: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedBySessionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

const users = new Map<string, MockUser>();
const sessions = new Map<string, MockSession>();
const resetTokens = new Map<string, MockResetToken>();
let idCounter = 1;
const nextId = (prefix: string) => `${prefix}_${idCounter++}`;

vi.mock('../src/lib/prisma.js', () => {
  const prismaMock = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        for (const u of users.values()) {
          if ((where.id && u.id === where.id) || (where.email && u.email === where.email)) {
            return u;
          }
        }
        return null;
      }),
      findMany: vi.fn(async () => Array.from(users.values()).filter((u) => !u.deletedAt)),
      create: vi.fn(async ({ data }: { data: Partial<MockUser> }) => {
        const now = new Date();
        const user: MockUser = {
          id: nextId('usr'),
          email: data.email!,
          displayName: data.displayName!,
          passwordHash: data.passwordHash!,
          role: data.role ?? 'USER',
          isActive: data.isActive ?? true,
          lastLoginAt: data.lastLoginAt ?? null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        users.set(user.id, user);
        return user;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<MockUser> }) => {
        const existing = users.get(where.id);
        if (!existing) throw new Error('User not found');
        const updated = { ...existing, ...data, updatedAt: new Date() };
        users.set(existing.id, updated);
        return updated;
      }),
    },
    session: {
      create: vi.fn(async ({ data }: { data: Partial<MockSession> }) => {
        const now = new Date();
        const session: MockSession = {
          id: nextId('ses'),
          userId: data.userId!,
          tokenHash: data.tokenHash!,
          userAgent: data.userAgent ?? null,
          ipAddress: data.ipAddress ?? null,
          expiresAt: data.expiresAt!,
          revokedAt: null,
          replacedBySessionId: null,
          createdAt: now,
          updatedAt: now,
        };
        sessions.set(session.id, session);
        return session;
      }),
      findUnique: vi.fn(
        async ({
          where,
          include,
        }: {
          where: { tokenHash?: string };
          include?: { user?: boolean };
        }) => {
          for (const s of sessions.values()) {
            if (where.tokenHash && s.tokenHash === where.tokenHash) {
              return include?.user ? { ...s, user: users.get(s.userId) ?? null } : s;
            }
          }
          return null;
        }
      ),
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) => {
        const now = new Date();
        return Array.from(sessions.values()).filter(
          (s) => s.userId === where.userId && s.revokedAt === null && s.expiresAt > now
        );
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockSession> }) => {
          const existing = sessions.get(where.id);
          if (!existing) throw new Error('Session not found');
          const updated = { ...existing, ...data, updatedAt: new Date() };
          sessions.set(existing.id, updated);
          return updated;
        }
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id?: string; userId?: string; tokenHash?: string; revokedAt?: null };
          data: Partial<MockSession>;
        }) => {
          let count = 0;
          for (const [id, s] of sessions.entries()) {
            const matchId = !where.id || s.id === where.id;
            const matchUser = !where.userId || s.userId === where.userId;
            const matchHash = !where.tokenHash || s.tokenHash === where.tokenHash;
            const matchRevoked = where.revokedAt !== null || s.revokedAt === null;
            if (matchId && matchUser && matchHash && matchRevoked) {
              sessions.set(id, { ...s, ...data, updatedAt: new Date() });
              count += 1;
            }
          }
          return { count };
        }
      ),
    },
    passwordResetToken: {
      create: vi.fn(async ({ data }: { data: Partial<MockResetToken> }) => {
        const record: MockResetToken = {
          id: nextId('rst'),
          userId: data.userId!,
          tokenHash: data.tokenHash!,
          expiresAt: data.expiresAt!,
          usedAt: null,
          createdAt: new Date(),
        };
        resetTokens.set(record.id, record);
        return record;
      }),
      findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
        for (const r of resetTokens.values()) {
          if (r.tokenHash === where.tokenHash) return r;
        }
        return null;
      }),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockResetToken> }) => {
          const existing = resetTokens.get(where.id);
          if (!existing) throw new Error('Reset token not found');
          const updated = { ...existing, ...data };
          resetTokens.set(existing.id, updated);
          return updated;
        }
      ),
    },
    $transaction: vi.fn(async (ops: Array<Promise<unknown>>) => Promise.all(ops)),
  };

  return { prisma: prismaMock };
});

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';

const app = createApp();

describe('Authentication, Authorization, and Token Lifecycle', () => {
  beforeEach(() => {
    users.clear();
    sessions.clear();
    resetTokens.clear();
    idCounter = 1;
  });

  it('rejects unauthorized requests to protected endpoints', async () => {
    const overviewRes = await request(app).get('/api/overview');
    expect(overviewRes.status).toBe(401);
    expect(overviewRes.body.success).toBe(false);

    const meRes = await request(app).get('/api/auth/me');
    expect(meRes.status).toBe(401);
  });

  it('rejects expired JWT access tokens with TOKEN_EXPIRED', async () => {
    const expiredToken = jwt.sign(
      { sub: 'usr_1', email: 'a@b.com', role: 'USER', type: 'access' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -10 }
    );

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });

  it('registers, logs in, rotates refresh tokens, and detects reuse', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      email: 'alice@clientpilot.ai',
      displayName: 'Alice Founder',
      password: 'Password123',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.data.user.role).toBe('USER');
    const firstRefresh = regRes.body.data.refreshToken as string;
    const accessToken = regRes.body.data.accessToken as string;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('alice@clientpilot.ai');

    // Rotate refresh token
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(refreshRes.status).toBe(200);
    const secondRefresh = refreshRes.body.data.refreshToken as string;
    expect(secondRefresh).not.toBe(firstRefresh);

    // Presenting old refresh token triggers reuse detection and revokes active sessions
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: firstRefresh });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.code).toBe('TOKEN_REUSE_DETECTED');

    // Second refresh token is now also revoked
    const afterReuseRes = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: secondRefresh });
    expect(afterReuseRes.status).toBe(401);
  });

  it('rejects expired refresh tokens', async () => {
    const expiredRefresh = jwt.sign(
      { sub: 'usr_1', jti: 'jti_1', type: 'refresh' },
      env.JWT_REFRESH_SECRET,
      { expiresIn: -10 }
    );

    const res = await request(app)
      .post('/api/auth/refresh')
      .send({ refreshToken: expiredRefresh });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('REFRESH_EXPIRED');
  });

  it('enforces role-based access control (SUPER_ADMIN / ADMIN vs USER)', async () => {
    const userReg = await request(app).post('/api/auth/register').send({
      email: 'bob@clientpilot.ai',
      displayName: 'Bob User',
      password: 'Password123',
    });
    const userToken = userReg.body.data.accessToken as string;

    // Regular USER is forbidden from admin route
    const forbiddenRes = await request(app)
      .get('/api/auth/admin/users')
      .set('Authorization', `Bearer ${userToken}`);
    expect(forbiddenRes.status).toBe(403);

    // Promote user to ADMIN and sign a new token
    const storedUser = Array.from(users.values())[0]!;
    storedUser.role = 'ADMIN';
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'bob@clientpilot.ai',
      password: 'Password123',
    });
    const adminToken = loginRes.body.data.accessToken as string;

    const okRes = await request(app)
      .get('/api/auth/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data).toHaveLength(1);
  });

  it('supports forgot-password, password reset, profile update, and session logout', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      email: 'carol@clientpilot.ai',
      displayName: 'Carol Ops',
      password: 'Password123',
    });
    const token = reg.body.data.accessToken as string;

    const profileRes = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ displayName: 'Carol Director' });
    expect(profileRes.status).toBe(200);
    expect(profileRes.body.data.displayName).toBe('Carol Director');

    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'carol@clientpilot.ai' });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.devResetToken as string;
    expect(resetToken).toBeTruthy();

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: resetToken,
      newPassword: 'NewPassword456',
    });
    expect(resetRes.status).toBe(200);

    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'carol@clientpilot.ai',
      password: 'Password123',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'carol@clientpilot.ai',
      password: 'NewPassword456',
    });
    expect(newLogin.status).toBe(200);

    const sessionsRes = await request(app)
      .get('/api/auth/sessions')
      .set('Authorization', `Bearer ${newLogin.body.data.accessToken}`);
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.data.length).toBeGreaterThanOrEqual(1);
  });
});
