import { authorized } from "@/lib/accounts"
import { requireAdmin, PRIVATE_RESPONSE_HEADERS, revalidateSite } from "@/lib/api"
import { readSections, updateSection } from "@/lib/sections"
import { RecordConflict } from "@/lib/platform-store"
const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: PRIVATE_RESPONSE_HEADERS })
export async function GET() {
    if (!(await authorized("settings.manage"))) return json({ error: "Access denied" }, 403)
    return json(await readSections())
}
export async function PUT(request: Request) {
    const denied = await requireAdmin("settings.manage")
    if (denied) return denied
    try {
        const { id, value, version } = await request.json()
        const doc = await updateSection(id, value, version)
        revalidateSite()
        return json(doc)
    } catch (e) {
        return json(
            { error: e instanceof RecordConflict ? e.message : "Check the section fields and try again." },
            e instanceof RecordConflict ? 409 : 400,
        )
    }
}
