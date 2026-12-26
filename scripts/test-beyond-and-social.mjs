import assert from "node:assert/strict"
import crypto from "node:crypto"
import { readFile } from "node:fs/promises"
import vm from "node:vm"
import ts from "typescript"

function loadTs(source, imports, extraGlobals = {}) {
    const exports = {}
    const code = ts.transpileModule(source, {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022,
            esModuleInterop: true,
        },
    }).outputText
    vm.runInNewContext(code, {
        exports,
        Buffer,
        URL,
        URLSearchParams,
        Request,
        Response,
        Headers,
        AbortSignal,
        TextEncoder,
        TextDecoder,
        crypto: globalThis.crypto,
        console,
        process,
        require(name) {
            if (name === "server-only") return {}
            if (name in imports) return imports[name]
            throw new Error(`Unexpected import: ${name}`)
        },
        ...extraGlobals,
    })
    return exports
}

// 1. Test Beyond the Headlines selection across all sections/categories
const contentMod = loadTs(await readFile("lib/content.ts", "utf8"), {
    react: { cache: (fn) => fn },
    "@/lib/placement-store": {},
    "@/lib/placements": {},
    "@/lib/everyday": {},
    "@/lib/article-visibility": {},
    "@/lib/store": {},
    "@/lib/builtin-pages": {},
    "@/lib/types": { SECTION_META: {} },
})

const lead = {
    id: "lead-1",
    title: "Lead Story",
    href: "/news/lead-story",
    section: "news",
    category: "News",
    publishedAt: "2026-12-09T12:00:00Z",
}

const pool = [
    lead,
    { id: "a1", title: "Review Story", href: "/reviews/phone-a", section: "reviews", category: "Phones", publishedAt: "2026-12-09T11:00:00Z" },
    { id: "a2", title: "Everyday Edition", href: "/how-stuff-works/everyday-explained/wifi", section: "how-stuff-works", category: "Everyday Explained", publishedAt: "2026-12-09T10:00:00Z" },
    { id: "a3", title: "Kenya Tech", href: "/tech-kenya/mpesa-api", section: "tech-kenya", category: "Fintech", publishedAt: "2026-12-09T09:00:00Z" },
    { id: "a4", title: "How To Guide", href: "/how-to/passkeys", section: "how-to", category: "Security", publishedAt: "2026-12-09T08:00:00Z" },
    { id: "a5", title: "Older News", href: "/news/older", section: "news", category: "News", publishedAt: "2026-12-08T08:00:00Z" },
    // Duplicate of a1
    { id: "a1", title: "Review Story Duplicate", href: "/reviews/phone-a", section: "reviews", category: "Phones", publishedAt: "2026-12-09T11:30:00Z" },
]

const selected = contentMod.selectBeyondTheHeadlines(lead, pool, 4)
assert.equal(selected.length, 4)
assert.deepEqual(
    Array.from(selected, (a) => a.id),
    ["a1", "a2", "a3", "a4"],
    "Should pick 4 newest articles across all sections, excluding lead and duplicates"
)
assert.equal(contentMod.selectBeyondTheHeadlines(lead, [lead, pool[1], pool[2]], 4).length, 2, "Should handle < 4 gracefully")
assert.equal(contentMod.selectBeyondTheHeadlines(lead, [lead], 4).length, 0, "Should return empty when only lead exists")
console.log("PASS: Beyond the Headlines selects 4 newest eligible articles across sections, excludes lead/duplicates, handles sparse pools.")

// 2. Test proxy.ts allows signed Everyday Explained worker POSTs without Origin while blocking unsigned ones
const securityMod = loadTs(await readFile("lib/request-security.ts", "utf8"), {})
const proxyMod = loadTs(await readFile("proxy.ts", "utf8"), {
    "next/server": {
        NextResponse: {
            next: () => ({ type: "next", status: 200 }),
            redirect: (url) => ({ type: "redirect", status: 307, url: String(url) }),
            json: (data, init = {}) => ({ type: "json", status: init.status || 200, data }),
        },
    },
    "@/lib/request-security": securityMod,
    "@/lib/auth": { readSession: async () => null, SESSION_COOKIE: "techhub_session" },
})

