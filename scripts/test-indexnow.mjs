import assert from "node:assert/strict"
import crypto from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"
import vm from "node:vm"
import ts from "typescript"
import { evaluate, parse } from "groq-js"

import { signWorkerRequest, validWorkerRequest } from "../lib/indexnow/worker-auth.mjs"

let now = Date.parse("2026-11-28T08:00:00Z")
class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
}
const env = { INDEXNOW_ENABLED: "true", CONTEXT: "production", NEXT_PUBLIC_SITE_URL: "https://mytechhub.online", ADMIN_SESSION_SECRET: "test-secret" }
let store
let indexable = []
let access = true
let noIndex = false
let failSave = false
let revision = 0
let documents = new Map()
const conflict = () => Object.assign(new Error("Revision conflict"), { statusCode: 409 })
const client = {
    withConfig: () => client,
    getDocument: async id => structuredClone(documents.get(id) || null),
    getDocuments: async ids => Promise.all(ids.map(id => client.getDocument(id))),
    fetch: async (query, params) => {
        const result = await evaluate(parse(query, { params }), { dataset: [...documents.values()], params })
        return structuredClone(await result.get())
    },
    createIfNotExists: async document => {
        await client.transaction().createIfNotExists(document).commit()
        return client.getDocument(document._id)
    },
    create: async document => {
        await client.transaction().create(document).commit()
        return client.getDocument(document._id)
    },
    patch(id) {
        let rev
        let fields
        const builder = {
            ifRevisionId: value => { rev = value; return builder },
            set: value => { fields = value; return builder },
            commit: async () => {
                await client.transaction().patch(id, patch => {
                    if (rev) patch.ifRevisionId(rev)
                    return patch.set(fields)
                }).commit()
                return client.getDocument(id)
            },
        }
        return builder
    },
    transaction() {
        const operations = []
        const tx = {
            create: doc => { operations.push(["create", doc]); return tx },
            createOrReplace: doc => { operations.push(["createOrReplace", doc]); return tx },
            createIfNotExists: doc => { operations.push(["createIfNotExists", doc]); return tx },
            delete: id => { operations.push(["delete", { _id: id }]); return tx },
            patch: (id, build) => {
                const mutation = { _id: id, fields: {}, rev: undefined }
                const patch = {
                    ifRevisionId: rev => { mutation.rev = rev; return patch },
                    set: fields => { mutation.fields = fields; return patch },
                }
                build(patch)
                operations.push(["patch", mutation])
                return tx
            },
            async commit() {
                if (failSave) throw new Error("A failed Sanity transaction")
                const copy = new Map(documents)
                for (const [operation, doc] of operations) {
                    const previous = copy.get(doc._id)
                    if (operation === "delete") {
                        copy.delete(doc._id)
                        continue
                    }
                    if (operation === "create" && previous) throw conflict()
                    if (operation === "createIfNotExists" && previous) continue
                    if (operation === "patch" && (!previous || (doc.rev && previous._rev !== doc.rev))) throw conflict()
                    const update = operation === "patch" ? { ...previous, ...doc.fields } : { ...doc }
                    copy.set(doc._id, {
                        ...structuredClone(update),
                        _rev: String(++revision),
                        _createdAt: previous?._createdAt || new Clock().toISOString(),
                        _updatedAt: new Clock().toISOString(),
                    })
                }
                documents = copy
            },
        }
        return tx
    },
}
const imports = {
    "node:crypto": crypto,
    "next-sanity": { createClient: () => client },
    "next/navigation": { unstable_rethrow: () => {} },
    "@/sanity/env": { projectId: "test", dataset: "staging", apiVersion: "2024-12-27", writeToken: "test", isSanityConfigured: () => true },
    "@/sanity/lib/image": {},
    "@/lib/advertising": { publishingConfig: async () => ({ noIndex }) },
    "@/lib/content": { getPublishedArticles: async () => indexable },
    "@/lib/store": { getStore: () => store },
    "@/lib/accounts": { authorized: async () => access },
    "@/lib/api": {
        PRIVATE_RESPONSE_HEADERS: { "Cache-Control": "private, no-store" },
        requireAdmin: async () => access ? null : Response.json({}, { status: 403 }),
        handleError: (error) => { throw error },
    },
    "server-only": {},
}
const modules = new Map()
function load(filename) {
    if (modules.has(filename)) return modules.get(filename)
    const exports = {}
    modules.set(filename, exports)
    vm.runInNewContext(ts.transpileModule(readFileSync(filename, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, {
        exports, Buffer, Date: Clock, URL, Response, Request, AbortSignal, Uint8Array,
        process: { env }, console,
        fetch: async () => new Response(protocol.key, { headers: { "Content-Type": "text/plain" } }),
        require(name) {
            if (name in imports) return imports[name]
            if (name.startsWith("@/")) return load(name.slice(2) + ".ts")
            if (name.startsWith(".")) return load(path.join(path.dirname(filename), name + ".ts"))
            throw new Error(`Unexpected import: ${name}`)
        },
    }, { filename })
    return exports
}
const protocol = load("lib/indexnow/protocol.ts")
const events = load("lib/indexnow/events.ts")
const queue = load("lib/indexnow/queue.ts")
const route = load("app/api/indexnow/route.ts")
store = load("lib/store/sanity-store.ts").createSanityStore()
const iso = () => new Clock().toISOString()
const at = (section, slug) => `${protocol.origin}/${section}/${slug}`
const submissions = () => [...documents.values()].filter(doc => doc._type === events.submissionType)
const input = {
    title: "IndexNow test", section: "news", slug: "indexnow-test",
    status: "draft", content: "First version", publishedAt: iso(),
}
assert.equal(load("lib/indexnow/events.ts").indexNowEnabled(), true)
env.CONTEXT = "deploy-preview"
assert.equal(events.indexNowEnabled(), false)
env.CONTEXT = "production"
assert.equal(readFileSync(`public/${protocol.key}.txt`, "utf8"), protocol.key)
assert.equal((await protocol.verifyKeyFile()).valid, true)
assert.equal((await protocol.verifyKeyFile(async () => new Response(protocol.key + "\n", { headers: { "Content-Type": "text/plain" } }))).valid, false)
for (const bad of [
    "https://example.com/news/indexnow-test", "http://mytechhub.online/news/test",
    "https://mytechhub.online/admin/test", "https://mytechhub.online/news/test?preview=1",
    "https://mytechhub.online/news/other/../test", "https://mytechhub.online/news/test#fragment",
]) assert.equal(protocol.validArticleUrl(bad), false)

const draft = await store.createArticle(input)
assert.equal(submissions().length, 0)
await store.updateArticle(draft.id, { content: "Private revision" })
assert.equal(submissions().length, 0)
failSave = true
await assert.rejects(store.updateArticle(draft.id, { status: "published" }))
assert.equal(submissions().length, 0)
assert.equal((await client.getDocument(`drafts.${draft.id}`)).status, "draft")
failSave = false
const published = await store.updateArticle(draft.id, { status: "published" })
assert.equal(published.contentModifiedAt, iso())
assert.equal(submissions()[0].reason, "published")
assert.equal(submissions()[0].url, at("news", input.slug))
now += 1000
const unchanged = await store.updateArticle(draft.id, { featured: true, content: "Private revision", pinnedAreas: ["homepage"] })
assert.equal(unchanged.contentModifiedAt, published.contentModifiedAt)
assert.equal(submissions().length, 1)
const edited = await store.updateArticle(draft.id, { seoTitle: "Better title" })
assert.equal(edited.contentModifiedAt, iso())
assert.equal(submissions()[1].reason, "updated")
now += 1000
const renamed = await store.updateArticle(draft.id, { section: "reviews", slug: "new-slug" })
assert.equal(renamed.contentModifiedAt, iso())
assert.deepEqual(submissions().slice(2).map(({ reason, url, change }) => [reason, url, change]), [
    ["deleted", at("news", input.slug), "url changed"], ["updated", at("reviews", "new-slug"), "url changed"],
])
await store.updateArticle(draft.id, { status: "draft" })
assert.equal(submissions().at(-1).change, "unpublished")
const beforeDraftDelete = submissions().length
await store.deleteArticle(draft.id)
assert.equal(submissions().length, beforeDraftDelete)
now += 1000
const live = await store.createArticle({ ...input, status: "published", section: "tech-kenya" })
assert.equal(submissions().at(-1).reason, "published")
await store.deleteArticle(live.id)
assert.equal(submissions().at(-1).reason, "deleted")
assert.equal(submissions().at(-1).change, undefined)
const due = await store.createArticle({ ...input, section: "how-stuff-works", slug: "scheduled", scheduledAt: new Clock(now + 1000).toISOString() })
const beforeDue = submissions().length
assert.equal(await queue.publishScheduledArticles(client), false)
assert.equal(submissions().length, beforeDue)
now += 2000
assert.equal(await queue.publishScheduledArticles(client), true)
assert.equal(submissions().at(-1).url, at("how-stuff-works", due.slug))
assert.equal((await client.getDocument(due.id)).status, "published")

// One version already queued by publication, plus two legacy live sitemap entries.
env.INDEXNOW_ENABLED = "false"
const articles = await Promise.all(["how-to", "news"].map(section =>
    store.createArticle({ ...input, section, slug: `manual-${section}`, status: "published" })))
env.INDEXNOW_ENABLED = "true"
indexable = [...articles, await store.getArticle(due.id)]
const request = (body) => new Request("https://mytechhub.online/api/indexnow", {
    method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { "Content-Type": "application/json" },
})
const status = async body => (await route.POST(request(body))).status
access = false
assert.equal((await route.GET(request())).status, 403)
assert.equal(await status({ action: "sitemap", confirm: true }), 403)
access = true
assert.equal(await status({ action: "sitemap" }), 400)
assert.equal(await status({ action: "submit", urls: [at("news", "no-such-article")] }), 400)
noIndex = true
assert.equal(await status({ action: "sitemap", confirm: true }), 409)
noIndex = false
const one = await (await route.POST(request({ action: "submit", urls: [at("how-to", "manual-how-to")] }))).json()
assert.deepEqual(one, { queued: 1, eligible: 1 })
const bulk = await (await route.POST(request({ action: "sitemap", confirm: true }))).json()
assert.deepEqual(bulk, { queued: 1, eligible: 3 })
const repeated = await (await route.POST(request({ action: "submit", urls: indexable.map(a => at(a.section, a.slug)) }))).json()
assert.deepEqual(repeated, { queued: 0, eligible: 3 })

const posts = []
let code = 429
const delivery = urls => protocol.sendUrls(urls, async (endpoint, request) => {
    posts.push({ endpoint, method: request.method, body: JSON.parse(request.body) })
    return new Response("", { status: code, headers: code === 429 ? { "Retry-After": "600" } : {} })
})
const totals = submissions().length
await Promise.all([queue.processQueue(client, delivery), queue.processQueue(client, delivery)])
assert.equal(posts.length, 1)
assert.equal(posts[0].endpoint, "https://api.indexnow.org/indexnow")
assert.equal(posts[0].method, "POST")
assert.deepEqual(posts[0].body, {
    host: "mytechhub.online", key: protocol.key, keyLocation: protocol.keyLocation,
    urlList: [...new Set(submissions().map(entry => entry.url))],
})
assert.equal(submissions().filter(rec => rec.status === "pending").length, totals)
assert.equal(submissions()[0].availableAt, now + 600_000)
now += 599_000
assert.equal(await queue.processQueue(client, delivery), 0)
now += 1000
code = 202
assert.equal(await queue.processQueue(client, delivery), totals)
assert.equal(submissions().filter(rec => rec.status === "accepted").length, totals)
assert.equal(await queue.processQueue(client, delivery), 0)

now += 1000
await store.updateArticle(due.id, { title: "One more update" })
code = 403
await queue.processQueue(client, delivery)
const failure = submissions().at(-1)
assert.equal(failure.status, "failed")
assert.match(failure.attempts.at(-1).message, /verify the key file/)
assert.equal(await status({ action: "retry", id: failure._id }), 200)
code = 200
await queue.processQueue(client, delivery)
assert.equal(submissions().at(-1).status, "successful")
assert.equal(submissions().at(-1).attempts.length, 2)
const dashboard = await route.GET(request())
assert.equal(dashboard.headers.get("cache-control"), "private, no-store")
const snapshot = await dashboard.json()
assert.equal(snapshot.history.successful, 1)
assert.equal(snapshot.history.accepted, totals)
assert.equal(snapshot.history.submitted, new Set(submissions().map(job => job.url)).size)
assert.equal(snapshot.history.pending, 0)
assert.equal(snapshot.history.lastResponse.code, 200)
assert.deepEqual(snapshot.verification, { valid: true, code: 200 })

assert.equal(protocol.classifyResponse(400, null, 1, now).status, "failed")
assert.equal(protocol.classifyResponse(422, null, 1, now).status, "failed")
assert.equal(protocol.classifyResponse(503, null, 3, now).retryAt, now + 240_000)
assert.equal(protocol.classifyResponse(503, new Date(now + 300_000).toUTCString(), 1, now).retryAt, now + 300_000)
assert.equal(protocol.classifyResponse(null, null, 8, now).status, "failed")
assert.equal((await protocol.sendUrls([at("news", "test")], async () => { throw new Error("offline") })).code, null)
const timestamp = String(now)
const signature = signWorkerRequest(env.ADMIN_SESSION_SECRET, timestamp)
assert(validWorkerRequest(env.ADMIN_SESSION_SECRET, timestamp, signature, now))
assert(!validWorkerRequest(env.ADMIN_SESSION_SECRET, timestamp, signature, now + 120_001))
assert(!validWorkerRequest("wrong", timestamp, signature, now))

console.log("PASS: IndexNow atomic publishing, scheduling, canonical URL moves, deletions, authorization, manual and sitemap submissions, duplicate prevention, concurrent workers, status history, verification and retry handling.")
