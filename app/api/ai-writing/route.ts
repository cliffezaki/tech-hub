import { authorized } from "@/lib/accounts"
import { PRIVATE_RESPONSE_HEADERS, requireAdmin } from "@/lib/api"
import { aiWritingPaused, setAiWritingPaused } from "@/lib/ai-writing"
import { valid } from "@/lib/everyday-auth.mjs"

export const dynamic = "force-dynamic"
const response = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: PRIVATE_RESPONSE_HEADERS })

async function status() {
    try {
        return response({ paused: await aiWritingPaused() })
    } catch {
        return response({ error: "AI writing status is unavailable." }, 503)
    }
}

export async function GET() {
    if (!(await authorized("settings.manage"))) return response({ error: "Access denied." }, 403)
    return status()
}

// Signed workers can only read the switch, never change it.
export async function POST(request: Request) {
    const body = await request.text()
    if (body !== '{"action":"ai-writing-status"}' || !valid(process.env.ADMIN_SESSION_SECRET, request, body))
        return response({ error: "Access denied." }, 403)
    return status()
}

export async function PUT(request: Request) {
    const denied = await requireAdmin("settings.manage")
    if (denied) return denied
    const data = await request.json().catch(() => null)
    if (typeof data?.paused !== "boolean") return response({ error: "Invalid AI writing state." }, 400)
    try {
        return response(await setAiWritingPaused(data.paused))
    } catch {
        return response({ error: "Could not save the AI writing setting." }, 503)
    }
}
