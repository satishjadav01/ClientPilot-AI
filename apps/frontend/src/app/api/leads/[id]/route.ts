import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

async function proxyLeadById(request: Request, id: string) {
  const auth = request.headers.get('authorization');
  const contentType = request.headers.get('content-type');
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const body = hasBody ? await request.text() : undefined;

  try {
    const res = await fetch(`${BACKEND_URL}/api/leads/${encodeURIComponent(id)}`, {
      method: request.method,
      cache: 'no-store',
      headers: {
        ...(auth ? { authorization: auth } : {}),
        ...(contentType ? { 'content-type': contentType } : {}),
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyLeadById(request, id);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return proxyLeadById(request, id);
}
