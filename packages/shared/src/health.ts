export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy';

export interface DependencyHealth {
  name: string;
  status: HealthStatus;
  latencyMs?: number;
  message?: string;
}

export interface ServiceHealthResponse {
  service: string;
  status: HealthStatus;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
  dependencies?: Record<string, DependencyHealth>;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
