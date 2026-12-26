import "server-only"
import { randomUUID } from "node:crypto"
import { claim, getRecord, replaceRecord, RecordConflict } from "@/lib/platform-store"

type Job = {
    recordVersion: number
    token: string
    expires: number
    phase: "running" | "committing" | "finished" | "failed"
}

// One renewable slot per desk. A crashed worker must never suppress tomorrow's edition.
// A replacement gets a different token, so late callbacks cannot unlock another run.
export async function acquire(collection: string, id: string) {
    const job: Job = {
        recordVersion: 1,
        token: randomUUID(),
        expires: Date.now() + 16 * 60000,
        phase: "running",
    }
    if (await claim(collection, id, job)) return job.token
    const old = await getRecord<Job>(collection, id)
    if (!old || old.expires > Date.now()) return null
    try {
        return (await replaceRecord(collection, id, old, job)).token
    } catch (e) {
        if (e instanceof RecordConflict) return null
        throw e
    }
}

export async function transition(
    collection: string,
    id: string,
    token: string,
    phase: Exclude<Job["phase"], "running">,
) {
    const old = await getRecord<Job>(collection, id)
    if (
        !old ||
        old.token !== token ||
        old.expires <= Date.now() ||
        (phase === "committing" && old.phase !== "running") ||
        (phase === "finished" && old.phase !== "committing")
    )
        throw new RecordConflict()
    await replaceRecord(collection, id, old, {
        ...old,
        phase,
        expires: phase === "committing" ? Date.now() + 120000 : 0,
    })
}
