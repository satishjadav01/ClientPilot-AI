import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(request: Request) {
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/website-audits/stats`, {
      cache: 'no-store',
      headers: auth ? { authorization: auth } : undefined,
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json({
      success: true,
      data: {
        totalAudits: 0,
        completedAudits: 0,
        failedAudits: 0,
        blockedAudits: 0,
        averageSeoScore: 0,
        mobileFriendlyCount: 0,
        sslValidCount: 0,
      },
    });
  }
}
