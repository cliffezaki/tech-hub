import { SectionCopy } from "@/components/section-copy"
import { getSections } from "@/lib/sections"
import { FittedPreview } from "@/components/everyday-preview"
import Link from "next/link"
import { HowItWorksDiagram } from "@/components/how-it-works-diagram"
import { SafeImage } from "@/components/safe-image"
import { deriveDiagramSteps, desk, editionPath, readStory, readingTime } from "@/lib/everyday"
import { formatDate } from "@/lib/format"

interface EverydayFeatureProps {
    /** Compact mode for homepage; full mode includes archive strip on /how-stuff-works. */
    variant?: "homepage" | "section"
    /** Render Everyday Explained as the page's primary <h1> on /how-stuff-works. */
    primaryHeading?: boolean
}

export async function EverydayFeature({
    variant = "section",
    primaryHeading = false,
}: EverydayFeatureProps) {
    const s = await getSections()
    if(!s.everyday.visible)return null
    const state = await desk()
    const active = state.editions.find((e) => e.slug === state.active) || state.editions[0]
    if (!active) return null
    const story = await readStory(active)
    const archive = state.editions.filter((e) => e.slug !== active.slug)
    const href = editionPath(active.slug)
    const readTime = readingTime(story)
    const previewParagraphs = story.paragraphs
        .filter((p) => !p.trim().startsWith("#"))

    const diagramSteps = deriveDiagramSteps(story)

    const HeadingTag = primaryHeading ? "h1" : "h2"

    return (
        <section aria-labelledby="everyday-title" className="everyday-feature">
            <header className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex items-center gap-3">
                        <p className="kicker text-brand-red">{s.everyday.subheading}</p>
                        <span aria-hidden="true" className="h-px w-10 bg-brand-red/40" />
                    </div>
                    <HeadingTag
                        id="everyday-title"
                        className={
                            primaryHeading
                                ? "mt-2 font-serif text-3xl font-bold tracking-tight md:text-[2.6rem] md:leading-[1.1]"
                                : "mt-2 font-serif text-3xl font-bold tracking-tight md:text-[2.25rem] md:leading-[1.12]"
                        }
                    >
                        {s.everyday.name}
                    </HeadingTag>
                    <p className="mt-1.5 text-sm text-muted-foreground md:text-[0.95rem]">
                        {s.everyday.description}
                    </p>
                </div>
                <Link
                    href="/how-stuff-works/everyday-explained"
                    className="inline-flex items-center gap-1 self-start text-sm font-semibold text-brand-red hover:underline sm:self-auto"
                >
                    {archive.length > 0 ? `All ${state.editions.length} editions` : "Edition archive"}{" "}
                    <span aria-hidden="true">↗</span>
                </Link>
            </header>

            <article className="border-t-2 border-brand-red border-b border-b-border bg-muted/25 px-5 py-6 sm:px-7 md:px-9 md:py-8">
                <div className="edition-grid grid items-start gap-7 lg:grid-cols-12 lg:gap-10">
                    <div data-preview-column className={story.imageUrl ? "relative flex min-w-0 flex-col self-stretch lg:col-span-7" : "min-w-0 lg:col-span-10"}>
                        <h2 className="font-serif text-2xl font-bold leading-[1.18] tracking-tight md:text-[1.95rem]">
                            <Link href={href} className="headline-link">
                                {story.title}
                            </Link>
                        </h2>

                        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:text-sm">
                            <span className="font-medium text-foreground/80">Tech Hub</span>
                            <span aria-hidden="true">·</span>
                            <time dateTime={active.published}>{formatDate(active.published)}</time>
                            <span aria-hidden="true">·</span>
                            <span>{readTime}</span>
                        </div>

                        <FittedPreview key={active.revision} paragraphs={previewParagraphs} />

                        <div className="mt-auto flex flex-wrap items-center gap-5 pt-3">
                            <Link
                                href={href}
                                className="group inline-flex items-center gap-1.5 border-b border-foreground pb-0.5 text-sm font-semibold text-foreground transition-colors hover:border-brand-red hover:text-brand-red"
                            >
                                Read full explainer
                                <span
                                    aria-hidden="true"
                                    className="transition-transform group-hover:translate-x-0.5"
                                >
                                    ↗
                                </span>
                            </Link>
                            {story.sources?.length > 0 && (
                                <span className="text-xs text-muted-foreground">
                                    {story.sources.length} verified source{story.sources.length === 1 ? "" : "s"}
                                </span>
                            )}
                        </div>
                    </div>

                    {story.imageUrl && (
                        <div className="order-first min-w-0 lg:order-last lg:col-span-5">
                            <figure>
                                <Link
                                    href={href}
                                    aria-label={story.title}
                                    className="group relative block aspect-[16/10] overflow-hidden rounded-lg bg-muted"
                                >
                                    <SafeImage
                                        src={story.imageUrl}
                                        alt={story.imageAlt || story.title}
                                        fill
                                        priority={primaryHeading}
                                        sizes="(max-width: 1024px) 100vw, 40vw"
                                        className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                                    />
                                </Link>
                                {story.description && (
                                    <figcaption className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                                        {story.description}
                                    </figcaption>
                                )}
                            </figure>

                            <HowItWorksDiagram steps={diagramSteps} articleTitle={story.title} />
                        </div>
                    )}
                </div>
            </article>

            {archive.length > 1 && variant === "section" && (
                <div
                    id="earlier" hidden={!s.earlier.visible} aria-label={s.earlier.name}
                    className="mt-6 border-b border-border pb-6"
                >
                    <div className="flex items-center justify-between gap-4">
                        <h3 className="kicker text-muted-foreground">{s.earlier.name}</h3><SectionCopy item={s.earlier}/>
                        <Link
                            href="/how-stuff-works/everyday-explained"
                            className="text-xs font-semibold text-brand-red hover:underline"
                        >
                            View full archive <span aria-hidden="true">↗</span>
                        </Link>
                    </div>
                    <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                        {archive.slice(1, 5).map((edition) => (
                            <article
                                key={edition.slug}
                                className="min-w-0 border-t border-border/70 pt-3 sm:border-t-0 sm:border-l sm:pl-4 sm:pt-0"
                            >
                                <h4 className="font-serif text-base font-bold leading-snug">
                                    <Link href={editionPath(edition.slug)} className="hover:underline">
                                        {edition.title}
                                    </Link>
                                </h4>
                                <p className="mt-1.5 text-xs text-muted-foreground">
                                    <time dateTime={edition.published}>{formatDate(edition.published)}</time>
                                    {edition.minutes ? ` · ${edition.minutes}` : ""}
                                </p>
                            </article>
                        ))}
                    </div>
                </div>
            )}
        </section>
    )
}
