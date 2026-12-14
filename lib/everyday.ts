import "server-only"
import { cleanEverydayCopy, withoutLongDashes } from "@/lib/everyday-copy"
import { readDocument } from "@/lib/rich-content"
import { randomUUID } from "node:crypto"
import sample from "@/sample.json"
import { claim, getRecord, platformReady, replaceRecord, saveRecord } from "@/lib/platform-store"
import type { ArticleSummary } from "@/lib/types"

export interface DiagramStep {
    label: string
    detail: string
}

export type Story = Omit<typeof sample, "imageSource" | "steps"> & {
    richContent?: string
    imageSource?: string
    steps?: DiagramStep[]
}
export type Edition = {
    minutes?: string
    description?: string
    slug: string
    title: string
    revision: string
    published: string
    updated: string
}
export type Desk = {
    recordVersion: number
    paused: boolean
    pinUntil: string
    active: string
    lastDay: string
    editions: Edition[]
}

export const editionPath = (slug: string) => "/how-stuff-works/everyday-explained/" + slug
export const readingTime = (s: Story) =>
    Math.ceil(s.paragraphs.join(" ").split(/\s+/).length / 200) + " min read"
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" })

const seedDate = "2026-12-01T04:00:00.000Z"
const seed: Desk = {
    recordVersion: 0,
    paused: false,
    pinUntil: "",
    active: sample.slug,
    lastDay: "2026-12-01",
    editions: [
        {
            slug: sample.slug,
            title: sample.title,
            revision: "seed",
            minutes: readingTime(sample),
            description: sample.description,
            published: seedDate,
            updated: seedDate,
        },
    ],
}

export async function desk(): Promise<Desk> {
    const state = platformReady() ? (await getRecord<Desk>("everyday", "desk")) || seed : seed
    return { ...state, editions: state.editions.map((edition) => ({ ...edition, title: withoutLongDashes(edition.title), ...(edition.description ? { description: withoutLongDashes(edition.description) } : {}) })) }
}

export async function change(previous: Desk, next: Desk) {
    await claim("everyday", "desk", seed)
    return replaceRecord("everyday", "desk", previous, next)
}

export async function readStory(entry: Edition): Promise<Story> {
    if (entry.revision === "seed") return cleanEverydayCopy(sample)
    const story = await getRecord<Story>("everyday", entry.revision)
    if (!story) throw Error("Missing article revision")
    return cleanEverydayCopy(story)
}

