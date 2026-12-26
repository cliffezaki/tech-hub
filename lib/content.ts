import { readPlacements, withPlacements } from "@/lib/placement-store"
import { pinnedFirst } from "@/lib/placements"
import "server-only"
import { cache } from "react"
import { articleVisible } from "@/lib/article-visibility"

import { getStore } from "@/lib/store"
import { BUILTIN_PAGES, mergeBuiltinPages } from "@/lib/builtin-pages"
import { SECTION_META } from "@/lib/types"
import type {
    Article,
    ArticleSection,
    ArticleSummary,
    PageContent,
    SiteSettings,
} from "@/lib/types"

export interface ArticleDetail extends ArticleSummary {
    content: string
    imageCredit?: string
}

// Reviewed excerpts from the existing published article, used until CMS facts are supplied.
// Only retain a fact while its supporting wording remains in the article.
function reviewedLeadFacts(article: Article): string[] {
    if (article.slug !== "apple-m6-macbook-pro-worth-it") return []
    const facts = [
        ["12-core CPU and a 12-core GPU", "12-core CPU and 12-core GPU."],
        ["Wi-Fi 7 only helps when your router supports it", "Wi-Fi 7 requires a compatible router."],
        ["three Thunderbolt 4 ports", "Three Thunderbolt 4 ports, HDMI and an SD card slot."],
        ["screen, camera and speakers are the same", "Screen, camera and speakers are unchanged."],
        ["The M6 begins at that same price", "Starts at $1,999 with 1TB of storage."],
        ["M5 owners should stay where they are", "M5 owners have little reason to upgrade."],
    ]
    return facts.filter(([source]) => article.content.includes(source)).map(([, fact]) => fact)
}

// Keep later CMS photo and copy edits authoritative.
function withOutageEdits(article: Article): Article {
    if (article.slug !== "facebook-whatsapp-instagram-global-outage-december-2026") return article
    const originalPhoto = article.imageUrl?.includes("0d5109d9201164644818b5a156c653fe52d13094")
    const originalFacts = article.quickFacts?.length === 6 && [
        "Meta business status logs", "Confirmed Meta incidents", "Instagram drew",
        "In Kenya and East Africa", "Meta acknowledged", "Meta has not disclosed",
    ].every((start, i) => article.quickFacts?.[i]?.startsWith(start))
    return {
        ...article,
        ...(originalPhoto ? {
            imageUrl: "https://images.unsplash.com/photo-1770368787721-0d54248f64a3?w=1600&q=85",
            imageAlt: "A woman holds up an iPhone showing Instagram, WhatsApp, Facebook and Messenger.",
            imageCredit: "File photo by Swello / Unsplash (Unsplash License) · https://unsplash.com/photos/ylc0PEMBME8",
        } : {}),
        ...(originalFacts ? { quickFacts: [
            "Meta logged issues at 6:50 am EAT on 14 Dec 2026. Downdetector reports surged around 7:09 am.",
            "Meta confirmed issues with Facebook Ads Manager, the Marketing API and WhatsApp Business.",
            "Users reported errors on Facebook, WhatsApp, Instagram and Messenger. Instagram led with over 32,900 US reports.",
            "In Kenya and across East Africa, WhatsApp texts often went through while media and files stalled.",
            "Meta marked Ads Manager, WhatsApp Cloud API and Marketing API issues resolved from 9:54 to 10:31 am EAT.",
            "Meta gave no cause. No link to Microsoft Azure’s disruption around 13 Dec has been confirmed.",
        ] } : {}),
    }
}

function toSummary(source: Article): ArticleSummary {
    const article = withOutageEdits(source)
    return {
        pinnedAreas: article.pinnedAreas,
        demo: article.demo,
        mobileHeadline: article.mobileHeadline, titleBold: article.titleBold, titleItalic: article.titleItalic, titleFont: article.titleFont, titleSize: article.titleSize,
        seoTitle: article.seoTitle,
        metaDescription: article.metaDescription,
        tags: article.tags,
        quickFacts: article.quickFacts?.length ? article.quickFacts : reviewedLeadFacts(article),
        id: article.id,
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        category: article.category,
        section: article.section,
        author: article.author,
        publishedAt: article.publishedAt,
        readTime: article.readTime,
        href: `/${article.section}/${article.slug}`,
        imageUrl: article.imageUrl,
        imageAlt: article.imageAlt,
        featured: article.featured,
        sponsorship: article.sponsorship,
    }
}

