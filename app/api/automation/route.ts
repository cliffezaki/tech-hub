import { authorized } from "@/lib/accounts"
import { requireAdmin, PRIVATE_RESPONSE_HEADERS } from "@/lib/api"
import { valid } from "@/lib/everyday-auth.mjs"
import { configure, dispatch, ids, overview, tick, workerAction } from "@/lib/automation"
import { RecordConflict } from "@/lib/platform-store"

const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: PRIVATE_RESPONSE_HEADERS })
export async function GET() {
    if (!(await authorized("settings.manage"))) return json({ error: "Access denied" }, 403)
    return json(await overview())
}
export async function POST(request: Request) {
    try {
        const raw = await request.text()
        if (raw.length > 2048) return json({ error: "Request too large" }, 413)
        const data = JSON.parse(raw)
        if (valid(process.env.ADMIN_SESSION_SECRET, request, raw)) {
            if (data.action === "tick") {
                await tick()
                return json({ ok: true })
            }
            return json({ ok: ids.includes(data.id) && (await workerAction(data.id, data)) })
        }
        const denied = await requireAdmin("settings.manage")
        if (denied) return denied
        if (!ids.includes(data.id)) return json({ error: "Unknown workflow" }, 400)
        if (data.action === "save") await configure(data.id, data.version, data.paused, data.hours)
        else if (data.action === "run") {
            if (!(await dispatch(data.id, true)))
                return json({ error: "Paused, running or requested in the past 15 minutes." }, 409)
        } else return json({ error: "Invalid request" }, 400)
        return json(await overview())
    } catch (e) {
        return json(
            {
                error:
                    e instanceof RecordConflict
                        ? e.message
                        : "Operation unavailable. Check worker configuration and settings.",
            },
            e instanceof RecordConflict ? 409 : 400,
        )
    }
}
