import type { Article, ArticleSection } from "@/lib/types"
import { articleVisible } from "@/lib/article-visibility"

export const LEAD_FALLBACK_HOURS = 72
export const LEAD_FALLBACK_MS = LEAD_FALLBACK_HOURS * 60 * 60 * 1000

export interface LeadFallbackState {
    lastAutoPublishedAt?: string
    lastAutoArticleId?: string
    lastAutoTitle?: string
    lastCheckedAt?: string
    lastError?: string
    retryAfter?: number
}

export interface LeadFallbackEvaluation {
    due: boolean
    hoursSinceLast: number
    lastPublishedAt: string | null
    newestArticleTitle: string | null
    reason: string
}

export interface LeadFallbackDraft {
    title: string
    slug: string
    excerpt: string
    content: string
    category: string
    section: ArticleSection
    author?: string
    tags: string[]
    quickFacts: string[]
    seoTitle?: string
    metaDescription?: string
    imageUrl: string
    imageAlt: string
    imageCredit: string
    sources: { name: string; title: string; url: string }[]
}

/**
 * The caller supplies only the selected homepage lead. Ignore non-lead articles in the
 * last 72 hours (either manually or by the automatic fallback).
 */
export function evaluateLeadFallbackStatus(
    articles: Pick<Article, "id" | "title" | "status" | "publishedAt" | "scheduledAt" | "demo">[],
    state: LeadFallbackState | null,
    now = Date.now(),
    promotedAt?: string,
    threshold = LEAD_FALLBACK_HOURS
): LeadFallbackEvaluation {
    const qualifying = articles
        .filter((a) => !a.demo && articleVisible(a, now))
        .map((a) => ({ article: a, ts: Date.parse(a.status === "draft" && a.scheduledAt ? a.scheduledAt : a.publishedAt) }))
        .filter((item) => Number.isFinite(item.ts) && item.ts <= now)
        .sort((a, b) => b.ts - a.ts)

    const newestArticle = qualifying[0]
    const lastAutoTs = state?.lastAutoPublishedAt ? Date.parse(state.lastAutoPublishedAt) : 0
    const validAutoTs = Number.isFinite(lastAutoTs) && lastAutoTs <= now ? lastAutoTs : 0

    const promotion = Date.parse(promotedAt || "")
    const newestTs = Math.max(newestArticle?.ts || 0, validAutoTs, promotion <= now ? promotion : 0)
    if (!newestTs) {
        return {
            due: true,
            hoursSinceLast: Infinity,
            lastPublishedAt: null,
            newestArticleTitle: null,
            reason: "No qualifying published articles found.",
        }
    }

    const elapsedMs = Math.max(0, now - newestTs)
    const hoursSinceLast = Math.round((elapsedMs / 3600000) * 10) / 10
    const due = elapsedMs >= threshold * 3600000

    return {
        due,
        hoursSinceLast,
        lastPublishedAt: new Date(newestTs).toISOString(),
        newestArticleTitle: newestArticle?.article.title || state?.lastAutoTitle || null,
        reason: due
            ? `Last qualifying publication was ${hoursSinceLast}h ago (>= ${threshold}h threshold).`
            : `Recent publication ${hoursSinceLast}h ago is within the ${threshold}h threshold.`,
    }
}

export function validateLeadDraft(draft: LeadFallbackDraft) {
    const https = (url: unknown) => typeof url === "string" && /^https:\/\//i.test(url.trim())
    if (!draft || typeof draft !== "object") throw new Error("Missing lead draft.")
    if (!draft.title?.trim() || draft.title.trim().length < 15)
        throw new Error("Lead draft title is too short.")
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug || ""))
        throw new Error("Lead draft slug must be lowercase hyphenated.")
    if (!draft.excerpt?.trim() || draft.excerpt.trim().length < 40)
        throw new Error("Lead draft excerpt is required.")
    if (!["news", "tech-kenya"].includes(draft.section))
        throw new Error("Lead draft section must be news or tech-kenya.")
    if (!Array.isArray(draft.tags) || !draft.tags.every(t => typeof t === "string")) throw Error("Missing tags")
    if (!draft.category?.trim()) throw new Error("Lead draft category is required.")
    const words = String(draft.content || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
    if (words < 420 || words > 1400)
        throw new Error(`Lead draft body must be 420–1400 words (got ${words}).`)
    if (!Array.isArray(draft.quickFacts) || draft.quickFacts.length < 3 || draft.quickFacts.length > 6)
        throw new Error("Lead draft requires 3–6 At a Glance quickFacts.")
    if (!https(draft.imageUrl) || !draft.imageAlt?.trim() || !draft.imageCredit?.trim())
        throw new Error("Lead draft requires a verified HTTPS image, alt text, and credit.")
    if (
        !Array.isArray(draft.sources) ||
        draft.sources.length < 2 ||
        draft.sources.some((s) => !s?.name?.trim() || !s?.title?.trim() || !https(s?.url))
    ) {
        throw new Error("Lead draft requires at least two verified HTTPS sources.")
    }
}

export function estimateReadTime(content: string): string {
    const words = content.trim().split(/\s+/).filter(Boolean).length
    return `${Math.max(2, Math.ceil(words / 220))} min read`
}
