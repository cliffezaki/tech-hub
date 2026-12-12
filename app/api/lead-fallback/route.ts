import { launchCorrection } from "@/lib/lead-correction"
import { revalidatePath } from "next/cache"
import { authorized } from "@/lib/accounts"
import { PRIVATE_RESPONSE_HEADERS, requireAdmin } from "@/lib/api"
import { valid } from "@/lib/everyday-auth.mjs"
import {
    estimateReadTime,
    evaluateLeadFallbackStatus,
    validateLeadDraft,
    type LeadFallbackDraft,
    type LeadFallbackState,
} from "@/lib/lead-fallback"
import { chooseLead, commitPlacements, readPlacements } from "@/lib/placement-store"
import { createHash } from "node:crypto"
import { acquire, transition } from "@/lib/publishing-job"
import { articleVisible } from "@/lib/article-visibility"
import { getRecord, saveRecord, RecordConflict } from "@/lib/platform-store"
import { getStore } from "@/lib/store"

export const dynamic = "force-dynamic"
const COLLECTION = "lead-fallback"
const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: PRIVATE_RESPONSE_HEADERS })

const slot = "publisher"
async function snapshot() {
    const [all, placements, state] = await Promise.all([
        getStore().listArticles(true),
        readPlacements(),
        getRecord<LeadFallbackState>(COLLECTION, "state"),
    ])
    const articles = all.filter((a) => !a.demo && articleVisible(a))
    const pinned = articles.find((a) => placements.pins[a.id]?.includes("homepage"))
    const lead =
        pinned || articles.find((a) => a.id === placements.lastLead) || chooseLead(articles, placements)
    const evaluation = evaluateLeadFallbackStatus(
        lead ? [lead] : [],
        state,
        Date.now(),
        lead && placements.lastLead === lead.id ? placements.leadPublishedAt : undefined,
    )
    // Stable across midnight, retries, and a lost response from the content store.
    const key =
        "auto-lead-" +
        createHash("sha256")
            .update(JSON.stringify([lead?.id, evaluation.lastPublishedAt]))
            .digest("hex")
            .slice(0, 32)
    return { articles, all, placements, state, evaluation, key }
}

