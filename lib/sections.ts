import "server-only"
import { cache } from "react"
import { getRecord, platformReady, claim, replaceRecord, RecordConflict } from "@/lib/platform-store"
import { sectionDefaults, validateSection, type Sections, type Section } from "@/lib/section-catalog"

type Document = { recordVersion: number; items: Sections }
export async function readSections(): Promise<Document> {
    const doc = platformReady() ? await getRecord<Document>("config", "sections") : null
    return { recordVersion: doc?.recordVersion || 0, items: { ...sectionDefaults, ...doc?.items } }
}
export const getSections = cache(async () => (await readSections()).items)
export async function updateSection(id: string, value: Section, version: number) {
    const section = validateSection(id, value)
    const previous = await readSections()
    if (previous.recordVersion !== version) throw new RecordConflict()
    const next = { recordVersion: version + 1, items: { ...previous.items, [id]: section } }
    if (version) return replaceRecord("config", "sections", previous, next)
    if (!(await claim("config", "sections", next))) throw new RecordConflict()
    return next
}
