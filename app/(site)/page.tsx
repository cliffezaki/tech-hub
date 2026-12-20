import { Fragment } from "react"
import { SectionCopy } from "@/components/section-copy"
import { getSections } from "@/lib/sections"
import { headlineVariables } from "@/lib/title-typography"
import Link from "next/link"
import { TrendingNews } from "@/components/trending-news"
import { EditorialGrid, ReviewStrip } from "@/components/editorial-stories"
import { ArticleRow } from "@/components/article-row"
import { NewsTicker } from "@/components/news-ticker"
import { ArrowRight, PenLine } from "lucide-react"

import { ArticleCard } from "@/components/article-card"
import { NewsletterBox } from "@/components/newsletter-box"
import { SafeImage } from "@/components/safe-image"
import { SectionHeading } from "@/components/section-heading"
import { Button } from "@/components/ui/button"
import { getHomepageContent } from "@/lib/content"
import { formatDate } from "@/lib/format"
import { AdSlot } from "@/components/ad-slot"
import { HomepageExplainers } from "@/components/homepage-explainers"

export const revalidate = 3600

export default async function Home() {
    const s = await getSections()
    const { settings, lead, secondary, featured, related, latestNews, sections, newsCount, ticker, reviews } =
        await getHomepageContent()

    if (!lead) {
        return (
            <div className="site-container flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
                <PenLine className="h-12 w-12 text-muted-foreground/40" />
                <h1 className="mt-6 text-3xl font-bold">Nothing published yet</h1>
                <p className="mt-3 max-w-md text-muted-foreground">
                    {settings.siteName} is ready to go. Write your first story in the dashboard and it will
                    appear here straight away.
                </p>
                <Link href="/admin" className="mt-6">
                    <Button>
                        Open the dashboard
                        <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                </Link>
            </div>
        )
    }

    const heroTitle = settings.heroTitle || lead.title
    const heroSubtitle = settings.heroSubtitle || lead.excerpt

    return (
        <div>
            {s.ticker.visible && (
                <div className="site-container">
                    <NewsTicker articles={ticker} />
                </div>
            )}
            <AdSlot slot="homepage-top" />
            {/* Lead story with two supporting highlights */}
            <section className="border-b bg-muted/20">
                <div className="home-lead site-container py-4 lg:py-10">
                    <div className="grid gap-10 lg:grid-cols-12">
                        <div className="lg:col-span-8 lg:flex lg:flex-col lg:[&>:has(+.beyond-headlines)]:mb-6">
                            {s.lead.visible && (
                                <Link href={lead.href} id="lead-story" className="lead-link group block">
                                    <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-muted">
                                        {lead.imageUrl && (
                                            <SafeImage
                                                src={lead.imageUrl}
                                                alt={lead.imageAlt || lead.title}
                                                fill
                                                priority
                                                sizes="(max-width: 1024px) 100vw, 66vw"
                                                className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                                            />
                                        )}
                                    </div>

                                    <div className="mt-6">
                                        <div className="flex flex-wrap items-center gap-3">
                                            <span className="kicker rounded-full bg-brand-solid px-2.5 py-1 text-brand-on-solid">
                                                {s.lead.name === "Lead story"
                                                    ? settings.heroEyebrow
                                                    : s.lead.name}
                                            </span>
                                            <span className="kicker text-muted-foreground">
                                                {s.lead.subheading || lead.category}
                                            </span>
                                        </div>

                                        <h1
                                            data-article-title
                                            style={headlineVariables(lead)}
                                            data-title-section="lead"
                                            className="lead-heading mt-4 text-3xl font-black leading-[1.08] text-balance md:text-5xl lg:text-6xl"
                                        >
                                            <span className="headline-link">
                                                <span className="hidden lg:inline">{heroTitle}</span>
                                                <span className="lg:hidden">
                                                    {lead.mobileHeadline || heroTitle}
                                                </span>
                                            </span>
                                        </h1>

                                        <p className="lead-deck mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground md:text-xl">
                                            {s.lead.description || heroSubtitle}
                                        </p>
                                        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-red group-hover:underline underline-offset-4">
                                            Read Full Article{" "}
                                            <ArrowRight className="size-4" aria-hidden="true" />
                                        </span>

                                        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                                            <span className="font-medium text-foreground/80">
                                                {lead.author}
                                            </span>
                                            <span aria-hidden="true">·</span>
                                            <time dateTime={lead.publishedAt}>
                                                {formatDate(lead.publishedAt)}
                                            </time>
                                            <span aria-hidden="true">·</span>
                                            <span>{lead.readTime}</span>
                                        </div>
                                    </div>
                                </Link>
                            )}
                            {s.lead.visible && s.facts.visible && !!lead.quickFacts?.length && (
                                <section
                                    aria-label={s.facts.name}
                                    id="lead-facts"
                                    className="lead-facts mt-8 border-t pt-5"
                                >
                                    <h2 className="kicker hidden text-brand-red lg:block">{s.facts.name}</h2>
                                    <SectionCopy item={s.facts} />
                                    <details className="lg:hidden">
                                        <summary className="kicker cursor-pointer list-none py-2 text-brand-red">
                                            <span aria-hidden="true">▸</span> {s.facts.name}
                                        </summary>
                                        <ul className="mt-3 grid gap-x-6 sm:grid-cols-2">
                                            {lead.quickFacts.slice(0, 6).map((fact, i) => (
                                                <li
                                                    key={i}
                                                    className="ml-4 list-disc border-b py-1.5 text-[0.8125rem] leading-5"
                                                >
                                                    {fact}
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                    <ul className="mt-3 hidden lg:grid gap-x-6 sm:grid-cols-2">
                                        {lead.quickFacts.slice(0, 6).map((fact, i) => (
                                            <li
                                                key={i}
                                                className="ml-4 list-disc border-b py-1.5 text-[0.8125rem] leading-5"
                                            >
                                                {fact}
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}
                            {s.beyond.visible && related.length > 0 && (
                                <section
                                    id="beyond"
                                    aria-label={s.beyond.name}
                                    className="beyond-headlines mt-6 border-t border-border pt-4 lg:mt-auto"
                                >
                                    <h2 className="kicker">{s.beyond.name}</h2>
                                    <SectionCopy item={s.beyond} />
                                    <div
                                        className={
                                            related.length > 1
                                                ? "beyond-headlines-grid mt-2 grid grid-cols-1 sm:grid-cols-2"
                                                : "mt-2"
                                        }
                                    >
                                        {related.map((article) => (
                                            <Link
                                                key={article.id}
                                                href={article.href}
                                                className="group block py-3 font-serif text-[0.98rem] leading-snug text-foreground transition-colors hover:text-brand-red focus-visible:underline"
                                            >
                                                <span className="group-hover:underline">{article.title}</span>
                                                {"\u00A0"}
                                                <span
                                                    aria-hidden="true"
                                                    className="inline-block whitespace-nowrap text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand-red"
                                                >
                                                    ↗
                                                </span>
                                            </Link>
                                        ))}
                                    </div>
                                </section>
                            )}
                        </div>

                        {
                            <div className="lg:col-span-4 lg:flex lg:flex-col lg:[&>section]:min-h-[22rem] lg:[&>section]:flex-[1_1_0px]">
                                {s.trending.visible && (
                                    <TrendingNews
                                        name={s.trending.name}
                                        description={s.trending.description}
                                        subheading={s.trending.subheading}
                                    />
                                )}
                                {s.also.visible && secondary.length > 0 && (
                                    <>
                                        <h2
                                            id="also"
                                            className="kicker mt-8 border-b pb-3 text-muted-foreground"
                                        >
                                            {s.also.name}
                                        </h2>
                                        <div
                                            data-title-section="also"
                                            className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-1"
                                        >
                                            {(s.also.description || s.also.subheading) && (
                                                <div>
                                                    <SectionCopy item={s.also} />
                                                </div>
                                            )}
                                            {secondary.map((article) => (
                                                <ArticleCard
                                                    key={article.id}
                                                    article={article}
                                                    className="[&_h3]:line-clamp-3 lg:[&_p]:line-clamp-3 lg:[&>div:last-child]:px-5 lg:[&>div:last-child]:pb-5"
                                                />
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                        }
                    </div>
                </div>
            </section>

            {[
                {
                    id: "featured",
                    content: (
                        <Fragment key="featured">
                            {s.featured.visible && featured.length > 0 && (
                                <section id="featured" className="site-container py-12 md:py-16">
                                    <SectionHeading
                                        title={s.featured.name}
                                        subheading={s.featured.subheading}
                                        subtitle={s.featured.description}
                                    />
                                    <div data-title-section="featured">
                                        <EditorialGrid articles={featured} />
                                    </div>
                                </section>
                            )}
                        </Fragment>
                    ),
                },
                {
                    id: "reviews",
                    content: (
                        <Fragment key="reviews">
                            {s.reviews.visible && reviews.length > 0 && (
                                <section
                                    className="site-container pb-12 md:pb-16"
                                    aria-label={s.reviews.name}
                                >
                                    <SectionHeading
                                        title={s.reviews.name}
                                        subtitle={s.reviews.description}
                                        href="/reviews"
                                        linkLabel={"View all " + s.reviews.name}
                                    />
                                    <div data-title-section="reviews">
                                        <ReviewStrip articles={reviews} />
                                    </div>
                                </section>
                            )}
                        </Fragment>
                    ),
                },
                {
                    id: "everyday",
                    content: (
                        <Fragment key="everyday">
                            <HomepageExplainers />
                        </Fragment>
                    ),
                },
                {
                    id: "more",
                    content: (
                        <Fragment key="more">
                            {s.more.visible && s.news.visible && latestNews.length > 0 && (
                                <section
                                    id="more-news"
                                    className={featured.length > 0 ? "border-t bg-muted/20" : "bg-muted/20"}
                                >
                                    <div className="site-container py-12 md:py-16">
                                        <SectionHeading
                                            title={s.more.name}
                                            subheading={s.more.subheading}
                                            subtitle={
                                                s.more.description ||
                                                `${newsCount} article${newsCount === 1 ? "" : "s"} published`
                                            }
                                            href="/news"
                                            linkLabel={"All " + s.news.name}
                                        />
                                        <div
                                            data-title-section="more"
                                            className="max-w-5xl sm:[&_h3]:text-[1.375rem]"
                                        >
                                            {latestNews.map((article) => (
                                                <ArticleRow key={article.id} article={article} extended />
                                            ))}
                                        </div>
                                    </div>
                                </section>
                            )}
                        </Fragment>
                    ),
                },
            ]
                .sort((a, b) => s[a.id].order - s[b.id].order)
                .map((block) => block.content)}
            {/* Sections are linked, not unpacked — each has its own page */}
            <AdSlot slot="homepage-middle" />
            {s.directory.visible && (
                <section id="directory" className="site-container py-12 md:py-16">
                    <SectionHeading
                        title={s.directory.name}
                        subheading={s.directory.subheading}
                        subtitle={s.directory.description}
                    />
                    <div className="grid items-start gap-6 lg:grid-cols-12">
                        <div className="min-w-0 lg:col-span-8">
                            <div className="grid gap-4 sm:grid-cols-2">
                                {sections
                                    .filter((i) => s[i.section].visible)
                                    .sort((a, b) => s[a.section].order - s[b.section].order)
                                    .map((item) => (
                                        <Link
                                            key={item.section}
                                            href={item.href}
                                            className="group rounded-xl border bg-card p-5 transition-colors hover:border-foreground/30 hover:bg-accent"
                                        >
                                            <div className="flex items-center justify-between gap-3">
                                                <h3 className="text-lg font-bold">{s[item.section].name}</h3>
                                                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                                            </div>
                                            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                                                {s[item.section].description || item.subtitle}
                                            </p>
                                            <p className="mt-3 text-xs uppercase tracking-wider text-muted-foreground">
                                                {item.count} article
                                                {item.count === 1 ? "" : "s"}
                                            </p>
                                        </Link>
                                    ))}
                            </div>
                        </div>

                        <div className="lg:col-span-4">
                            <NewsletterBox
                                title={settings.newsletterTitle}
                                text={settings.newsletterText}
                                contactEmail={settings.contactEmail}
                            />
                        </div>
                    </div>
                </section>
            )}
        </div>
    )
}
