import "server-only"
import { getRecord, saveRecord } from "@/lib/platform-store"

const collection = "editorial-controls"
const key = "ai-writing"
type State = { paused: boolean }

export async function aiWritingPaused(): Promise<boolean> {
    return (await getRecord<State>(collection, key))?.paused === true
}

export async function setAiWritingPaused(paused: boolean) {
    await saveRecord(collection, key, { paused })
    return { paused }
}
