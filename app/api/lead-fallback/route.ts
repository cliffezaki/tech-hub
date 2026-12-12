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
import { commitPlacements, preparePlacements } from "@/lib/placement-store"
import { claim, deleteRecord, getRecord, saveRecord } from "@/lib/platform-store"
import { getStore } from "@/lib/store"

export const dynamic = "force-dynamic"
const COLLECTION = "lead-fallback"
const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: PRIVATE_RESPONSE_HEADERS })

function currentWindowKey(now = Date.now()) {
    // One lock window per UTC calendar day; combined with the 72h timestamp check
    // this guarantees at most one automatic Lead Story per 72-hour window.
    return "window-" + new Date(now).toISOString().slice(0, 10)
}

function appendSourcesMarkdown(content: string, sources: LeadFallbackDraft["sources"]): string {
    if (/##\s+Sources\b/i.test(content)) return content
    const list = sources
        .map((s) => `- [${s.name}: ${s.title}](${s.url})`)
        .join("\n")
    return `${content.trim()}\n\n## Sources\n\n${list}\n`
}

export async function GET() {
    if (!(await authorized("homepage.manage"))) return json({ error: "Access denied" }, 403)
    const [articles, state] = await Promise.all([
        getStore().listArticles(false),
        getRecord<LeadFallbackState>(COLLECTION, "state"),
    ])
    const evaluation = evaluateLeadFallbackStatus(articles, state)
    return json({ evaluation, state })
}

export async function POST(request: Request) {
    try {
        const raw = await request.text()
        if (raw.length > 120000) return json({ error: "Request too large" }, 413)
        const secret = process.env.ADMIN_SESSION_SECRET
        const internal = valid(secret, request, raw)
        if (!internal) {
            const denied = await requireAdmin("homepage.manage")
            if (denied) return denied
        }

        const input = JSON.parse(raw)
        const now = Date.now()
        const windowKey = currentWindowKey(now)
        const state = (await getRecord<LeadFallbackState>(COLLECTION, "state")) || {}

        if (input.action === "start") {
            const articles = await getStore().listArticles(false)
            const evaluation = evaluateLeadFallbackStatus(articles, state, now)
            await saveRecord(COLLECTION, "state", {
                ...state,
                lastCheckedAt: new Date(now).toISOString(),
            })

            if (!evaluation.due) {
                return json({ skip: true, evaluation })
            }
            if (!(await claim(COLLECTION, windowKey, { startedAt: new Date(now).toISOString() }))) {
                return json({ skip: true, reason: "Fallback job already in progress for this window." })
            }
            return json({
                skip: false,
                windowKey,
                evaluation,
                existingTitles: articles.slice(0, 40).map((a) => a.title),
            })
        }

        if (input.action === "failed") {
            await deleteRecord(COLLECTION, input.windowKey || windowKey).catch(() => {})
            await saveRecord(COLLECTION, "state", {
                ...state,
                lastCheckedAt: new Date(now).toISOString(),
                lastError: String(input.reason || "Lead fallback failed").slice(0, 240),
            })
            return json({ ok: true })
        }

        if (input.action !== "finish") {
            return json({ error: "Unknown lead-fallback action" }, 400)
        }

        const draft = input.draft as LeadFallbackDraft
        validateLeadDraft(draft)

        // Re-verify 72h eligibility right before publishing so a manual article published
        // while the worker was researching is never overwritten.
        const currentArticles = await getStore().listArticles(false)
        const recheck = evaluateLeadFallbackStatus(currentArticles, state, now)
        if (!recheck.due) {
            await deleteRecord(COLLECTION, input.windowKey || windowKey).catch(() => {})
            return json({ skip: true, evaluation: recheck })
        }

        const publishedAt = new Date(now).toISOString()
        const contentWithSources = appendSourcesMarkdown(draft.content, draft.sources)
        const created = await getStore().createArticle({
            title: draft.title.trim(),
            slug: draft.slug.trim(),
            excerpt: draft.excerpt.trim(),
            content: contentWithSources,
            category: draft.category.trim(),
            section: draft.section,
            author: draft.author?.trim() || "Tech Hub",
            publishedAt,
            readTime: estimateReadTime(draft.content),
            imageUrl: draft.imageUrl.trim(),
            imageAlt: draft.imageAlt.trim(),
            imageCredit: draft.imageCredit.trim(),
            status: "published",
            featured: true,
            tags: draft.tags.map((t) => t.trim()).filter(Boolean).slice(0, 6),
            quickFacts: draft.quickFacts.map((f) => f.trim()).filter(Boolean).slice(0, 6),
            seoTitle: (draft.seoTitle || draft.title).trim().slice(0, 70),
            metaDescription: (draft.metaDescription || draft.excerpt).trim().slice(0, 160),
            pinnedAreas: ["homepage"],
        })

        // Update editorial placements so the new Lead Story occupies "homepage"
        // and the previous Lead Story rotates cleanly into "Also worth reading".
        const plan = await preparePlacements(
            created.id,
            { pinnedAreas: ["homepage"], featured: true, status: "published" },
            created.section
        )
        if (plan && "conflict" in plan && plan.conflict) {
            const confirmed = await preparePlacements(
                created.id,
                {
                    pinnedAreas: ["homepage"],
                    featured: true,
                    status: "published",
                    confirmPlacements: plan.conflict.confirmPlacements,
                },
                created.section
            )
            await commitPlacements(confirmed, created)
        } else {
            await commitPlacements(plan, created)
        }

        await saveRecord(COLLECTION, "state", {
            lastAutoPublishedAt: publishedAt,
            lastAutoArticleId: created.id,
            lastAutoTitle: created.title,
            lastCheckedAt: publishedAt,
            lastError: "",
        })

        revalidatePath("/")
        revalidatePath("/news")
        revalidatePath("/tech-kenya")
        revalidatePath(`/${created.section}/${created.slug}`)
        revalidatePath("/sitemap.xml")

        return json({ ok: true, id: created.id, slug: created.slug, title: created.title })
    } catch (error) {
        return json(
            { error: error instanceof Error ? error.message : "Lead fallback operation failed" },
            400
        )
    }
}
