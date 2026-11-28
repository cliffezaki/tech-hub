import { createClient } from "next-sanity"
import type { SanityClient } from "next-sanity"
import { randomUUID } from "node:crypto"
import { articleVisible } from "@/lib/article-visibility"
import { hasArticleSearchChanged } from "@/lib/article-seo"
import { articleSubmissions, indexNowEnabled } from "@/lib/indexnow/events"
import { unstable_rethrow } from "next/navigation"

import { apiVersion, dataset, projectId, writeToken } from "@/sanity/env"
import { urlForImage } from "@/sanity/lib/image"
import { DEFAULT_SETTINGS } from "@/lib/types"
import type { Article, MediaItem, PageContent, SiteSettings } from "@/lib/types"
import {
    generateId,
    normalizeArticle,
    normalizePage,
    normalizeSettings,
    slugify,
} from "./normalize"
import type { ContentStore, UploadInput } from "./types"

const SETTINGS_DOC_ID = "siteSettings"

const ARTICLE_PROJECTION = `{
    demo, demoBatch, mobileHeadline, titleBold, titleItalic, titleFont, titleSize, seoTitle, metaDescription, tags, quickFacts, scheduledAt,
    ownerId, pinnedAreas, manualOrder, sponsorship,
    _id,
    title,
    "slug": slug.current,
    excerpt,
    content,
    category,
    section,
    author,
    publishedAt,
    readTime,
    imageUrl,
    imageAlt,
    imageCredit,
    mainImage,
    status,
    featured,
    contentModifiedAt,
    _createdAt,
    _updatedAt
}`

const PAGE_PROJECTION = `{
    _id,
    title,
    "slug": slug.current,
    excerpt,
    content,
    status,
    _updatedAt
}`

interface SanityArticleDoc {
    _id: string
    _rev?: string
    _type?: string
    contentModifiedAt?: string
    _createdAt?: string
    title?: string
    slug?: string | { current?: string }
    excerpt?: string
    content?: string
    category?: string
    section?: string
    author?: string
    publishedAt?: string
    readTime?: string
    imageUrl?: string
    imageAlt?: string
    imageCredit?: string
    mainImage?: unknown
    status?: string
    featured?: boolean
    _updatedAt?: string
}

interface SanityPageDoc {
    _id: string
    title?: string
    slug?: string | { current?: string }
    excerpt?: string
    content?: string
    status?: string
    _updatedAt?: string
}

function toArticle(doc: SanityArticleDoc): Article {
    // Uploads made from the dashboard store a plain CDN url; documents authored in
    // Sanity Studio use a `mainImage` reference, so both are resolved here.
    let imageUrl = doc.imageUrl
    if (!imageUrl && doc.mainImage) {
        try {
            imageUrl = urlForImage(
                doc.mainImage as Parameters<typeof urlForImage>[0]
            ).url()
        } catch {
            imageUrl = undefined
        }
    }

    return normalizeArticle({
        ...doc,
        id: doc._id.replace(/^drafts\./, ""),
        status: doc._id.startsWith("drafts.") ? "draft" : doc.status,
        slug: typeof doc.slug === "object" ? doc.slug.current : doc.slug,
        imageUrl,
        publishedAt: Number.isFinite(Date.parse(doc.publishedAt || "")) ? doc.publishedAt : doc._createdAt,
        updatedAt: doc._updatedAt,
    })
}

function toPage(doc: SanityPageDoc): PageContent {
    return normalizePage({
        ...doc,
        id: doc._id.replace(/^drafts\./, ""),
        slug: typeof doc.slug === "object" ? doc.slug.current : doc.slug,
        status: doc._id.startsWith("drafts.") ? "draft" : doc.status,
        updatedAt: doc._updatedAt,
    })
}

