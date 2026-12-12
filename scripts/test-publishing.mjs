// Run real schedules, workers, signed routes and file repositories without paid calls or live writes.
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { createRequire } from "node:module"
import ts from "typescript"
import everyday from "../netlify/functions/everyday-schedule.mjs"
import lead from "../netlify/functions/lead-fallback-schedule.mjs"
import dailyWorker from "../netlify/functions/everyday-background.mjs"
import leadWorker from "../netlify/functions/lead-fallback-background.mjs"
import * as auth from "../lib/everyday-auth.mjs"

const temp = mkdtempSync(path.join(tmpdir(), "publishing-"))
for (const k of [
    "SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
    "OPENAI_BASE_URL",
    "NETLIFY",
    "VERCEL",
    "AWS_LAMBDA_FUNCTION_NAME",
])
    delete process.env[k]
Object.assign(process.env, {
    NODE_ENV: "test",
    CMS_TEST_DATA_DIR: temp,
    CMS_TEST_CONTENT_DIR: temp,
    ADMIN_SESSION_SECRET: "local-test",
    OPENAI_API_KEY: "fake",
})
globalThis.Netlify = { env: { get: (key) => process.env[key] } }
const require = createRequire(import.meta.url)
const paths = []
const imports = {
    "server-only": {},
    "next/cache": { revalidatePath: (p) => paths.push(p) },
    "@/lib/accounts": { authorized: async () => false },
    "@/lib/api": { requireAdmin: async () => new Response(null, { status: 403 }) },
    "@/lib/everyday-auth.mjs": auth,
    "@/lib/site": {},
    "@/sample.json": require("../sample.json"),
    "@/lib/supabase-store": { supabaseAttempted: () => false, supabaseConfigured: () => false },
}
function load(name) {
    if (name in imports) return imports[name]
    if (!name.startsWith("@/")) return require(name)
    const code = ts.transpileModule(readFileSync(name.slice(2) + ".ts", "utf8"), {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            esModuleInterop: true,
            target: ts.ScriptTarget.ES2022,
        },
    }).outputText
    const exports = (imports[name] = {})
    new Function("require", "exports", code)(load, exports)
    return exports
}
imports["./normalize"] = load("@/lib/store/normalize")
const store = load("@/lib/store/file-store").createFileStore()
imports["@/lib/store"] = { getStore: () => store }
const db = load("@/lib/platform-store")
const daily = load("@/app/api/everyday-explained/route")
const fallback = load("@/app/api/lead-fallback/route")
const placements = load("@/lib/placement-store")
const jobs = load("@/lib/publishing-job")
const context = { site: { url: "https://example.test" } }
const refs = ["https://one.test/source", "https://two.test/source"]
const sources = refs.map((url) => ({ name: "Example", title: "Example paragraph", url }))
const photo = "https://commons.wikimedia.org/wiki/File:sample.jpg"
const paragraph = "This is a test paragraph for the editorial verification fixture. ".repeat(7)
const common = { sourceIds: [1, 2], photoQuery: "sample", title: "A new story for our editorial test" }
let edits = 0,
    drafts = 0
