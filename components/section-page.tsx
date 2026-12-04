import { EverydayFeature } from "@/components/everyday-feature"
import { kenyaFeed } from "@/lib/kenya-feed"
import Link from "next/link"
import { ArticleCollection } from "@/components/article-collection"
import { ExplainerCollection } from "@/components/explainer-collection"
import { ReviewCollection } from "@/components/review-collection"
import { NewsTicker } from "@/components/news-ticker"
import { FileText } from "lucide-react"

import { SectionCollection } from "@/components/section-collection"
import { Button } from "@/components/ui/button"
import { getSectionArticles, getPublishedPage, getAllArticleSummaries, getTickerArticles } from "@/lib/content"
import { Markdown } from "@/components/markdown"
import { AdSlot } from "@/components/ad-slot"
import { notFound } from "next/navigation"
import { SECTION_META } from "@/lib/types"
import type { ArticleSection } from "@/lib/types"

export async function SectionPage({ section }: { section: ArticleSection }) {
    const showTicker = section === "news" || section === "reviews" || section === "tech-kenya"
    const [articles, ticker] = await Promise.all([
        getSectionArticles(section),
        showTicker ? getTickerArticles(section) : Promise.resolve([]),
    ])
    const published = section === "how-stuff-works" ? await getAllArticleSummaries() : []
    const discovery = published.filter(a => a.section === "news" || a.section === "reviews").slice(0, 7)
    const kenyaStories = section === "tech-kenya" ? (await kenyaFeed().catch(() => [])).map(({id,headline,summary,paragraphs,publishedAt})=>({id,headline,summary,paragraphs,publishedAt})) : []
    const compactHeader = ["news", "how-stuff-works", "tech-kenya"].includes(section)
    const meta = SECTION_META[section]
    const page = await getPublishedPage(section)
    if (!page) notFound()

    return (
        <>
        {showTicker && <div className="site-container"><NewsTicker articles={ticker} /></div>}
        <div data-title-section={({news:"newsPage",reviews:"reviewsPage","tech-kenya":"kenyaPage","how-stuff-works":"guidesPage"} as Record<string,string>)[section]} className={showTicker || section === "how-stuff-works" ? "site-container pt-3 pb-10 md:pt-4 md:pb-14" : "site-container py-10 md:py-14"}>
            {compactHeader ? <h1 className="kicker text-brand-red">{meta.label}</h1> : section !== "reviews" && <header className="border-b pb-8">
                <p className="kicker text-brand-red">{meta.label}</p>
                <h1 className="mt-3 text-4xl font-black tracking-tight md:text-5xl">
                    {page.title}
                </h1>
                <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
                    {page.excerpt}
                </p>
                {page.content && (
                    <div className="mt-6">
                        <Markdown content={page.content} />
                    </div>
                )}
            </header>}

            <AdSlot slot={section} />
            {articles.length === 0 && section === "how-stuff-works" ? <EverydayFeature /> : articles.length === 0 ? (
                <div className="py-20 text-center">
                    <FileText className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <h2 className="mt-4 text-xl font-bold">Nothing here yet</h2>
                    <p className="mt-2 text-muted-foreground">
                        No {meta.label} stories have been published so far.
                    </p>
                    <Link href="/" className="mt-6 inline-block">
                        <Button variant="outline">Back to the homepage</Button>
                    </Link>
                </div>
            ) : (
                section === "how-stuff-works" ? <ExplainerCollection articles={articles} discovery={discovery} published={published} daily={<EverydayFeature />} /> : section === "how-to" ? <ArticleCollection articles={articles} leadLayout /> : section === "reviews" ? <ReviewCollection articles={articles} /> : <SectionCollection kenyaStories={kenyaStories} articles={articles} section={section} />
            )}
        </div>
        </>
    )
}