function appendSourcesMarkdown(content: string, sources: LeadFallbackDraft["sources"]): string {
    if (/##\s+Sources\b/i.test(content)) return content
    const list = sources.map((s) => `- [${s.name}: ${s.title}](${s.url})`).join("\n")
    return `${content.trim()}\n\n## Sources\n\n${list}\n`
}

export async function GET() {
    if (!(await authorized("homepage.manage"))) return json({ error: "Access denied" }, 403)
    const { evaluation, state } = await snapshot()
    return json({ evaluation, state })
}

export async function POST(request: Request) {
    try {
        const raw = await request.text()
        if (raw.length > 120000) return json({ error: "Request too large" }, 413)
        if (!valid(process.env.ADMIN_SESSION_SECRET, request, raw)) {
            const denied = await requireAdmin("homepage.manage")
            if (denied) return denied
        }
        const input = JSON.parse(raw)
        const now = Date.now()
        const lastCheckedAt = new Date(now).toISOString()
        if (input.action === "failed") {
            await transition(COLLECTION, slot, input.token, "failed")
            const state = await getRecord<LeadFallbackState>(COLLECTION, "state")
            await saveRecord(COLLECTION, "state", {
                ...state,
                lastCheckedAt,
                retryAfter: now + 3600000,
                lastError: String(input.reason || "Lead fallback failed").slice(0, 240),
            })
            return json({ ok: true })
        }
        const { articles, all, placements, state, evaluation, key } = await snapshot()
        if (input.action === "start") {
            const original = articles.find((a) => a.id === state?.lastAutoArticleId)
            const correction = original && launchCorrection(original)
            if (original && correction && valid(process.env.ADMIN_SESSION_SECRET, request, raw)) {
                const corrected = await getStore().updateArticle(original.id, correction)
                if (!corrected || corrected.title !== correction.title)
                    throw Error("Could not confirm corrected edition")
                await saveRecord(COLLECTION, "state", {
                    ...state,
                    lastAutoTitle: corrected.title,
                    lastCheckedAt,
                })
                revalidatePath("/news/" + original.slug)
                revalidatePath("/news")
                revalidatePath("/")
                return json({
                    verifyOnly: true,
                    existingTitles: articles.map((a) => a.title),
                    examples: articles
                        .filter((a) => !a.id.startsWith("auto-lead-"))
                        .slice(0, 3)
                        .map((a) => ({
                            title: a.title,
                            excerpt: a.excerpt,
                            opening: a.content.slice(0, 1200),
                        })),
                })
            }
            if (!evaluation.due || (state?.retryAfter || 0) > now) {
                await saveRecord(COLLECTION, "check", { lastCheckedAt, evaluation })
                return json({ skip: true, evaluation })
            }
            const token = await acquire(COLLECTION, slot)
            if (!token) return json({ skip: true, reason: "Another lead check is running" })
            const examples = articles
                .filter(
                    (a) => !a.id.startsWith("auto-lead-") && a.id !== state?.lastAutoArticleId && a.content,
                )
                .slice(0, 3)
                .map((a) => ({
                    title: a.title,
                    excerpt: a.excerpt,
                    opening: a.content.slice(0, 1400),
                    headings: a.content.match(/^## .+$/gm)?.slice(0, 6),
                    quickFacts: a.quickFacts?.slice(0, 3),
                }))
            return json({
                token,
                windowKey: key,
                evaluation,
                examples,
                existingTitles: articles.map((a) => a.title),
                resume: articles.some((a) => a.id === key),
            })
        }
        if (input.action !== "finish") return json({ error: "Unknown action" }, 400)
        if (!evaluation.due || input.windowKey !== key) {
            await transition(COLLECTION, slot, input.token, "committing")
            await transition(COLLECTION, slot, input.token, "finished")
            return json({ skip: true, evaluation })
        }
        const existing = all.find((a) => a.id === key)
        if (existing && existing.status !== "published") throw Error("Automatic lead has been withdrawn")
        const draft = input.draft as LeadFallbackDraft
        if (!existing) {
            validateLeadDraft(draft)
            if (
                all.some(
                    (a) =>
                        a.slug === draft.slug ||
                        a.title.trim().toLowerCase() === draft.title.trim().toLowerCase(),
                )
            )
                throw Error("Story already exists")
        }
        await transition(COLLECTION, slot, input.token, "committing")
        const created =
            existing ||
            (await getStore().createArticle(
                {
                    title: draft.title.trim(),
                    slug: draft.slug.trim(),
                    excerpt: draft.excerpt.trim(),
                    content: appendSourcesMarkdown(draft.content, draft.sources),
                    category: draft.category.trim(),
                    section: draft.section,
                    author: "Tech Hub",
                    publishedAt: lastCheckedAt,
                    readTime: estimateReadTime(draft.content),
                    imageUrl: draft.imageUrl.trim(),
                    imageAlt: draft.imageAlt.trim(),
                    imageCredit: draft.imageCredit.trim(),
                    status: "published",
                    featured: true,
                    tags: draft.tags
                        .map((t) => t.trim())
                        .filter(Boolean)
                        .slice(0, 6),
                    quickFacts: draft.quickFacts
                        .map((f) => f.trim())
                        .filter(Boolean)
                        .slice(0, 6),
                    seoTitle: (draft.seoTitle || draft.title).trim().slice(0, 70),
                    metaDescription: (draft.metaDescription || draft.excerpt).trim().slice(0, 160),
                    pinnedAreas: ["homepage"],
                },
                key,
            ))
        // Commit against the original version. Never reconfirm a concurrent editor's change.
        const pins = Object.fromEntries(
            Object.entries(placements.pins).map(([id, areas]) => [id, areas.filter((p) => p !== "homepage")]),
        )
        pins[created.id] = ["homepage"]
        await commitPlacements(
            {
                articles: articles.filter((a) => a.id !== key),
                previous: placements,
                next: { ...placements, pins },
            },
            created,
        )
        const publishedAt = created.publishedAt
        await saveRecord(COLLECTION, "state", {
            lastAutoPublishedAt: publishedAt,
            lastAutoArticleId: created.id,
            lastAutoTitle: created.title,
            lastCheckedAt: publishedAt,
            lastError: "",
        })

        await transition(COLLECTION, slot, input.token, "finished")
        revalidatePath("/")
        revalidatePath("/news")
        revalidatePath("/tech-kenya")
        revalidatePath(`/${created.section}/${created.slug}`)
        revalidatePath("/sitemap.xml")

        return json({ ok: true, id: created.id, slug: created.slug, title: created.title })
    } catch (error) {
        if (error instanceof RecordConflict) return json({ error: "Publication changed" }, 409)
        console.error("[lead desk]", error instanceof Error ? error.message : "Publication failed")
        return json({ error: error instanceof Error ? error.message : "Lead fallback operation failed" }, 400)
    }
}
