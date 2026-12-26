import { managed } from "../../lib/worker-control.mjs"
import { refreshKenya } from "../../lib/kenya-briefings.mjs"
import { refreshFeed } from "../../lib/trending-worker.mjs"

export default managed(["trending", "pulse"], async (request) => {
    const { id, manual } = await request.json()
    const env = Object.fromEntries(
        ["OPENAI_API_KEY", "TRENDING_AI_MODEL", "OPENAI_BASE_URL", "SUPABASE_URL", "SUPABASE_SECRET_KEY"].map(
            (key) => [key, Netlify.env.get(key) || process.env[key]],
        ),
    )
    Object.assign(env, { useGateway: true, managed: true, force: manual })
    if (id === "pulse") {
        const result = await refreshKenya(env)
        if (typeof result === "string") return { message: result }
        return {
            success: result.verified > 0,
            message: result.verified + " verified",
            error: result.failed ? result.failed + " events failed" : undefined,
        }
    }
    const result = await refreshFeed(env)
    return {
        success: result.status === "updated",
        message: result.status,
        error: result.status === "not-configured" ? result.status : undefined,
    }
})
export const config = { background: true }
