import { getStore } from "@/lib/store"
import { desk, editionPath } from "@/lib/everyday"
import { page, readCursor } from "@/lib/discovery"
import { getSections } from "@/lib/sections"

export async function GET(request: Request) {
    let cursor
    try {
        cursor = readCursor(new URL(request.url).searchParams.get("after"))
    } catch {
        return Response.json({ error: "Invalid cursor" }, {
            status: 400,
            headers: { "Cache-Control": "no-store", "Netlify-Vary": "query=after" },
        })
    }
    const store = getStore()
    const [articles, archive, sections] = await Promise.all([
        store.discovery ? store.discovery(cursor) : store.listArticles(false),
        desk().catch(() => null),
        getSections(),
    ])
    const stories = articles
        .filter((a) => !a.demo && a.status === "published")
        .map((a) => ({
            id: a.id,
            href: "/" + a.section + "/" + a.slug,
            title: a.title,
            publishedAt: a.publishedAt,
            category: a.category,
            readTime: a.readTime,
        }))
    const editions = (archive?.editions || []).map((e) => ({
        id: "edition:" + e.slug,
        href: editionPath(e.slug),
        title: e.title,
        publishedAt: e.published,
        category: sections.everyday.name,
        readTime: e.minutes,
    }))
    return Response.json(page([...stories, ...editions], cursor), {
        headers: {
            "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=60",
            "Netlify-CDN-Cache-Control": "public, durable, max-age=300, stale-while-revalidate=60",
            "Netlify-Vary": "query=after",
        },
    })
}
