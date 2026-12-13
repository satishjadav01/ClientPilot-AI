import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = request.headers.get('authorization');
  const body = await request.text();
  try {
    const res = await fetch(`${BACKEND_URL}/api/companies/${encodeURIComponent(id)}/detect-tech`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(auth ? { authorization: auth } : {}),
      },
      body: body || '{}',
      cache: 'no-store',
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Technology detection service is unavailable.' },
      { status: 503 }
    );
  }
}
