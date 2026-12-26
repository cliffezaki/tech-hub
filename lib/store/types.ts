import type { Cursor } from "@/lib/discovery"
import type { Article, MediaItem, PageContent, SiteSettings } from "@/lib/types"

export type StoreMode = "sanity" | "file"

export interface UploadInput {
    filename: string
    contentType: string
    data: Buffer
}

/**
 * One content API with two interchangeable drivers.
 *
 * - `sanity` is used whenever Sanity credentials are present. It is the driver that
 *   works on serverless hosts such as Vercel, where the filesystem is read-only.
 * - `file` keeps the original JSON-on-disk behaviour so the project still runs
 *   locally with zero configuration.
 */
export interface ContentStore {
    readonly mode: StoreMode
    /** True when the driver can persist changes in the current environment. */
    readonly writable: boolean

    discovery?(cursor:Cursor|null):Promise<Article[]>
    publicSummaries?():Promise<Article[]>
    listArticles(includeDrafts?: boolean): Promise<Article[]>
    getArticle(id: string, includeDrafts?: boolean): Promise<Article | null>
    getArticleBySlug(slug: string, includeDrafts?: boolean): Promise<Article | null>
    /** A supplied deterministic id creates only if absent, never overwriting edited content. */
    createArticle(input: Omit<Article, "id">, createOnlyId?: string): Promise<Article>
    updateArticle(id: string, patch: Partial<Article>): Promise<Article | null>
    deleteArticle(id: string): Promise<boolean>

    listPages(includeDrafts?: boolean): Promise<PageContent[]>
    getPage(id: string): Promise<PageContent | null>
    getPageBySlug(slug: string, includeDrafts?: boolean): Promise<PageContent | null>
    createPage(input: Omit<PageContent, "id" | "updatedAt">): Promise<PageContent>
    updatePage(id: string, patch: Partial<PageContent>): Promise<PageContent | null>
    deletePage(id: string): Promise<boolean>

    getSettings(): Promise<SiteSettings>
    saveSettings(patch: Partial<SiteSettings>): Promise<SiteSettings>

    listMedia(): Promise<MediaItem[]>
    uploadMedia(input: UploadInput): Promise<MediaItem>
    deleteMedia(id: string): Promise<boolean>
}
