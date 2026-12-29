import { headers } from "next/headers"
import { getSections } from "@/lib/sections"
import { headlineStyle } from "@/lib/title-typography"
import { ReadingGuide } from "@/components/reading-guide"
import { topicSlug } from "@/lib/topics"
import { ReaderTools } from "@/components/reader-tools"
import { ArticleLike } from "@/components/article-like"
import Link from "next/link"
import { ArticleSharing } from "@/components/article-sharing"
import { AdSlot } from "@/components/ad-slot"
import { ArticleComments } from "@/components/article-comments"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"

import { ArticleCard } from "@/components/article-card"
import { Markdown } from "@/components/markdown"
import { SafeImage } from "@/components/safe-image"
import { getArticleDetail, getRelatedArticles } from "@/lib/content"
import { formatDate } from "@/lib/format"
import { getSiteUrl } from "@/lib/site"
import { SECTION_META } from "@/lib/types"
import { authorHref } from "@/lib/authors"
import type { ArticleSection } from "@/lib/types"

interface ArticleDetailPageProps {
    edition?: import("@/lib/content").ArticleDetail
    sources?: {name:string;title:string;url:string}[]
    updated?: string
    section: ArticleSection
    slug: string
}

export async function ArticleDetailPage({
    section,
    slug, edition, sources, updated,
}: ArticleDetailPageProps) {
    const article = edition || await getArticleDetail(section, slug)

    if (!article) {
        notFound()
    }

    const related = await getRelatedArticles(article)
    const s = await getSections()
    const meta = {...SECTION_META[section],label:s[section].name}

    const nonce = (await headers()).get("x-techhub-csp-nonce") ?? undefined

    // Helps Google show the headline, author, and image in search results.
    const structuredData = {
        "@context": "https://schema.org",
        "@type": edition || article.demo ? "Article" : "NewsArticle",
        headline: article.title,
        description: article.excerpt,
        image: article.imageUrl ? [article.imageUrl] : undefined,
        datePublished: article.publishedAt,
        dateModified: updated || article.publishedAt,
        author: [{ "@type": article.demo ? "Organization" : "Person", name: article.author, url: `${getSiteUrl()}${authorHref(article.author)}` }],
        mainEntityOfPage: `${getSiteUrl()}${article.href}`,
    }

    return (
        <>
            <script
                nonce={nonce}
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify(structuredData).replace(
                        /</g,
                        "\\u003c"
                    ),
                }}
            />

            <script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: getSiteUrl() },
                { "@type": "ListItem", position: 2, name: meta.label, item: `${getSiteUrl()}/${section}` },
                { "@type": "ListItem", position: 3, name: article.title, item: `${getSiteUrl()}${article.href}` },
            ] }).replace(/</g, "\\u003c") }} />
            <AdSlot slot="article-top" />
            <article className="reading-page site-container py-8 md:py-12">
                <Link
                    href={`/${section}`}
                    className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to {meta.label}
                </Link>

                <header className="mx-auto mt-6 max-w-3xl">
                    <span className="kicker text-brand-red">
                        {edition?s.everyday.name:article.category}
                    </span>
                    {article.demo && (
                        <p className="mt-3 rounded border bg-muted/30 p-3 text-sm">
                            Editorial sample · Researched demo content, not original reporting or hands-on testing.
                            Edit or remove this story from the CMS.
                        </p>
                    )}
                    {article.sponsorship && (
                        <p className="mt-3 rounded border p-3 text-sm font-semibold">
                            {article.sponsorship}
                        </p>
                    )}

                    <h1 style={headlineStyle(article.titleFont,article.titleSize,article.titleBold,article.titleItalic)} className="mt-3 text-3xl font-black leading-[1.12] text-balance md:text-5xl">
                        {article.title}
                    </h1>

                    {article.excerpt && (
                        <p className="mt-4 text-lg leading-relaxed text-muted-foreground md:text-xl">
                            {article.excerpt}
                        </p>
                    )}

                    <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-4 text-sm text-muted-foreground">
                        <Link href={authorHref(article.author)} className="font-medium text-foreground hover:underline">
                            {article.author}
                        </Link>
                        <span aria-hidden="true">·</span>
                        <time dateTime={article.publishedAt}>
                            {formatDate(article.publishedAt)}
                        </time>
                        <span aria-hidden="true">·</span>
                        <span>{article.readTime}</span>
                    </div>
                    <ReaderTools articleId={article.id} />
                </header>

                {article.imageUrl && (
                    <figure className="mx-auto mt-8 max-w-4xl">
                        <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-muted">
                            <SafeImage
                                src={article.imageUrl}
                                alt={article.imageAlt || article.title}
                                fill
                                priority
                                sizes="(max-width: 1024px) 100vw, 900px"
                                className="object-cover"
                            />
                        </div>
                        {article.imageCredit && (
                            <figcaption className="mt-2 text-xs text-muted-foreground">
                                Image: {article.imageCredit}
                            </figcaption>
                        )}
                    </figure>
                )}

                <div className="mx-auto mt-10 max-w-3xl">
                    <AdSlot slot="article-middle" />
                    <ReadingGuide />
                    <div id="article-content" className="[&_h2]:scroll-mt-24 [&_h3]:scroll-mt-24"><Markdown content={article.content} /></div>
                    {!!article.tags?.length && <nav aria-label="Article topics" className="mt-8 flex flex-wrap gap-2">{article.tags.map(tag => <Link key={tag} href={`/topics/${topicSlug(tag)}`} className="rounded-full border px-3 py-1.5 text-sm hover:bg-muted">{tag}</Link>)}</nav>}
                    <AdSlot slot="article-bottom" />
                    <>{sources && <details className="my-6 border-y py-4"><summary className="cursor-pointer font-semibold">Sources &amp; further reading</summary><ul className="mt-3 space-y-2">{sources.map(s=><li key={s.url}><a className="underline" href={s.url}>{s.name} — {s.title}</a></li>)}</ul></details>}</>
                    <ArticleLike articleId={article.id} />
                    <ArticleSharing title={article.title} url={`${getSiteUrl()}${article.href}`} image={article.imageUrl} />
                    <ArticleComments articleId={article.id} />
                </div>

                <div className="mx-auto mt-12 max-w-3xl border-t pt-6">
                    <Link
                        href={`/${section}`}
                        className="inline-flex items-center gap-2 text-sm font-medium transition-colors hover:text-brand-red"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        More {meta.label} stories
                    </Link>
                </div>
            </article>

            {related.length > 0 && (
                <aside className="border-t bg-muted/20">
                    <div className="site-container py-12">
                        <h2 className="mb-6 border-b pb-4 text-2xl font-bold">
                            Related reading
                        </h2>
                        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                            {related.map((item) => (
                                <ArticleCard key={item.id} article={item} />
                            ))}
                        </div>
                    </div>
                </aside>
            )}
        </>
    )
}
