import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, LOCALE_COOKIE } from "@/i18n/config";

function negotiate(request: NextRequest): string {
  const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(cookie)) return cookie;
  const accept = request.headers.get("accept-language") ?? "";
  const primary = accept.split(",")[0]?.trim().toLowerCase() ?? "";
  if (primary.startsWith("it")) return "it";
  if (primary.startsWith("en")) return "en";
  return defaultLocale;
}

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set("content-language", negotiate(request));
  response.headers.append("vary", "Accept-Language");
  response.headers.append("vary", "Cookie");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
