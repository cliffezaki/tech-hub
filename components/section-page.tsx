import { getSections } from "@/lib/sections"
import { EverydayFeature } from "@/components/everyday-feature"
import { previousEditionAsFeatured } from "@/lib/everyday"
import { kenyaFeed } from "@/lib/kenya-feed"
import Link from "next/link"
import { ArticleCollection } from "@/components/article-collection"
import { ExplainerCollection } from "@/components/explainer-collection"
import { ReviewCollection } from "@/components/review-collection"
import { NewsTicker } from "@/components/news-ticker"
import { FileText } from "lucide-react"

import { SectionCollection } from "@/components/section-collection"
import { TechKenyaPage } from "@/components/tech-kenya-page"
import { classifyKenyaTopic } from "@/lib/kenya-topics"
import { Button } from "@/components/ui/button"
import { editorDocument } from "@/lib/legacy-document"
import { publishedBody, getSectionArticles, getPublishedPage, getAllArticleSummaries, getTickerArticles } from "@/lib/content"
import { Markdown } from "@/components/markdown"
import { AdSlot } from "@/components/ad-slot"
import { notFound } from "next/navigation"
import { SECTION_META } from "@/lib/types"
import type { ArticleSection } from "@/lib/types"

async function leadParagraphs(id: string) {
    const content = await publishedBody(id)
    try {
        return (editorDocument(content).content || [])
            .filter(block => block.type === "paragraph")
            .map(block => (block.content || []).map(node => node.type === "hardBreak" ? " " : node.text || "").join("").trim())
            .filter(Boolean)
    } catch {
        // An unsupported legacy block should not take down the section.
        console.warn("Using the saved Kenya excerpt for an unsupported article format", id)
        return []
    }
}

export async function SectionPage({ section }: { section: ArticleSection }) {
    const s = await getSections()
    const showTicker = s.ticker.visible && ["news","reviews","tech-kenya"].includes(section)
    const [articles, ticker] = await Promise.all([
        getSectionArticles(section),
        showTicker ? getTickerArticles(section) : Promise.resolve([]),
    ])
    const published =
        section === "how-stuff-works" || section === "tech-kenya"
            ? await getAllArticleSummaries()
            : []
    const promotedPrevious =
        section === "how-stuff-works"
            ? await previousEditionAsFeatured().catch(() => null)
            : null
    const explainerArticles =
        section === "how-stuff-works" && promotedPrevious
            ? [promotedPrevious, ...articles.filter((a) => a.id !== promotedPrevious.id)]
            : articles
    const discovery = published.filter(a => a.section === "news" || a.section === "reviews").slice(0, 7)
    const kenyaStories = section === "tech-kenya" && s.pulse.visible
        ? (await kenyaFeed().catch(() => [])).map(({ id, headline, summary, publishedAt, paragraphs }) =>
              ({ id, headline, summary, publishedAt, paragraphs }))
        : []
    const heroParagraphs = section === "tech-kenya" && articles[0] ? await leadParagraphs(articles[0].id) : []
    const smartphoneExtras =
        section === "tech-kenya"
            ? published
                  .filter(
                      (a) =>
                          a.section !== "tech-kenya" &&
                          classifyKenyaTopic(`${a.title} ${a.excerpt} ${(a.tags || []).join(" ")}`, a.category) ===
                              "smartphones"
                  )
                  .slice(0, 4)
            : []
    const compactHeader = section === "news"
    const info=s[section]
    const meta = {...SECTION_META[section],label:info.name}
    const page = await getPublishedPage(section)
    if (!page) notFound()

    return (
        <>
        {showTicker && <div className="site-container"><NewsTicker articles={ticker} /></div>}
        <div data-title-section={({news:"newsPage",reviews:"reviewsPage","tech-kenya":"kenyaPage","how-stuff-works":"guidesPage"} as Record<string,string>)[section]} className={showTicker || section === "how-stuff-works" ? "site-container pt-4 pb-10 md:pt-6 md:pb-14" : "site-container py-8 md:py-12"}>
            {section === "how-stuff-works" || section === "tech-kenya" ? null : compactHeader ? <h1 className="kicker text-brand-red">{meta.label}</h1> : section !== "reviews" && <header className="border-b pb-8">
                <p className="kicker text-brand-red">{meta.label}</p>
                <h1 className="mt-3 text-4xl font-black tracking-tight md:text-5xl">
                    {info.name!==SECTION_META[section].label?info.name:page.title}
                </h1>
                <p className="mt-3 max-w-2xl text-lg text-muted-foreground">
                    {info.description||page.excerpt}
                </p>
                {page.content && (
                    <div className="mt-6">
                        <Markdown content={page.content} />
                    </div>
                )}
            </header>}

            {["reviews","how-stuff-works"].includes(section) && <p className="section-masthead kicker text-brand-red" hidden={info.name===SECTION_META[section].label}>{info.name}</p>}
            {info.subheading&&section!=="tech-kenya"&&<p className="my-2 font-semibold">{info.subheading}</p>}
            {info.description&&!["tech-kenya","how-to"].includes(section)&&<p className="my-2 text-muted-foreground">{info.description}</p>}
            <AdSlot slot={section} />
            {explainerArticles.length === 0 && section === "how-stuff-works" ? <EverydayFeature primaryHeading /> : articles.length === 0 && section !== "how-stuff-works" ? (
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
                section === "how-stuff-works" ? <ExplainerCollection articles={explainerArticles} discovery={discovery} published={published} daily={<EverydayFeature primaryHeading />} /> : section === "tech-kenya" ? <TechKenyaPage heroParagraphs={heroParagraphs} articles={articles} kenyaStories={kenyaStories} smartphoneExtras={smartphoneExtras} subtitle={info.description || page.excerpt || meta.subtitle} /> : section === "how-to" ? <ArticleCollection articles={articles} leadLayout /> : section === "reviews" ? <ReviewCollection articles={articles} /> : <SectionCollection kenyaStories={kenyaStories} articles={articles} section={section} />
            )}
        </div>
        </>
    )
}