const makeNextReq = (pathname, method, headers = {}) => ({
    method,
    url: `https://mytechhub.online${pathname}`,
    nextUrl: { pathname },
    headers: new Headers({ host: "mytechhub.online", ...headers }),
    cookies: { get: () => undefined },
})

const signedEveryday = await proxyMod.default(
    makeNextReq("/api/everyday-explained", "POST", {
        "x-edition-time": String(Date.now()),
        "x-edition-mac": "a".repeat(64),
    })
)
assert.equal(signedEveryday.type, "next", "Signed Everyday Explained worker request without Origin must pass proxy")

const unsignedEveryday = await proxyMod.default(makeNextReq("/api/everyday-explained", "POST"))
assert.equal(unsignedEveryday.status, 403, "Unsigned POST without Origin must still be rejected with 403")

const crossOriginOther = await proxyMod.default(
    makeNextReq("/api/articles", "POST", { origin: "https://evil.example" })
)
assert.equal(crossOriginOther.status, 403, "Cross-origin POST to other API routes must be rejected with 403")
console.log("PASS: proxy.ts permits HMAC-signed Everyday Explained worker requests while preserving CSRF origin protection.")

// 3. Test Google & Apple social OAuth route (providers, PKCE start, callback, account creation, duplicate/linking protection, cancellation)
const records = new Map()
const audits = []
let currentSignedIn = null
const authMod = loadTs(await readFile("lib/auth.ts", "utf8"), {})
process.env.ADMIN_SESSION_SECRET = "0123456789abcdef0123456789abcdef"
process.env.SUPABASE_URL = "https://mock.supabase.co"
process.env.SUPABASE_SECRET_KEY = "sb_secret_test"
process.env.NEXT_PUBLIC_SITE_URL = "https://mytechhub.online"

let mockExternalUser = null
let mockProviders = { google: true }
const mockFetch = async (url) => {
    const href = String(url)
    if (href.endsWith("/auth/v1/settings")) {
        return new Response(JSON.stringify({ external: mockProviders }), { status: 200 })
    }
    if (href.includes("/auth/v1/authorize?provider=x")) {
        return new Response(null, { status: 302, headers: { location: "https://x.com/i/oauth2/authorize" } })
    }
    if (href.includes("/auth/v1/token?grant_type=pkce")) {
        return new Response(JSON.stringify({ user: mockExternalUser }), { status: 200 })
    }
    return new Response("Not found", { status: 404 })
}

const makeResponse = (status, location = null, body = null) => {
    const cookieJar = new Map()
    const headers = new Headers()
    if (location) headers.set("location", String(location))
    return {
        status,
        body,
        headers,
        cookies: {
            set(name, value, opts) {
                cookieJar.set(name, { value, opts })
            },
            get(name) {
                return cookieJar.get(name)
            },
        },
        async json() {
            return body
        },
    }
}

const socialMod = loadTs(
    await readFile("app/api/auth/social/[step]/route.ts", "utf8"),
    {
        "node:crypto": crypto,
        "next/server": {
            NextResponse: {
                json: (data, init = {}) => makeResponse(init.status || 200, null, data),
                redirect: (url) => makeResponse(307, url),
            },
        },
        "@/lib/accounts": {
            audit: async (...args) => audits.push(args),
            currentUser: async () => currentSignedIn,
            emailId: (email) => crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex"),
        },
        "@/lib/platform-store": {
            getRecord: async (c, id) => records.get(`${c}:${id}`) || null,
            saveRecord: async (c, id, v) => {
                records.set(`${c}:${id}`, v)
                return v
            },
            claim: async (c, id, v) => {
                if (records.has(`${c}:${id}`)) return false
                records.set(`${c}:${id}`, v)
                return true
            },
        },
        "@/lib/auth": authMod,
    },
    { fetch: mockFetch }
)

const reqFor = (urlStr, cookieMap = {}) => {
    const url = new URL(urlStr)
    return {
        nextUrl: url,
        cookies: {
            get: (name) => (name in cookieMap ? { value: cookieMap[name] } : undefined),
        },
    }
}

