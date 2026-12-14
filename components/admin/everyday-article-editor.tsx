"use client"

import Link from "next/link"
import { useState } from "react"
import { ImageField } from "@/components/admin/image-field"
import { VisualEditor } from "@/components/admin/visual-editor"
import { Button } from "@/components/ui/button"
import type { Desk, Story } from "@/lib/everyday"
import { documentText, readDocument, writeDocument } from "@/lib/rich-content"

const endpoint = "/api/everyday-explained"
function slugify(title: string) {
    return title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
}
export function EverydayArticleEditor({ initialStory, existing, state, canUpload }: {
    initialStory: Story; existing: boolean; state: Desk; canUpload: boolean
}) {
    const [story, setStory] = useState(initialStory)
    const [body, setBody] = useState(() => initialStory.richContent || writeDocument({
        type: "doc",
        content: initialStory.paragraphs.map((p) => ({
            type: "paragraph", ...(p ? { content: [{ type: "text", text: p }] } : {}),
        })),
    }))
    const [version, setVersion] = useState(state.recordVersion)
    const [busy, setBusy] = useState(false)
    const [message, setMessage] = useState("")
    const [failure, setFailure] = useState(false)
    const [until, setUntil] = useState("")
    const [editing, setEditing] = useState(existing)
    const [slugTouched, setSlugTouched] = useState(Boolean(initialStory.slug))

    function update<K extends keyof Story>(key: K, value: Story[K]) {
        setStory((prior) => ({ ...prior, [key]: value }))
    }

    async function save(action: "draft" | "publish" | "edit" | "pin" | "remove") {
        if (busy) return
        const consequential = action !== "draft"
        if (consequential && !window.confirm(action === "edit" ? "Save changes to the published explainer?" : action === "pin" ? "Pin this explainer through the selected date?" : action === "remove" ? "Remove this published explainer?" : "Publish and feature this explainer?")) return
        setBusy(true)
        setMessage("")
        setFailure(false)
        try {
            const doc = readDocument(body)
            const paragraphs = doc?.content?.map((block) =>
                documentText(writeDocument({ type: "doc", content: [block] })).trim()
            ).filter(Boolean) || []
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, version, story: { ...story, paragraphs, richContent: body }, confirm: consequential, slug: story.slug, until }),
            })
            const data = await response.json()
            if (!response.ok) throw Error(data.error || "Couldn't save this explainer.")
            if (action === "remove") { window.location.assign("/admin/everyday-explained"); return }
            if (action === "publish") {
                setEditing(true)
                window.history.replaceState(null, "", "/admin/everyday-explained/editor?slug=" + encodeURIComponent(story.slug))
            }
            const fresh = await fetch(endpoint, { cache: "no-store" })
            if (fresh.ok) setVersion((await fresh.json()).state.recordVersion)
            setMessage(action === "publish" ? "Published and featured." : action === "draft" ? "Working draft saved." : "Changes saved.")
        } catch (error) {
            setFailure(true)
            setMessage(error instanceof Error ? error.message : "Couldn't save this explainer.")
        } finally { setBusy(false) }
    }

    return (
        <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link href="/admin/everyday-explained" className="text-sm underline">Back to Everyday Explained</Link>
                <div className="flex flex-wrap gap-2">
                    {!editing && <Button type="button" variant="outline" disabled={busy} onClick={() => save("draft")}>Save working draft</Button>}
                    <Button type="button" disabled={busy} onClick={() => save(editing ? "edit" : "publish")}>{editing ? "Save published edits" : "Publish and feature"}</Button>
                </div>
            </div>
            {message && <p className={failure ? "text-sm text-destructive" : "text-sm"} role={failure ? "alert" : "status"}>{message}</p>}
            <div className="article-editor-grid">
                <div className="min-w-0">
                    <VisualEditor
                        initial={body}
                        onChange={setBody}
                        canUpload={canUpload}
                        headline={<div className="article-title-area">
                            <p className="kicker text-brand-red">TECH HUB · EVERYDAY EXPLAINED</p>
                            <textarea rows={2} aria-label="Article headline" placeholder="Give your explainer a headline…" value={story.title}
                                onChange={(event) => {
                                    const title = event.target.value
                                    setStory((prior) => ({ ...prior, title, slug: !editing && !slugTouched ? slugify(title) : prior.slug }))
                                }} />
                            <p className="text-sm text-muted-foreground">{documentText(body).trim().split(/\s+/).filter(Boolean).length} words</p>
                        </div>}
                    />
                </div>
                <aside className="article-settings">
                    <details open><summary>Article settings</summary>
                        <label className="editor-setting">URL slug<input value={story.slug} readOnly={editing} onChange={(e) => { setSlugTouched(true); update("slug", e.target.value) }} /></label>
                        <label className="editor-setting">Excerpt<textarea rows={4} value={story.description} onChange={(e) => update("description", e.target.value)} /></label>
                    </details>
                    <details open><summary>Featured image</summary>
                        {canUpload ? <ImageField value={story.imageUrl} onChange={(value) => update("imageUrl", value)} /> : <label className="editor-setting">Image URL<input type="url" value={story.imageUrl} onChange={(e) => update("imageUrl", e.target.value)} /></label>}
                        <label className="editor-setting">Alt text<input value={story.imageAlt} onChange={(e) => update("imageAlt", e.target.value)} /></label>
                        <label className="editor-setting">Image credit<input value={story.imageCredit} onChange={(e) => update("imageCredit", e.target.value)} /></label>
                        {story.imageSource !== undefined && <label className="editor-setting">Image source URL<input type="url" value={story.imageSource} onChange={(e) => update("imageSource", e.target.value)} /></label>}
                    </details>
                    <details><summary>Sources</summary>
                        {story.sources.map((source, index) => <div key={index} className="mb-3 space-y-1 border-b pb-2">
                            {(["name", "title", "url"] as const).map((key) => <label className="editor-setting" key={key}>
                                {key === "name" ? "Publisher" : key === "url" ? "Source URL" : "Source title"}
                                <input type={key === "url" ? "url" : "text"} value={source[key]}
                                    onChange={(e) => update("sources", story.sources.map((s, i) => i === index ? { ...s, [key]: e.target.value } : s))} />
                            </label>)}
                            <Button type="button" size="sm" variant="outline" onClick={() => update("sources", story.sources.filter((_, i) => i !== index))}>Remove source {index + 1}</Button>
                        </div>)}
                        <Button type="button" size="sm" variant="outline" onClick={() => update("sources", [...story.sources, { name: "", title: "", url: "" }])}>Add source</Button>
                    </details>
                    <details><summary>Diagram steps</summary>
                        {(story.steps || []).map((step, index) => <div key={index} className="mb-3 space-y-1 border-b pb-2">
                            <label className="editor-setting">Step {index + 1} label<input value={step.label} onChange={(e) => update("steps", (story.steps || []).map((s, i) => i === index ? { ...s, label: e.target.value } : s))} /></label>
                            <label className="editor-setting">Explanation<textarea rows={3} value={step.detail} onChange={(e) => update("steps", (story.steps || []).map((s, i) => i === index ? { ...s, detail: e.target.value } : s))} /></label>
                            <Button type="button" size="sm" variant="outline" onClick={() => update("steps", (story.steps || []).filter((_, i) => i !== index))}>Remove step {index + 1}</Button>
                        </div>)}
                        <Button type="button" size="sm" variant="outline" disabled={(story.steps?.length || 0) >= 5} onClick={() => update("steps", [...(story.steps || []), { label: "", detail: "" }])}>Add step</Button>
                    </details>
                    {editing && <details><summary>Edition controls</summary>
                        <label className="editor-setting">Pin through date<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" variant="outline" disabled={busy || !until} onClick={() => save("pin")}>Pin edition</Button>
                            <Button type="button" variant="destructive" disabled={busy} onClick={() => save("remove")}>Remove edition</Button>
                        </div>
                    </details>}
                </aside>
            </div>
        </section>
    )
}
