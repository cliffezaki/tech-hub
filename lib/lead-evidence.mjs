import { SOURCES, candidates, evidenceTopics, similarity, words } from "./trending-core.mjs"
import { boundedText, parseFeed } from "./trending-worker.mjs"

// Use the publisher's own dated feed. Never rely on search snippets or model-written URLs for news.
export async function newsTopics(existingTitles) {
    const feeds = await Promise.allSettled(
        SOURCES.map(async (source) => {
            const response = await fetch(source.feed, {
                redirect: "error",
                signal: AbortSignal.timeout(12000),
                headers: {
                    Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
                    "User-Agent": "MyTechHub-NewsBriefing/1.0 (+https://mytechhub.online)",
                },
            })
            return parseFeed(await boundedText(response, 2500000), source)
        }),
    )
    const items = candidates(feeds.flatMap((r) => (r.status === "fulfilled" ? r.value : [])))
    const groups = evidenceTopics(items).filter(
        (group) =>
            !group.items.some((item) => existingTitles.some((t) => similarity(t, item.title) >= 0.65)) &&
            !/\b(leaks?|rumou?rs?|reportedly|could|may|might)\b/i.test(group.title),
    )
    console.log("[lead] corroborated new events:", groups.length)
    return groups
        .map((group) => {
            const sources = group.items.map((item, index) => ({
                id: index + 1,
                name: item.source,
                title: item.title,
                url: item.url,
                publisher: item.publisherGroup,
                publishedAt: item.publishedAt,
                text: item.text,
            }))
            return {
                sources,
                notes: "Report only the common event. Each publisher's evidence is in its own text field. No outside facts. Do not cite an outlet unless its excerpt directly supports this story.",
            }
        })
        .filter((group) => group.sources.reduce((n, s) => n + words(s.text).length, 0) >= 220)
}

export function verifyNews(story, evidence) {
    const used = evidence.sources.filter((s) => story.sources.some((r) => r.url === s.url))
    if (new Set(used.map((s) => s.publisher)).size < 2) throw Error("Sources share a publisher")
    const output = [story.title, story.excerpt, story.content, ...story.quickFacts].join(" ")
    const tokens = (text) =>
        new Set(
            words(text.toLowerCase())
                .flatMap((w) => w.match(/[a-z0-9]{3,}/g) || [])
                .filter(
                    (w) =>
                        ![
                            "and",
                            "the",
                            "for",
                            "with",
                            "this",
                            "new",
                            "are",
                            "from",
                            "that",
                            "what",
                            "why",
                            "has",
                            "how",
                            "its",
                            "your",
                            "into",
                            "they",
                            "will",
                            "after",
                            "more",
                            "than",
                            "first",
                            "over",
                            "you",
                            "can",
                            "about",
                            "have",
                            "here",
                        ].includes(w),
                ),
        )
    const headline = tokens(story.title + " " + story.excerpt)
    for (const s of used) {
        const terms = tokens(s.title + " " + s.text)
        if ([...headline].filter((t) => terms.has(t)).length < 2) throw Error("Unrelated source: " + s.name)
    }
    const corpus = used
        .map((s) => s.title + " " + s.text + " " + s.publishedAt)
        .join(" ")
        .toLowerCase()
    const numbers = (text) => text.match(/\d+(?:[.,]\d+)*(?:%|\b)/g) || []
    const allowed = new Set(numbers(corpus))
    if (numbers(output).some((n) => !allowed.has(n))) throw Error("Unverified number in copy")
    const tokensOut = words(output.toLowerCase())
    if (
        tokensOut.some(
            (_, i) => i + 12 <= tokensOut.length && corpus.includes(tokensOut.slice(i, i + 12).join(" ")),
        )
    )
        throw Error("Copied source text")
}
