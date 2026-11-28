import type { ImageSource } from "@/sanity/lib/image"

export const ARTICLE_SECTIONS = [
    "news",
    "reviews",
    "how-to",
    "how-stuff-works",
    "tech-kenya",
] as const

export type ArticleSection = (typeof ARTICLE_SECTIONS)[number]

export const SECTION_META: Record<
    ArticleSection,
    {
        label: string
        navLabel: string
        title: string
        subtitle: string
        defaultCategory: string
    }
> = {
    news: {
        label: "News",
        navLabel: "News",
        title: "Latest News",
        subtitle: "Breaking stories from the world of technology",
        defaultCategory: "News",
    },
    reviews: {
        label: "Reviews",
        navLabel: "Reviews",
        title: "Reviews",
        subtitle: "Independent assessments of hardware and software",
        defaultCategory: "Review",
    },
    "how-to": {
        label: "How To",
        navLabel: "How To",
        title: "How To",
        subtitle: "Practical, step-by-step guides you can follow today",
        defaultCategory: "Guide",
    },
    "how-stuff-works": {
        label: "How Stuff Works",
        navLabel: "How Stuff Works",
        title: "How Stuff Works",
        subtitle: "The science and engineering behind the headlines",
        defaultCategory: "Explainer",
    },
    "tech-kenya": {
        label: "Kenya",
        navLabel: "Tech Kenya",
        title: "Kenya",
        subtitle: "Technology, startups, and infrastructure across Kenya",
        defaultCategory: "Tech Kenya",
    },
}

export type ArticleStatus = "draft" | "published"

export interface Article {
    scheduledAt?: string
    titleBold?: boolean
    titleItalic?: boolean
    mobileHeadline?: string
    titleFont?: string
    titleSize?: string
    seoTitle?: string
    metaDescription?: string
    tags?: string[]
    quickFacts?: string[]
    demo?: boolean
    demoBatch?: string
    ownerId?: string
    pinnedAreas?: string[]
    manualOrder?: number
    sponsorship?: string
    id: string
    title: string
    slug: string
    excerpt: string
    content: string
    category: string
    section: ArticleSection
    author: string
    publishedAt: string
    readTime: string
    imageUrl?: string
    imageAlt?: string
    imageCredit?: string
    status: ArticleStatus
    featured: boolean
    updatedAt?: string
    contentModifiedAt?: string
}

export interface PageContent {
    id: string
    title: string
    slug: string
    status: ArticleStatus
    excerpt: string
    content: string
    updatedAt: string
}

export interface MediaItem {
    id: string
    url: string
    filename: string
    uploadedAt: string
    /** Only present for locally stored uploads; Sanity assets are removed by id. */
    size?: number
}

export interface SiteSettings {
    titleTypography: string
    logoLight: string
    logoDark: string
    logoSame: string
    logoWidth: string
    iconSource: string
    icon16: string
    icon32: string
    icon180: string
    icon192: string
    icon512: string
    iconIco: string
    identityVersion: string
    socialImage: string
    socialTitle: string
    socialDescription: string
    siteName: string
    tagline: string
    heroEyebrow: string
    heroTitle: string
    heroSubtitle: string
    /** Article id to pin as the lead story. Empty means "use the newest featured article". */
    heroArticleId: string
    newsletterTitle: string
    newsletterText: string
    footerText: string
    contactEmail: string
    twitterUrl: string
    linkedinUrl: string
    youtubeUrl: string
}

export const DEFAULT_SETTINGS: SiteSettings = {
    titleTypography: "{}",
    logoLight: "", logoDark: "", logoSame: "true", logoWidth: "150",
    iconSource: "", icon16: "", icon32: "", icon180: "", icon192: "", icon512: "", iconIco: "",
    identityVersion: "", socialImage: "", socialTitle: "", socialDescription: "",
    siteName: "Tech Hub",
    tagline: "Technology news, reviews, and guides",
    heroEyebrow: "Today's lead story",
    heroTitle: "",
    heroSubtitle: "",
    heroArticleId: "",
    newsletterTitle: "Tech Hub Weekly",
    newsletterText: "Get the future in your inbox. No spam, just signal.",
    footerText: "Independent technology journalism from Nairobi and beyond.",
    contactEmail: "hello@techhub.co.ke",
    twitterUrl: "",
    linkedinUrl: "",
    youtubeUrl: "",
}

export interface ArticleSummary {
    pinnedAreas?: string[]
    titleBold?: boolean
    titleItalic?: boolean
    mobileHeadline?: string
    titleFont?: string
    titleSize?: string
    seoTitle?: string
    metaDescription?: string
    tags?: string[]
    quickFacts?: string[]
    demo?: boolean
    sponsorship?: string
    id: string
    title: string
    slug: string
    excerpt: string
    category: string
    section: ArticleSection
    author: string
    publishedAt: string
    contentModifiedAt?: string
    readTime: string
    href: string
    imageUrl?: string
    imageAlt?: string
    featured: boolean
}

export interface SanityArticle {
    demo?: boolean
    demoBatch?: string
    _id: string
    title?: string
    slug?: string
    excerpt?: string
    category?: string
    section?: ArticleSection
    publishedAt?: string
    mainImage?: ImageSource
    imageUrl?: string
    imageAlt?: string
    imageCredit?: string
    readTime?: string
    author?: string
    content?: string
    status?: ArticleStatus
    featured?: boolean
    body?: unknown[]
}
