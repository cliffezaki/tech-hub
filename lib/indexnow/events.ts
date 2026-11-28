import { createHash, randomUUID } from "node:crypto"

import { articleHref, articleSearchContent, hasArticleSearchChanged } from "@/lib/article-seo"
import { getSiteUrl } from "@/lib/site"
import type { Article } from "@/lib/types"
import { origin, validArticleUrl } from "./protocol"
import type { SubmissionStatus } from "./protocol"

export const submissionType = "indexNowSubmission"

export interface Attempt {
    _key: string
    startedAt: string
    finishedAt?: string
    code?: number | null
    message?: string
}

export interface Submission {
    _id: string
    _rev?: string
    _type: typeof submissionType
    articleId: string
    title: string
    url: string
    reason: "published" | "updated" | "deleted" | "manual"
    change?: "url changed" | "unpublished"
    status: SubmissionStatus
    createdAt: string
    availableAt: number
    retryCount: number
    attempts: Attempt[]
}

export function indexNowEnabled() {
    return process.env.INDEXNOW_ENABLED === "true" && getSiteUrl() === origin &&
        (!process.env.CONTEXT || process.env.CONTEXT === "production") &&
        (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production")
}

export function newSubmission(article: Article, reason: Submission["reason"], timestamp: string, change?: Submission["change"]): Submission | null {
    const url = `${origin}${articleHref(article)}`
    if (!validArticleUrl(url)) return null
    const version = createHash("sha256")
        .update(JSON.stringify([article.id, article.contentModifiedAt || "", articleSearchContent(article)]))
        .digest("hex")
    return {
        _type: submissionType,
        _id: `indexnow.${reason === "deleted" ? randomUUID() : version}`,
        articleId: article.id,
        title: article.title,
        url, reason, ...(change ? { change } : {}),
        status: "pending",
        createdAt: timestamp,
        availableAt: Date.parse(timestamp),
        retryCount: 0,
        attempts: [],
    }
}

export function articleSubmissions(before: Article | null, after: Article | null, timestamp: string, deleted = false) {
    const moved = before && after && articleHref(before) !== articleHref(after)
    const events = []
    if (before && (!after || moved)) {
        events.push(newSubmission(before, "deleted", timestamp, moved ? "url changed" : deleted ? undefined : "unpublished"))
    }
    if (after && (moved || hasArticleSearchChanged(before, after))) {
        events.push(newSubmission(after, before ? "updated" : "published", timestamp, moved ? "url changed" : undefined))
    }
    return events.filter((event): event is Submission => event !== null)
}
