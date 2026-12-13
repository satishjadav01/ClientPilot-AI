import crypto from 'node:crypto';
import { JobStatus, Prisma } from '@prisma/client';
import type {
  AutomationDashboardStatsDTO,
  AutomationWorkerType,
  WorkerHealthDTO,
} from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { checkRedisConnection } from '../lib/redis.js';
import { automationDlq, automationQueue } from '../queues/automation.queue.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { AppError } from '../utils/app-error.js';
import {
  isAutomationWorkerRunning,
  REGISTERED_WORKERS,
} from '../workers/automation.worker.js';

function computeDefaultDedupeKey(workerType: string, payload: Record<string, unknown>): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ workerType, payload }))
    .digest('hex')
    .slice(0, 16);
  return `${workerType}:${hash}`;
}

export const automationService = {
  async enqueueJob(
    params: {
      workerType: AutomationWorkerType;
      priority?: number;
      maxAttempts?: number;
      backoffDelayMs?: number;
      delaySeconds?: number;
      dedupeKey?: string;
      payload?: Record<string, unknown>;
      ruleId?: string;
    },
    userId?: string
  ) {
    const payload = params.payload ?? {};
    const dedupeKey = params.dedupeKey ?? computeDefaultDedupeKey(params.workerType, payload);

    // Duplicate execution protection: reject or return existing active/queued job with same dedupeKey
    const existingActive = await prisma.automationJob.findFirst({
      where: {
        dedupeKey,
        status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] },
      },
    });
    if (existingActive) {
      throw new AppError(
        `A job with dedupeKey '${dedupeKey}' is already ${existingActive.status.toLowerCase()}.`,
        409,
        'DUPLICATE_JOB_PREVENTED'
      );
    }

    const priority = params.priority ?? 5;
    const maxAttempts = params.maxAttempts ?? 3;
    const backoffDelayMs = params.backoffDelayMs ?? 2000;
    const delayMs = (params.delaySeconds ?? 0) * 1000;
    const scheduledFor = delayMs > 0 ? new Date(Date.now() + delayMs) : null;

    const jobRecord = await prisma.automationJob.create({
      data: {
        workerType: params.workerType,
        status: JobStatus.QUEUED,
        priority,
        maxAttempts,
        backoffDelayMs,
        dedupeKey,
        payload: payload as Prisma.InputJsonValue,
        scheduledFor,
      },
    });

    await prisma.automationLog.create({
      data: {
        jobId: jobRecord.id,
        level: 'INFO',
        message: scheduledFor
          ? `Scheduled ${params.workerType} for ${scheduledFor.toISOString()}.`
          : `Enqueued ${params.workerType} with priority ${priority}.`,
      },
    });

    try {
      const bullJob = await automationQueue.add(
        params.workerType,
        {
          automationJobId: jobRecord.id,
          workerType: params.workerType,
          payload,
          ruleId: params.ruleId,
        },
        {
          priority,
          attempts: maxAttempts,
          backoff: { type: 'exponential', delay: backoffDelayMs },
          ...(delayMs > 0 ? { delay: delayMs } : {}),
        }
      );

      const updated = await prisma.automationJob.update({
        where: { id: jobRecord.id },
        data: { queueJobId: bullJob.id ? String(bullJob.id) : null },
      });

      await activityRepository.create({
        entityType: 'AutomationJob',
        entityId: updated.id,
        action: 'ENQUEUED',
        ...(userId ? { user: { connect: { id: userId } } } : {}),
        metadata: { workerType: params.workerType, priority, dedupeKey },
      });

      return {
        ...updated,
        scheduledFor: updated.scheduledFor?.toISOString() ?? null,
        startedAt: updated.startedAt?.toISOString() ?? null,
        completedAt: updated.completedAt?.toISOString() ?? null,
        createdAt: updated.createdAt.toISOString(),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to enqueue BullMQ job';
      const failed = await prisma.automationJob.update({
        where: { id: jobRecord.id },
        data: { status: JobStatus.FAILED, errorMessage: message, completedAt: new Date() },
      });
      await prisma.automationLog.create({
        data: { jobId: jobRecord.id, level: 'ERROR', message },
      });
      return {
        ...failed,
        scheduledFor: failed.scheduledFor?.toISOString() ?? null,
        startedAt: failed.startedAt?.toISOString() ?? null,
        completedAt: failed.completedAt?.toISOString() ?? null,
        createdAt: failed.createdAt.toISOString(),
      };
    }
  },

  async cancelJob(jobId: string, userId?: string) {
    const job = await prisma.automationJob.findUnique({ where: { id: jobId } });
    if (!job) throw AppError.notFound('Automation job not found.');

    if (job.status === JobStatus.COMPLETED || job.status === JobStatus.CANCELLED) {
      throw AppError.badRequest(`Job is already ${job.status.toLowerCase()}.`);
    }

    if (job.queueJobId) {
      try {
        const bullJob = await automationQueue.getJob(job.queueJobId);
        if (bullJob) await bullJob.remove();
      } catch {
        // Ignore if job already picked up or Redis unavailable
      }
    }

    const cancelled = await prisma.automationJob.update({
      where: { id: job.id },
      data: { status: JobStatus.CANCELLED, completedAt: new Date() },
    });

    await prisma.automationLog.create({
      data: { jobId: job.id, level: 'WARN', message: 'Job cancelled by user.' },
    });

    await activityRepository.create({
      entityType: 'AutomationJob',
      entityId: job.id,
      action: 'CANCELLED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return {
      ...cancelled,
      scheduledFor: cancelled.scheduledFor?.toISOString() ?? null,
      startedAt: cancelled.startedAt?.toISOString() ?? null,
      completedAt: cancelled.completedAt?.toISOString() ?? null,
      createdAt: cancelled.createdAt.toISOString(),
    };
  },

  async listJobs(query: {
    status?: JobStatus;
    workerType?: AutomationWorkerType;
    limit?: number;
  }) {
    const rows = await prisma.automationJob.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.workerType ? { workerType: query.workerType } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit ?? 30,
    });

    return rows.map((j) => ({
      ...j,
      scheduledFor: j.scheduledFor?.toISOString() ?? null,
      startedAt: j.startedAt?.toISOString() ?? null,
      completedAt: j.completedAt?.toISOString() ?? null,
      createdAt: j.createdAt.toISOString(),
    }));
  },

  async getJobLogs(jobId: string) {
    const job = await prisma.automationJob.findUnique({ where: { id: jobId } });
    if (!job) throw AppError.notFound('Automation job not found.');
    const logs = await prisma.automationLog.findMany({
      where: { jobId },
      orderBy: { createdAt: 'asc' },
    });
    return logs.map((l) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    }));
  },

  async listRules() {
    const rules = await prisma.automationRule.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return rules.map((r) => ({
      ...r,
      lastRunAt: r.lastRunAt?.toISOString() ?? null,
      nextRunAt: r.nextRunAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
    }));
  },

  async upsertRule(
    params: {
      name: string;
      workerType: AutomationWorkerType;
      cronExpression: string;
      enabled: boolean;
      priority: number;
      maxAttempts: number;
      backoffDelayMs: number;
      payload: Record<string, unknown>;
    },
    userId?: string
  ) {
    const nextRunAt = params.enabled ? new Date(Date.now() + 60 * 60 * 1000) : null;
    const rule = await prisma.automationRule.upsert({
      where: { name: params.name },
      update: {
        workerType: params.workerType,
        cronExpression: params.cronExpression,
        enabled: params.enabled,
        priority: params.priority,
        maxAttempts: params.maxAttempts,
        backoffDelayMs: params.backoffDelayMs,
        payload: params.payload as Prisma.InputJsonValue,
        nextRunAt,
      },
      create: {
        name: params.name,
        workerType: params.workerType,
        cronExpression: params.cronExpression,
        enabled: params.enabled,
        priority: params.priority,
        maxAttempts: params.maxAttempts,
        backoffDelayMs: params.backoffDelayMs,
        payload: params.payload as Prisma.InputJsonValue,
        nextRunAt,
      },
    });

    try {
      if (params.enabled) {
        const repeatJob = await automationQueue.add(
          `rule:${rule.name}`,
          {
            automationJobId: rule.id,
            workerType: params.workerType,
            payload: params.payload,
            ruleId: rule.id,
          },
          {
            repeat: { pattern: params.cronExpression },
            priority: params.priority,
            attempts: params.maxAttempts,
            backoff: { type: 'exponential', delay: params.backoffDelayMs },
          }
        );
        if (repeatJob.repeatJobKey) {
          await prisma.automationRule.update({
            where: { id: rule.id },
            data: { repeatJobKey: repeatJob.repeatJobKey },
          });
        }
      } else if (rule.repeatJobKey) {
        await automationQueue.removeRepeatableByKey(rule.repeatJobKey);
      }
    } catch {
      // Redis/BullMQ repeatable sync is best-effort when Redis is offline
    }

    await activityRepository.create({
      entityType: 'AutomationRule',
      entityId: rule.id,
      action: 'UPSERTED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return {
      ...rule,
      lastRunAt: rule.lastRunAt?.toISOString() ?? null,
      nextRunAt: rule.nextRunAt?.toISOString() ?? null,
      createdAt: rule.createdAt.toISOString(),
    };
  },

  async toggleRule(ruleId: string, enabled: boolean, userId?: string) {
    const existing = await prisma.automationRule.findUnique({ where: { id: ruleId } });
    if (!existing) throw AppError.notFound('Automation rule not found.');

    const updated = await prisma.automationRule.update({
      where: { id: ruleId },
      data: {
        enabled,
        nextRunAt: enabled ? new Date(Date.now() + 60 * 60 * 1000) : null,
      },
    });

    if (!enabled && existing.repeatJobKey) {
      try {
        await automationQueue.removeRepeatableByKey(existing.repeatJobKey);
      } catch {
        // Ignore when Redis offline
      }
    }

    await activityRepository.create({
      entityType: 'AutomationRule',
      entityId: updated.id,
      action: enabled ? 'ENABLED' : 'DISABLED',
      ...(userId ? { user: { connect: { id: userId } } } : {}),
    });

    return {
      ...updated,
      lastRunAt: updated.lastRunAt?.toISOString() ?? null,
      nextRunAt: updated.nextRunAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
    };
  },

  async getDashboardStats(): Promise<AutomationDashboardStatsDTO> {
    const [activeJobs, completedJobs, failedJobs, pendingJobs, lastJob, nextRule, nextJob] =
      await Promise.all([
        prisma.automationJob.count({ where: { status: JobStatus.RUNNING } }),
        prisma.automationJob.count({ where: { status: JobStatus.COMPLETED } }),
        prisma.automationJob.count({ where: { status: JobStatus.FAILED } }),
        prisma.automationJob.count({ where: { status: JobStatus.QUEUED } }),
        prisma.automationJob.findFirst({
          where: { completedAt: { not: null } },
          orderBy: { completedAt: 'desc' },
          select: { completedAt: true },
        }),
        prisma.automationRule.findFirst({
          where: { enabled: true, nextRunAt: { not: null } },
          orderBy: { nextRunAt: 'asc' },
          select: { nextRunAt: true },
        }),
        prisma.automationJob.findFirst({
          where: { status: JobStatus.QUEUED, scheduledFor: { not: null } },
          orderBy: { scheduledFor: 'asc' },
          select: { scheduledFor: true },
        }),
      ]);

    let dlqCount = failedJobs;
    try {
      const counts = await automationDlq.getJobCounts('wait', 'delayed', 'completed', 'failed');
      const totalDlq = (counts.wait ?? 0) + (counts.delayed ?? 0) + (counts.completed ?? 0) + (counts.failed ?? 0);
      if (totalDlq > 0) dlqCount = totalDlq;
    } catch {
      // Fallback to failedJobs count if Redis is offline
    }

    const candidates = [nextRule?.nextRunAt, nextJob?.scheduledFor].filter(
      (d): d is Date => Boolean(d)
    );
    candidates.sort((a, b) => a.getTime() - b.getTime());

    return {
      activeJobs,
      completedJobs,
      failedJobs,
      pendingJobs,
      lastExecutionAt: lastJob?.completedAt?.toISOString() ?? null,
      nextScheduledExecutionAt: candidates[0]?.toISOString() ?? null,
      dlqCount,
    };
  },

  async getWorkerHealth(): Promise<WorkerHealthDTO> {
    const redisHealth = await checkRedisConnection();
    return {
      redisOk: redisHealth.ok,
      redisLatencyMs: redisHealth.latencyMs,
      workerRunning: isAutomationWorkerRunning(),
      registeredWorkers: REGISTERED_WORKERS,
      checkedAt: new Date().toISOString(),
    };
  },
};
