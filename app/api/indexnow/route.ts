import { handleError, PRIVATE_RESPONSE_HEADERS, requireAdmin } from "@/lib/api"
import { authorized } from "@/lib/accounts"
import { publishingConfig } from "@/lib/advertising"
import { getQueueClient, operational, queueArticles, readHistory, retryFailure, sitemapArticles } from "@/lib/indexnow/queue"
import { keyLocation, validArticleUrl, verifyKeyFile } from "@/lib/indexnow/protocol"
import { readJson, RequestError } from "@/lib/request-security"

function json(body: unknown, status = 200) {
    return Response.json(body, { status, headers: PRIVATE_RESPONSE_HEADERS })
}

export async function GET(request: Request) {
    if (!(await authorized("settings.manage"))) return json({ error: "Access denied." }, 403)

    const client = getQueueClient()
    const page = Number(new URL(request.url).searchParams.get("page") || 0)
    if (!Number.isSafeInteger(page) || page < 0 || page > 100_000) return json({ error: "Invalid history page." }, 400)

    try {
        const config = await publishingConfig()
        const paused = Boolean(config?.noIndex)
        const [verification, history, articles] = await Promise.all([
            verifyKeyFile(),
            client ? readHistory(client, page) : null,
            page === 0 && !paused ? sitemapArticles() : null,
        ])
        return json({
            enabled: operational(), paused, verification, keyLocation, history,
            articles: paused ? [] : articles?.map(({ article, url }) => ({ title: article.title, url })) ?? null,
        })
    } catch (error) {
        return handleError(error, "Could not load IndexNow status.")
    }
}

export async function POST(request: Request) {
    const unauthorized = await requireAdmin("settings.manage")
    if (unauthorized) return unauthorized

    const client = getQueueClient()
    if (!client || !operational()) return json({ error: "IndexNow is disabled on this deployment." }, 503)

    try {
        if ((await publishingConfig())?.noIndex) {
            return json({ error: "Submissions are paused while the site’s noindex setting is enabled." }, 409)
        }

        const input = await readJson(request, 160_000)
        if (input.action === "retry") {
            const retried = typeof input.id === "string" && await retryFailure(client, input.id)
            return retried ? json({ queued: 1 }) : json({ error: "This failed submission is no longer available to retry." }, 409)
        }

        if (input.action === "sitemap") {
            if (input.confirm !== true) return json({ error: "Confirm the sitemap submission first." }, 400)
            if (!(await verifyKeyFile()).valid) {
                return json({ error: "The live IndexNow key file must be verified before submitting the sitemap." }, 409)
            }
            return json(await queueArticles(client, "sitemap"))
        }

        if (input.action === "submit" && Array.isArray(input.urls) && input.urls.length && input.urls.length <= 500 &&
            input.urls.every(url => typeof url === "string" && validArticleUrl(url))) {
            const result = await queueArticles(client, [...new Set<string>(input.urls)])
            return result ? json(result) : json({ error: "Choose canonical URLs of currently published articles." }, 400)
        }

        return json({ error: "Choose up to 500 published article URLs or use sitemap submission." }, 400)
    } catch (error) {
        if (error instanceof RequestError) return json({ error: error.message }, error.status)
        if ((error as { statusCode?: number }).statusCode === 409) {
            return json({ error: "This submission changed. Refresh the history and try again." }, 409)
        }
        return handleError(error, "Could not queue IndexNow submissions.")
    }
}
