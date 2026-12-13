import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(request: Request) {
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/jobs`, {
      cache: 'no-store',
      headers: auth ? { authorization: auth } : undefined,
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json({ success: true, data: [] }, { status: 200 });
  }
}

export async function POST(request: Request) {
  const auth = request.headers.get('authorization');
  try {
    const body = await request.json();
    const res = await fetch(`${BACKEND_URL}/api/jobs/discovery`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(auth ? { authorization: auth } : {}),
      },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Backend API is unreachable. Start backend and PostgreSQL first.' },
      { status: 503 }
    );
  }
}
