"use client"
import { SectionCopy } from "@/components/section-copy"
import { useSections } from "@/components/section-context"

import { headlineVariables } from "@/lib/title-typography"
import { formatDate } from "@/lib/format"
import Link from "next/link"
import { useRef, useState } from "react"
import { ArticleCard } from "@/components/article-card"
import { SafeImage } from "@/components/safe-image"
import { SectionHeading } from "@/components/section-heading"
import { explainerLayout } from "@/lib/explainer-layout"
import type { ArticleSummary } from "@/lib/types"

function TextStory({ article }: { article: ArticleSummary }) {
    return (
        <article className="min-w-0 py-5 first:pt-0 last:pb-0">
            <h3
                data-article-title
                style={headlineVariables(article)}
                className="font-serif text-xl font-bold leading-snug break-words"
            >
                <Link className="headline-link" href={article.href}>
                    {article.title}
                </Link>
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {article.excerpt}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
                <span aria-hidden="true">·</span>
                <Link
                    href={article.href}
                    className="font-semibold text-brand-red hover:underline"
                >
                    {article.readTime} <span aria-hidden="true">↗</span>
                    <span className="sr-only">: {article.title}</span>
                </Link>
            </div>
        </article>
    )
}

export function ExplainerCollection({
    articles,
    discovery = [],
    published = [],
    daily,
}: {
    daily?: React.ReactNode
    articles: ArticleSummary[]
    discovery?: ArticleSummary[]
    published?: ArticleSummary[]
}) {
    const s = useSections()
    const { hero, topics, explore, cards: availableCards, collections } = explainerLayout(articles)
    const [count, setCount] = useState(4)
    const [announcement, setAnnouncement] = useState("")
    const grid = useRef<HTMLDivElement>(null)

    if (!hero) {
        return (
            <div className="space-y-10">
                {daily}
                <p className="py-8 text-muted-foreground">New explainers are on their way.</p>
            </div>
        )
    }

    const occupied = new Set(
        [hero, ...explore, ...collections.flatMap((group) => group.articles), ...discovery].map(
            (article) => article.id
        )
    )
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
    const related = published
        .filter((article) => !occupied.has(article.id))
        .map((article) => ({
            article,
            score:
                (article.section === "how-stuff-works" ? 2 : 0) +
                [...terms(article)].filter((word) => heroTerms.has(word)).length,
        }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4)
        .map((item) => item.article)

    const relatedIds = new Set(related.map((article) => article.id))
    const cards = availableCards.filter((article) => !relatedIds.has(article.id))
    const title =
        hero.title === "HTTPS protects the connection. It does not certify every claim on the page"
            ? "What HTTPS actually protects"
            : hero.mobileHeadline || hero.title

    function showMore() {
        const next = Math.min(count + 4, cards.length)
        setCount(next)
        setAnnouncement(`Showing ${next} of ${cards.length} explainers.`)
        // Move focus into newly revealed content so removing the last button is safe.
        requestAnimationFrame(() =>
            grid.current?.querySelectorAll<HTMLAnchorElement>(":scope > a")[count]?.focus()
        )
    }

    return (
        <div className="space-y-12 md:space-y-16">
            {/* 1. Everyday Explained prominently at the top */}
            {daily}

            {/* 2. Featured How Stuff Works Explainer immediately below */}
            <section id="explainer" hidden={!s.explainer.visible} aria-label={s.explainer.name} className={daily ? "border-t border-border pt-10 md:pt-12" : ""}>
                <div className="mb-5 flex items-center gap-3">
                    <p className="kicker text-brand-red">{s.explainer.name}</p><SectionCopy item={s.explainer}/>
                    <span aria-hidden="true" className="h-px flex-1 bg-border" />
                </div>

                <article className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
                    <div className="min-w-0 lg:col-span-5">
                        <p className="kicker text-brand-red">{hero.category}</p>
                        <h2
                            data-article-title
                            style={headlineVariables(hero)}
                            className="mt-2 font-serif text-3xl font-bold leading-[1.15] tracking-tight md:text-[2.125rem]"
                        >
                            <Link href={hero.href} className="headline-link">
                                {title}
                            </Link>
                        </h2>
                        <p className="mt-3.5 text-[0.975rem] leading-relaxed text-muted-foreground">
                            {hero.excerpt}
                        </p>
                        <p className="mt-4 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground/80">{hero.author}</span>
                            {" · "}
                            <time dateTime={hero.publishedAt}>{formatDate(hero.publishedAt)}</time>
                            {" · "}
                            <span>{hero.readTime}</span>
                        </p>
                        <Link
                            className="group mt-4 inline-flex items-center gap-1 border-b border-foreground pb-0.5 text-sm font-semibold transition-colors hover:border-brand-red hover:text-brand-red"
                            href={hero.href}
                        >
                            Read More{" "}
                            <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                                ↗
                            </span>
                        </Link>

                        {s.related.visible && !!related.length && (
                            <section className="mt-7 border-t border-border pt-4">
                                <h3 className="kicker text-muted-foreground" id="related">{s.related.name}</h3><SectionCopy item={s.related}/>
                                <div className="explainer-links">
                                    {related.map((article) => (
                                        <Link
                                            key={article.id}
                                            href={article.href}
                                            className="font-serif text-[0.95rem] hover:underline"
                                        >
                                            {article.mobileHeadline || article.title}{" "}
                                            <span aria-hidden="true" className="text-muted-foreground">
                                                ↗
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        )}
                    </div>

                    <Link
                        href={hero.href}
                        aria-label={hero.title}
                        className="group relative order-first block aspect-[4/3] overflow-hidden rounded-lg bg-muted lg:order-last lg:col-span-7 md:aspect-[16/10]"
                    >
                        {hero.imageUrl && (
                            <SafeImage
                                src={hero.imageUrl}
                                alt={hero.imageAlt || ""}
                                fill
                                priority
                                sizes="(max-width:1024px) 100vw, 56vw"
                                className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                            />
                        )}
                        {(hero.quickFacts?.[0] || title === "What HTTPS actually protects") && (
                            <span className="absolute inset-x-0 bottom-0 flex min-h-[20%] items-center bg-gradient-to-t from-black/90 via-black/65 to-transparent px-5 py-4 font-serif text-base leading-snug text-white md:text-lg">
                                {hero.quickFacts?.[0] ||
                                    "Encryption protects information travelling between your browser and the website."}
                            </span>
                        )}
                    </Link>
                </article>
            </section>

            {/* 3. Topic Navigation & Editorial Highlights */}
            {s.subjects.visible && (topics.length > 0 || explore.length > 0) && (
                <section id="subjects" aria-label={s.subjects.name} className="border-t border-border pt-10 has-[+section[data-across]]:mb-8!">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="kicker text-brand-red">{s.subjects.subheading}</p>
                            <h2 className="mt-1.5 font-serif text-2xl font-bold md:text-3xl">
                                {s.subjects.name}
                            </h2><p className="text-sm text-muted-foreground">{s.subjects.description}</p>
                        </div>
                        <Link
                            href="/search?section=how-stuff-works"
                            className="text-sm font-semibold text-brand-red hover:underline"
                        >
                            Search all explainers <span aria-hidden="true">↗</span>
                        </Link>
                    </div>

                    {topics.length > 0 && (
                        <nav aria-label="Explainer topics" className="mt-5 flex flex-wrap gap-2">
                            {topics.map((topic) => (
                                <Link
                                    key={topic}
                                    href={`/search?category=${encodeURIComponent(topic)}&section=how-stuff-works`}
                                    className="rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-brand-red hover:text-brand-red"
                                >
                                    {topic}
                                </Link>
                            ))}
                        </nav>
                    )}

                    {!!explore.length && (
                        <div className="mt-8 grid items-start gap-8 md:grid-cols-2">
                            {explore.map((article) => (
                                <div key={article.id} className="min-w-0 border-t border-border pt-5">
                                    <p className="kicker mb-3 text-brand-red">{article.category}</p>
                                    <TextStory article={article} />
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {/* 4. Explainer Library */}
            {s.library.visible && !!cards.length && (
                <section id="library" aria-label={s.library.name} className="border-t border-border pt-10">
                    <SectionHeading
                        title={s.library.name} subheading={s.library.subheading}
                        subtitle={s.library.description}
                    />
                    <div
                        ref={grid}
                        id="more-explainers"
                        className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4"
                    >
                        {cards.slice(0, count).map((article) => (
                            <ArticleCard key={article.id} article={article} />
                        ))}
                    </div>
                    <p className="sr-only" role="status">
                        {announcement}
                    </p>
                    {count < cards.length && (
                        <div className="mt-8 text-center">
                            <button
                                type="button"
                                aria-controls="more-explainers"
                                className="rounded-full border border-border bg-card px-6 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-foreground hover:bg-muted"
                                onClick={showMore}
                            >
                                Show More
                            </button>
                        </div>
                    )}
                </section>
            )}

            {/* 5. Topic Collections */}
            {s.collections.visible && !!collections.length && (
                <section id="collections" aria-label={s.collections.name} className="border-t border-border pt-10">
                    <SectionHeading
                        title={s.collections.name} subheading={s.collections.subheading}
                        subtitle={s.collections.description||"Curated reading paths grouped by subject"}
                    />
                    <div
                        className={`grid items-start gap-10 ${collections.length > 1 ? "md:grid-cols-2" : ""}`}
                    >
                        {collections.map((group) => (
                            <section
                                key={group.topic}
                                className="min-w-0 border-t-2 border-foreground/80 pt-5"
                            >
                                <div className="flex items-baseline justify-between gap-4 border-b border-border pb-4">
                                    <div>
                                        <p className="kicker text-brand-red">Collection</p>
                                        <h3 className="mt-1 font-serif text-2xl font-bold md:text-3xl">
                                            {group.topic}
                                        </h3>
                                    </div>
                                    <Link
                                        href={`/search?category=${encodeURIComponent(group.topic)}&section=how-stuff-works`}
                                        className="text-xs font-semibold text-brand-red hover:underline"
                                    >
                                        View all ↗
                                    </Link>
                                </div>
                                <div className="mt-5 divide-y divide-border">
                                    {group.articles.map((article) => (
                                        <TextStory key={article.id} article={article} />
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>
                </section>
            )}

            {/* 6. Further reading from across Your Tech Hub (kept restrained at the foot) */}
            {s.across.visible && !!discovery.length && (
                <section id="across" data-across aria-label={s.across.name}>
                    <SectionHeading
                        title={s.across.name} subheading={s.across.subheading}
                        subtitle={s.across.description}
                    />
                    <div className="grid items-start gap-8 md:grid-cols-12">
                        <figure className="md:col-span-6">
                            <Link
                                href={discovery[0].href}
                                className="group relative block aspect-[16/10] overflow-hidden rounded-lg bg-[#252a30] text-white"
                            >
                                {discovery[0].imageUrl && (
                                    <SafeImage
                                        src={discovery[0].imageUrl}
                                        alt={discovery[0].imageAlt || ""}
                                        fill
                                        sizes="(max-width: 767px) 100vw, 50vw"
                                        className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                                    />
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                                <h3
                                    data-article-title
                                    style={headlineVariables(discovery[0])}
                                    className="absolute bottom-0 p-5 font-serif text-xl font-bold leading-snug md:p-6 md:text-2xl"
                                >
                                    {discovery[0].title}
                                </h3>
                            </Link>
                            <figcaption className="mt-3 text-sm leading-relaxed text-muted-foreground">
                                {discovery[0].quickFacts?.[0] || discovery[0].excerpt}
                            </figcaption>
                        </figure>
                        <div className="divide-y divide-border md:col-span-6">
                            {discovery.slice(1, 6).map((article) => (
                                <article key={article.id} className="py-3.5 first:pt-0">
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        <span className="kicker text-brand-red">{article.category}</span>
                                        <span aria-hidden="true">·</span>
                                        <time dateTime={article.publishedAt}>
                                            {formatDate(article.publishedAt)}
                                        </time>
                                        {article.readTime && (
                                            <>
                                                <span aria-hidden="true">·</span>
                                                <span>{article.readTime}</span>
                                            </>
                                        )}
                                    </div>
                                    <h3 className="mt-1 font-serif text-base font-medium leading-snug">
                                        <Link href={article.href} className="hover:underline">
                                            {article.title}
                                        </Link>
                                    </h3>
                                </article>
                            ))}
                        </div>
                    </div>
                </section>
            )}
        </div>
    )
}
