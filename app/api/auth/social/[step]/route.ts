import { createHash, randomBytes } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { audit, currentUser, emailId } from "@/lib/accounts"
import { claim, getRecord, saveRecord } from "@/lib/platform-store"
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS } from "@/lib/auth"
import type { User } from "@/lib/permissions"

const OAUTH_COOKIE = "techhub_oauth"
const SUPPORTED_PROVIDERS = ["google", "x"] as const
type SocialProvider = (typeof SUPPORTED_PROVIDERS)[number]

function isSocialProvider(value: string): value is SocialProvider {
    return (SUPPORTED_PROVIDERS as readonly string[]).includes(value)
}

function resolveOrigin(req: NextRequest): string {
    const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim()
    if (configured) {
        try {
            return new URL(configured).origin
        } catch {
            // Fall through to request origin.
        }
    }
    return req.nextUrl.origin || "https://mytechhub.online"
}

function safeNextPath(value: string | null | undefined): string {
    if (!value || typeof value !== "string") return "/account"
    const trimmed = value.trim()
    if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
        return "/account"
    }
    return trimmed
}

function cookieFlags(origin: string) {
    return {
        httpOnly: true,
        secure: origin.startsWith("https://"),
        sameSite: "lax" as const,
        path: "/api/auth/social",
    }
}

function parseOAuthCookie(raw?: string): { provider: SocialProvider; verifier: string; next: string } | null {
    if (!raw) return null
    try {
        const decoded = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"))
        if (
            decoded &&
            isSocialProvider(decoded.provider) &&
            typeof decoded.verifier === "string" &&
            decoded.verifier.length >= 32
        ) {
            return {
                provider: decoded.provider,
                verifier: decoded.verifier,
                next: safeNextPath(decoded.next),
            }
        }
    } catch {
        // Legacy dot-delimited fallback ("google.<verifier>")
        const [provider, verifier] = raw.split(".")
        if (provider && isSocialProvider(provider) && verifier && verifier.length >= 32) {
            return { provider, verifier, next: "/account" }
        }
    }
    return null
}

async function isProviderEnabledViaAuthorize(base: URL, provider: SocialProvider): Promise<boolean> {
    try {
        const probeUrl = new URL("authorize", base)
        probeUrl.search = new URLSearchParams({ provider }).toString()
        const probe = await fetch(probeUrl, {
            method: "GET",
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
        })
        return probe.status >= 300 && probe.status < 400 && Boolean(probe.headers.get("location"))
    } catch {
        return false
    }
}

