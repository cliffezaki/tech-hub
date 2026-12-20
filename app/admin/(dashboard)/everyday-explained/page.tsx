"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import type { Desk } from "@/lib/everyday"
import { Button } from "@/components/ui/button"

const api = "/api/everyday-explained"
const editor = "/admin/everyday-explained/editor"
type View = { state: Desk; status: { message: string; at: string } | null }
export default function Page() {
    const [view, setView] = useState<View>()
    const [notice, setNotice] = useState("")
    const [busy, setBusy] = useState(false)

    async function load() {
        const response = await fetch(api, { cache: "no-store" })
        if (!response.ok) throw Error("Editorial desk unavailable or access denied.")
        setView(await response.json())
    }
    useEffect(() => { load().catch((error) => setNotice(error.message)) }, [])

    async function act(action: "pause" | "generate") {
        if (!view || busy) return
        setBusy(true)
        try {
            const response = await fetch(api, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action, version: view.state.recordVersion }),
            })
            if (!response.ok) throw Error((await response.json()).error)
            await load()
            setNotice(action === "generate" ? "Generation requested. Refresh status to retrieve the draft." : "Saved.")
        } catch (error) {
            setNotice(error instanceof Error ? error.message : "Couldn't complete this action.")
        } finally {
            setBusy(false)
        }
    }

    return <section className="space-y-5">
        <h1 className="text-3xl font-bold">Everyday Explained</h1>
        <p role="status">{notice}</p>
        {view && <>
            <p>{view.state.paused ? "Automatic updates paused for this section." : "Automatic updates follow the configured schedule."}{view.state.pinUntil && " Pinned through " + view.state.pinUntil + "."}</p>
            {view.status && <p>{view.status.message} {view.status.at}</p>}
            <div className="flex flex-wrap gap-2">
                <Button asChild><Link href={editor}>Open working draft</Link></Button>
                <Button variant="outline" onClick={() => act("generate")} disabled={busy}>Generate draft</Button>
                <Button variant="outline" onClick={() => act("pause")} disabled={busy}>{view.state.paused ? "Resume" : "Pause"} automatic updates</Button>
                <Button variant="outline" onClick={() => load().catch((error) => setNotice(String(error)))} disabled={busy}>Refresh status</Button>
            </div>
            <ul className="space-y-2">{view.state.editions.map((entry) => <li key={entry.slug}>
                <Link className="inline-block rounded border px-3 py-2 hover:bg-muted" href={editor + "?slug=" + encodeURIComponent(entry.slug)}>
                    {entry.slug === view.state.active ? "Active · " : "Archived · "}{entry.title}
                </Link>
            </li>)}</ul>
        </>}
    </section>
}
