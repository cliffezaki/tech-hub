"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { ArticleCard } from "@/components/article-card"
import { SafeImage } from "@/components/safe-image"
import { formatDate } from "@/lib/format"
import { headlineVariables } from "@/lib/title-typography"
import type { KenyaStory } from "@/lib/kenya-feed"
import {
    classifyKenyaTopic,
    groupTechKenyaByTopic,
    KENYA_TOPICS,
    topicLabelFor,
} from "@/lib/kenya-topics"
import type { ArticleSummary } from "@/lib/types"

const SMARTPHONE_BRANDS = [
    "Samsung",
    "Apple",
    "Xiaomi",
    "Redmi",
    "Tecno",
    "Infinix",
    "OPPO",
    "vivo",
]

interface TechKenyaPageProps {
    articles: ArticleSummary[]
    kenyaStories: KenyaStory[]
    smartphoneExtras?: ArticleSummary[]
    subtitle: string
}

export function TechKenyaPage({
    articles,
    kenyaStories,
    smartphoneExtras = [],
    subtitle,
}: TechKenyaPageProps) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [activeBriefing, setActiveBriefing] = useState<KenyaStory | null>(null)
    const [selectedCategory, setSelectedCategory] = useState("all")
    const [visibleLimit, setVisibleLimit] = useState(9)

    function openBriefing(story: KenyaStory) {
        setActiveBriefing(story)
        dialog.current?.showModal()
    }

    const hero = articles[0] || null
    const supporting = articles.slice(1, 4)
    const supportingIds = new Set([hero?.id, ...supporting.map((a) => a.id)].filter(Boolean))

    // Group all Tech Kenya articles + Kenya Tech Pulse briefings by topic beat.
    // For Smartphones & Devices, also include verified Tech Hub smartphone reviews/news
    // if Tech Kenya itself has fewer than 2 smartphone articles, without forcing unrelated stories.
    const topicBuckets = groupTechKenyaByTopic(articles, kenyaStories)
    const smartphoneBucket = topicBuckets.find((b) => b.meta.id === "smartphones")!
    const smartphoneArticleIds = new Set(smartphoneBucket.articles.map((a) => a.id))
    const smartphoneArticles = [
        ...smartphoneBucket.articles,
        ...smartphoneExtras.filter((a) => !smartphoneArticleIds.has(a.id)),
    ].slice(0, 4)
    const smartphoneBriefings = smartphoneBucket.briefings

    const otherTopics = topicBuckets.filter((b) => b.meta.id !== "smartphones")

    const categories = [...new Set(articles.map((a) => a.category))]
    const archivePool = articles.filter(
        (a) =>
            (selectedCategory === "all" || a.category === selectedCategory) &&
            (selectedCategory !== "all" || !supportingIds.has(a.id))
    )
    const visibleArchive = archivePool.slice(0, visibleLimit)

    const latestPulseDate = kenyaStories[0]?.publishedAt

    return (
        <div className="space-y-12 md:space-y-16">
            {/* 1. Compact Editorial Masthead */}
            <header className="border-b border-border pb-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div className="max-w-2xl">
                        <div className="flex items-center gap-3">
                            <p className="kicker text-brand-red">Your Tech Hub · Nairobi</p>
                            <span aria-hidden="true" className="h-px w-8 bg-brand-red/40" />
                        </div>
                        <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight md:text-[2.65rem] md:leading-[1.08]">
                            Tech Kenya
                        </h1>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                            {subtitle ||
                                "Technology, smartphones, telecoms, innovation, and digital life across Kenya."}
                        </p>
                    </div>

                    <nav
                        aria-label="Tech Kenya topics"
                        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 pt-3 text-xs font-medium lg:border-t-0 lg:pt-0"
                    >
                        {KENYA_TOPICS.map((topic) => (
                            <a
                                key={topic.id}
                                href={`#topic-${topic.id}`}
                                className="text-muted-foreground transition-colors hover:text-brand-red"
                            >
                                {topic.shortLabel}
                            </a>
                        ))}
                    </nav>
                </div>
            </header>

            {/* 2. Featured Kenyan Technology Story + Supporting Newsroom Rail */}
            {hero && (
                <section aria-label="Featured Tech Kenya story">
                    <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
                        <article className="min-w-0 lg:col-span-8">
                            <Link href={hero.href} className="group block">
                                <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-muted">
                                    {hero.imageUrl && (
                                        <SafeImage
                                            src={hero.imageUrl}
                                            alt={hero.imageAlt || hero.title}
                                            fill
                                            priority
                                            sizes="(max-width: 1024px) 100vw, 66vw"
                                            className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                                        />
                                    )}
                                </div>
                                <div className="mt-5">
                                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                                        <span className="kicker text-brand-red">
                                            {topicLabelFor(
                                                classifyKenyaTopic(
                                                    `${hero.title} ${hero.excerpt}`,
                                                    hero.category
                                                )
                                            )}
                                        </span>
                                        <span aria-hidden="true" className="text-muted-foreground">
                                            ·
                                        </span>
                                        <span className="text-muted-foreground">
                                            {hero.category}
                                        </span>
                                    </div>
                                    <h2
                                        data-article-title
                                        style={headlineVariables(hero)}
                                        className="mt-2 font-serif text-2xl font-bold leading-[1.15] tracking-tight sm:text-3xl md:text-[2.35rem]"
                                    >
                                        <span className="headline-link">{hero.title}</span>
                                    </h2>
                                    <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
                                        {hero.excerpt}
                                    </p>
                                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                                        <p className="text-xs text-muted-foreground sm:text-sm">
                                            <span className="font-medium text-foreground/80">
                                                {hero.author}
                                            </span>
                                            {" · "}
                                            <time dateTime={hero.publishedAt}>
                                                {formatDate(hero.publishedAt)}
                                            </time>
                                            {hero.readTime && (
                                                <>
                                                    {" · "}
                                                    <span>{hero.readTime}</span>
                                                </>
                                            )}
                                        </p>
                                        <span className="inline-flex items-center gap-1 border-b border-foreground pb-0.5 text-sm font-semibold text-foreground transition-colors group-hover:border-brand-red group-hover:text-brand-red">
                                            Read full story{" "}
                                            <span aria-hidden="true">↗</span>
                                        </span>
                                    </div>
                                </div>
                            </Link>
                        </article>

                        {supporting.length > 0 && (
                            <aside
                                aria-label="Recent Tech Kenya stories"
                                className="min-w-0 border-t border-border pt-6 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0"
                            >
                                <p className="kicker text-brand-red">Latest from the desk</p>
                                <div className="mt-4 divide-y divide-border">
                                    {supporting.map((article) => (
                                        <article key={article.id} className="py-4 first:pt-0 last:pb-0">
                                            <p className="kicker text-muted-foreground">
                                                {article.category}
                                            </p>
                                            <h3
                                                data-article-title
                                                style={headlineVariables(article)}
                                                className="mt-1.5 font-serif text-lg font-bold leading-snug"
                                            >
                                                <Link href={article.href} className="headline-link">
                                                    {article.title}
                                                </Link>
                                            </h3>
                                            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                                                {article.excerpt}
                                            </p>
                                            <p className="mt-2 text-xs text-muted-foreground">
                                                <time dateTime={article.publishedAt}>
                                                    {formatDate(article.publishedAt)}
                                                </time>
                                                {article.readTime ? ` · ${article.readTime}` : ""}
                                            </p>
                                        </article>
                                    ))}
                                </div>
                            </aside>
                        )}
                    </div>
                </section>
            )}

            {/* 3. Latest from Kenya Tech Pulse (Distinctive Daily Automated Briefing) */}
            {kenyaStories.length > 0 && (
                <section
                    aria-labelledby="kenya-pulse-heading"
                    className="border-t-2 border-brand-red border-b border-b-border bg-muted/25 px-5 py-7 sm:px-7 md:px-9 md:py-9"
                >
                    <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <div className="flex items-center gap-3">
                                <p className="kicker text-brand-red">Daily Automated Briefing</p>
                                <span aria-hidden="true" className="h-px w-8 bg-brand-red/40" />
                            </div>
                            <h2
                                id="kenya-pulse-heading"
                                className="mt-1.5 font-serif text-2xl font-bold tracking-tight md:text-3xl"
                            >
                                Kenya Tech Pulse
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Verified developments across Kenya’s mobile, telecom, startup, and
                                digital markets.
                            </p>
                        </div>
                        {latestPulseDate && (
                            <p className="text-xs text-muted-foreground">
                                Updated{" "}
                                <time dateTime={latestPulseDate}>
                                    {formatDate(latestPulseDate)}
                                </time>{" "}
                                · {kenyaStories.length} briefings
                            </p>
                        )}
                    </header>

                    <div className="mt-6 grid gap-x-10 gap-y-1 md:grid-cols-2">
                        {kenyaStories.map((item) => {
                            const pillar = topicLabelFor(
                                classifyKenyaTopic(`${item.headline} ${item.summary}`)
                            )
                            return (
                                <article
                                    key={item.id}
                                    className="min-w-0 border-t border-border/80 py-5"
                                >
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                        <span className="kicker text-brand-red">{pillar}</span>
                                        {item.publishedAt && (
                                            <>
                                                <span aria-hidden="true">·</span>
                                                <time dateTime={item.publishedAt}>
                                                    {formatDate(item.publishedAt)}
                                                </time>
                                            </>
                                        )}
                                    </div>
                                    <h3 className="mt-1.5 font-serif text-lg font-bold leading-snug md:text-xl">
                                        <button
                                            type="button"
                                            aria-haspopup="dialog"
                                            onClick={() => openBriefing(item)}
                                            className="text-left text-pretty hover:underline focus-visible:underline"
                                        >
                                            {item.headline}
                                        </button>
                                    </h3>
                                    <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                                        {item.summary}
                                    </p>
                                    <button
                                        type="button"
                                        aria-haspopup="dialog"
                                        aria-label={`Read briefing: ${item.headline}`}
                                        onClick={() => openBriefing(item)}
                                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-red hover:underline"
                                    >
                                        Read briefing <span aria-hidden="true">→</span>
                                    </button>
                                </article>
                            )
                        })}
                    </div>

                    <dialog
                        ref={dialog}
                        aria-labelledby="kenya-briefing-title"
                        className="editorial-briefing fixed inset-0 m-auto max-h-[92dvh] w-[min(95vw,56rem)] overflow-auto rounded-lg border border-t-4 border-t-brand-red bg-card p-6 text-foreground shadow-xl backdrop:bg-black/70 backdrop:backdrop-blur-sm md:px-14 md:py-10"
                    >
                        <button
                            autoFocus
                            type="button"
                            className="float-right ml-4 rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                            aria-label="Close briefing"
                            onClick={() => dialog.current?.close()}
                        >
                            ✕
                        </button>
                        {activeBriefing && (
                            <div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                    <span className="kicker text-brand-red">
                                        Kenya Tech Pulse ·{" "}
                                        {topicLabelFor(
                                            classifyKenyaTopic(
                                                `${activeBriefing.headline} ${activeBriefing.summary}`
                                            )
                                        )}
                                    </span>
                                    {activeBriefing.publishedAt && (
                                        <>
                                            <span aria-hidden="true">·</span>
                                            <time dateTime={activeBriefing.publishedAt}>
                                                {formatDate(activeBriefing.publishedAt)}
                                            </time>
                                        </>
                                    )}
                                </div>
                                <h2
                                    id="kenya-briefing-title"
                                    className="mt-2 font-serif text-2xl font-bold leading-tight md:text-4xl"
                                >
                                    {activeBriefing.headline}
                                </h2>
                                <div className="mx-auto mt-6 max-w-[68ch] space-y-4 font-serif text-base leading-7 text-foreground/95 md:text-lg md:leading-8">
                                    {activeBriefing.paragraphs.map((p, i) => (
                                        <p key={i}>{p}</p>
                                    ))}
                                </div>
                                {activeBriefing.sources && activeBriefing.sources.length > 0 && (
                                    <footer className="mx-auto mt-8 max-w-[68ch] border-t border-border pt-4">
                                        <p className="kicker text-muted-foreground">
                                            Verified sources
                                        </p>
                                        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
                                            {activeBriefing.sources.map((src, idx) => (
                                                <li key={`${src.url}-${idx}`}>
                                                    <a
                                                        href={src.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="font-medium text-brand-red hover:underline"
                                                    >
                                                        {src.name} ↗
                                                    </a>
                                                </li>
                                            ))}
                                        </ul>
                                    </footer>
                                )}
                            </div>
                        )}
                    </dialog>
                </section>
            )}

            {/* 4. Prominent Smartphones & Devices Spotlight */}
            <section
                id="topic-smartphones"
                aria-labelledby="smartphones-heading"
                className="scroll-mt-20 border-t border-border pt-10"
            >
                <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                    <div>
                        <p className="kicker text-brand-red">Mobile Market in Kenya</p>
                        <h2
                            id="smartphones-heading"
                            className="mt-1.5 font-serif text-2xl font-bold tracking-tight md:text-3xl"
                        >
                            Smartphones &amp; Devices
                        </h2>
                        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                            Launches, Kenyan pricing and availability, hardware comparisons, and
                            Android &amp; iOS updates that matter to local buyers.
                        </p>
                    </div>
                    <Link
                        href="/search?q=smartphone"
                        className="inline-flex items-center gap-1 self-start text-sm font-semibold text-brand-red hover:underline md:self-auto"
                    >
                        All smartphone coverage <span aria-hidden="true">↗</span>
                    </Link>
                </div>

                {/* Brand quick-discovery strip */}
                <nav
                    aria-label="Popular smartphone brands in Kenya"
                    className="mt-5 flex flex-wrap items-center gap-2"
                >
                    {SMARTPHONE_BRANDS.map((brand) => (
                        <Link
                            key={brand}
                            href={`/search?q=${encodeURIComponent(brand)}`}
                            className="rounded-full border border-border bg-card px-3.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-brand-red hover:text-brand-red"
                        >
                            {brand}
                        </Link>
                    ))}
                </nav>

                {smartphoneArticles.length > 0 || smartphoneBriefings.length > 0 ? (
                    <div className="mt-7 grid items-start gap-8 lg:grid-cols-12">
                        {smartphoneArticles[0] && (
                            <article className="min-w-0 lg:col-span-7">
                                <Link href={smartphoneArticles[0].href} className="group block">
                                    <div className="relative aspect-[16/10] overflow-hidden rounded-lg bg-muted">
                                        {smartphoneArticles[0].imageUrl && (
                                            <SafeImage
                                                src={smartphoneArticles[0].imageUrl}
                                                alt={
                                                    smartphoneArticles[0].imageAlt ||
                                                    smartphoneArticles[0].title
                                                }
                                                fill
                                                sizes="(max-width: 1024px) 100vw, 55vw"
                                                className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                                            />
                                        )}
                                    </div>
                                    <p className="kicker mt-4 text-brand-red">
                                        {smartphoneArticles[0].category}
                                    </p>
                                    <h3
                                        data-article-title
                                        style={headlineVariables(smartphoneArticles[0])}
                                        className="mt-1.5 font-serif text-2xl font-bold leading-snug"
                                    >
                                        <span className="headline-link">
                                            {smartphoneArticles[0].title}
                                        </span>
                                    </h3>
                                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                                        {smartphoneArticles[0].excerpt}
                                    </p>
                                    <p className="mt-3 text-xs text-muted-foreground">
                                        <time dateTime={smartphoneArticles[0].publishedAt}>
                                            {formatDate(smartphoneArticles[0].publishedAt)}
                                        </time>
                                        {smartphoneArticles[0].readTime
                                            ? ` · ${smartphoneArticles[0].readTime}`
                                            : ""}
                                    </p>
                                </Link>
                            </article>
                        )}

                        <div className="min-w-0 divide-y divide-border lg:col-span-5">
                            {smartphoneArticles.slice(1).map((article) => (
                                <article
                                    key={article.id}
                                    className="flex gap-4 py-4 first:pt-0 last:pb-0"
                                >
                                    {article.imageUrl && (
                                        <Link
                                            href={article.href}
                                            className="relative h-20 w-28 shrink-0 overflow-hidden rounded bg-muted"
                                        >
                                            <SafeImage
                                                src={article.imageUrl}
                                                alt={article.imageAlt || article.title}
                                                fill
                                                sizes="112px"
                                                className="object-cover"
                                            />
                                        </Link>
                                    )}
                                    <div className="min-w-0">
                                        <p className="kicker text-muted-foreground">
                                            {article.category}
                                        </p>
                                        <h3 className="mt-1 font-serif text-base font-bold leading-snug">
                                            <Link href={article.href} className="hover:underline">
                                                {article.title}
                                            </Link>
                                        </h3>
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            <time dateTime={article.publishedAt}>
                                                {formatDate(article.publishedAt)}
                                            </time>
                                            {article.readTime ? ` · ${article.readTime}` : ""}
                                        </p>
                                    </div>
                                </article>
                            ))}

                            {smartphoneBriefings.slice(0, 3).map((briefing) => (
                                <article
                                    key={briefing.id}
                                    className="py-4 first:pt-0 last:pb-0"
                                >
                                    <p className="kicker text-brand-red">Kenya Tech Pulse</p>
                                    <h3 className="mt-1 font-serif text-base font-bold leading-snug">
                                        <button
                                            type="button"
                                            onClick={() => openBriefing(briefing)}
                                            className="text-left hover:underline"
                                        >
                                            {briefing.headline}
                                        </button>
                                    </h3>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        <time dateTime={briefing.publishedAt}>
                                            {formatDate(briefing.publishedAt)}
                                        </time>
                                    </p>
                                </article>
                            ))}
                        </div>
                    </div>
                ) : (
                    <p className="mt-6 border-t border-border pt-5 text-sm text-muted-foreground">
                        Verified Kenyan smartphone launches, local pricing, and device reviews
                        appear here automatically as Kenya Tech Pulse and the editorial desk
                        publish new coverage.
                    </p>
                )}
            </section>

            {/* 5. Explore Technology by Topic (4 Additional Beats with Varied Editorial Treatments) */}
            <section aria-label="Explore Kenyan technology by topic" className="border-t border-border pt-10">
                <div className="mb-8">
                    <p className="kicker text-brand-red">Explore by Topic</p>
                    <h2 className="mt-1.5 font-serif text-2xl font-bold tracking-tight md:text-3xl">
                        Inside Kenya’s technology landscape
                    </h2>
                </div>

                <div className="grid gap-10 md:grid-cols-2">
                    {otherTopics.map(({ meta, articles: topicArticles, briefings: topicBriefings }) => {
                        const hasItems = topicArticles.length > 0 || topicBriefings.length > 0
                        return (
                            <section
                                key={meta.id}
                                id={`topic-${meta.id}`}
                                aria-labelledby={`heading-${meta.id}`}
                                className="scroll-mt-20 min-w-0 border-t-2 border-foreground/80 pt-5"
                            >
                                <div className="border-b border-border pb-4">
                                    <h3
                                        id={`heading-${meta.id}`}
                                        className="font-serif text-xl font-bold md:text-2xl"
                                    >
                                        {meta.label}
                                    </h3>
                                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                        {meta.description}
                                    </p>
                                </div>

                                {hasItems ? (
                                    <div className="mt-4 divide-y divide-border">
                                        {topicArticles.slice(0, 3).map((article) => (
                                            <article
                                                key={article.id}
                                                className="py-4 first:pt-0 last:pb-0"
                                            >
                                                <h4 className="font-serif text-lg font-bold leading-snug">
                                                    <Link
                                                        href={article.href}
                                                        className="headline-link"
                                                    >
                                                        {article.title}
                                                    </Link>
                                                </h4>
                                                <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                                                    {article.excerpt}
                                                </p>
                                                <p className="mt-2 text-xs text-muted-foreground">
                                                    <time dateTime={article.publishedAt}>
                                                        {formatDate(article.publishedAt)}
                                                    </time>
                                                    {article.readTime
                                                        ? ` · ${article.readTime}`
                                                        : ""}
                                                </p>
                                            </article>
                                        ))}

                                        {topicBriefings
                                            .slice(0, Math.max(1, 3 - topicArticles.length))
                                            .map((briefing) => (
                                                <article
                                                    key={briefing.id}
                                                    className="py-4 first:pt-0 last:pb-0"
                                                >
                                                    <p className="kicker text-brand-red">
                                                        Kenya Tech Pulse
                                                    </p>
                                                    <h4 className="mt-1 font-serif text-base font-bold leading-snug">
                                                        <button
                                                            type="button"
                                                            onClick={() => openBriefing(briefing)}
                                                            className="text-left hover:underline"
                                                        >
                                                            {briefing.headline}
                                                        </button>
                                                    </h4>
                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                        <time dateTime={briefing.publishedAt}>
                                                            {formatDate(briefing.publishedAt)}
                                                        </time>
                                                    </p>
                                                </article>
                                            ))}
                                    </div>
                                ) : (
                                    <p className="mt-4 text-sm text-muted-foreground">
                                        New verified stories in {meta.label} will appear here as
                                        they are published.{" "}
                                        <Link
                                            href={`/search?q=${encodeURIComponent(meta.shortLabel)}`}
                                            className="font-semibold text-brand-red hover:underline"
                                        >
                                            Search archive ↗
                                        </Link>
                                    </p>
                                )}
                            </section>
                        )
                    })}
                </div>
            </section>

            {/* 6. Complete Tech Kenya Archive (Filterable) */}
            {articles.length > 0 && (
                <section aria-label="All Tech Kenya articles" className="border-t border-border pt-10">
                    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="kicker text-brand-red">Archive</p>
                            <h2 className="mt-1 font-serif text-2xl font-bold">
                                All Tech Kenya reporting
                            </h2>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                aria-pressed={selectedCategory === "all"}
                                onClick={() => {
                                    setSelectedCategory("all")
                                    setVisibleLimit(9)
                                }}
                                className={[
                                    "rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                                    selectedCategory === "all"
                                        ? "border-foreground bg-foreground text-background"
                                        : "border-border bg-card text-muted-foreground hover:text-foreground",
                                ].join(" ")}
                            >
                                All ({articles.length})
                            </button>
                            {categories.map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    aria-pressed={selectedCategory === cat}
                                    onClick={() => {
                                        setSelectedCategory(cat)
                                        setVisibleLimit(9)
                                    }}
                                    className={[
                                        "rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                                        selectedCategory === cat
                                            ? "border-foreground bg-foreground text-background"
                                            : "border-border bg-card text-muted-foreground hover:text-foreground",
                                    ].join(" ")}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    </div>

                    {visibleArchive.length > 0 ? (
                        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                            {visibleArchive.map((article) => (
                                <ArticleCard key={article.id} article={article} />
                            ))}
                        </div>
                    ) : (
                        <p className="py-6 text-sm text-muted-foreground">
                            All articles in this selection are featured above.
                        </p>
                    )}

                    {archivePool.length > visibleArchive.length && (
                        <div className="mt-8 text-center">
                            <button
                                type="button"
                                onClick={() => setVisibleLimit((n) => n + 9)}
                                className="rounded-full border border-border bg-card px-6 py-2.5 text-sm font-semibold hover:bg-muted"
                            >
                                Load more articles ({archivePool.length - visibleArchive.length}{" "}
                                remaining)
                            </button>
                        </div>
                    )}
                </section>
            )}
        </div>
    )
}