function isPublished(article: Article) {
    return articleVisible(article)
}

/** Every public read goes through here, so drafts can never leak onto the live site. */
const getPublicCollection = cache(async () => {
    const store=getStore()
    const articles = await (store.publicSummaries?.() ?? store.listArticles(false))
    const placements = await readPlacements(articles)
    return {placements,articles:articles.map(a=>withPlacements(a,placements)).filter(isPublished).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))}
})
async function getPublishedArticles(){return (await getPublicCollection()).articles}

export async function getSectionArticles(
    section: ArticleSection
): Promise<ArticleSummary[]> {
    const articles = await getPublishedArticles()
    const sectionArticles = articles.filter(a=>a.section === section)
    const ordered = pinnedFirst(sectionArticles, `${section}:latest`)
    const hero = sectionArticles.find(a=>a.pinnedAreas?.includes(`${section}:featured`))
    return (hero ? [hero,...ordered.filter(a=>a.id!==hero.id)] : ordered).map(toSummary)
}

// Reuse the published snapshot that determined the section lead, including pin overrides.
export async function publishedBody(id: string): Promise<string> {
    const article=(await getPublishedArticles()).find(article => article.id === id)
    if (!article || article.content) return article?.content||""
    return (await getStore().getArticle(id,false))?.content||""
}

export async function getLatestArticles(limit = 12): Promise<ArticleSummary[]> {
    const articles = await getPublishedArticles()
    return articles.slice(0, limit).map(toSummary)
}

export async function getAllArticleSummaries(): Promise<ArticleSummary[]> {
    const articles = await getPublishedArticles()
    return articles.map(toSummary)
}

/** Recent, published editorial headlines; section pages stay within their section. */
export async function getTickerArticles(section?: ArticleSection): Promise<ArticleSummary[]> {
    const now = Date.now()
    return (await getPublishedArticles())
        .filter(article => {
            const age = now - Date.parse(article.publishedAt)
            return !article.demo && (!section || article.section === section)
                && age >= 0 && age <= 30 * 86400000
        })
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, 6)
        .map(toSummary)
}

export async function getArticleDetail(
    section: ArticleSection,
    slug: string
): Promise<ArticleDetail | null> {
    const article = await getStore().getArticleBySlug(slug, false)

    if (!article || article.section !== section || !isPublished(article)) {
        return null
    }

    return {
        ...toSummary(article),
        content: article.content,
        imageCredit: withOutageEdits(article).imageCredit,
    }
}

/**
 * Homepage composition. The page leads on news and editor-featured stories rather than
 * showing every section, so the rest of the site is reached through the navigation and
 * the section links at the foot of the page.
 */
export interface HomepageContent {
    settings: SiteSettings
    lead: ArticleSummary | null
    secondary: ArticleSummary[]
    featured: ArticleSummary[]
    related: ArticleSummary[]
    latestNews: ArticleSummary[]
    howStuffWorks: {
        hero: ArticleSummary | null
        related: ArticleSummary[]
    }
    sections: {
        section: ArticleSection
        label: string
        subtitle: string
        href: string
        count: number
    }[]
    reviews: ArticleSummary[]
    ticker: ArticleSummary[]
    newsCount: number
}

