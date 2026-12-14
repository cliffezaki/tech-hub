// Do not spend credits if the shared writing setting cannot be read.
export async function mayRefreshBriefings({ siteUrl, secret, sign, fetcher = fetch }) {
    if (!siteUrl || !secret) return false
    try {
        const target = new URL("/api/ai-writing", siteUrl)
        if (target.protocol !== "https:") return false
        const body = '{"action":"ai-writing-status"}'
        const response = await fetcher(target, {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(10000),
            headers: { ...sign(secret, body), origin: target.origin },
            body,
        })
        return response.ok && (await response.json())?.paused === false
    } catch {
        return false
    }
}
