import "server-only"
import { randomUUID } from "node:crypto"
import { aiWritingPaused } from "@/lib/ai-writing"
import { claim, getRecord, replaceRecord, RecordConflict } from "@/lib/platform-store"
import { desk } from "@/lib/everyday"
import { headers } from "@/lib/everyday-auth.mjs"
import { getSiteUrl } from "@/lib/site"

export const workflows = {
    lead: { name: "Homepage lead", hours: 72, worker: "lead-fallback" },
    trending: { name: "Trending Now", hours: 24, worker: "trending-refresh" },
    everyday: { name: "Everyday Explained", hours: 72, worker: "everyday" },
    pulse: { name: "Kenya Tech Pulse", hours: 4, worker: "trending-refresh" },
}
export type Workflow = keyof typeof workflows
export const ids = Object.keys(workflows) as Workflow[]
const hour = 3600000
const collection = "automation"
type Job = {
    recordVersion: number
    paused: boolean
    hours: number
    slot?: number
    attempted: number
    success: number
    until: number
    token: string
    phase: "idle" | "queued" | "running"
    message: string
    error?: string
    errorAt?: number
    tokens?: number
    calls?: number
    manual?: boolean
}
const time = (date?: string) => Date.parse(date || "") || 0
async function initial(id: Workflow): Promise<Job> {
    const job: Job = {
        recordVersion: 0,
        paused: false,
        hours: workflows[id].hours,
        attempted: 0,
        success: 0,
        until: 0,
        token: "",
        phase: "idle",
        message: "",
    }
    if (id === "everyday") {
        const state = await desk()
        job.paused = state.paused
        job.attempted = time(state.editions[0]?.published)
    } else if (id === "lead") {
        const state = await getRecord<{ lastAutoPublishedAt?: string; lastError?: string }>(
            "lead-fallback",
            "state",
        )
        job.success = time(state?.lastAutoPublishedAt)
        job.error = state?.lastError
    } else {
        const group = id === "trending" ? "trending" : "kenya-briefings"
        const [feed, attempt, processed, usage] = await Promise.all([
            getRecord<{ generatedAt?: string }>(group, "feed"),
            getRecord<{ at: number; status: string }>(group, "attempt"),
            getRecord<{ checkedAt?: string }>(group, "processed"),
            getRecord<{ calls: { inputTokens: number; outputTokens: number }[] }>(group, "usage"),
        ])
        job.success = time(feed?.generatedAt)
        job.attempted = Math.max(attempt?.at || 0, time(processed?.checkedAt))
        if (attempt?.status === "failed") job.error = "Previous refresh failed"
        job.tokens = usage?.calls?.reduce((n, c) => n + c.inputTokens + c.outputTokens, 0)
    }
    return job
}
export async function readJob(id: Workflow) {
    return (await getRecord<Job>(collection, id)) || initial(id)
}
async function write(id: Workflow, old: Job, patch: Partial<Job>) {
    const next = { ...old, ...patch }
    if (!old.recordVersion) {
        next.recordVersion = 1
        if (!(await claim(collection, id, next))) throw new RecordConflict()
        return next
    }
    return replaceRecord(collection, id, old, next)
}
export async function configure(id: Workflow, version: number, paused: boolean, hours: number) {
    if (typeof paused !== "boolean" || !Number.isInteger(hours) || hours < 1 || hours > 8760)
        throw Error("Choose a whole number of hours between 1 and 8760.")
    const old = await readJob(id)
    if (old.recordVersion !== version) throw new RecordConflict()
    await write(id, old, { paused, hours })
}
// Scheduled runs belong to a UTC slot. Provider latency must not turn a daily
// slot into a 25-hour cycle. Manual runs are timed from the actual request.
export async function dueAt(id: Workflow, job: Job) {
    let base = job.slot || Math.max(job.attempted, job.success)
    let earliest = 0
    if (id === "lead") {
        const p = await getRecord<{ leadPublishedAt?: string }>("editorial", "placements")
        base = Math.max(base, time(p?.leadPublishedAt))
    }
    if (id === "everyday") {
        const state = await desk()
        const published = time(state.editions[0]?.published)
        if (!job.slot || published > job.attempted + 16 * 60000) base = Math.max(base, published)
        if (state.pinUntil) earliest = time(state.pinUntil + "T00:00:00+03:00") + 24 * hour
    }
    return Math.max(earliest, base + job.hours * hour)
}
export async function overview() {
    const paused = await aiWritingPaused()
    const jobs = await Promise.all(
        ids.map(async (id) => {
            const job = await readJob(id)
            const due = await dueAt(id, job)
            const running = job.until > Date.now()
            return {
                id,
                name: workflows[id].name,
                version: job.recordVersion,
                hours: job.hours,
                paused: job.paused,
                running,
                success: job.success,
                message: job.message,
                error: job.until && !running ? "Worker timed out" : job.error,
                errorAt: job.errorAt,
                calls: job.calls,
                tokens: job.tokens,
                next: paused || job.paused ? null : Math.ceil(Math.max(Date.now(), due) / hour) * hour,
            }
        }),
    )
    return { paused, jobs }
}
export async function dispatch(id: Workflow, manual = false, draft = false) {
    const old = await readJob(id)
    const now = Date.now()
    if (
        old.paused ||
        old.until > now ||
        (manual ? now - old.attempted < 900000 : now < (await dueAt(id, old)))
    )
        return false
    const secret = process.env.ADMIN_SESSION_SECRET
    const target = new URL("/.netlify/functions/" + workflows[id].worker + "-background", getSiteUrl())
    if (!secret || target.protocol !== "https:") throw Error("Hosted worker unavailable")
    if (await aiWritingPaused()) return false
    const token = randomUUID()
    const queued = await write(id, old, {
        slot: manual ? now : Math.floor(now / hour) * hour,
        attempted: now,
        until: now + 16 * 60000,
        token,
        phase: "queued",
        manual,
        message: "Queued",
        ...(old.until ? { error: "Previous worker timed out", errorAt: old.until } : {}),
    })
    const body = JSON.stringify({ id, job: token, manual, mode: draft ? "draft" : "daily" })
    try {
        const result = await fetch(target, {
            method: "POST",
            headers: headers(secret, body),
            body,
            redirect: "error",
            signal: AbortSignal.timeout(10000),
        })
        if (!result.ok) throw Error("Worker unavailable")
        return true
    } catch {
        await write(id, queued, {
            phase: "idle",
            until: 0,
            token: "",
            message: "Dispatch failed",
            error: "Worker unavailable",
            errorAt: now,
        })
        throw Error("Could not queue the worker.")
    }
}
export async function tick() {
    if (await aiWritingPaused()) return
    const runs = await Promise.allSettled(ids.map((id) => dispatch(id)))
    for (const result of runs)
        if (result.status === "rejected" && !(result.reason instanceof RecordConflict)) throw result.reason
}
export async function workerAction(
    id: Workflow,
    data: {
        action: string
        job: string
        message?: string
        error?: string
        success?: boolean
        tokens?: number
        calls?: number
    },
) {
    const old = await readJob(id)
    if (!data.job || old.token !== data.job || old.until <= Date.now()) return false
    if (data.action === "complete" && old.phase === "running") {
        await write(id, old, {
            phase: "idle",
            token: "",
            until: 0,
            message: String(data.message || "").slice(0, 180),
            ...(data.success ? { success: Date.now() } : {}),
            ...(data.error ? { error: String(data.error).slice(0, 180), errorAt: Date.now() } : {}),
            tokens: data.tokens,
            calls: data.calls,
        })
        return true
    }
    if (old.paused || (await aiWritingPaused())) {
        if (data.action === "begin" && old.phase === "queued")
            await write(id, old, { phase: "idle", message: "Stopped before generation", token: "", until: 0 })
        return false
    }
    if (data.action === "begin" && old.phase === "queued") {
        await write(id, old, { phase: "running", message: "Running" })
        return true
    }
    return data.action === "check" && old.phase === "running"
}
