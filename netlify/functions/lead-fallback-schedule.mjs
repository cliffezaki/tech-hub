import { headers } from "../../lib/everyday-auth.mjs"

async function leadFallbackSchedule(_request, context) {
    const secret = Netlify.env.get("ADMIN_SESSION_SECRET")
    if (!secret) throw new Error("ADMIN_SESSION_SECRET is not configured")
    const siteUrl = context?.site?.url || Netlify.env.get("URL") || "https://mytechhub.online"
    const body = JSON.stringify({ trigger: "schedule" })
    const target = new URL("/.netlify/functions/lead-fallback-background", siteUrl)
    console.log("[lead-fallback-schedule] Checking 72-hour homepage Lead Story freshness:", target.href)
    const response = await fetch(target, {
        method: "POST",
        redirect: "error",
        headers: {
            ...headers(secret, body),
            origin: target.origin,
        },
        body,
    })
    if (!response.ok) {
        const detail = await response.text().catch(() => "")
        console.error("[lead-fallback-schedule] Background job rejected:", response.status, detail.slice(0, 300))
        throw new Error(`Lead fallback job was not accepted (${response.status})`)
    }
    console.log("[lead-fallback-schedule] Check accepted:", response.status)
}

export default leadFallbackSchedule
export const config = { schedule: "*/15 * * * *" }
