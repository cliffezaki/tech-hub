import type { ArticleSummary } from "@/lib/types"
import type { KenyaStory } from "@/lib/kenya-feed"

export type KenyaTopicId =
    | "smartphones"
    | "telecoms"
    | "social-media"
    | "startups"
    | "digital-economy"

export interface KenyaTopicMeta {
    id: KenyaTopicId
    label: string
    shortLabel: string
    description: string
}

export const KENYA_TOPICS: KenyaTopicMeta[] = [
    {
        id: "smartphones",
        label: "Smartphones & Devices",
        shortLabel: "Smartphones",
        description:
            "Launches, local KES pricing, specs, software updates, and devices shaping Kenya’s mobile market.",
    },
    {
        id: "telecoms",
        label: "Internet, Data & Telecommunications",
        shortLabel: "Telecoms & Data",
        description:
            "Safaricom, Airtel Kenya, fibre broadband, 5G rollout, data bundles, and mobile money rails.",
    },
    {
        id: "social-media",
        label: "Social Media & Digital Culture",
        shortLabel: "Social Media",
        description:
            "TikTok trends, the Kenyan creator economy, platform policy shifts, and online business.",
    },
    {
        id: "startups",
        label: "Startups & Innovation",
        shortLabel: "Startups",
        description:
            "Kenyan founders, venture funding, engineering talent, and emerging local products.",
    },
    {
        id: "digital-economy",
        label: "Digital Economy & Technology Policy",
        shortLabel: "Policy & Economy",
        description:
            "Cybersecurity, regulation, privacy, digital infrastructure, and public-sector technology.",
    },
]

const SMARTPHONE_RE =
    /\b(?:smartphones?|phones?|handsets?|samsung|galaxy|iphone|apple|xiaomi|redmi|poco|tecno|infinix|oppo|vivo|itel|realme|oneplus|pixel|huawei|honor|android|ios|camon|spark|flagship|foldable|wearables?)\b/i

const TELECOM_RE =
    /\b(?:safaricom|airtel|telkom|m-pesa|mpesa|t-kash|tkash|pesalink|data bundles?|5g|4g|fibre|fiber|broadband|starlink|internet exchange|kixp|network|connectivity|roaming|electricity tokens?|kenya power|mobile money|telecom)\b/i

const SOCIAL_MEDIA_RE =
    /\b(?:tiktok|instagram|whatsapp|youtube|facebook|x\.com|twitter|creators?|creator economy|monetis|monetiz|influencers?|social media|digital ads?|livestream|reels|online culture)\b/i

const STARTUP_RE =
    /\b(?:startups?|founders?|raises? \$|funding|seed round|series [a-c]|venture|accelerator|pitch|latitude59|fintech|innovation|mobility|agritech|healthtech|edtech|saas|ai|artificial intelligence)\b/i

export function classifyKenyaTopic(text: string, category = ""): KenyaTopicId {
    const combined = `${category} ${text}`
    if (SMARTPHONE_RE.test(combined)) return "smartphones"
    if (SOCIAL_MEDIA_RE.test(combined)) return "social-media"
    if (TELECOM_RE.test(combined)) return "telecoms"
    if (STARTUP_RE.test(combined)) return "startups"
    return "digital-economy"
}

export function topicLabelFor(id: KenyaTopicId): string {
    return KENYA_TOPICS.find((t) => t.id === id)?.label || "Tech Kenya"
}

export interface KenyaTopicBucket {
    meta: KenyaTopicMeta
    articles: ArticleSummary[]
    briefings: KenyaStory[]
}

export function groupTechKenyaByTopic(
    articles: ArticleSummary[],
    briefings: KenyaStory[]
): KenyaTopicBucket[] {
    return KENYA_TOPICS.map((meta) => ({
        meta,
        articles: articles.filter(
            (a) =>
                classifyKenyaTopic(
                    `${a.title} ${a.excerpt} ${(a.tags || []).join(" ")}`,
                    a.category
                ) === meta.id
        ),
        briefings: briefings.filter(
            (b) => classifyKenyaTopic(`${b.headline} ${b.summary}`) === meta.id
        ),
    }))
}
