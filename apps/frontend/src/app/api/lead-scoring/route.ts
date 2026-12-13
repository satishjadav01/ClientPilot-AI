import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(request: Request) {
  const { search } = new URL(request.url);
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/lead-scoring${search}`, {
      cache: 'no-store',
      headers: auth ? { authorization: auth } : undefined,
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json({ success: true, data: { items: [], total: 0, page: 1, limit: 20 } });
  }
}
