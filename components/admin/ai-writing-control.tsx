"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

const endpoint = "/api/ai-writing"

export function AiWritingControl() {
    const [paused, setPaused] = useState<boolean | null>(null)
    const [visible, setVisible] = useState(true)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")

    useEffect(() => {
        const controller = new AbortController()
        fetch(endpoint, { cache: "no-store", signal: controller.signal })
            .then(async (response) => {
                if (response.status === 403) { setVisible(false); return }
                if (!response.ok) throw Error("Unavailable")
                const data = await response.json()
                if (typeof data.paused !== "boolean") throw Error("Unavailable")
                setPaused(data.paused)
            })
            .catch(() => {
                if (!controller.signal.aborted) setError("Couldn't check the current setting. Reload to try again.")
            })
        return () => controller.abort()
    }, [])

    async function change() {
        if (paused === null || busy) return
        setBusy(true)
        setError("")
        try {
            const response = await fetch(endpoint, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ paused: !paused }),
            })
            const data = await response.json()
            if (!response.ok || typeof data.paused !== "boolean") throw Error("Unavailable")
            setPaused(data.paused)
        } catch {
            setError("Couldn't confirm the change. Reload to check the current setting.")
            setPaused(null)
        } finally {
            setBusy(false)
        }
    }

    if (!visible) return null
    return (
        <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="max-w-2xl space-y-1">
                    <h2 className="font-semibold">AI writing</h2><Link href="/admin/editorial" className="text-sm font-medium underline underline-offset-4">Manage AI automation and sections →</Link>
                    <p className="text-sm text-muted-foreground">
                        Everyday Explained, the automatic homepage lead, and AI briefings.
                        Pausing stops new AI jobs. Requests already sent can finish.
                        Manual publishing and published articles stay available.
                    </p>
                    <p className="text-sm font-medium" role="status">
                        {paused === null ? (error ? "Status unavailable" : "Checking status") :
                            paused ? "Paused" : "On (individual schedules still apply)"}
                    </p>
                </div>
                <Button variant="outline" type="button" disabled={paused === null || busy} onClick={change}>
                    {busy ? "Saving…" : paused ? "Resume AI writing" : "Pause AI writing"}
                </Button>
            </div>
            {error && <p className="mt-2 text-sm text-destructive" role="alert">{error}</p>}
        </Card>
    )
}