async function enabledProviders(base: URL, key?: string): Promise<SocialProvider[]> {
    if (!key) return []
    const response = await fetch(new URL("settings", base), {
        headers: { apikey: key },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) return []
    const settings = await response.json()
    const enabled: SocialProvider[] = []
    for (const provider of SUPPORTED_PROVIDERS) {
        if (settings.external?.[provider] === true) {
            enabled.push(provider)
        } else if (
            provider === "x" &&
            settings.external?.x === undefined &&
            (await isProviderEnabledViaAuthorize(base, "x"))
        ) {
            // Supabase GoTrue /auth/v1/settings omits the "x" key even when X (OAuth 2.0) is enabled.
            enabled.push("x")
        }
    }
    return enabled
}

async function recordLinkedProvider(userId: string, provider: SocialProvider) {
    const existing = await getRecord<{ providers?: string[] }>("social-links", userId).catch(() => null)
    const set = new Set<string>(Array.isArray(existing?.providers) ? existing.providers : [])
    set.add(provider)
    await saveRecord("social-links", userId, { providers: [...set], updatedAt: new Date().toISOString() })
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ step: string }> }) {
    const origin = resolveOrigin(req)
    const flags = cookieFlags(origin)

    function finish(issue?: string, targetPath = "/account") {
        const destination = new URL(safeNextPath(targetPath), origin)
        if (issue) destination.searchParams.set("social", issue)
        const response = NextResponse.redirect(destination)
        response.cookies.set(OAUTH_COOKIE, "", { ...flags, maxAge: 0 })
        response.headers.set("Cache-Control", "no-store")
        return response
    }

    try {
        const supabaseUrl = process.env.SUPABASE_URL
        const key = process.env.SUPABASE_SECRET_KEY
        const { step } = await params

        if (step === "providers") {
            if (!supabaseUrl || !key) {
                return NextResponse.json(
                    { providers: [], configured: false },
                    { headers: { "Cache-Control": "no-store" } }
                )
            }
            const base = new URL("/auth/v1/", supabaseUrl)
            const providers = await enabledProviders(base, key)
            return NextResponse.json(
                { providers, configured: true },
                { headers: { "Cache-Control": "no-store" } }
            )
        }

        if (!supabaseUrl || !key) return finish("unavailable")
        const base = new URL("/auth/v1/", supabaseUrl)
        const headers = { apikey: key, "Content-Type": "application/json" }

        if (isSocialProvider(step)) {
            const active = await enabledProviders(base, key)
            if (!active.includes(step)) return finish("unavailable")

            const verifier = randomBytes(48).toString("base64url")
            const next = safeNextPath(req.nextUrl.searchParams.get("next"))
            const authorizeUrl = new URL("authorize", base)
            const query = new URLSearchParams({
                provider: step,
                redirect_to: new URL("/api/auth/social/callback", origin).href,
                code_challenge: createHash("sha256").update(verifier).digest("base64url"),
                code_challenge_method: "s256",
            })
            if (step === "google") {
                query.set("scopes", "email profile")
            }
            authorizeUrl.search = query.toString()

            const statePayload = Buffer.from(
                JSON.stringify({ provider: step, verifier, next })
            ).toString("base64url")

            const response = NextResponse.redirect(authorizeUrl)
            response.cookies.set(OAUTH_COOKIE, statePayload, { ...flags, maxAge: 600 })
            response.headers.set("Cache-Control", "no-store")
            return response
        }

        if (step !== "callback") return finish("failed")

        const oauthError = req.nextUrl.searchParams.get("error")
        if (oauthError) {
            return finish(oauthError === "access_denied" ? "cancelled" : "failed")
        }

        const oauthState = parseOAuthCookie(req.cookies.get(OAUTH_COOKIE)?.value)
        const code = req.nextUrl.searchParams.get("code")
        if (!code || !oauthState) return finish("cancelled")

        const { provider, verifier, next } = oauthState
        const exchange = await fetch(new URL("token?grant_type=pkce", base), {
            method: "POST",
            redirect: "error",
            headers,
            body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
        })
        if (!exchange.ok) return finish("failed")

        const { user: external } = await exchange.json()
        const identity = external?.identities?.find(
            (i: { provider: string }) => i.provider === provider
        )?.identity_data

        const subjectId = identity?.sub || identity?.provider_id
        const emailValue = identity?.email || external?.email
        const verifiedEmail =
            identity?.email_verified === true ||
            identity?.email_verified === "true" ||
            Boolean(external?.email_confirmed_at)

        if (!subjectId || !emailValue || !verifiedEmail) {
            return finish("unverified")
        }

        const email = String(emailValue).trim().toLowerCase()
        const id = emailId(email)
        const identityKey = emailId(`${provider}:${subjectId}`)
        const linked = await getRecord<{ id: string }>("social-identities", identityKey)
        const signedIn = await currentUser()

        let user = await getRecord<User>("users", linked?.id || id)
        let justConnected = false

        if (!linked) {
            if (signedIn) {
                // Authenticated user explicitly connecting a social provider.
                if (user && user.id !== signedIn.id) {
                    return finish("conflict")
                }
                if (signedIn.status !== "active") return finish("unavailable")
                if (!(await claim("social-identities", identityKey, { id: signedIn.id, provider }))) {
                    return finish("conflict")
                }
                user = signedIn
                justConnected = true
                await recordLinkedProvider(user.id, provider)
                await audit(user.id, "auth.social.link", provider)
            } else {
                // Unauthenticated sign-in: never silently link to an existing password account.
                if (user) return finish("link")
                if ((await getRecord<{ registration?: boolean }>("config", "publishing"))?.registration === false) {
                    return finish("unavailable")
                }
                const now = new Date().toISOString()
                const displayName = String(
                    identity?.full_name ||
                        identity?.name ||
                        identity?.user_name ||
                        identity?.preferred_username ||
                        email.split("@")[0] ||
                        "Reader"
                )
                    .trim()
                    .slice(0, 100)
                user = {
                    id,
                    email,
                    name: displayName,
                    role: "reader",
                    status: "active",
                    passwordHash: "",
                    sessionVersion: 1,
                    emailVerifiedAt: now,
                    createdAt: now,
                    subscribed: false,
                }
                if (!(await claim("users", id, user))) return finish("link")
                if (!(await claim("social-identities", identityKey, { id, provider }))) {
                    return finish("failed")
                }
                await recordLinkedProvider(user.id, provider)
                await audit(user.id, "auth.social.register", provider)
            }
        } else {
            if (!user || user.status !== "active") return finish("unavailable")
            await recordLinkedProvider(user.id, provider).catch(() => {})
            await audit(user.id, "auth.social.login", provider).catch(() => {})
        }

        if (!user || user.status !== "active") return finish("unavailable")

        const response = finish(justConnected ? "connected" : undefined, next)
        response.cookies.set(
            SESSION_COOKIE,
            await createSessionToken(user.id, user.sessionVersion),
            {
                httpOnly: true,
                secure: origin.startsWith("https://"),
                sameSite: "lax",
                path: "/",
                maxAge: SESSION_MAX_AGE_SECONDS,
            }
        )
        return response
    } catch {
        return finish("unavailable")
    }
}
