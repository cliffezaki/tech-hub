"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Submission } from "@/lib/indexnow/events"

type Entry = Pick<Submission, "_id" | "title" | "url" | "status" | "reason" | "change" | "attempts" | "availableAt" | "createdAt"> & {
    validationError?: string
}

interface Dashboard {
    enabled: boolean
    paused: boolean
    keyLocation: string
    verification: { valid: boolean; code: number | null }
    articles: { title: string; url: string }[] | null
    history: {
        submitted: number
        successful: number
        pending: number
        accepted: number
        failed: number
        total: number
        lastSubmission: string | null
        lastResponse: { code: number; time: string } | null
        rows: Entry[]
    } | null
}

const statusLabel: Record<Submission["status"], string> = {
    pending: "Pending",
    successful: "Successful",
    accepted: "Key validation pending",
    failed: "Failed",
}

const statusColour: Record<Submission["status"], string> = {
    pending: "text-amber-800 dark:text-amber-300",
    successful: "text-emerald-800 dark:text-emerald-300",
    accepted: "text-amber-800 dark:text-amber-300",
    failed: "text-red-800 dark:text-red-300",
}

function dateTime(date: string | number) {
    return new Intl.DateTimeFormat("en-KE", {
        dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi",
    }).format(new Date(date))
}