function toDocFields(input: Partial<Article>) {
    const fields: Record<string, unknown> = {}
    const assign = (key: string, value: unknown) => {
        if (value !== undefined) {
            fields[key] = value
        }
    }

    assign("title", input.title)
    assign("excerpt", input.excerpt)
    assign("content", input.content)
    assign("titleBold", input.titleBold)
    assign("titleItalic", input.titleItalic)
    assign("mobileHeadline", input.mobileHeadline)
    assign("titleFont", input.titleFont)
    assign("titleSize", input.titleSize)
    assign("seoTitle", input.seoTitle)
    assign("metaDescription", input.metaDescription)
    assign("tags", input.tags)
    assign("quickFacts", input.quickFacts)
    assign("scheduledAt", input.scheduledAt)
    assign("category", input.category)
    assign("section", input.section)
    assign("author", input.author)
    assign("publishedAt", input.publishedAt)
    assign("readTime", input.readTime)
    // Sparse patches (feature/unpublish/order) must not erase existing image fields.
    if ("imageUrl" in input) assign("imageUrl", input.imageUrl ?? null)
    if ("imageAlt" in input) assign("imageAlt", input.imageAlt ?? null)
    if ("imageCredit" in input) assign("imageCredit", input.imageCredit ?? null)
    assign("status", input.status)
    assign("featured", input.featured)
    assign("ownerId", input.ownerId)
    assign("pinnedAreas", input.pinnedAreas)
    assign("manualOrder", input.manualOrder)
    assign("sponsorship", input.sponsorship)
    assign("demo", input.demo)
    assign("demoBatch", input.demoBatch)

    if (input.slug) {
        fields.slug = { _type: "slug", current: slugify(input.slug) }
    }

    return fields
}

