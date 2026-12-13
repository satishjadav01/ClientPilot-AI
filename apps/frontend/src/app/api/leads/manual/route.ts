import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function POST(request: Request) {
  const auth = request.headers.get('authorization');
  try {
    const body = await request.text();
    const res = await fetch(`${BACKEND_URL}/api/leads/manual`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(auth ? { authorization: auth } : {}),
      },
      body,
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Lead service unavailable.' }, { status: 503 });
  }
}
