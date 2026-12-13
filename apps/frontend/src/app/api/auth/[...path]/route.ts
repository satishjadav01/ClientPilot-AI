import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

async function proxyAuth(request: Request, pathSegments: string[]) {
  const targetUrl = `${BACKEND_URL}/api/auth/${pathSegments.join('/')}`;
  const headers = new Headers();

  const auth = request.headers.get('authorization');
  if (auth) headers.set('authorization', auth);

  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);

  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);

  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const body = hasBody ? await request.text() : undefined;

  try {
    const backendRes = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: 'no-store',
    });

    const text = await backendRes.text();
    const responseHeaders = new Headers();
    responseHeaders.set('content-type', backendRes.headers.get('content-type') ?? 'application/json');

    const setCookie = backendRes.headers.get('set-cookie');
    if (setCookie) {
      responseHeaders.set('set-cookie', setCookie);
    }

    return new NextResponse(text, {
      status: backendRes.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Authentication service is unavailable.' },
      { status: 503 }
    );
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  return proxyAuth(request, path);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  return proxyAuth(request, path);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  return proxyAuth(request, path);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  return proxyAuth(request, path);
}
