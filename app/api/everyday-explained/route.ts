import { cleanEverydayCopy } from "@/lib/everyday-copy"
import { aiWritingPaused } from "@/lib/ai-writing"
import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { authorized } from "@/lib/accounts"
import { requireAdmin, PRIVATE_RESPONSE_HEADERS } from "@/lib/api"
import { acquire, transition } from "@/lib/publishing-job"
import { RecordConflict, getRecord, saveRecord } from "@/lib/platform-store"
import { getSiteUrl } from "@/lib/site"
import { headers, valid } from "@/lib/everyday-auth.mjs"
import { desk, change, publish, readStory, today, editionPath, validate, validateWorkingDraft, type Story } from "@/lib/everyday"

export const dynamic = "force-dynamic"
const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: PRIVATE_RESPONSE_HEADERS })
const collection = "everyday"
function refresh(slug: string) {
    revalidatePath("/")
    revalidatePath("/how-stuff-works")
    revalidatePath("/how-stuff-works/everyday-explained")
    revalidatePath(editionPath(slug))
    revalidatePath("/sitemap.xml")
}
export async function GET(request: Request) {
    if (!(await authorized("homepage.manage"))) return json({ error: "Access denied" }, 403)
    const state = await desk(),
        slug = new URL(request.url).searchParams.get("slug")
    if (slug) {
        const entry = state.editions.find((e) => e.slug === slug)
        return entry ? json(await readStory(entry)) : json({ error: "Article unavailable" }, 404)
    }
    const draft = await getRecord<Story>(collection, "draft")
    return json({
        state,
        draft: draft ? cleanEverydayCopy(draft) : null,
        status: await getRecord(collection, "status"),
    })
}
export async function POST(request: Request) {
    try {
        const raw = await request.text()
        if (raw.length > 90000) return json({ error: "Request too large" }, 413)
        const secret = process.env.ADMIN_SESSION_SECRET
        const internal = valid(secret, request, raw)
        if (!internal) {
            const denied = await requireAdmin("homepage.manage")
            if (denied) return denied
        }
        const input = JSON.parse(raw),
            state = await desk(),
            day = today()
        const status = (message: string) =>
            saveRecord(collection, "status", { message, at: new Date().toISOString() })
        if (internal) {
            const daily = input.mode === "daily"
            const slot = daily ? "publisher" : "draft-worker"
            if (input.action === "start") {
                if (await aiWritingPaused()) return json({ skip: true, reason: "AI writing is paused" })
                if (daily && (state.paused || state.pinUntil >= day || state.lastDay === day))
                    return json({ skip: true })
                const token = await acquire(collection, slot)
                if (!token) return json({ skip: true })
                await status("Research in progress")
                return json({
                    token,
                    date: day,
                    version: state.recordVersion,
                    titles: state.editions.map((e) => e.title),
                })
            }
            if (input.action === "failed") {
                await transition(collection, slot, input.token, "failed")
                await status(input.reason || "Daily generation failed")
                return json({ ok: true })
            }
            if (input.action !== "finish") return json({ error: "Unknown worker action" }, 400)
            validate(input.story)
            input.story = cleanEverydayCopy(input.story)
            if (state.recordVersion !== input.version || day !== input.date)
                return json({ error: "Editorial state changed" }, 409)
            if (
                state.editions.some(
                    (e) =>
                        e.slug === input.story.slug ||
                        e.title.toLowerCase() === input.story.title.trim().toLowerCase(),
                )
            )
                throw Error("Topic already published")
            await transition(collection, slot, input.token, "committing")
            if (daily) {
                if (state.paused || state.pinUntil >= day || state.lastDay === day)
                    return json({ skip: true })
                await publish(state, input.story)
                refresh(input.story.slug)
            } else await saveRecord(collection, "draft", input.story)
            await transition(collection, slot, input.token, "finished")
            await status(daily ? "Daily edition published" : "Generated draft ready for review")
            return json({ ok: true })
        }
        if (input.version !== state.recordVersion)
            return json({ error: "The desk changed. Reload before continuing." }, 409)
        switch (input.action) {
            case "generate": {
                if (await aiWritingPaused()) return json({ error: "AI writing is paused in the dashboard." }, 409)
                if (!secret) throw Error("Missing worker configuration")
                const body = JSON.stringify({ mode: "draft", job: randomUUID() })
                const response = await fetch(
                    new URL("/.netlify/functions/everyday-background", getSiteUrl()),
                    { method: "POST", redirect: "error", headers: headers(secret, body), body },
                )
                if (!response.ok) throw Error("Background job unavailable")
                break
            }
            case "pause":
                await change(state, { ...state, paused: !state.paused })
                break
            case "draft":
                await saveRecord(collection, "draft", validateWorkingDraft(input.story))
                break
            case "edit":
            case "publish":
                if (input.confirm !== true) throw Error("Confirm publication")
                await publish(state, input.story, input.action === "edit")
                refresh(input.story.slug)
                break
            case "pin":
                if (
                    input.confirm !== true ||
                    !state.editions.some((e) => e.slug === input.slug) ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(input.until) ||
                    input.until < day
                )
                    throw Error("Select an edition and a future pin expiry.")
                await change(state, { ...state, active: input.slug, pinUntil: input.until })
                refresh(input.slug)
                break
            case "remove": {
                const editions = state.editions.filter((e) => e.slug !== input.slug)
                if (input.confirm !== true || !editions.length || editions.length === state.editions.length)
                    throw Error("Publish a replacement before removing the last edition.")
                await change(state, {
                    ...state,
                    editions,
                    active: state.active === input.slug ? editions[0].slug : state.active,
                    pinUntil: state.active === input.slug ? "" : state.pinUntil,
                })
                refresh(input.slug)
                break
            }
            default:
                return json({ error: "Unknown action" }, 400)
        }
        return json({ ok: true })
    } catch (e) {
        if (e instanceof RecordConflict) return json({ error: "Stale job" }, 409)
        return json({ error: e instanceof Error ? e.message : "Operation failed" }, 400)
    }
}