// 3a. Providers discovery
const provRes = await socialMod.GET(reqFor("https://mytechhub.online/api/auth/social/providers"), {
    params: Promise.resolve({ step: "providers" }),
})
assert.deepEqual(Array.from((await provRes.json()).providers), ["google", "x"])

// 3b. Start Google OAuth
const startGoogle = await socialMod.GET(
    reqFor("https://mytechhub.online/api/auth/social/google?next=/reader"),
    { params: Promise.resolve({ step: "google" }) }
)
assert.equal(startGoogle.status, 307)
const googleLoc = new URL(startGoogle.headers.get("location"))
assert.equal(googleLoc.searchParams.get("provider"), "google")
assert.equal(googleLoc.searchParams.get("code_challenge_method"), "s256")
const oauthCookieVal = startGoogle.cookies.get("techhub_oauth")?.value
assert(oauthCookieVal, "OAuth PKCE cookie must be set")

// 3c. Callback creates new user and redirects to /reader with session cookie
mockExternalUser = {
    email_confirmed_at: "2026-12-09T00:00:00Z",
    identities: [
        {
            provider: "google",
            identity_data: {
                sub: "google-sub-123",
                email: "newreader@example.com",
                email_verified: true,
                full_name: "New Reader",
            },
        },
    ],
}
const cbNew = await socialMod.GET(
    reqFor("https://mytechhub.online/api/auth/social/callback?code=auth-code-1", {
        techhub_oauth: oauthCookieVal,
    }),
    { params: Promise.resolve({ step: "callback" }) }
)
assert.equal(cbNew.headers.get("location"), "https://mytechhub.online/reader")
assert(cbNew.cookies.get("techhub_session")?.value, "Session cookie must be set after social sign-in")

// 3d. Refuse insecure automatic account linking for pre-existing password user
const existingEmail = "existing@example.com"
const existingId = crypto.createHash("sha256").update(existingEmail).digest("hex")
records.set(`users:${existingId}`, {
    id: existingId,
    email: existingEmail,
    name: "Existing User",
    role: "reader",
    status: "active",
    passwordHash: "salt:hash",
    sessionVersion: 1,
})

const startX = await socialMod.GET(
    reqFor("https://mytechhub.online/api/auth/social/x"),
    { params: Promise.resolve({ step: "x" }) }
)
const xCookieVal = startX.cookies.get("techhub_oauth")?.value
mockExternalUser = {
    email_confirmed_at: "2026-12-09T00:00:00Z",
    identities: [
        {
            provider: "x",
            identity_data: {
                sub: "x-sub-999",
                email: existingEmail,
                email_verified: "true",
                user_name: "existing_reader",
            },
        },
    ],
}
const cbLinkBlocked = await socialMod.GET(
    reqFor("https://mytechhub.online/api/auth/social/callback?code=x-code-1", {
        techhub_oauth: xCookieVal,
    }),
    { params: Promise.resolve({ step: "callback" }) }
)
assert.equal(cbLinkBlocked.headers.get("location"), "https://mytechhub.online/account?social=link")
assert.equal(cbLinkBlocked.cookies.get("techhub_session"), undefined, "Must NOT sign in unlinked existing account")

// 3e. Explicit linking while signed in succeeds
currentSignedIn = records.get(`users:${existingId}`)
const cbLinked = await socialMod.GET(
    reqFor("https://mytechhub.online/api/auth/social/callback?code=x-code-2", {
        techhub_oauth: xCookieVal,
    }),
    { params: Promise.resolve({ step: "callback" }) }
)
assert.equal(cbLinked.headers.get("location"), "https://mytechhub.online/account?social=connected")
assert(cbLinked.cookies.get("techhub_session")?.value)

// 3f. Cancellation handling
currentSignedIn = null
const cbCancel = await socialMod.GET(
    reqFor("https://mytechhub.online/api/auth/social/callback?error=access_denied", {
        techhub_oauth: xCookieVal,
    }),
    { params: Promise.resolve({ step: "callback" }) }
)
assert.equal(cbCancel.headers.get("location"), "https://mytechhub.online/account?social=cancelled")

console.log("PASS: Google & X OAuth PKCE start, callback, new account, duplicate/auto-link protection, explicit linking, and cancellation.")
