import { Worker, type Job } from 'bullmq';
import { JobStatus, LeadStatus, Prisma, VerificationStatus } from '@prisma/client';
import { QUEUE_NAMES, type AutomationWorkerType } from '@clientpilot/shared';
import { prisma } from '../lib/prisma.js';
import { automationDlq, type AutomationJobPayload } from '../queues/automation.queue.js';
import { bullmqConnection } from '../queues/discovery.queue.js';
import { agentOrchestratorService } from '../services/agent-orchestrator.service.js';
import { aiAnalysisService } from '../services/ai-analysis.service.js';
import { contactVerificationService } from '../services/contact-verification.service.js';
import { discoveryEngineService } from '../services/discovery-engine.service.js';
import { emailDiscoveryService } from '../services/email-discovery.service.js';
import { freelanceService } from '../services/freelance.service.js';
import { leadScoringService } from '../services/lead-scoring.service.js';
import { phoneDiscoveryService } from '../services/phone-discovery.service.js';

export const REGISTERED_WORKERS: AutomationWorkerType[] = [
  'BUSINESS_DISCOVERY',
  'FREELANCE_DISCOVERY',
  'COMPANY_ENRICHMENT',
  'EMAIL_DISCOVERY',
  'PHONE_DISCOVERY',
  'CONTACT_VERIFICATION',
  'WEBSITE_ANALYSIS',
  'AI_RESEARCH',
  'LEAD_SCORING',
  'DAILY_REPORTS',
];

let workerRunningState = false;

export function isAutomationWorkerRunning(): boolean {
  return workerRunningState;
}

async function logJob(
  jobId: string,
  level: 'INFO' | 'WARN' | 'ERROR',
  message: string,
  metadata?: Record<string, unknown>
) {
  await prisma.automationLog.create({
    data: {
      jobId,
      level,
      message,
      ...(metadata ? { metadata: metadata as Prisma.InputJsonValue } : {}),
    },
  });
}

export async function executeWorkerTask(
  workerType: AutomationWorkerType,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const companyId = typeof payload.companyId === 'string' ? payload.companyId : undefined;

  switch (workerType) {
    case 'BUSINESS_DISCOVERY': {
      const userId = typeof payload.userId === 'string' ? payload.userId : 'automation-worker';
      const res = await discoveryEngineService.runDiscovery(userId, {
        keyword: typeof payload.keyword === 'string' ? payload.keyword : 'web development',
        businessCategory:
          typeof payload.businessCategory === 'string'
            ? (payload.businessCategory as never)
            : 'TECHNOLOGY',
        provider: (payload.provider as 'osm' | 'google_places') ?? 'osm',
        country: typeof payload.country === 'string' ? payload.country : 'United States',
        industry: typeof payload.industry === 'string' ? payload.industry : 'Technology',
        limit: typeof payload.limit === 'number' ? payload.limit : 10,
      });
      return { createdCount: res.totalCreated, foundCount: res.totalFound };
    }

    case 'FREELANCE_DISCOVERY': {
      const res = await freelanceService.discover('automation-worker', {
        category: typeof payload.category === 'string' ? (payload.category as never) : 'REACT_JS',
      });
      return { discovered: res.insertedCount, fetched: res.fetchedCount };
    }

    case 'COMPANY_ENRICHMENT': {
      if (!companyId) return { message: 'Skipped: no companyId provided' };
      const [techRes, reqRes] = await Promise.all([
        aiAnalysisService.detectCompanyTechnologies(companyId),
        aiAnalysisService.detectDevelopmentRequirements(companyId),
      ]);
      return {
        technologiesDetected: techRes.technologies.length,
        requirementsDetected: reqRes.detectedCount,
      };
    }

    case 'EMAIL_DISCOVERY': {
      if (!companyId) return { message: 'Skipped: no companyId provided' };
      const res = await emailDiscoveryService.discoverForCompany({
        companyId,
        provider: (payload.provider as 'contact_page' | 'hunter' | 'apollo') ?? 'contact_page',
      });
      return { foundCount: res.foundCount, createdCount: res.createdCount };
    }

    case 'PHONE_DISCOVERY': {
      if (!companyId) return { message: 'Skipped: no companyId provided' };
      const res = await phoneDiscoveryService.discoverForCompany({
        companyId,
        provider: (payload.provider as 'contact_page' | 'osm' | 'google_places') ?? 'contact_page',
      });
      return { foundCount: res.foundCount, createdCount: res.createdCount };
    }

    case 'CONTACT_VERIFICATION': {
      const res = await contactVerificationService.verifyBulk({
        companyId,
        onlyUnverified: true,
        limit: typeof payload.limit === 'number' ? payload.limit : 25,
      });
      return { processedCount: res.processedCount, skippedCount: res.skippedCount };
    }

    case 'WEBSITE_ANALYSIS': {
      if (!companyId) return { message: 'Skipped: no companyId provided' };
      const audit = await aiAnalysisService.runWebsiteAudit({
        companyId,
        captureScreenshot: true,
      });
      return { auditId: audit.id, status: audit.status, seoScore: audit.seoScore };
    }

    case 'AI_RESEARCH': {
      if (!companyId) return { message: 'Skipped: no companyId provided' };
      const research = await agentOrchestratorService.researchCompany(companyId);
      return {
        researchId: research.id,
        skillMatchScore: research.skillMatchScore,
        researchConfidence: research.researchConfidence,
      };
    }

    case 'LEAD_SCORING': {
      const res = await leadScoringService.recalculateAll({
        limit: typeof payload.limit === 'number' ? payload.limit : 50,
      });
      return { recalculatedCount: res.recalculatedCount };
    }

    case 'DAILY_REPORTS': {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const [
        totalLeads,
        newLeads,
        qualifiedLeads,
        verifiedEmails,
        companiesAnalyzed,
      ] = await Promise.all([
        prisma.clientLead.count({ where: { deletedAt: null } }),
        prisma.clientLead.count({ where: { deletedAt: null, createdAt: { gte: today } } }),
        prisma.clientLead.count({ where: { deletedAt: null, status: LeadStatus.QUALIFIED } }),
        prisma.contact.count({
          where: { deletedAt: null, verificationStatus: VerificationStatus.VERIFIED },
        }),
        prisma.websiteAudit.groupBy({ by: ['companyId'] }).then((r) => r.length),
      ]);

      const report = await prisma.dailyReport.upsert({
        where: { reportDate: today },
        update: {
          totalLeads,
          newLeads,
          qualifiedLeads,
          verifiedEmails,
          companiesAnalyzed,
        },
        create: {
          reportDate: today,
          totalLeads,
          newLeads,
          qualifiedLeads,
          verifiedEmails,
          companiesAnalyzed,
        },
      });
      return { reportId: report.id, totalLeads, qualifiedLeads, verifiedEmails };
    }
  }
}

