import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/website-audits?${searchParams.toString()}`, {
      cache: 'no-store',
      headers: auth ? { authorization: auth } : undefined,
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json({ success: true, data: { items: [], total: 0, page: 1, limit: 20 } });
  }
}

export async function POST(request: Request) {
  const auth = request.headers.get('authorization');
  const body = await request.text();
  try {
    const res = await fetch(`${BACKEND_URL}/api/website-audits`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(auth ? { authorization: auth } : {}),
      },
      body,
      cache: 'no-store',
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Website analysis service is unavailable.' },
      { status: 503 }
    );
  }
}
