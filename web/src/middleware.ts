import { NextResponse, type NextRequest } from "next/server";

/**
 * Route protection.
 *
 * This is a redirect convenience, NOT authentication. It only checks that an auth
 * cookie is present — it does not verify the JWT signature, because the signing
 * secret belongs to the Go backend and should not be duplicated into the edge
 * runtime. A forged cookie gets past this middleware and then fails on the first
 * API call, which is where authorisation actually lives.
 *
 * The value is in not rendering a private page shell to someone who is plainly not
 * signed in, and in sending them somewhere useful when they are not.
 */
const PROTECTED_PREFIXES = [
  // /home is the personalised, signed-in home (design slide 25). Anonymous visitors
  // belong on the landing page at /, which is what markets the product to them.
  "/home",
  "/cart",
  "/checkout",
  "/orders",
  "/bookings",
  "/passport",
  "/profile",
  "/pet-profile",
  "/admin",
];

/** Signed-in users have no reason to see these. */
const AUTH_ONLY_FOR_ANONYMOUS = ["/signin", "/signup"];

const AUTH_COOKIE = "pc_token";

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const hasToken = Boolean(req.cookies.get(AUTH_COOKIE)?.value);

  if (PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (!hasToken) {
      const url = req.nextUrl.clone();
      url.pathname = "/signin";
      url.search = "";
      // Preserve where they were going so sign-in can send them back, rather than
      // dumping everyone on /home.
      url.searchParams.set("next", pathname + search);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (hasToken && AUTH_ONLY_FOR_ANONYMOUS.includes(pathname)) {
    const url = req.nextUrl.clone();
    url.pathname = "/home";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // Skip Next internals and static files so the middleware does not run on every
  // asset request.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
