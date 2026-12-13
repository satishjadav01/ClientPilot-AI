import express, { type Express, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openApiSpec } from './config/swagger.js';
import { authenticate } from './middleware/auth.middleware.js';
import { errorHandler } from './middleware/error.middleware.js';
import { requestLogger } from './middleware/logger.middleware.js';
import { notFoundHandler } from './middleware/not-found.middleware.js';
import { apiRateLimiter } from './middleware/rate-limit.middleware.js';
import { activityRouter } from './routes/activity.routes.js';
import { agentsRouter } from './routes/agents.routes.js';
import { aiRouter } from './routes/ai.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { automationRouter } from './routes/automation.routes.js';
import { companiesRouter } from './routes/companies.routes.js';
import { contactVerificationRouter } from './routes/contact-verification.routes.js';
import { contactsRouter } from './routes/contacts.routes.js';
import { discoveryRouter } from './routes/discovery.routes.js';
import { emailDiscoveryRouter } from './routes/email-discovery.routes.js';
import { freelanceRouter } from './routes/freelance.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { jobsRouter } from './routes/jobs.routes.js';
import { leadSourcesRouter } from './routes/lead-sources.routes.js';
import { leadScoringRouter } from './routes/lead-scoring.routes.js';
import { leadsRouter } from './routes/leads.routes.js';
import { notificationsRouter } from './routes/notifications.routes.js';
import { overviewRouter } from './routes/overview.routes.js';
import { phoneDiscoveryRouter } from './routes/phone-discovery.routes.js';
import { searchRouter } from './routes/search.routes.js';
import { syncRouter } from './routes/sync.routes.js';
import { websiteAuditsRouter } from './routes/website-audits.routes.js';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());
  app.use(requestLogger);
  app.use('/api', apiRateLimiter);

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      name: 'ClientPilot AI Backend',
      version: '0.1.0',
      status: 'running',
      healthEndpoint: '/health',
      docsEndpoint: '/api/docs',
    });
  });

  // Public health & OpenAPI docs
  app.use('/health', healthRouter);
  app.get('/api/docs.json', (_req: Request, res: Response) => {
    res.json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Authentication
  app.use('/api/auth', authRouter);

  // Protected Domain APIs
  app.use('/api/overview', authenticate, overviewRouter);
  app.use('/api/dashboard/stats', authenticate, overviewRouter);
  app.use('/api/companies', authenticate, companiesRouter);
  app.use('/api/leads', authenticate, leadsRouter);
  app.use('/api/lead-scoring', authenticate, leadScoringRouter);
  app.use('/api/contacts', authenticate, contactsRouter);
  app.use('/api/contact-verification', authenticate, contactVerificationRouter);
  app.use('/api/lead-sources', authenticate, leadSourcesRouter);
  app.use('/api/website-audits', authenticate, websiteAuditsRouter);
  app.use('/api/jobs', authenticate, jobsRouter);
  app.use('/api/discovery', authenticate, discoveryRouter);
  app.use('/api/email-discovery', authenticate, emailDiscoveryRouter);
  app.use('/api/phone-discovery', authenticate, phoneDiscoveryRouter);
  app.use('/api/freelance', authenticate, freelanceRouter);
  app.use('/api/search', authenticate, searchRouter);
  app.use('/api/ai', authenticate, aiRouter);
  app.use('/api/agents', authenticate, agentsRouter);
  app.use('/api/automation', authenticate, automationRouter);
  app.use('/api/sync', authenticate, syncRouter);
  app.use('/api/notifications', authenticate, notificationsRouter);
  app.use('/api/activity', authenticate, activityRouter);

  // 404 & Centralized Error Handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
