import { handleError, revalidateSite } from "@/lib/api"
import { publishingConfig } from "@/lib/advertising"
import { getQueueClient, operational, processQueue, publishScheduledArticles } from "@/lib/indexnow/queue"
import { validWorkerRequest } from "@/lib/indexnow/worker-auth.mjs"

export async function POST(request: Request) {
    if (!validWorkerRequest(
        process.env.ADMIN_SESSION_SECRET,
        request.headers.get("x-indexnow-time"),
        request.headers.get("x-indexnow-signature")
    )) return Response.json({ error: "Not authorised." }, { status: 403 })

    const client = getQueueClient()
    if (!client || !operational()) return Response.json({ processed: 0 })
    try {
        if (await publishScheduledArticles(client)) revalidateSite()
        const settings = await publishingConfig()
        return Response.json({ processed: settings?.noIndex ? 0 : await processQueue(client) })
    } catch (error) {
        return handleError(error, "IndexNow worker could not complete this run.")
    }
}
