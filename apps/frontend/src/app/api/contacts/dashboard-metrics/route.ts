import { NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:4000';

export async function GET(request: Request) {
  const auth = request.headers.get('authorization');
  try {
    const res = await fetch(`${BACKEND_URL}/api/contacts/dashboard-metrics`, {
      cache: 'no-store',
      headers: auth ? { authorization: auth } : undefined,
    });
    const json = await res.json();
    return NextResponse.json(json, { status: res.status });
  } catch {
    return NextResponse.json(
      {
        success: true,
        data: {
          totalDiscoveredEmails: 0,
          verifiedBusinessEmails: 0,
          unverifiedEmails: 0,
          invalidEmails: 0,
          totalDiscoveredPhones: 0,
          verifiedPhoneRecords: 0,
          companiesWithContacts: 0,
          companiesWithoutContacts: 0,
        },
      },
      { status: 200 }
    );
  }
}