globalThis.fetch = async (url, init) => {
    const req = url instanceof Request ? url : new Request(url, init)
    const { pathname, hostname } = new URL(req.url)
    if (hostname === "example.test") {
        if (pathname === "/api/lead-fallback") return fallback.POST(req)
        if (pathname === "/api/everyday-explained") return daily.POST(req)
        assert.match(pathname, /^\/.netlify\/functions\/(lead-fallback|everyday)-background$/)
        await (pathname.includes("everyday") ? dailyWorker : leadWorker)(req, context)
        return new Response(null, { status: 202 })
    }
    const feeds = {
        "www.theverge.com": "www.theverge.com",
        "techcrunch.com": "techcrunch.com",
        "www.engadget.com": "www.engadget.com",
    }
    if (hostname in feeds)
        return new Response(
            `<rss><channel><item><title>A new story for our editorial test smartphone launch</title><link>https://${hostname}/article</link><pubDate>${new Date().toUTCString()}</pubDate><description>${paragraph.repeat(3)}</description></item></channel></rss>`,
        )
    if (!["api.openai.com", "commons.wikimedia.org"].includes(hostname))
        return new Response(null, { status: 404 })
    if (hostname === "commons.wikimedia.org")
        return Response.json({
            query: {
                pages: {
                    one: {
                        title: "File:sample.jpg",
                        imageinfo: [
                            {
                                mime: "image/jpeg",
                                width: 1500,
                                url: "https://upload.wikimedia.org/test.jpg",
                                descriptionurl: photo,
                                extmetadata: {
                                    Artist: { value: "Photographer" },
                                    LicenseShortName: { value: "CC0" },
                                },
                            },
                        ],
                    },
                },
            },
        })
    assert.equal(hostname, "api.openai.com")
    const { messages } = await req.json()
    if (!messages)
        return Response.json({
            status: "completed",
            output: [
                {
                    type: "message",
                    content: [
                        {
                            type: "output_text",
                            text: "Research notes",
                            annotations: sources.map((s) => ({ ...s, type: "url_citation" })),
                        },
                    ],
                },
            ],
        })
    const [{ content: instructions }, { content: input }] = messages
    let value
    if (instructions.includes("approved")) value = { approved: true, photoIndex: 0, alt: "Example photo" }
    else if (instructions.includes("Edit this same")) {
        edits++
        value = { additions: Array(3).fill(paragraph) }
    } else if (instructions.includes("senior technology")) {
        drafts++
        assert.ok(JSON.parse(input).examples.length)
        value = {
            ...common,
            section: "news",
            category: "Tech",
            slug: "lead-test",
            tags: ["test"],
            quickFacts: ["one", "two", "three"],
            excerpt: "An editorial test to describe the effects of this new story on readers.",
            content:
                "## What changed\n\n" +
                "This original test contains enough words to pass the required minimum. ".repeat(49),
        }
    } else {
        drafts++
        value = {
            ...common,
            slug: "daily-test",
            description: "Sample",
            paragraphs: Array(5).fill(paragraph),
            steps: ["a", "b", "c"].map((label) => ({ label, detail: "Test" })),
        }
    }
    return Response.json({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(value) } }],
    })
}
try {
    const age = (hours) => new Date(Date.now() - hours * 3600000).toISOString()
    const article = {
        title: "Old lead",
        slug: "old",
        section: "news",
        status: "published",
        publishedAt: age(73),
        content: paragraph,
    }
    await store.createArticle(article, "old")
    await store.createArticle(
        { ...article, slug: "other", title: "New non-lead", publishedAt: age(1) },
        "other",
    )
    await db.saveRecord("editorial", "placements", {
        recordVersion: 1,
        lastLead: "old",
        pins: { old: ["homepage"], other: [] },
    })
    await Promise.all([
        lead(null, context),
        lead(null, context),
        everyday(null, context),
        everyday(null, context),
    ])
    const state = await db.getRecord("lead-fallback", "state")
    assert.equal((await placements.readPlacements()).lastLead, state.lastAutoArticleId)
    assert.match((await store.getArticle(state.lastAutoArticleId)).content, /## Sources/)
    const desk = await db.getRecord("everyday", "desk")
    assert.equal(desk.active, "daily-test")
    assert.equal(desk.editions.length, 2)
    assert.ok(paths.includes("/") && paths.includes("/how-stuff-works/everyday-explained"))
    await lead(null, context)
    await everyday(null, context)
    assert.equal((await store.listArticles()).length, 3)
    assert.equal(drafts, 2)
    assert.equal(edits, 1)
    const current = await placements.readPlacements()
    await db.saveRecord("lead-fallback", "state", {})
    await db.saveRecord("editorial", "placements", {
        ...current,
        lastLead: "old",
        leadPublishedAt: age(74),
        pins: { old: ["homepage"] },
    })
    const post = async (value) => {
        const body = JSON.stringify(value)
        return (
            await fallback.POST(
                new Request(context.site.url, {
                    method: "POST",
                    body,
                    headers: auth.headers(process.env.ADMIN_SESSION_SECRET, body),
                }),
            )
        ).json()
    }
    const start = await post({ action: "start" })
    assert.ok(start.token)
    const select = { pinnedAreas: ["homepage"], status: "published" }
    const outgoing = await placements.preparePlacements("other", select, "news")
    const plan = await placements.preparePlacements(
        "other",
        { ...select, confirmPlacements: outgoing.conflict.confirmPlacements },
        "news",
    )
    await placements.commitPlacements(plan, await store.getArticle("other"))
    assert.equal((await post({ ...start, action: "finish" })).skip, true)
    assert.equal((await post({ action: "start" })).evaluation.hoursSinceLast, 0)
    await db.saveRecord("everyday", "publisher", {
        token: "stale",
        phase: "running",
        recordVersion: 8,
        expires: 1,
    })
    assert.ok(await jobs.acquire("everyday", "publisher"))
    await assert.rejects(jobs.transition("everyday", "publisher", "stale", "failed"), db.RecordConflict)
    console.log(
        "PASS: simultaneous schedules, short draft revision, saved lead and archive, duplicate prevention, manual promotion during research, expired job recovery",
    )
} finally {
    rmSync(temp, { recursive: true, force: true })
}

const { verifyNews } = await import("../lib/lead-evidence.mjs")
const support = {
    sources: refs.map((url, index) => ({
        url,
        publisher: String(index),
        title: "Samsung glasses now available",
        text: "The new eyewear launched today.",
    })),
}
const checked = {
    title: "Samsung glasses launch",
    excerpt: "The new eyewear is here",
    content: "Verified news",
    quickFacts: [],
    sources,
}
assert.doesNotThrow(() => verifyNews(checked, support))
assert.throws(() => verifyNews({ ...checked, content: "Costs 8732 dollars" }, support), /Unverified number/)
assert.throws(
    () =>
        verifyNews(checked, {
            sources: [
                support.sources[0],
                {
                    ...support.sources[1],
                    title: "A miniature computer",
                    text: "A laptop with an integrated battery.",
                },
            ],
        }),
    /Unrelated source/,
)
assert.throws(
    () => verifyNews(checked, { sources: support.sources.map((s) => ({ ...s, publisher: "same" })) }),
    /share a publisher/,
)
console.log("PASS: reject unrelated publisher coverage, unsupported numbers and common ownership")
