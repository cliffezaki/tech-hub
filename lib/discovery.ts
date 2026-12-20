export type DiscoveryItem = {
    id: string
    title: string
    href: string
    publishedAt: string
    category: string
    readTime?: string
}
export type Cursor = Pick<DiscoveryItem, "id" | "publishedAt">
export const pageSize = 8
export function compare(a: Cursor, b: Cursor) {
    return Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || (a.id === b.id ? 0 : a.id < b.id ? 1 : -1)
}
export function readCursor(value: string | null): Cursor | null {
    if (!value) return null
    const [publishedAt, id, ...extra] = value.split("|")
    if (
        extra.length ||
        !id ||
        !/^[a-zA-Z0-9_.:-]{1,220}$/.test(id) ||
        !Number.isFinite(Date.parse(publishedAt)) ||
        publishedAt.length > 40
    )
        throw Error("Invalid cursor")
    return { publishedAt, id }
}
export function page(items: DiscoveryItem[], cursor: Cursor | null, now = Date.now()) {
    const rows = items
        .filter((item) => Date.parse(item.publishedAt) <= now && (!cursor || compare(item, cursor) > 0))
        .sort(compare)
    const stories = rows.slice(0, pageSize)
    const last = stories.at(-1)
    return { stories, next: rows.length > pageSize && last ? last.publishedAt + "|" + last.id : null }
}
export function unique(items: DiscoveryItem[], known: DiscoveryItem[], headlines: string[]) {
    const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")
    const titles = new Set([...headlines, ...known.map((item) => item.title)].map(key))
    const links = new Set(known.map((item) => item.href))
    const ids = new Set(known.map((item) => item.id))
    return items.filter((item) => {
        if (ids.has(item.id) || links.has(item.href) || titles.has(key(item.title))) return false
        titles.add(key(item.title))
        links.add(item.href)
        ids.add(item.id)
        return true
    })
}
