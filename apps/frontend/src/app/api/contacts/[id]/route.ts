import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/contacts/${id}`, {
      cache: 'no-store',
      headers: auth ? { authorization: auth } : undefined,
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to load contact details.' }, { status: 503 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/contacts/${id}`, {
      method: 'DELETE',
      headers: auth ? { authorization: auth } : undefined,
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to delete contact.' }, { status: 503 });
  }
}
