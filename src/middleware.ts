import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  if (process.env.ALLOW_GUEST === '0' || request.cookies.has('ef_guest') || request.cookies.has('ef_session') || request.nextUrl.pathname === '/auth/callback') return NextResponse.next();
  const response = NextResponse.next();
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
  const secure = process.env.VERCEL === '1' || process.env.APP_URL?.startsWith('https://') || request.headers.get('x-forwarded-proto') === 'https' || request.nextUrl.protocol === 'https:';
  response.cookies.set('ef_guest', token, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 60 * 60 * 24 * 365 });
  return response;
}

export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'] };
