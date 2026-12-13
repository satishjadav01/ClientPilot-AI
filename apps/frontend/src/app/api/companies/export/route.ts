import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/companies/export/csv?${searchParams.toString()}`, {
      cache: 'no-store',
      headers: auth ? { authorization: auth } : undefined,
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: {
        'content-type': res.headers.get('content-type') ?? 'text/csv; charset=utf-8',
        'content-disposition':
          res.headers.get('content-disposition') ?? 'attachment; filename="clientpilot-companies.csv"',
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Export failed.' }, { status: 503 });
  }
}
