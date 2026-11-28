import { signWorkerRequest } from "../../lib/indexnow/worker-auth.mjs"

export default async function scheduleIndexNow(_request, context) {
    const secret = Netlify.env.get("ADMIN_SESSION_SECRET")
    const origin = "https://mytechhub.online"
    if (!secret || Netlify.env.get("INDEXNOW_ENABLED") !== "true" || new URL(context.site.url).origin !== origin) {
        return new Response(null, { status: 204 })
    }
    const timestamp = String(Date.now())
    const response = await fetch(`${origin}/api/indexnow/worker`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(23_000),
        headers: {
            Origin: origin,
            "x-indexnow-time": timestamp,
            "x-indexnow-signature": signWorkerRequest(secret, timestamp),
        },
    })
    if (!response.ok) throw new Error(`IndexNow worker failed with HTTP ${response.status}.`)
    return new Response(null, { status: 204 })
}

export const config = { schedule: "*/5 * * * *" }
