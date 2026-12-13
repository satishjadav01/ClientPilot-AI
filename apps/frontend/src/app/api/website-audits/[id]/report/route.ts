import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(
      `${BACKEND_URL}/api/website-audits/${encodeURIComponent(id)}/report`,
      {
        cache: 'no-store',
        headers: auth ? { authorization: auth } : undefined,
      }
    );
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Failed to load structured audit report.' },
      { status: 503 }
    );
  }
}
