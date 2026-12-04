import Link from "next/link"
import { desk, editionPath, readStory, readingTime } from "@/lib/everyday"
import { formatDate } from "@/lib/format"

export async function EverydayFeature() {
    const state=await desk()
    const active=state.editions.find(e=>e.slug===state.active)
    if(!active) return null
    const story=await readStory(active)
    const archive=state.editions.filter(e=>e.slug!==active.slug)
    return <>
        <section aria-labelledby="everyday-title">
            <header className="mb-5 border-t border-border pt-4 md:mb-6">
            <div className="flex items-center gap-4">
            <p className="kicker text-brand-red">Your daily explainer</p><span aria-hidden="true" className="h-px flex-1 bg-border" /></div>
            <h2 id="everyday-title" className="mt-2 font-serif text-3xl font-bold md:text-4xl">Everyday Explained</h2>
            <p className="mt-1 text-muted-foreground">A little more understanding of the world around you.</p>
            </header>
            <article className="rounded-xl border-x-4 border-brand-red bg-muted/40 px-5 py-5 md:px-9 md:py-6">
            <h3 className=" font-serif text-2xl font-bold leading-tight md:text-[2rem]"><Link href={editionPath(active.slug)}>{story.title}</Link></h3>
            <p className="my-4 text-sm text-muted-foreground">Tech Hub · {formatDate(active.published)} · {readingTime(story)}</p>
            <div className="max-h-[23rem] overflow-hidden font-serif text-base leading-normal md:text-lg md:leading-normal" style={{maskImage:"linear-gradient(to bottom, black 62%, transparent 100%)"}}>{story.paragraphs.slice(0,4).map((p,i)=><p key={i} className="mb-3">{p}</p>)}</div>
            <div className="mt-4 text-center"><Link className="inline-block rounded bg-foreground px-6 py-3 font-semibold text-background" href={editionPath(active.slug)}>Read full article ↗</Link></div>
            </article>
        </section>
        {archive.length>0 && <section aria-label="More Explainers" className="border-y py-5"><div className="flex justify-between gap-4"><h2 className="kicker">More Explainers</h2><Link href="/how-stuff-works/everyday-explained" className="text-sm text-brand-red">View all explainers ↗</Link></div><div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{archive.slice(0,4).map(e=><article key={e.slug} className="border-l pl-4"><h3 className="font-serif text-xl font-bold"><Link href={editionPath(e.slug)}>{e.title}</Link></h3><time className="text-sm text-muted-foreground">{formatDate(e.published)} · {e.minutes}</time></article>)}</div></section>}
    </>
}
