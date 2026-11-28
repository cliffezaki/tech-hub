import "server-only"

import { randomUUID } from "node:crypto"
import { createClient, type SanityClient } from "next-sanity"

import { articleHref } from "@/lib/article-seo"
import { getPublishedArticles } from "@/lib/content"
import { getStore } from "@/lib/store"
import { apiVersion, dataset, isSanityConfigured, projectId, writeToken } from "@/sanity/env"
import { indexNowEnabled, newSubmission, submissionType, type Attempt, type Submission } from "./events"
import { classifyResponse, maxBatchSize, origin, sendUrls, validArticleUrl } from "./protocol"

const workerId = "indexnow.worker"
const historySize = 25
const millisecondsPerMinute = 60_000

interface Lock {
    _id: string
    _rev: string
    leaseUntil: number
    throttleUntil: number
}

export function getQueueClient() {
    return isSanityConfigured() && writeToken
        ? createClient({ projectId, dataset, apiVersion, token: writeToken, useCdn: false, perspective: "raw" })
        : null
}

export function operational() {
    return indexNowEnabled() && Boolean(isSanityConfigured() && writeToken && process.env.ADMIN_SESSION_SECRET)
}

export async function sitemapArticles() {
    const articles = await getPublishedArticles()
    const urls = new Set<string>()
    const slugCounts = new Map<string, number>()
    for (const article of articles) slugCounts.set(article.slug, (slugCounts.get(article.slug) || 0) + 1)
    const indexable = await Promise.all(articles.map(async article => {
        const url = `${origin}${articleHref(article)}`
        if (!validArticleUrl(url)) return null
        // A legacy duplicate slug can point to just one public article.
        if ((slugCounts.get(article.slug) || 0) > 1) {
            const canonical = await getStore().getArticleBySlug(article.slug, false)
            if (canonical?.id !== article.id) return null
        }
        return { article, url }
    }))
    return indexable.flatMap(entry => {
        if (!entry || urls.has(entry.url)) return []
        urls.add(entry.url)
        return [entry]
    })
}

export async function readHistory(client: SanityClient, page: number) {
    const offset = page * historySize
    return client.fetch<{
        submitted: number
        successful: number
        accepted: number
        pending: number
        failed: number
        total: number
        lastSubmission: string | null
        lastResponse: { code: number | null, time: string } | null
        rows: Submission[]
    }>(`{
        "submitted": count(array::unique(*[_type == $type && count(attempts) > 0].url)),
        "successful": count(*[_type == $type && status == "successful"]),
        "accepted": count(*[_type == $type && status == "accepted"]),
        "pending": count(*[_type == $type && status == "pending"]),
        "failed": count(*[_type == $type && status == "failed"]),
        "total": count(*[_type == $type]),
        "lastSubmission": *[_type == $type && count(attempts) > 0] | order(attempts[-1].startedAt desc)[0].attempts[-1].startedAt,
        "lastResponse": *[_type == $type && attempts[-1].code in [200, 202, 403]] | order(attempts[-1].finishedAt desc)[0].attempts[-1]{"code": code, "time": finishedAt},
        "rows": *[_type == $type] | order(createdAt desc, _id desc)[$offset...$end] {
            _id, title, url, reason, change, status, createdAt, availableAt, attempts, validationError
        }
    }`, { type: submissionType, offset, end: offset + historySize })
}

export async function queueArticles(client: SanityClient, selection: "sitemap" | string[]) {
    const entries = await sitemapArticles()
    const selected = selection === "sitemap" ? entries : entries.filter(({ url }) => selection.includes(url))
    if (selection !== "sitemap" && selected.length !== selection.length) {
        return null
    }
    const now = new Date().toISOString()
    // A stable ID per public version also deduplicates a manual request racing a publish.
    const jobs = selected.flatMap(({ article }) => newSubmission(article, "manual", now) || [])
    let queued = 0
    for (let offset = 0; offset < jobs.length; offset += maxBatchSize) {
        const chunk = jobs.slice(offset, offset + maxBatchSize)
        const existing = await client.getDocuments(chunk.map(job => job._id))
        const fresh = chunk.filter((_, i) => !existing[i])
        if (!fresh.length) continue
        const transaction = client.transaction()
        for (const job of fresh) transaction.createIfNotExists(job)
        await transaction.commit()
        queued += fresh.length
    }
    return { eligible: jobs.length, queued }
}

