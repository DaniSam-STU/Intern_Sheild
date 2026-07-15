import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifySessionToken } from '@/lib/utils/admin-auth';

// Protects everything under /admin (the panel UI) and /api/admin (the
// panel's own API routes). The login page/endpoint themselves are excluded
// so there's somewhere to actually authenticate from.
//
// Named `proxy` (not `middleware`) — Next.js 16 renamed the file
// convention from middleware.ts to proxy.ts; the old name is deprecated.
// Proxy defaults to the Node.js runtime (unlike old Edge-runtime
// Middleware), which is required here since verifySessionToken uses
// Node's `crypto` module.
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isLoginPage = pathname === '/admin/login';
  const isLoginApi = pathname === '/api/admin/login';
  if (isLoginPage || isLoginApi) {
    return NextResponse.next();
  }

  const token = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const authed = verifySessionToken(token);

  if (!authed) {
    if (pathname.startsWith('/api/admin')) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }
    const loginUrl = new URL('/admin/login', req.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};
