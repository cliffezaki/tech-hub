import { readDocument, writeDocument, type RichNode } from "@/lib/rich-content"

export function withoutLongDashes(value: string): string {
    if (!/[–—]/.test(value)) return value
    return value
        .replace(/(\d)\s*[–—]\s*(?=\d)/g, "$1 to ")
        .replace(/\s+[–—]\s+(?=[,.;:!?])/g, "")
        .replace(/(\p{L})–(?=\p{L})/gu, "$1-")
        .replace(/^[–—]\s*|\s*[–—]$/g, "")
        .replace(/\s*[–—]\s*/g, ", ")
}

function cleanNode(node: RichNode): RichNode {
    const attrs = node.attrs ? { ...node.attrs } : undefined
    if (attrs) for (const key of ["alt", "caption", "label", "title"]) {
        if (typeof attrs[key] === "string") attrs[key] = withoutLongDashes(attrs[key])
    }
    return {
        ...node,
        ...(typeof node.text === "string" ? { text: withoutLongDashes(node.text) } : {}),
        ...(attrs ? { attrs } : {}),
        ...(node.content ? { content: node.content.map(cleanNode) } : {}),
    }
}

type Copy = {
    title: string
    description: string
    imageAlt: string
    imageCredit: string
    paragraphs: string[]
    sources: { name: string; title: string }[]
    steps?: { label: string; detail: string }[]
    richContent?: string
}

export function cleanEverydayCopy<T extends Copy>(story: T): T {
    const doc = story.richContent ? readDocument(story.richContent) : null
    return {
        ...story,
        title: withoutLongDashes(story.title),
        description: withoutLongDashes(story.description),
        imageAlt: withoutLongDashes(story.imageAlt),
        imageCredit: withoutLongDashes(story.imageCredit),
        paragraphs: story.paragraphs.map(withoutLongDashes),
        sources: story.sources.map((source) => ({ ...source, name: withoutLongDashes(source.name), title: withoutLongDashes(source.title) })),
        ...(story.steps ? {
            steps: story.steps.map((step) => ({
                label: withoutLongDashes(step.label),
                detail: withoutLongDashes(step.detail),
            })),
        } : {}),
        ...(doc ? { richContent: writeDocument(cleanNode(doc)) } : {}),
    }
}
