import { NextResponse, type NextRequest } from "next/server";

// Runs before a page is served. Without a session cookie you go to /login;
// with one, /login and /register send you to the board.
// (The API still checks the token properly on every request; this only saves a wasted page load.)
const PUBLIC = ["/login", "/register"];

export function proxy(request: NextRequest) {
  const signedIn = request.cookies.has("applytrack_session");
  const isPublic = PUBLIC.includes(request.nextUrl.pathname);

  if (!signedIn && !isPublic) return NextResponse.redirect(new URL("/login", request.url));
  if (signedIn && isPublic) return NextResponse.redirect(new URL("/", request.url));
  return NextResponse.next();
}

export const config = {
  // Skip API calls, Next.js internals and files like favicon.ico.
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
