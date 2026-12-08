// Page requests without a session cookie go to /login?next=<path>
// (docs/design/screens/login.md). Only the cookie's presence is checked here;
// pages validate the session itself, and /api/* is left to requireSession.
import { SESSION_COOKIE } from "@pocket/shared";
import { type NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/login" || request.cookies.get(SESSION_COOKIE)?.value) {
    return NextResponse.next();
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    // Everything but the API, Next's own assets and files with an extension
    // (public/ and the metadata icons).
    "/((?!api/|_next/static/|_next/image|.*\\.[^/]+$).*)",
  ],
};
