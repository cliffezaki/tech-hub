import { headlineVariables } from "@/lib/title-typography"
import Link from "next/link"
import { SafeImage } from "@/components/safe-image"
import { formatDate } from "@/lib/format"
import type { ArticleSummary } from "@/lib/types"

export function ReviewSpotlight({ article,label,description,subheading }: { article: ArticleSummary;label:string;description:string;subheading:string }) {
    return <article id="spotlight" aria-label={label} className="mb-10 border-t pt-5">
        <p className="kicker hidden lg:block mb-5 text-brand-red">{label} · {article.category}</p>
        {subheading&&<p className="mb-2 font-semibold">{subheading}</p>}{description&&<p className="mb-3 text-sm">{description}</p>}
        <div className="grid items-start gap-6 lg:grid-cols-3 lg:gap-8">
            <div className="min-w-0"><p className="kicker mb-3 text-brand-red lg:hidden">{label} · {article.category}</p>
                <h2 data-article-title style={headlineVariables(article)} className="text-3xl font-black leading-tight md:text-4xl"><Link className="hover:underline" href={article.href}>{article.title}</Link></h2>
                <p className="mt-4 text-base leading-relaxed text-muted-foreground">{article.excerpt}</p>
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{article.author} · <time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time> · {article.readTime}</p>
                <Link href={article.href} className="mt-5 inline-block border-b pb-1 text-sm font-semibold">Read the review <span aria-hidden="true">↗</span><span className="sr-only">: {article.title}</span></Link>
                {!!article.quickFacts?.length && <section className="mt-5 border-t pt-3">
                    <h3 className="kicker text-brand-red">At a Glance</h3>
                    <ul className="mt-1 divide-y">{article.quickFacts.slice(0, 3).map(fact => <li key={fact} className="py-2 text-sm leading-snug">{fact}</li>)}</ul>
                </section>}
            </div>
            <Link href={article.href} aria-label={`Read ${article.title}`} className="order-first lg:order-last relative block aspect-[3/2] overflow-hidden rounded-lg bg-muted lg:col-span-2">
                <SafeImage src={article.imageUrl!} alt={article.imageAlt || article.title} fill priority sizes="(max-width: 1023px) 100vw, 66vw" className="object-cover" />
            </Link>
        </div>
    </article>
}
