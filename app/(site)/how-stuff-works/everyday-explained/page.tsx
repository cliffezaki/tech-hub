import { getSections } from "@/lib/sections"
import Link from "next/link"
import { desk, editionPath } from "@/lib/everyday"
import { formatDate } from "@/lib/format"

export const metadata = {
    title: "Everyday Explained archive",
    description: "Every explainer published in Everyday Explained on Your Tech Hub.",
}

export const revalidate = 3600

export default async function Page() {
    const s = await getSections()
    const state = await desk()
    return (
        <div className="site-container py-10 md:py-14">
            <header className="border-b border-border pb-7">
                <Link
                    href="/how-stuff-works"
                    className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-brand-red hover:underline"
                >
                    ← {s["how-stuff-works"].name}
                </Link>
                <p className="kicker mt-4 text-brand-red">{s.everyday.subheading}</p>
                <h1 className="mt-2 font-serif text-4xl font-bold tracking-tight md:text-5xl">
                    {s.everyday.name}
                </h1>
                <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
                    {s.everyday.description}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                    {state.editions.length} edition{state.editions.length === 1 ? "" : "s"} published
                </p>
            </header>

            <ol className="mt-4 max-w-4xl divide-y divide-border">
                {state.editions.map((edition, index) => (
                    <li className="py-6" key={edition.slug}>
                        <article>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                {index === 0 && (
                                    <>
                                        <span className="kicker text-brand-red">Latest edition</span>
                                        <span aria-hidden="true">·</span>
                                    </>
                                )}
                                <time dateTime={edition.published}>{formatDate(edition.published)}</time>
                                {edition.minutes && (
                                    <>
                                        <span aria-hidden="true">·</span>
                                        <span>{edition.minutes}</span>
                                    </>
                                )}
                            </div>
                            <h2 className="mt-2 font-serif text-2xl font-bold leading-snug md:text-[1.65rem]">
                                <Link
                                    className="headline-link"
                                    href={editionPath(edition.slug)}
                                >
                                    {edition.title}
                                </Link>
                            </h2>
                            {edition.description && (
                                <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                                    {edition.description}
                                </p>
                            )}
                            <Link
                                href={editionPath(edition.slug)}
                                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-red hover:underline"
                            >
                                Read explainer <span aria-hidden="true">↗</span>
                            </Link>
                        </article>
                    </li>
                ))}
            </ol>
        </div>
    )
}
