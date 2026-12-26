import { dispatch } from "@/lib/automation"
import { authorized } from "@/lib/accounts"
import { requireAdmin, PRIVATE_RESPONSE_HEADERS } from "@/lib/api"
import { getRecord } from "@/lib/platform-store"
import { hasRequiredSources, SOURCE_POLICY_VERSION } from "@/lib/trending-core.mjs"

import type { TrendingFeed } from "@/lib/trending-types"
export const dynamic = "force-dynamic"
export async function GET() {
    if (!(await authorized("homepage.manage")))
        return Response.json({ error: "Access denied" }, { status: 403, headers: PRIVATE_RESPONSE_HEADERS })
    const [feed, attempt, health] = await Promise.all([
        getRecord<TrendingFeed>("trending", "feed"),
        getRecord<{ status: string; at: number; policyVersion?: string }>("trending", "attempt"),
        getRecord<{ sources: { name: string; status: string; items: number; primary: boolean }[] }>(
            "trending",
            "source-health",
        ),
    ])
    return Response.json(
        {
            policy: SOURCE_POLICY_VERSION,
            attempt: attempt ? { status: attempt.status, at: attempt.at } : null,
            sources: health?.sources || [],
            stories: (feed?.stories || [])
                .filter((s) => Date.parse(s.expiresAt) > Date.now() && hasRequiredSources(s.sources))
                .map((s) => ({ headline: s.headline, sources: s.sources.map((r) => r.name) })),
        },
        { headers: PRIVATE_RESPONSE_HEADERS },
    )
}
export async function POST() {
    const denied = await requireAdmin("homepage.manage")
    if (denied) return denied
    try {
        if (!(await dispatch("trending", true)))
            return Response.json(
                { error: "Paused, running or requested in the past 15 minutes." },
                { status: 409 },
            )
        return Response.json(
            {
                message:
                    "Refresh requested. Verification runs in the background; repeat requests within 15 minutes are limited.",
            },
            { status: 202, headers: PRIVATE_RESPONSE_HEADERS },
        )
    } catch {
        return Response.json(
            { error: "Could not request a refresh. The scheduled refresh remains active." },
            { status: 503, headers: PRIVATE_RESPONSE_HEADERS },
        )
    }
}
