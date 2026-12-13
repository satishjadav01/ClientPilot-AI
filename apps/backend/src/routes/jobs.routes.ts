import { Router, type Request, type Response } from 'express';
import { JobStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { leadDiscoveryQueue } from '../queues/discovery.queue.js';

export const jobsRouter = Router();

const createDiscoverySchema = z.object({
  title: z.string().min(2).max(120),
  targetCountries: z.array(z.string().min(1)).min(1),
  targetCities: z.array(z.string()).optional().default([]),
  targetIndustries: z.array(z.string().min(1)).min(1),
  keywords: z.array(z.string()).optional().default([]),
  minEmployees: z.number().int().positive().optional(),
  maxEmployees: z.number().int().positive().optional(),
});

jobsRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const jobs = await prisma.discoveryJob.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 25,
      include: {
        requirement: {
          select: {
            title: true,
            targetCountries: true,
            targetIndustries: true,
          },
        },
      },
    });

    res.json({
      success: true,
      data: jobs.map((job) => ({
        id: job.id,
        status: job.status,
        totalFound: job.totalFound,
        totalCreated: job.totalCreated,
        totalDuplicates: job.totalDuplicates,
        errorMessage: job.errorMessage,
        createdAt: job.createdAt.toISOString(),
        startedAt: job.startedAt?.toISOString() ?? null,
        completedAt: job.completedAt?.toISOString() ?? null,
        requirement: job.requirement,
      })),
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to list discovery jobs',
    });
  }
});

jobsRouter.post('/discovery', async (req: Request, res: Response) => {
  const parsed = createDiscoverySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: 'Invalid discovery job payload',
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  try {
    const userId = req.user!.id;

    const requirement = await prisma.clientRequirement.create({
      data: {
        userId,
        title: parsed.data.title,
        targetCountries: parsed.data.targetCountries,
        targetCities: parsed.data.targetCities,
        targetIndustries: parsed.data.targetIndustries,
        keywords: parsed.data.keywords,
        minEmployees: parsed.data.minEmployees,
        maxEmployees: parsed.data.maxEmployees,
      },
    });

    const job = await prisma.discoveryJob.create({
      data: {
        userId,
        requirementId: requirement.id,
        status: JobStatus.QUEUED,
      },
    });

    try {
      const bullJob = await leadDiscoveryQueue.add('run-discovery', {
        discoveryJobId: job.id,
        requirementId: requirement.id,
      });

      await prisma.discoveryJob.update({
        where: { id: job.id },
        data: { queueJobId: bullJob.id ? String(bullJob.id) : null },
      });
    } catch (queueErr) {
      await prisma.discoveryJob.update({
        where: { id: job.id },
        data: {
          status: JobStatus.FAILED,
          errorMessage:
            queueErr instanceof Error ? queueErr.message : 'Failed to enqueue BullMQ job',
        },
      });
    }

    res.status(201).json({
      success: true,
      data: {
        id: job.id,
        requirementId: requirement.id,
        status: job.status,
      },
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      error: err instanceof Error ? err.message : 'Database unavailable',
    });
  }
});
