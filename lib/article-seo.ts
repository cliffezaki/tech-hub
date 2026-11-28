import { ARTICLE_SECTIONS } from "@/lib/types"
import type { Article } from "@/lib/types"

export function articleHref(article: Pick<Article, "section" | "slug">) {
    return `/${article.section}/${article.slug}`
}

export function isArticlePath(path: string) {
    const [, section, slug, extra] = path.split("/")
    return path.startsWith("/") && extra === undefined &&
        ARTICLE_SECTIONS.some(value => value === section) && /^[a-z0-9_-]+$/.test(slug || "")
}

// Compare the public article and its SEO metadata. Homepage pinning and editorial
// order do not change the article that a search engine sees.
export function articleSearchContent(article: Article) {
    return JSON.stringify([
        articleHref(article), article.title, article.excerpt, article.content,
        article.category, article.author, article.publishedAt, article.readTime,
        article.imageUrl || "", article.imageAlt || "", article.imageCredit || "",
        article.seoTitle || "", article.metaDescription || "", article.tags || [],
        article.quickFacts || [], article.mobileHeadline || "", article.sponsorship || "",
        article.titleBold, article.titleItalic ?? false,
        article.titleFont || "", article.titleSize || "",
    ])
}

export function hasArticleSearchChanged(before: Article | null, after: Article) {
    return !before || articleSearchContent(before) !== articleSearchContent(after)
}
