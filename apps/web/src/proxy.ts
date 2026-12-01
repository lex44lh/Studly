import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const framePolicy = "frame-ancestors 'self' https://web.telegram.org";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(24).toString("base64");
  const scriptSources = ["'self'", "https://telegram.org", `'nonce-${nonce}'`, "'strict-dynamic'"];
  if (process.env.NODE_ENV === "development") scriptSources.push("'unsafe-eval'");

  const policy = [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://telegram.org",
    "form-action 'self'",
    "object-src 'none'",
    "base-uri 'self'",
  ].join("; ");

  const headers = new Headers(request.headers);
  const reportOnly = process.env.STUDLY_CSP_REPORT_ONLY === "1";
  const activePolicy = reportOnly ? policy : `${policy}; ${framePolicy}`;
  headers.set("x-studly-nonce", nonce);
  // Next.js reads this request header to nonce its own framework and hydration scripts.
  headers.set("Content-Security-Policy", activePolicy);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set(reportOnly ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", activePolicy);
  return response;
}

export const config = {
  matcher: "/((?!api(?:/|$)|_next/|favicon\\.ico$|robots\\.txt$|icon\\.svg$|\\.well-known/).*)",
};
