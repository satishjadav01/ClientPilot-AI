import { NextResponse } from 'next/server';
import type { ApiResponse, OverviewMetricsResponse } from '@clientpilot/shared';

const EMPTY_OVERVIEW: OverviewMetricsResponse = {
  kpis: {
    totalDiscoveredLeads: 0,
    newLeadsToday: 0,
    qualifiedLeads: 0,
    availableBusinessEmails: 0,
    verifiedEmails: 0,
    availablePhoneNumbers: 0,
    companiesAnalyzed: 0,
    activeDiscoveryJobs: 0,
  },
  discoveryChart: [],
  countryDistribution: [],
  industryDistribution: [],
  recentLeads: [],
};

export async function GET(request: Request) {
  const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:4000';
  const auth = request.headers.get('authorization');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${backendUrl}/api/overview`, {
      cache: 'no-store',
      signal: controller.signal,
      headers: auth ? { authorization: auth } : undefined,
    });
    clearTimeout(timeout);

    if (res.status === 401) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    if (!res.ok) {
      return NextResponse.json({
        success: true,
        data: EMPTY_OVERVIEW,
        backendStatus: 'unavailable',
      });
    }

    const json = (await res.json()) as ApiResponse<OverviewMetricsResponse>;
    return NextResponse.json({
      success: true,
      data: json.data ?? EMPTY_OVERVIEW,
      backendStatus: 'connected',
    });
  } catch {
    return NextResponse.json({
      success: true,
      data: EMPTY_OVERVIEW,
      backendStatus: 'offline',
    });
  }
}
