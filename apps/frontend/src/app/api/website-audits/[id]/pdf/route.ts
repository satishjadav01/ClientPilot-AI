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
      `${BACKEND_URL}/api/website-audits/${encodeURIComponent(id)}/export/pdf`,
      {
        cache: 'no-store',
        headers: auth ? { authorization: auth } : undefined,
      }
    );
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: res.status,
      headers: {
        'content-type': res.headers.get('content-type') ?? 'application/pdf',
        'content-disposition':
          res.headers.get('content-disposition') ?? `attachment; filename="website-audit-${id}.pdf"`,
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: 'PDF export failed.' }, { status: 503 });
  }
}
