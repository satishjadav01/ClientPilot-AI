export const SERVICE_PORTS = {
  FRONTEND: 3000,
  BACKEND: 4000,
  AI_SERVICE: 8000,
  POSTGRES: 5432,
  REDIS: 6379,
} as const;

export const QUEUE_NAMES = {
  LEAD_DISCOVERY: 'lead-discovery',
  AGENT_ORCHESTRATION: 'agent-orchestration',
  AUTOMATION: 'automation-engine',
  AUTOMATION_DLQ: 'automation-dlq',
} as const;
