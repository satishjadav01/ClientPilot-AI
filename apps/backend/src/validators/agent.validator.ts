import { AgentStatus } from '@prisma/client';
import { z } from 'zod';

export const SPECIALIZED_AGENT_TYPES = [
  'DISCOVERY_AGENT',
  'BUSINESS_RESEARCH_AGENT',
  'WEBSITE_AUDIT_AGENT',
  'CONTACT_FINDER_AGENT',
  'CONTACT_VERIFICATION_AGENT',
  'REQUIREMENT_DETECTION_AGENT',
  'LEAD_QUALIFICATION_AGENT',
  'REPORTING_AGENT',
] as const;

export const updateAgentConfigSchema = z.object({
  enabled: z.boolean().optional(),
  model: z.string().min(2).max(80).optional(),
  temperature: z.number().min(0).max(1.5).optional(),
  maxTokens: z.number().int().min(100).max(8000).optional(),
  maxRetries: z.number().int().min(1).max(5).optional(),
  systemPrompt: z.string().min(10).max(4000).optional(),
});

export const dispatchAgentSchema = z.object({
  agentType: z.enum(SPECIALIZED_AGENT_TYPES),
  companyId: z.string().min(1).optional(),
  leadId: z.string().min(1).optional(),
  discoveryJobId: z.string().min(1).optional(),
  mode: z.enum(['sync', 'queue']).default('sync'),
  requestedAction: z.string().max(100).optional(),
  input: z.record(z.unknown()).optional(),
});

export const listAgentExecutionsQuerySchema = z.object({
  agentType: z.enum(SPECIALIZED_AGENT_TYPES).optional(),
  status: z.nativeEnum(AgentStatus).optional(),
  companyId: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