export default function IndexNowSettings() {
    const [data, setData] = useState<Dashboard | null>(null)
    const [page, setPage] = useState(0)
    const [url, setUrl] = useState("")
    const [query, setQuery] = useState("")
    const [selected, setSelected] = useState<string[]>([])
    const [busy, setBusy] = useState(false)
    const [confirmSitemap, setConfirmSitemap] = useState(false)
    const [notice, setNotice] = useState("")
    const [error, setError] = useState("")

    const load = useCallback(async (targetPage: number, signal?: AbortSignal) => {
        const response = await fetch(`/api/indexnow?page=${targetPage}`, { cache: "no-store", signal })
        if (!response.ok) throw new Error("Could not load IndexNow status.")
        const next: Dashboard = await response.json()
        setData(current => ({ ...next, articles: next.articles ?? current?.articles ?? [] }))
        setPage(targetPage)
    }, [])

    useEffect(() => {
        const controller = new AbortController()
        load(0, controller.signal).catch(() => {
            if (!controller.signal.aborted) setError("Could not load IndexNow status.")
        })
        return () => controller.abort()
    }, [load])

    async function run(work: () => Promise<void>) {
        setBusy(true)
        setError("")
        setNotice("")
        try {
            await work()
        } catch (problem) {
            setError(problem instanceof Error ? problem.message : "IndexNow request failed.")
        } finally {
            setBusy(false)
        }
    }

    async function queue(input: Record<string, unknown>, clear?: () => void) {
        await run(async () => {
            const response = await fetch("/api/indexnow", {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
            })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error || "Could not queue the URLs.")
            const skipped = (result.eligible ?? result.queued) - result.queued
            setNotice(`${result.queued} queued.${skipped > 0 ? ` ${skipped} already in the submission history.` : ""}`)
            clear?.()
            await load(0)
        })
    }

    const history = data?.history
    const disabled = busy || !data?.enabled || data.paused
    const entries = data?.articles || []
    const matching = entries.filter(entry => `${entry.title} ${entry.url}`.toLowerCase().includes(query.toLowerCase()))
    const selectedMatches = matching.filter(entry => selected.includes(entry.url)).length
    const verification = data?.verification
    const lastResponse = history?.lastResponse
    const metrics = [
        { label: "Unique URLs submitted", value: history?.submitted },
        { label: "Successful", value: history?.successful },
        { label: "Failed", value: history?.failed },
        { label: "Pending delivery", value: history?.pending },
        { label: "Key validation pending", value: history?.accepted },
    ]

    return <div className="space-y-6">
        <Link href="/admin/settings" className="text-sm underline underline-offset-4">← Settings</Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
                <h1 className="text-2xl font-bold sm:text-3xl">IndexNow</h1>
                <p className="mt-2 max-w-prose text-sm text-muted-foreground">Successful submission confirms receipt by IndexNow. Check your webmaster tools for search engine indexing.</p>
            </div>
            <Button variant="outline" disabled={busy} onClick={() => void run(() => load(page))}>
                <RefreshCw className="size-4" /> Refresh status
            </Button>
        </div>
        {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-card p-3 text-sm text-destructive">{error}</p>}
        {notice && <p role="status" className="rounded-lg border bg-card p-3 text-sm">{notice}</p>}

        <section aria-label="Integration status" className="space-y-4 rounded-xl border bg-card p-4 sm:p-6">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div><dt className="font-semibold">Integration</dt><dd className="mt-1">{!data ? "Loading…" : !data.enabled ? "Disabled" : data.paused ? "Paused by site noindex setting" : "Enabled"}</dd></div>
                <div><dt className="font-semibold">Live verification file</dt><dd className="mt-1">{!verification ? "Checking…" : verification.valid ? "Verified · HTTP 200" : verification.code ? `Verification failed · HTTP ${verification.code}` : "Could not reach the key file"}</dd>
                    {data && <a href={data.keyLocation} target="_blank" rel="noreferrer" className="mt-1 inline-block underline underline-offset-4">Open verification file</a>}
                </div>
                <div><dt className="font-semibold">Most recent submission</dt><dd className="mt-1">{history?.lastSubmission ? `${dateTime(history.lastSubmission)} EAT` : "No attempts yet"}</dd></div>
                <div><dt className="font-semibold">IndexNow key status</dt><dd className="mt-1">{lastResponse?.code === 200 ? "Accepted by IndexNow" : lastResponse?.code === 202 ? "Validation pending" : lastResponse?.code === 403 ? "Key rejected by IndexNow" : "Awaiting an IndexNow response"}</dd></div>
            </dl>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                {metrics.map(metric => <div className="rounded-lg border bg-background p-3" key={metric.label}>
                    <dt className="text-xs text-muted-foreground">{metric.label}</dt>
                    <dd className="mt-1 text-xl font-bold tabular-nums">{metric.value ?? "—"}</dd>
                </div>)}
            </dl>
        </section>

        <section aria-labelledby="submit-urls" className="space-y-5 rounded-xl border bg-card p-4 sm:p-6">
            <h2 id="submit-urls" className="text-lg font-semibold">Submit article URLs</h2>
            <form className="space-y-2" onSubmit={event => {
                event.preventDefault()
                void queue({ action: "submit", urls: [url.trim()] }, () => setUrl(""))
            }}>
                <label htmlFor="indexnow-url" className="text-sm font-medium">Published article URL</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                    <Input id="indexnow-url" type="url" value={url} onChange={event => setUrl(event.target.value)} placeholder="https://mytechhub.online/news/article-slug" required />
                    <Button type="submit" disabled={disabled || !url.trim()}>Queue URL</Button>
                </div>
            </form>
            <details className="rounded-lg border p-3">
                <summary className="cursor-pointer text-sm font-semibold">Select published articles</summary>
                <label htmlFor="indexnow-filter" className="mt-3 block text-sm">Filter articles</label>
                <Input className="mt-1" id="indexnow-filter" value={query} onChange={event => setQuery(event.target.value)} />
                {matching.length ? <>
                    <label className="mt-3 flex items-center gap-2 border-b pb-2 text-sm">
                        <input type="checkbox" checked={selectedMatches === matching.length} onChange={event => {
                            const urls = new Set(matching.map(entry => entry.url))
                            const checked = event.target.checked
                            setSelected(previous => checked ? [...new Set([...previous, ...urls])] : previous.filter(value => !urls.has(value)))
                        }} /> Select all matching articles
                    </label>
                    <ul className="max-h-60 overflow-auto divide-y">
                        {matching.map(entry => <li key={entry.url}>
                            <label className="flex items-start gap-2 py-2 text-sm">
                                <input className="mt-1" type="checkbox" checked={selected.includes(entry.url)} onChange={event => {
                                    const checked = event.target.checked
                                    setSelected(previous => checked ? [...previous, entry.url] : previous.filter(value => value !== entry.url))
                                }} />
                                <span className="min-w-0">{entry.title}<span className="block break-all text-xs text-muted-foreground">{entry.url}</span></span>
                            </label>
                        </li>)}
                    </ul>
                </> : <p className="mt-3 text-sm text-muted-foreground">No matching published articles.</p>}
                <Button className="mt-3" variant="outline" disabled={disabled || !selected.length || selected.length > 500}
                    onClick={() => void queue({ action: "submit", urls: selected }, () => setSelected([]))}>
                    Queue selected ({selected.length})
                </Button>
                {selected.length > 500 && <p className="mt-2 text-sm">Choose up to 500 at a time or use sitemap submission.</p>}
            </details>

            <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" disabled={disabled || !verification?.valid || !entries.length}
                    onClick={() => setConfirmSitemap(true)}>Submit sitemap articles</Button>
                <span className="text-sm text-muted-foreground">{entries.length} eligible published articles{data?.paused ? " · submissions paused" : ""}</span>
            </div>
            {confirmSitemap && <div className="space-y-3 rounded-lg border bg-background p-4">
                <p className="text-sm">Queue eligible URLs from the current sitemap? Article versions already in the submission history will be skipped.</p>
                <div className="flex flex-wrap gap-2">
                    <Button disabled={disabled} onClick={() => void queue({ action: "sitemap", confirm: true }, () => setConfirmSitemap(false))}>Confirm sitemap submission</Button>
                    <Button variant="outline" onClick={() => setConfirmSitemap(false)}>Cancel</Button>
                </div>
            </div>}
        </section>

        <section aria-labelledby="submission-history" className="space-y-3 rounded-xl border bg-card p-4 sm:p-6">
            <h2 id="submission-history" className="text-lg font-semibold">Submission history</h2>
            {!history?.rows.length && <p className="text-sm text-muted-foreground">No submission records to show.</p>}
            <ul className="divide-y">
                {history?.rows.map(entry => {
                    const last = entry.attempts.at(-1)
                    return <li key={entry._id} className="space-y-2 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                                <p className="font-semibold">{entry.title}</p>
                                <a className="break-all text-sm text-muted-foreground underline underline-offset-4" href={entry.url} target="_blank" rel="noreferrer">{entry.url}</a>
                            </div>
                            <span className={`text-sm font-semibold ${statusColour[entry.status]}`}>{statusLabel[entry.status]}</span>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            <span className="capitalize">{entry.reason}</span>{entry.change ? ` · ${entry.change}` : ""} · {dateTime(entry.createdAt)}
                            {last?.code ? ` · HTTP ${last.code}` : ""}{last && !last.finishedAt ? " · Attempt started" : ""}
                        </p>
                        {(last?.message || entry.validationError) && <p className="break-words text-sm">{last?.message || entry.validationError}</p>}
                        {entry.status === "pending" && last?.finishedAt && entry.availableAt > 0 &&
                            <p className="text-sm text-muted-foreground">Next retry after {dateTime(entry.availableAt)}</p>}
                        {entry.attempts.length > 0 && <details className="text-sm text-muted-foreground">
                            <summary className="cursor-pointer">Attempts ({entry.attempts.length})</summary>
                            <ul className="mt-2 space-y-1">
                                {entry.attempts.map(attempt => <li key={attempt._key}>
                                    {dateTime(attempt.startedAt)} · {attempt.code ? `HTTP ${attempt.code}` : attempt.finishedAt ? "Network error" : "No response recorded"}
                                    {attempt.message ? ` · ${attempt.message}` : ""}
                                </li>)}
                            </ul>
                        </details>}
                        {entry.status === "failed" && <Button size="sm" variant="outline" disabled={disabled} onClick={() => void queue({ action: "retry", id: entry._id })}>Retry submission</Button>}
                    </li>
                })}
            </ul>
            {(page > 0 || (history?.total ?? 0) > (page + 1) * 25) && <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" disabled={busy || page === 0} onClick={() => void run(() => load(page - 1))}>Previous</Button>
                <span className="text-sm">Page {page + 1}</span>
                <Button size="sm" variant="outline" disabled={busy || (history?.total ?? 0) <= (page + 1) * 25} onClick={() => void run(() => load(page + 1))}>Next</Button>
            </div>}
        </section>
    </div>
}
