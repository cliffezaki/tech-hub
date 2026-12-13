import { headers } from "../../lib/everyday-auth.mjs"

async function everydaySchedule(_request, context) {
    const secret = Netlify.env.get("ADMIN_SESSION_SECRET")
    if (!secret) throw new Error("ADMIN_SESSION_SECRET is not configured")
    const siteUrl = context?.site?.url || Netlify.env.get("URL") || "https://mytechhub.online"
    const body = JSON.stringify({ mode: "daily" })
    const target = new URL("/.netlify/functions/everyday-background", siteUrl)
    console.log("[everyday-schedule] Triggering daily Everyday Explained job:", target.href)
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
        console.error("[everyday-schedule] Background job rejected:", response.status, detail.slice(0, 300))
        throw new Error(`Everyday Explained job was not accepted (${response.status})`)
    }
    console.log("[everyday-schedule] Daily job accepted:", response.status)
}

export default everydaySchedule

export const config = { schedule: "0 4,7,10,13,16,19 * * *" }
