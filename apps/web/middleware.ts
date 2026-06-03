import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const protectedPaths = ["/dashboard", "/channels", "/tasks", "/profile", "/admin"];
const authPaths = ["/auth/login", "/auth/register", "/auth/forgot-password", "/auth/reset-password"];
const adminPaths = ["/admin"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Check if the path requires authentication
  const isProtectedPath = protectedPaths.some((path) => pathname.startsWith(path));
  const isAuthPath = authPaths.some((path) => pathname.startsWith(path));
  const isAdminPath = adminPaths.some((path) => pathname.startsWith(path));

  // Simple cookie-based check (real auth is verified server-side)
  const hasAuthCookie = request.cookies.has("session");

  // Protected routes: redirect to login if not authenticated
  if (isProtectedPath && !hasAuthCookie) {
    const loginUrl = new URL("/auth/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Auth routes: redirect to dashboard if already authenticated
  if (isAuthPath && hasAuthCookie) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Admin routes: additional role check is done client-side
  // (middleware can't easily verify JWT roles without server-side logic)

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/channels/:path*",
    "/tasks/:path*",
    "/profile/:path*",
    "/admin/:path*",
    "/auth/:path*",
  ],
};
