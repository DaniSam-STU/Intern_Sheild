import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  checkAdminPassword,
  createSessionToken,
  isAdminPanelConfigured,
} from '@/lib/utils/admin-auth';

export async function POST(req: NextRequest) {
  if (!isAdminPanelConfigured()) {
    return NextResponse.json(
      { error: 'Admin panel is not configured. Set ADMIN_PASSWORD in your environment variables.' },
      { status: 503 }
    );
  }

  let password: string;
  try {
    const body = await req.json();
    password = String(body.password ?? '');
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  if (!checkAdminPassword(password)) {
    // Deliberately generic message — don't confirm/deny whether ADMIN_PASSWORD
    // itself is set beyond the 503 case above, and don't hint at length/format.
    return NextResponse.json({ error: 'Incorrect password' }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60,
  });
  return response;
}
