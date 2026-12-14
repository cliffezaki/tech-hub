import { notFound } from "next/navigation"
import { EverydayArticleEditor } from "@/components/admin/everyday-article-editor"
import { currentUser, userPermissions } from "@/lib/accounts"
import { blankEverydayStory, desk, readStory, type Story } from "@/lib/everyday"
import { cleanEverydayCopy } from "@/lib/everyday-copy"
import { getRecord } from "@/lib/platform-store"

export default async function EverydayEditorPage({ searchParams }: {
    searchParams: Promise<{ slug?: string }>
}) {
    const user = await currentUser()
    const permissions = user ? await userPermissions(user) : []
    if (!permissions.includes("homepage.manage")) return <p>You do not have permission to edit explainers.</p>
    const { slug } = await searchParams
    const state = await desk()
    const entry = slug ? state.editions.find((edition) => edition.slug === slug) : undefined
    if (slug && !entry) notFound()
    const saved = entry ? await readStory(entry) : await getRecord<Story>("everyday", "draft")
    return <EverydayArticleEditor key={slug || "draft"} initialStory={saved ? cleanEverydayCopy(saved) : blankEverydayStory} existing={Boolean(entry)} state={state} canUpload={permissions.includes("media.manage")} />
}
