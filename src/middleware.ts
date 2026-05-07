import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

export default withAuth(
  function middleware(req) {
    const { token } = (req as any).nextauth;
    const url = req.nextUrl;

    // Force users with mustChangePassword to /change-password before anything else.
    if (
      token?.mustChangePassword &&
      !url.pathname.startsWith('/change-password') &&
      !url.pathname.startsWith('/api/auth') &&
      !url.pathname.startsWith('/_next') &&
      !url.pathname.startsWith('/api/me')
    ) {
      const redirect = new URL('/change-password', req.url);
      return NextResponse.redirect(redirect);
    }
    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => Boolean(token),
    },
    pages: { signIn: '/login' },
  }
);

export const config = {
  matcher: [
    // Protect everything except auth, login, and public assets.
    '/((?!login|api/auth|_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/).*)',
  ],
};
