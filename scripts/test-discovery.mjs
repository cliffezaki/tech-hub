import assert from "node:assert/strict"
import { page, readCursor, unique, pageSize } from "../lib/discovery.ts"

const articles = Array.from({ length: 23 }, (_, i) => ({
    id: String(i),
    href: "/news/" + i,
    title: "Story " + i,
    publishedAt: new Date(1700000000000 - Math.floor(i / 4) * 3600000).toISOString(),
    category: "News",
}))
const seen = []
let cursor = null
do {
    const batch = page(articles, cursor)
    assert(batch.stories.length <= pageSize)
    seen.push(...batch.stories)
    cursor = readCursor(batch.next)
    if (seen.length === 8)
        articles.unshift({ ...articles[0], id: "new", publishedAt: new Date().toISOString() })
} while (cursor)
assert.equal(new Set(seen.map((a) => a.id)).size, 23)
assert.equal(seen.length, 23)
assert.deepEqual(
    unique([seen[0], { ...seen[1], href: seen[0].href }, seen[2], seen[2]], [seen[0]], ["Story 99"]),
    [seen[2]],
)
assert.deepEqual(unique([seen[0]], [], [seen[0].title.toUpperCase() + "!"]), [])
assert.throws(() => readCursor("2026-06-24|invalid/data"))
assert.equal(page([{ ...seen[0], publishedAt: "2099-01-01" }], null).stories.length, 0)
console.log(
    "PASS bounded pages, equal timestamps, concurrent inserts, URL and headline deduplication, invalid cursor, future exclusion and final stop",
)