export function createSanityStore(): ContentStore {
    const readClient: SanityClient = createClient({
        projectId,
        dataset,
        apiVersion,
        useCdn: false,
        perspective: "published",
    })

    const writeClient = writeToken
        ? readClient.withConfig({ token: writeToken, perspective: "raw" })
        : null
    const privateRead = writeClient || readClient
    const publishedRead = writeClient?.withConfig({ perspective: "published" }) || readClient

    function logicalId(id: string) { return id.replace(/^drafts\./, "") }
    function storedId(id: string, status?: string) {
        return status === "draft" ? `drafts.${logicalId(id)}` : logicalId(id)
    }
    async function rawDocument(type: string, id: string) {
        return privateRead.fetch<Record<string, unknown> & { _id: string } | null>(
            `*[_type == $type && (_id == $id || _id == $draftId)] | order((_id == $draftId) desc) [0]`,
            { type, id: logicalId(id), draftId: `drafts.${logicalId(id)}` }
        )
    }
    async function patchDocument(type: string, id: string, patch: Record<string, unknown>, status?: string) {
        const client = requireWriteClient()
        const current = await rawDocument(type, id)
        if (!current) return false
        const nextStatus = status || (current._id.startsWith("drafts.") ? "draft" : String(current.status || "published"))
        const nextId = storedId(id, nextStatus)
        if (nextId === current._id) {
            await client.patch(current._id).set(patch).commit()
        } else {
            const fields: Record<string, unknown> & { _id: string; _type: string } = {
                ...current, ...patch, _id: nextId, _type: type, status: nextStatus,
            }
            delete fields._rev
            delete fields._createdAt
            delete fields._updatedAt
            // One atomic transaction transfers the content. No interval exposes a draft.
            await client.transaction().createOrReplace(fields).delete(current._id).commit()
        }
        return true
    }
    async function articleDocuments(id: string) {
        const articleId = logicalId(id)
        if (!/^[A-Za-z0-9_.-]{1,128}$/.test(articleId)) return [null, null]
        const docs = await requireWriteClient().getDocuments([articleId, `drafts.${articleId}`])
        return docs.map(doc => doc?._type === "article" ? doc as unknown as SanityArticleDoc : null)
    }

    function publicVersion(doc: SanityArticleDoc | null): Article | null {
        if (!doc) return null
        const article = toArticle(doc)
        return articleVisible(article) ? article : null
    }

    function enqueueArticleChanges(transaction: ReturnType<SanityClient["transaction"]>, before: Article | null, after: Article | null, at: string, deleted = false) {
        if (indexNowEnabled()) {
            for (const job of articleSubmissions(before, after, at, deleted)) {
                transaction.createIfNotExists(job)
            }
        }
        return transaction
    }

    function deleteArticleDocument(transaction: ReturnType<SanityClient["transaction"]>, doc: SanityArticleDoc) {
        // Guard the revision we took the old public URL from before removing it.
        if (doc._rev) transaction.patch(doc._id, patch => patch.ifRevisionId(doc._rev!).set({ status: doc.status || "published" }))
        transaction.delete(doc._id)
    }

    function deduplicate<T extends { _id: string }>(docs: T[]) {
        const byId = new Map<string, T>()
        for (const doc of docs) {
            const id = logicalId(doc._id)
            if (!byId.has(id) || doc._id.startsWith("drafts.")) byId.set(id, doc)
        }
        return [...byId.values()]
    }

    function requireWriteClient(): SanityClient {
        if (!writeClient) {
            throw new Error(
                "Sanity write token is missing. Add SANITY_API_WRITE_TOKEN to your environment to save changes."
            )
        }

        return writeClient
    }

    /**
     * A misconfigured or momentarily unreachable Sanity project must not take the whole
     * site down. Public reads fall back to an empty/default value and log the real cause
     * to the server console (visible in Vercel's function logs); only writes are allowed
     * to throw, since those already surface as a clear error in the dashboard.
     */
    async function safeRead<T>(
        label: string,
        fallback: T,
        run: () => Promise<T>
    ): Promise<T> {
        try {
            return await run()
        } catch (error) {
            unstable_rethrow(error)
            console.error(`Sanity read failed (${label}). Check content service connectivity and credentials.`)
            // Content outages must reach the error boundary, not masquerade as missing articles.
            if (["listArticles", "getArticle", "getArticleBySlug", "listPages", "getPage", "getPageBySlug"].includes(label)) throw new Error("Content is temporarily unavailable. Please try again shortly.")
            return fallback
        }
    }

    return {
        mode: "sanity",
        writable: Boolean(writeToken),

        async listArticles(includeDrafts = true) {
            return safeRead("listArticles", [], async () => {
                const docs = await (includeDrafts ? privateRead : publishedRead).fetch<SanityArticleDoc[]>(
                    `*[_type == "article" && !(_id in path("versions.**"))] | order(publishedAt desc) ${ARTICLE_PROJECTION}`
                )
                return deduplicate(docs).map(toArticle).filter(a => includeDrafts || articleVisible(a))
            })
        },

        async getArticle(id, includeDrafts = true) {
            return safeRead("getArticle", null, async () => {
                const doc = await (includeDrafts ? privateRead : publishedRead).fetch<SanityArticleDoc | null>(
                    `*[_type == "article" && (_id == $id || _id == $draftId)] | order((_id == $draftId) desc) [0] ${ARTICLE_PROJECTION}`,
                    { id: logicalId(id), draftId: `drafts.${logicalId(id)}` }
                )
                const article = doc ? toArticle(doc) : null
                return article && (includeDrafts || articleVisible(article)) ? article : null
            })
        },

        async getArticleBySlug(slug, includeDrafts = true) {
            return safeRead("getArticleBySlug", null, async () => {
                const doc = await (includeDrafts ? privateRead : publishedRead).fetch<SanityArticleDoc | null>(
                    `*[_type == "article" && !(_id in path("versions.**")) && slug.current == $slug] | order((_id in path("drafts.**")) desc) [0] ${ARTICLE_PROJECTION}`,
                    { slug }
                )
                const article = doc ? toArticle(doc) : null
                return article && (includeDrafts || articleVisible(article)) ? article : null
            })
        },

        async createArticle(input, createOnlyId) {
            const client = requireWriteClient()
            const timestamp = new Date().toISOString()
            const document = {
                _id: storedId(createOnlyId || randomUUID(), input.status),
                _type: "article",
                ...toDocFields({
                    ...input,
                    slug: slugify(input.slug || input.title) || generateId(),
                    publishedAt: Number.isFinite(Date.parse(input.publishedAt)) ? input.publishedAt : timestamp,
                }),
                ...(input.status !== "draft" ? { contentModifiedAt: timestamp } : {}),
            }
            const article = toArticle({ ...document, _createdAt: timestamp, _updatedAt: timestamp })
            if (input.status !== "draft" && indexNowEnabled()) {
                const transaction = client.transaction()
                if (createOnlyId) {
                    const existing = await client.getDocument(document._id)
                    if (existing) return toArticle(existing as unknown as SanityArticleDoc)
                }
                transaction.create(document)
                await enqueueArticleChanges(transaction, null, article, timestamp).commit()
                return article
            }
            const created = createOnlyId
                ? await client.createIfNotExists(document)
                : await client.create(document)
            return toArticle(created as unknown as SanityArticleDoc)
        },

        async updateArticle(id, patch, expectedScheduledRevision) {
            const client = requireWriteClient()
            const [live, draft] = await articleDocuments(id)
            const current = draft || live
            if (!current) return null
            if (expectedScheduledRevision && (live || draft?._rev !== expectedScheduledRevision)) return null

            const timestamp = new Date().toISOString()
            const before = publicVersion(live)
            const nextStatus = patch.status || (draft ? "draft" : current.status || "published")
            const nextId = storedId(id, nextStatus)
            const slug = patch.slug ? slugify(patch.slug) || toArticle(current).slug : undefined
            const fields = toDocFields({ ...patch, slug })
            const next = { ...current, ...fields, _type: "article", _id: nextId, status: nextStatus }
            const after = nextStatus === "draft" ? null : toArticle(next)
            if (after) {
                const modified = hasArticleSearchChanged(before, after) ? timestamp : before?.contentModifiedAt
                if (modified) {
                    fields.contentModifiedAt = next.contentModifiedAt = after.contentModifiedAt = modified
                }
            }

            const transaction = client.transaction()
            if (nextId === current._id) {
                transaction.patch(nextId, builder => {
                    if (current._rev) builder.ifRevisionId(current._rev)
                    return builder.set(fields)
                })
            } else {
                deleteArticleDocument(transaction, current)
                if (live && current === draft && live._rev) {
                    transaction.patch(live._id, builder => builder.ifRevisionId(live._rev!).set({ status: live.status || "published" }))
                }
                next.publishedAt = toArticle(next).publishedAt
                delete next._rev
                delete next._updatedAt
                delete next._createdAt
                if (live && current === draft) transaction.createOrReplace(next)
                else transaction.create(next)
            }
            const unpublishes = nextStatus === "draft" && (patch.status === "draft" || current === live)
            if (unpublishes && live && current === draft) deleteArticleDocument(transaction, live)

            await enqueueArticleChanges(transaction, before, after || (unpublishes ? null : before), timestamp).commit()
            return toArticle({ ...next, _updatedAt: timestamp })
        },

        async deleteArticle(id) {
            const [live, draft] = await articleDocuments(id)
            if (!live && !draft) return false

            const transaction = requireWriteClient().transaction()
            if (live) deleteArticleDocument(transaction, live)
            if (draft) deleteArticleDocument(transaction, draft)
            await enqueueArticleChanges(transaction, publicVersion(live), null, new Date().toISOString(), true).commit()
            return true
        },

        async listPages(includeDrafts = true) {
            return safeRead("listPages", [], async () => {
                const docs = await (includeDrafts ? privateRead : publishedRead).fetch<SanityPageDoc[]>(
                    `*[_type == "page" && !(_id in path("versions.**"))] | order(_updatedAt desc) ${PAGE_PROJECTION}`
                )
                return deduplicate(docs).map(toPage)
            })
        },

        async getPage(id) {
            return safeRead("getPage", null, async () => {
                const doc = await privateRead.fetch<SanityPageDoc | null>(
                    `*[_type == "page" && (_id == $id || _id == $draftId)] | order((_id == $draftId) desc) [0] ${PAGE_PROJECTION}`,
                    { id: logicalId(id), draftId: `drafts.${logicalId(id)}` }
                )
                return doc ? toPage(doc) : null
            })
        },

        async getPageBySlug(slug, includeDrafts = true) {
            return safeRead("getPageBySlug", null, async () => {
                const doc = await (includeDrafts ? privateRead : publishedRead).fetch<SanityPageDoc | null>(
                    `*[_type == "page" && !(_id in path("versions.**")) && slug.current == $slug] | order((_id in path("drafts.**")) desc) [0] ${PAGE_PROJECTION}`,
                    { slug }
                )
                return doc ? toPage(doc) : null
            })
        },

        async createPage(input) {
            const client = requireWriteClient()
            const created = await client.create({
                _id: storedId(randomUUID(), input.status),
                _type: "page",
                title: input.title,
                slug: {
                    _type: "slug",
                    current: slugify(input.slug || input.title),
                },
                excerpt: input.excerpt,
                content: input.content,
                status: input.status,
            })

            return toPage(created as unknown as SanityPageDoc)
        },

        async updatePage(id, patch) {
            const fields: Record<string, unknown> = {}
            if (patch.title !== undefined) fields.title = patch.title
            if (patch.excerpt !== undefined) fields.excerpt = patch.excerpt
            if (patch.content !== undefined) fields.content = patch.content
            if (patch.status !== undefined) fields.status = patch.status
            if (patch.slug !== undefined)
                fields.slug = { _type: "slug", current: slugify(patch.slug) }

            if (!(await patchDocument("page", id, fields, patch.status))) return null
            return this.getPage(id)
        },

        async deletePage(id) {
            const client = requireWriteClient()
            const existing = await rawDocument("page", id)
            if (!existing) {
                return false
            }

            await client.transaction().delete(logicalId(id)).delete(`drafts.${logicalId(id)}`).commit()
            return true
        },

        async getSettings() {
            return safeRead(
                "getSettings",
                { ...DEFAULT_SETTINGS },
                async () => {
                    const doc =
                        await publishedRead.fetch<Partial<SiteSettings> | null>(
                            `*[_type == "siteSettings" && _id == $id][0]`,
                            { id: SETTINGS_DOC_ID }
                        )
                    return doc
                        ? normalizeSettings(doc)
                        : { ...DEFAULT_SETTINGS }
                }
            )
        },

        async saveSettings(patch) {
            const client = requireWriteClient()
            await client.createIfNotExists({
                _id: SETTINGS_DOC_ID,
                _type: "siteSettings",
                ...DEFAULT_SETTINGS,
            })
            // Patch only submitted fields: do not overwrite unrelated settings from stale reads.
            const saved = await client.patch(SETTINGS_DOC_ID).set(patch).commit()
            return normalizeSettings(saved as unknown as SiteSettings)
        },

        async listMedia() {
            return safeRead("listMedia", [], async () => {
                const assets = await publishedRead.fetch<
                    {
                        _id: string
                        url: string
                        originalFilename?: string
                        _createdAt: string
                        size?: number
                    }[]
                >(
                    `*[_type in ["sanity.imageAsset", "sanity.fileAsset"]] | order(_createdAt desc) {_id, url, originalFilename, _createdAt, size}`
                )

                return assets.map((asset) => ({
                    id: asset._id,
                    url: asset.url,
                    filename: asset.originalFilename || `${asset._id}.jpg`,
                    uploadedAt: asset._createdAt,
                    size: asset.size,
                }))
            })
        },

        async uploadMedia({
            filename,
            contentType,
            data,
        }: UploadInput): Promise<MediaItem> {
            const client = requireWriteClient()
            const asset = await client.assets.upload(
                contentType.startsWith("image/") ? "image" : "file",
                data,
                {
                    filename: filename || `${generateId()}.jpg`,
                    contentType,
                }
            )

            return {
                id: asset._id,
                url: asset.url,
                filename: asset.originalFilename || filename,
                uploadedAt: asset._createdAt,
                size: asset.size,
            }
        },

        async deleteMedia(id) {
            const client = requireWriteClient()

            try {
                await client.delete(id)
                return true
            } catch (error) {
                // Sanity refuses to delete an asset that a document still references.
                console.warn(`Failed to delete asset ${id}:`, error)
                return false
            }
        },
    }
}