export function startAutomationWorker(): Worker<AutomationJobPayload> {
  const worker = new Worker<AutomationJobPayload>(
    QUEUE_NAMES.AUTOMATION,
    async (job: Job<AutomationJobPayload>) => {
      const { automationJobId, workerType, payload, ruleId } = job.data;
      const attempt = job.attemptsMade + 1;

      const existing = await prisma.automationJob.findUnique({
        where: { id: automationJobId },
        select: { status: true },
      });
      if (existing?.status === JobStatus.CANCELLED) {
        await logJob(automationJobId, 'WARN', 'Job skipped because it was cancelled.');
        return { cancelled: true };
      }

      await prisma.automationJob.update({
        where: { id: automationJobId },
        data: {
          status: JobStatus.RUNNING,
          startedAt: new Date(),
          attemptsMade: attempt,
        },
      });
      await logJob(automationJobId, 'INFO', `Started ${workerType} (attempt ${attempt}).`, payload);

      try {
        const result = await executeWorkerTask(workerType, payload);
        const now = new Date();
        await prisma.automationJob.update({
          where: { id: automationJobId },
          data: {
            status: JobStatus.COMPLETED,
            completedAt: now,
            result: result as Prisma.InputJsonValue,
          },
        });
        if (ruleId) {
          await prisma.automationRule.update({
            where: { id: ruleId },
            data: { lastRunAt: now },
          });
        }
        await logJob(automationJobId, 'INFO', `Completed ${workerType}.`, result);
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Worker execution failed';
        const maxAttempts = job.opts.attempts ?? 3;
        const exhausted = attempt >= maxAttempts;

        await logJob(
          automationJobId,
          'ERROR',
          `Attempt ${attempt}/${maxAttempts} failed: ${msg}`
        );

        await prisma.automationJob.update({
          where: { id: automationJobId },
          data: {
            status: exhausted ? JobStatus.FAILED : JobStatus.QUEUED,
            errorMessage: msg,
            ...(exhausted ? { completedAt: new Date() } : {}),
          },
        });

        if (exhausted) {
          await automationDlq.add('dlq-failed-job', {
            ...job.data,
            failedReason: msg,
          });
          await logJob(automationJobId, 'ERROR', 'Moved exhausted job to Dead Letter Queue.');
        }

        throw err;
      }
    },
    {
      connection: bullmqConnection,
      concurrency: 3,
    }
  );

  workerRunningState = true;
  worker.on('closed', () => {
    workerRunningState = false;
  });
  worker.on('error', (err) => {
    console.warn(`[Worker] BullMQ automation worker warning: ${err.message}`);
  });

  return worker;
}
