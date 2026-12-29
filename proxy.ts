import { randomBytes } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"
import { originMatches } from "@/lib/request-security"
import { readSession, SESSION_COOKIE } from "@/lib/auth"
export default async function proxy(request: NextRequest) {
    if (
        request.nextUrl.pathname.startsWith("/admin") &&
        request.nextUrl.pathname !== "/admin/login" &&
        !(await readSession(request.cookies.get(SESSION_COOKIE)?.value))
    )
        return NextResponse.redirect(new URL("/account", request.url))
    const path = request.nextUrl.pathname
    const protectedPath = /^\/(admin|api)(\/|$)/.test(path)
    if (protectedPath && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
        const isSignedInternalWorker =
            ["/api/automation", "/api/everyday-explained", "/api/lead-fallback", "/api/ai-writing"].includes(request.nextUrl.pathname) &&
            Boolean(request.headers.get("x-edition-time")) &&
            Boolean(request.headers.get("x-edition-mac"))
        if (!isSignedInternalWorker) {
            const origin = request.headers.get("origin")
            if (!originMatches(origin, request.headers.get("host")))
                return NextResponse.json(
                    { error: "Request origin is not allowed." },
                    { status: 403 }
                )
        }
    }
    // Public HTML is already dynamically rendered. Give each response a fresh
    // unpredictable nonce rather than permitting every inline script.
    if (!protectedPath && !/^\/studio(\/|$)/.test(path) &&
        ["GET", "HEAD"].includes(request.method) &&
        !request.headers.has("rsc")) {
        const nonce = randomBytes(18).toString("base64")
        const csp = `script-src 'self' 'nonce-${nonce}'; frame-ancestors 'self'; base-uri 'self'; object-src 'none'`
        const requestHeaders = new Headers(request.headers)
        requestHeaders.set("x-techhub-csp-nonce", nonce)
        requestHeaders.set("Content-Security-Policy", csp)
        const response = NextResponse.next({ request: { headers: requestHeaders } })
        response.headers.set("Content-Security-Policy", csp)
        return response
    }
    // Never trust a client-supplied nonce on routes outside the HTML experiment.
    const requestHeaders = new Headers(request.headers)
    requestHeaders.delete("x-techhub-csp-nonce")
    return NextResponse.next({ request: { headers: requestHeaders } })
}
export const config = { matcher: [
    "/admin/:path*",
    "/api/:path*",
    {
        source: "/((?!api(?:/|$)|admin(?:/|$)|studio(?:/|$)|_next/|.*\\.[a-zA-Z0-9]+$).*)",
        missing: [
            { type: "header", key: "next-router-prefetch" },
            { type: "header", key: "purpose", value: "prefetch" },
        ],
    },
] }