export async function retryFailure(client: SanityClient, id: string) {
    if (!/^indexnow\.(?:[a-f0-9]{64}|[a-f0-9-]{36})$/.test(id)) return false
    const job = await client.getDocument<Submission>(id)
    if (job?._type !== submissionType || job.status !== "failed" || !job._rev || !validArticleUrl(job.url)) return false
    await client.patch(id).ifRevisionId(job._rev).set({
        status: "pending", availableAt: Date.now(), retryCount: 0,
    }).commit()
    return true
}

async function acquire(client: SanityClient, now: number) {
    const lock = await client.createIfNotExists({
        _id: workerId, _type: "indexNowWorker", leaseUntil: 0, throttleUntil: 0,
    }) as Lock
    if (lock.leaseUntil > now || lock.throttleUntil > now) return null
    try {
        return await client.patch(workerId).ifRevisionId(lock._rev).set({
            leaseUntil: now + 2 * millisecondsPerMinute,
        }).commit<Lock>()
    } catch (error) {
        if ((error as { statusCode?: number }).statusCode === 409) return null
        throw error
    }
}

function dueJobs(client: SanityClient, now: number) {
    return client.fetch<Submission[]>(`*[_type == $type && status == "pending" && availableAt <= $now]
        | order(availableAt asc, createdAt asc)[0...$limit]`,
    { type: submissionType, now, limit: maxBatchSize })
}

export async function processQueue(client: SanityClient, deliver = sendUrls) {
    if (!(await dueJobs(client, Date.now())).length) return 0
    const lock = await acquire(client, Date.now())
    if (!lock) return 0

    const jobs = await dueJobs(client, Date.now())
    const valid = jobs.filter(job => validArticleUrl(job.url))
    const invalid = jobs.filter(job => !validArticleUrl(job.url))
    const attempt: Attempt = { _key: randomUUID(), startedAt: new Date().toISOString() }
    if (valid.length) {
        const start = client.transaction()
        for (const job of valid) {
            start.patch(job._id, patch => patch
                .set({ attempts: [...job.attempts, attempt] }))
        }
        await start.commit()
    }

    const response = valid.length ? await deliver(valid.map(job => job.url)) : null
    const now = Date.now()
    let throttleUntil = 0
    const finish = client.transaction()
    for (const job of valid) {
        const result = classifyResponse(response!.code, response!.retryAfter, job.retryCount + 1, now)
        throttleUntil = Math.max(throttleUntil, result.throttleUntil)
        const finished: Attempt = {
            ...attempt, code: result.code, finishedAt: new Date(now).toISOString(),
            message: [result.message, response!.detail].filter(Boolean).join(" "),
        }
        finish.patch(job._id, patch => patch.set({
            status: result.status, availableAt: result.retryAt, retryCount: job.retryCount + 1,
            attempts: [...job.attempts, finished],
        }))
    }
    for (const job of invalid) {
        finish.patch(job._id, patch => patch.set({
            status: "failed", availableAt: 0, validationError: "URL is outside the permitted article paths.",
        }))
    }
    finish.patch(workerId, patch => patch.ifRevisionId(lock._rev).set({ leaseUntil: 0, throttleUntil }))
    await finish.commit()
    return valid.length
}

export async function publishScheduledArticles(client: SanityClient) {
    const due = await client.fetch<{ _id: string, _rev: string, scheduledAt: string }[]>(`*[
        _type == "article" && _id in path("drafts.**") && defined(scheduledAt) &&
        dateTime(scheduledAt) <= dateTime($now) &&
        count(*[_id == string::split(^._id, "drafts.")[1]]) == 0
    ] | order(scheduledAt asc)[0...10]{_id, _rev, scheduledAt}`, { now: new Date().toISOString() })
    const store = getStore()
    const results = await Promise.allSettled(due.map(article => store.updateArticle(article._id, {
        status: "published", publishedAt: article.scheduledAt, scheduledAt: "",
    }, article._rev)))
    for (const result of results) {
        if (result.status === "rejected") console.error("Scheduled article publication failed", result.reason)
    }
    return results.some(result => result.status === "fulfilled" && result.value)
}
