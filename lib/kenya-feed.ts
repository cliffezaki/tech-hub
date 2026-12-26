import { getRecord } from "@/lib/platform-store"

export interface KenyaStorySource {
    name: string
    url: string
}

export interface KenyaStory {
    id: string
    headline: string
    summary: string
    paragraphs: string[]
    publishedAt: string
    sources?: KenyaStorySource[]
}

export async function kenyaFeed(): Promise<(KenyaStory & { sources: KenyaStorySource[] })[]> {
    const stories =
        (await getRecord<{ stories: KenyaStory[] }>("kenya-briefings", "feed"))?.stories || []
    return stories.map((s) => ({ ...s, sources: Array.isArray(s.sources) ? s.sources : [] }))
}