function publishedTimestamp(article: ArticleSummary): number {
    const parsed = Date.parse(article.publishedAt)
    return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Selects the newest published articles across all eligible sections and categories
 * for "Beyond the Headlines", excluding the lead story and duplicates.
 */
export function selectBeyondTheHeadlines(
    lead: ArticleSummary | null,
    candidates: ArticleSummary[],
    limit = 4
): ArticleSummary[] {
    const excludedIds = new Set<string>(lead ? [lead.id] : [])
    const excludedHrefs = new Set<string>(lead ? [lead.href] : [])
    const seenIds = new Set<string>()
    const seenHrefs = new Set<string>()

    return [...candidates]
        .filter((article) => {
            if (!article?.id || !article?.title || !article?.href) return false
            if (excludedIds.has(article.id) || excludedHrefs.has(article.href)) return false
            if (seenIds.has(article.id) || seenHrefs.has(article.href)) return false
            seenIds.add(article.id)
            seenHrefs.add(article.href)
            return true
        })
        .sort((a, b) => publishedTimestamp(b) - publishedTimestamp(a))
        .slice(0, limit)
}

function selectHowStuffWorksSpotlight(
    summaries: ArticleSummary[],
    promotedPrevious: ArticleSummary | null = null
): {
    hero: ArticleSummary | null
    related: ArticleSummary[]
} {
    const explainerArticles = summaries.filter(
        (article) =>
            article.section === "how-stuff-works" &&
            !/^how[\s-]*to$/i.test(article.category.trim())
    )
    const pinnedHero = explainerArticles.find((a) =>
        a.pinnedAreas?.includes("how-stuff-works:featured")
    )
    // When a new Everyday Explained edition is published, the previous edition automatically
    // moves into the Featured Explainer spotlight (replacing the older hero without deleting it).
    const hero =
        promotedPrevious ||
        pinnedHero ||
        explainerArticles.find((a) => a.featured && a.imageUrl) ||
        explainerArticles.find((a) => a.imageUrl) ||
        explainerArticles[0] ||
        null
    if (!hero) return { hero: null, related: [] }

    const terms = (article: ArticleSummary) =>
        new Set(
            [article.category, ...(article.tags || []), article.title]
                .join(" ")
                .toLowerCase()
                .match(/\b[a-z]{4,}\b/g)
                ?.filter(
                    (word) =>
                        ![
                            "with",
                            "that",
                            "from",
                            "what",
                            "your",
                            "does",
                            "every",
                            "news",
                            "when",
                            "they",
                            "have",
                            "this",
                            "before",
                        ].includes(word)
                )
        )
    const heroTerms = terms(hero)
    const related = summaries
        .filter((article) => article.id !== hero.id)
        .map((article) => ({
            article,
            score:
                (article.section === "how-stuff-works" ? 3 : 0) +
                [...terms(article)].filter((word) => heroTerms.has(word)).length,
        }))
        .filter((item) => item.score > 0)
        .sort(
            (a, b) =>
                b.score - a.score ||
                publishedTimestamp(b.article) - publishedTimestamp(a.article)
        )
        .slice(0, 4)
        .map((item) => item.article)

    return { hero, related }
}

export async function getHomepageContent(): Promise<HomepageContent> {
    const [{articles,placements},settings]=await Promise.all([getPublicCollection(),getSiteSettings()])
    const summaries = articles.map(toSummary)
    const featuredAll = pinnedFirst(summaries, "homepage:featured").filter(a=>a.featured)
    const lead = summaries.find(a=>a.pinnedAreas?.includes("homepage")) || featuredAll[0] || summaries[0] || null
    const used = new Set<string>(lead ? [lead.id] : [])

    const priorId = placements.lastLead && placements.lastLead !== lead?.id ? placements.lastLead : placements.previousLead
    const prior = priorId ? summaries.find(a=>a.id===priorId && a.id!==lead?.id) : undefined
    const manualAlso = summaries.find(a=>a.id!==lead?.id && a.pinnedAreas?.includes("homepage:also"))
    const secondary = [manualAlso || prior || summaries.find(a=>a.id!==lead?.id)].filter((a):a is ArticleSummary=>!!a)

    secondary.forEach((article) => used.add(article.id))

    // Honour fixed placements first. On a small site, save unrelated items for
    // their own sections rather than repeating them across the homepage.
    const eligible=summaries.filter(a=>!used.has(a.id)&&!a.featured&&!a.pinnedAreas?.length)
    const tags=new Set(lead?.tags?.map(t=>t.trim().toLowerCase()))
    const ai=/\b(ai|artificial intelligence|anthropic|claude|gemini|openai|chatgpt)\b/i
    function relevance(a:ArticleSummary){
        if(a.tags?.some(t=>tags.has(t.trim().toLowerCase())))return 3
        if(ai.test(lead?.title||"")&&ai.test(a.title))return 2
        return a.section===lead?.section?1:0
    }
    const best=eligible.some(a=>relevance(a)>1)?2:1
    const choices=eligible.length>=4?eligible:eligible.filter(a=>relevance(a)>=best)
    const related=selectBeyondTheHeadlines(lead,choices,4).sort((a,b)=>relevance(b)-relevance(a))
    related.forEach(a=>used.add(a.id))
    const howStuffWorks = selectHowStuffWorksSpotlight(summaries, null)

    const reservedNews = new Set(summaries.filter(a => !used.has(a.id) && !a.featured && (a.section === "news" || (a.section === "tech-kenya" && a.category.toLowerCase() === "news"))).sort((a,b) => Number(b.section === "news") - Number(a.section === "news")).slice(0,5).map(a => a.id))
    const featureSeen = new Set(used)
    const featured = [...featuredAll, ...summaries.filter(a=>!reservedNews.has(a.id) && !a.pinnedAreas?.includes("homepage:reviews"))].filter(article => {
        if (featureSeen.has(article.id)) return false
        featureSeen.add(article.id)
        return true
    }).slice(0, 4)
    featured.forEach((article) => used.add(article.id))

    const news = pinnedFirst(summaries, "news:latest").filter((article) => article.section === "news")
    const additionalNews = summaries.filter(a => a.section === "tech-kenya" && a.category.toLowerCase() === "news")
    const latestNews = [...news, ...additionalNews]
        .filter((article) => !used.has(article.id))
        .slice(0, 5)

    latestNews.forEach(article => used.add(article.id))
    const reviews = pinnedFirst(summaries.filter(a => a.section === "reviews" && !used.has(a.id)), "homepage:reviews").slice(0, 4)
    reviews.forEach(article => used.add(article.id))

    const sections = (Object.keys(SECTION_META) as ArticleSection[])
        .filter((section) => section !== "news")
        .map((section) => ({
            section,
            label: SECTION_META[section].label,
            subtitle: SECTION_META[section].subtitle,
            href: `/${section}`,
            count: summaries.filter((article) => article.section === section)
                .length,
        }))
        .filter((group) => group.count > 0)

    return {
        settings,
        lead,
        secondary,
        featured,
        related,
        latestNews,
        howStuffWorks,
        sections,
        newsCount: news.length,
        reviews,
        ticker: await getTickerArticles(),
    }
}

/** Same section first, then anything else recent, so the slot is never empty. */
export async function getRelatedArticles(
    article: ArticleSummary,
    limit = 3
): Promise<ArticleSummary[]> {
    const summaries = (await getPublishedArticles())
        .map(toSummary)
        .filter((item) => item.id !== article.id)

    const tags = new Set((article.tags || []).map(tag => tag.toLowerCase()))
    const score = (item: ArticleSummary) => (item.tags || []).reduce((n, tag) => n + (tags.has(tag.toLowerCase()) ? 4 : 0), 0) + (item.category === article.category ? 3 : 0) + (item.section === article.section ? 1 : 0)
    return summaries.filter(item => score(item) > 0).sort((a,b) => score(b) - score(a) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt)).slice(0, limit)
}

export async function getPublishedPage(
    slug: string
): Promise<PageContent | null> {
    const page =
        (await getStore().getPageBySlug(slug, false)) ||
        BUILTIN_PAGES.find((p) => p.slug === slug)
    return page && page.status === "published" ? page : null
}

export async function getPublishedPages(): Promise<PageContent[]> {
    const pages = await getStore().listPages(false)
    return mergeBuiltinPages(pages).filter(
        (page) => page.status === "published"
    )
}

export const getSiteSettings=cache(async ():Promise<SiteSettings>=>getStore().getSettings())