export function deriveDiagramSteps(story: Story): DiagramStep[] {
    if (Array.isArray(story.steps)) {
        const clean = story.steps
            .filter(
                (step): step is DiagramStep =>
                    Boolean(step) &&
                    typeof step.label === "string" &&
                    typeof step.detail === "string" &&
                    step.label.trim().length > 0 &&
                    step.detail.trim().length > 0
            )
            .slice(0, 5)
        if (clean.length >= 3) return clean
    }
    // Generic fallback derived from the actual article's paragraphs when steps were not supplied.
    const stageLabels = ["The trigger", "The mechanism", "What changes", "The result"]
    return story.paragraphs
        .filter((p) => typeof p === "string" && p.trim().length > 40 && !p.trim().startsWith("#"))
        .slice(0, 4)
        .map((paragraph, index) => {
            const firstSentence =
                paragraph
                    .replace(/^#+\s*/, "")
                    .match(/[^.!?]+[.!?]/)?.[0]
                    ?.trim() || paragraph.slice(0, 140).trim()
            return {
                label: stageLabels[index] || `Step ${index + 1}`,
                detail: firstSentence,
            }
        })
}

export const blankEverydayStory: Story = {
    slug: "", title: "", description: "", imageUrl: "", imageAlt: "", imageCredit: "",
    paragraphs: [], sources: [],
}

export function validateWorkingDraft(value: unknown): Story {
    const input = value as Story
    if (!input || typeof input !== "object") throw Error("Invalid working draft.")
    const string = (v: unknown, max = 4000): v is string => typeof v === "string" && v.length <= max
    if (![input.slug, input.title, input.description, input.imageUrl, input.imageAlt, input.imageCredit].every((v) => string(v)) ||
        (input.imageSource !== undefined && !string(input.imageSource)) ||
        !Array.isArray(input.paragraphs) || input.paragraphs.length > 100 || input.paragraphs.some((v) => !string(v, 20000)) ||
        !Array.isArray(input.sources) || input.sources.length > 30 || input.sources.some((v) => !v || ![v.name, v.title, v.url].every((field) => string(field))) ||
        (input.steps !== undefined && (!Array.isArray(input.steps) || input.steps.length > 5 || input.steps.some((v) => !v || !string(v.label) || !string(v.detail)))) ||
        (input.richContent !== undefined && (!string(input.richContent, 80000) || !readDocument(input.richContent))))
        throw Error("Invalid data in the working draft.")
    return cleanEverydayCopy({
        slug: input.slug, title: input.title, description: input.description, imageUrl: input.imageUrl,
        imageAlt: input.imageAlt, imageCredit: input.imageCredit, paragraphs: input.paragraphs, sources: input.sources,
        ...(input.imageSource !== undefined ? { imageSource: input.imageSource } : {}),
        ...(input.steps !== undefined ? { steps: input.steps } : {}),
        ...(input.richContent ? { richContent: input.richContent } : {}),
    })
}

export function validate(s: Story) {
    const https = (url: string) => typeof url === "string" && /^https:\/\//i.test(url)
    if (
        !s ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug) ||
        !s.title?.trim() ||
        !s.description?.trim() ||
        !https(s.imageUrl) ||
        !s.imageAlt?.trim() ||
        !s.imageCredit?.trim() ||
        !Array.isArray(s.paragraphs) ||
        s.paragraphs.length < 3 ||
        s.paragraphs.some((p) => typeof p !== "string" || !p.trim()) ||
        !Array.isArray(s.sources) ||
        s.sources.length < 2 ||
        s.sources.some((r) => !r.name || !r.title || !https(r.url))
    )
        throw Error("Complete the article, image credit and sources.")
    if (s.richContent && !readDocument(s.richContent)) throw Error("Invalid article formatting.")
    const words = s.paragraphs.join(" ").trim().split(/\s+/).length
    if (words < 450 || words > 800) throw Error("Articles must contain 450–800 words.")
}

export async function publish(previous: Desk, s: Story, edit = false) {
    validate(s)
    s = cleanEverydayCopy(s)
    const old = previous.editions.find((e) => e.slug === s.slug)
    if (Boolean(old) !== edit) throw Error("Choose a unique permanent slug for each new article.")
    const revision = randomUUID(),
        now = new Date().toISOString()
    await saveRecord("everyday", revision, s, true)
    const entry = {
        minutes: readingTime(s),
        description: s.description,
        slug: s.slug,
        title: s.title,
        revision,
        published: old?.published || now,
        updated: now,
    }
    const editions = edit
        ? previous.editions.map((e) => (e.slug === s.slug ? entry : e))
        : [entry, ...previous.editions]
    return change(previous, {
        ...previous,
        editions,
        ...(edit ? {} : { active: s.slug, lastDay: today(), pinUntil: "" }),
    })
}

/**
 * Returns the previous Everyday Explained edition (immediately preceding the active edition)
 * formatted as a featured How Stuff Works explainer so it automatically occupies the
 * Featured Explainer position whenever a new Everyday Explained edition is published.
 */
export async function previousEditionAsFeatured(): Promise<ArticleSummary | null> {
    const state = await desk()
    const previous = state.editions.find((e) => e.slug !== state.active)
    if (!previous) return null
    try {
        const story = await readStory(previous)
        return {
            id: "everyday-" + previous.slug,
            title: story.title,
            slug: previous.slug,
            excerpt: story.description || previous.description || "",
            section: "how-stuff-works",
            category: "Everyday Explained",
            author: "Tech Hub",
            featured: true,
            publishedAt: previous.published,
            readTime: previous.minutes || readingTime(story),
            href: editionPath(previous.slug),
            imageUrl: story.imageUrl,
            imageAlt: story.imageAlt,
            quickFacts: story.description ? [story.description] : undefined,
        }
    } catch {
        return null
    }
}

export async function readerEditions(): Promise<ArticleSummary[]> {
    return (await desk()).editions.map((e) => ({
        id: "everyday-" + e.slug,
        title: e.title,
        slug: e.slug,
        excerpt: e.description || "",
        section: "how-stuff-works",
        category: "Everyday Explained",
        author: "Tech Hub",
        featured: false,
        publishedAt: e.published,
        readTime: e.minutes || "",
        href: editionPath(e.slug),
    }))
}
