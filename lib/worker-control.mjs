import { AsyncLocalStorage } from "node:async_hooks"
import { headers, valid } from "./everyday-auth.mjs"

const scope = new AsyncLocalStorage()
export async function control(context, payload) {
    const secret = Netlify.env.get("ADMIN_SESSION_SECRET")
    const target = new URL("/api/automation", context?.site?.url || Netlify.env.get("URL"))
    if (!secret || target.protocol !== "https:") throw Error("Missing control configuration")
    const body = JSON.stringify(payload)
    const response = await fetch(target, {
        method: "POST",
        body,
        redirect: "error",
        headers: headers(secret, body),
        signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw Error("Automation control unavailable")
    return (await response.json()).ok === true
}

// Isolate simultaneous background requests. Fail closed immediately before every paid step.
export async function beforeInference() {
    const run = scope.getStore()
    if (!run || run.stopped || !(await run.check())) {
        if (run) run.stopped = true
        throw Error("Automation stopped")
    }
    run.calls++
}
export function recordUsage(usage) {
    const run = scope.getStore()
    if (run && Number.isFinite(usage?.total_tokens)) run.tokens = (run.tokens || 0) + usage.total_tokens
}
// One private database read per paid step, without another serverless invocation.
// A local file-store test uses the same signed controller as the dispatcher.
async function checkPermit(id, job, notify) {
    const base = Netlify.env.get("SUPABASE_URL")
    const key = Netlify.env.get("SUPABASE_SECRET_KEY")
    if (!base || !key) return notify("check")
    const url = new URL(base)
    if (
        url.protocol !== "https:" ||
        !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) ||
        url.port ||
        url.username ||
        url.password ||
        url.pathname !== "/" ||
        url.search ||
        url.hash
    )
        return false
    url.pathname = "/rest/v1/cms_records"
    url.search = new URLSearchParams({
        select: "collection,payload",
        or:
            "(and(collection.eq.automation,id.eq." +
            id +
            "),and(collection.eq.editorial-controls,id.eq.ai-writing))",
    }).toString()
    const r = await fetch(url, {
        headers: { apikey: key },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) return false
    const rows = await r.json()
    const current = rows.find((row) => row.collection === "automation")?.payload
    const master = rows.find((row) => row.collection === "editorial-controls")
    return (
        (!master || master.payload?.paused === false) &&
        current?.paused === false &&
        current.token === job &&
        current.phase === "running" &&
        current.until > Date.now()
    )
}
export function managed(ids, worker) {
    return async (request, context) => {
        const raw = await request.clone().text()
        if (!valid(Netlify.env.get("ADMIN_SESSION_SECRET"), request, raw))
            return new Response(null, { status: 403 })
        const { id, job } = JSON.parse(raw)
        if (!ids.includes(id) || !job) return
        const notify = (action, values = {}) => control(context, { action, id, job, ...values })
        if (!(await notify("begin"))) return
        const run = { calls: 0, check: () => checkPermit(id, job, notify).catch(() => false) }
        let result
        try {
            result = await scope.run(run, () => worker(request, context))
            if (run.stopped) throw Error("Automation stopped")
        } catch (error) {
            console.error("Automation interrupted", id, error?.name)
            result = {
                error: run.stopped
                    ? "Automation stopped"
                    : error?.status
                      ? "Provider request failed (" + error.status + ")"
                      : String(error?.message || "Job failed").slice(0, 150),
                message: "Stopped",
            }
        }
        await notify("complete", { ...result, calls: run.calls, tokens: run.tokens })
    }
}
