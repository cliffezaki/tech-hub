import { isArticlePath } from "@/lib/article-seo"

export const origin = "https://mytechhub.online"
export const key = "4ce522ceae754d6ead0434eaf12bf405"
export const keyLocation = `${origin}/${key}.txt`
export const endpoint = "https://api.indexnow.org/indexnow"
export const maxBatchSize = 200
export const maxAttempts = 8

export function validArticleUrl(input: string) {
    if (typeof input !== "string" || !input.startsWith(`${origin}/`)) return false
    try {
        const url = new URL(input)
        return url.origin === origin && input === `${origin}${url.pathname}` &&
            isArticlePath(url.pathname)
    } catch {
        return false
    }
}

export type SubmissionStatus = "pending" | "successful" | "accepted" | "failed"

export interface SubmissionResult {
    code: number | null
    status: SubmissionStatus
    message: string
    retryAt: number
    throttleUntil: number
}

const messages: Record<number, string> = {
    200: "IndexNow received the URL.",
    202: "IndexNow received the URL. Key validation is pending.",
    400: "IndexNow rejected the request format.",
    403: "IndexNow could not verify the key file.",
    422: "IndexNow rejected the URL host or key format.",
    429: "IndexNow rate limit reached.",
}

export function classifyResponse(code: number | null, retryAfter: string | null, retries: number, now: number): SubmissionResult {
    if (code === 200 || code === 202) {
        return { code, status: code === 200 ? "successful" : "accepted", message: messages[code], retryAt: 0, throttleUntil: 0 }
    }
    const retryable = code === null || code === 408 || code === 429 || (code >= 500 && code <= 599)
    const delay = Math.min(60 * 60_000, 60_000 * 2 ** Math.max(0, retries - 1))
    const seconds = retryAfter && /^\d+$/.test(retryAfter.trim()) ? Number(retryAfter) : NaN
    const headerTime = Number.isFinite(seconds) ? now + seconds * 1000 : Date.parse(retryAfter || "")
    // Date's maximum representable timestamp, for a malformed or excessive header.
    const requestedTime = Number.isFinite(headerTime) ? Math.min(headerTime, 8.64e15) : 0
    const retryAt = retryable ? Math.max(now + delay, requestedTime) : 0
    return {
        code,
        status: retryable && retries < maxAttempts ? "pending" : "failed",
        message: code === null ? "Could not reach IndexNow. Check network connectivity." :
            (messages[code] || `IndexNow returned HTTP ${code}.`),
        retryAt,
        throttleUntil: code === 429 || (retryable && requestedTime > now) ? retryAt : 0,
    }
}

export async function sendUrls(urls: string[], fetcher = fetch) {
    const urlList = [...new Set(urls)]
    if (!urlList.length || urlList.length > maxBatchSize || urlList.some(url => !validArticleUrl(url))) {
        throw new Error("Invalid IndexNow submission batch.")
    }
    try {
        const response = await fetcher(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json; charset=utf-8" },
            body: JSON.stringify({ host: new URL(origin).hostname, key, keyLocation, urlList }),
            signal: AbortSignal.timeout(8000),
            redirect: "error",
            cache: "no-store",
        })
        const detail = response.ok ? "" :
            (await response.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 400)
        return { code: response.status, retryAfter: response.headers.get("retry-after"), detail }
    } catch {
        return { code: null, retryAfter: null, detail: "" }
    }
}

export async function verifyKeyFile(fetcher = fetch) {
    try {
        const response = await fetcher(keyLocation, {
            signal: AbortSignal.timeout(5000), redirect: "manual", cache: "no-store",
        })
        const valid = response.status === 200 && /^text\/plain(?:;|$)/i.test(response.headers.get("content-type") || "") &&
            await response.text() === key
        return { valid, code: response.status }
    } catch {
        return { valid: false, code: null }
    }
}
