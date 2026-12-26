"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { groups, sectionDefaults, sectionPaths } from "@/lib/section-catalog"
import type { overview } from "@/lib/automation"
import type { readSections } from "@/lib/sections"

type Summary = Awaited<ReturnType<typeof overview>>
type Doc = Awaited<ReturnType<typeof readSections>>
const input = "block mt-1.5 w-full rounded-md border bg-background p-2.5 text-sm"
function date(t?: number | null) {
    return t
        ? new Date(t).toLocaleString("en-GB", {
              timeZone: "Africa/Nairobi",
              dateStyle: "medium",
              timeStyle: "short",
          })
        : "—"
}
async function request(path: string, method = "GET", data?: unknown) {
    const r = await fetch("/api/" + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        cache: "no-store",
    })
    const result = await r.json()
    if (!r.ok) throw Error(result.error || "Request failed")
    return result
}
export function EditorialControls({ initial, document: initialDoc }: { initial: Summary; document: Doc }) {
    const [data, setData] = useState(initial)
    const [doc, setDoc] = useState(initialDoc)
    const [id, select] = useState("pulse")
    const [item, setItem] = useState(doc.items[id])
    const [busy, setBusy] = useState(false)
    const [notice, setNotice] = useState("")
    const [panel, setPanel] = useState("AI automation")
    async function act(action: () => Promise<void>, message: string) {
        if (busy) return
        setBusy(true)
        setNotice("")
        try {
            await action()
            setNotice(message)
        } catch (e) {
            setNotice(e instanceof Error ? e.message : "Unable to save changes.")
        } finally {
            setBusy(false)
        }
    }
    const load = async () => setData(await request("automation"))
    const update = (payload: unknown, message = "Workflow saved.") =>
        act(async () => setData(await request("automation", "POST", payload)), message)
    const visibleOrder =
        ["Site sections", "Kenya topics"].includes(groups[id]) ||
        ["featured", "reviews", "everyday", "more"].includes(id)
    return (
        <div className="mx-auto max-w-5xl space-y-6">
            <h1 className="text-3xl font-bold">Editorial controls</h1>
            <div className="flex flex-wrap gap-2">
                {["AI automation", "Section management"].map((name) => (
                    <Button
                        key={name}
                        disabled={busy}
                        variant={panel === name ? "default" : "outline"}
                        onClick={() => {
                            setPanel(name)
                            setNotice("")
                        }}
                    >
                        {name}
                    </Button>
                ))}
            </div>
            {notice && (
                <p className="rounded-lg border bg-muted p-3 text-sm" role="status">
                    {notice}
                </p>
            )}
            {panel === "AI automation" ? (
                <>
                    <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                        <div>
                            <h2 className="text-lg font-bold">
                                {data.paused ? "All generation paused" : "AI automation"}
                            </h2>
                            <p className="mt-1 max-w-lg text-sm text-muted-foreground">
                                Pausing preserves individual schedules and published stories. Requests already
                                sent can finish. Times are in Nairobi.
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                variant="outline"
                                disabled={busy}
                                onClick={() => act(load, "Status refreshed.")}
                            >
                                Refresh
                            </Button>
                            <Button
                                disabled={busy}
                                onClick={() =>
                                    act(async () => {
                                        await request("ai-writing", "PUT", { paused: !data.paused })
                                        await load()
                                    }, "Master setting saved.")
                                }
                            >
                                {data.paused ? "Resume all" : "Pause all"}
                            </Button>
                        </div>
                    </Card>
                    <div className="grid gap-4 lg:grid-cols-2">
                        {data.jobs.map((job) => {
                            const name = doc.items[job.id]?.name
                            const blocked = data.paused || job.paused
                            return (
                                <Card key={job.id} className="space-y-4 p-5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="text-lg font-bold">
                                            {job.id === "lead" ? job.name : name || job.name}
                                        </h3>
                                        <span className="rounded-full border px-3 py-1 text-xs font-semibold">
                                            {job.paused
                                                ? "Paused"
                                                : data.paused
                                                  ? "Master pause"
                                                  : job.running
                                                    ? "In progress"
                                                    : "Active"}
                                        </span>
                                    </div>
                                    <dl className="grid grid-cols-2 gap-3 text-sm">
                                        <div>
                                            <dt className="text-muted-foreground">Last success</dt>
                                            <dd>{date(job.success)}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-muted-foreground">Next scheduled check</dt>
                                            <dd>{date(job.next)}</dd>
                                        </div>
                                    </dl>
                                    {job.message && <p className="text-sm">{job.message}</p>}
                                    {job.calls !== undefined && (
                                        <p className="text-xs text-muted-foreground">
                                            Last run · {job.calls} AI requests{" "}
                                            {job.tokens
                                                ? " · " +
                                                  job.tokens.toLocaleString("en-GB") +
                                                  " reported tokens"
                                                : ""}
                                        </p>
                                    )}
                                    {job.error && (
                                        <p className="break-words text-sm text-destructive">
                                            Last error {date(job.errorAt)} · {job.error}
                                        </p>
                                    )}
                                    <form
                                        className="flex flex-wrap items-center gap-2 text-sm"
                                        onSubmit={(e) => {
                                            e.preventDefault()
                                            const hours = Number(new FormData(e.currentTarget).get("hours"))
                                            update({ ...job, action: "save", hours })
                                        }}
                                    >
                                        <label>
                                            {job.id === "lead" ? "Replace lead after" : "Run every"}{" "}
                                            <input
                                                key={job.hours}
                                                className="mx-1 w-20 rounded-md border bg-background p-2"
                                                name="hours"
                                                type="number"
                                                min="1"
                                                max="8760"
                                                step="1"
                                                required
                                                defaultValue={job.hours}
                                            />{" "}
                                            hours
                                        </label>
                                        <Button variant="outline" disabled={busy}>
                                            Save
                                        </Button>
                                    </form>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            variant="outline"
                                            disabled={busy}
                                            onClick={() =>
                                                update({ ...job, action: "save", paused: !job.paused })
                                            }
                                        >
                                            {job.paused ? "Resume" : "Pause"}
                                        </Button>
                                        <Button
                                            disabled={busy || blocked || job.running}
                                            onClick={() => {
                                                if (
                                                    confirm(
                                                        "Generate and publish verified content now? This may use AI credits and restart this schedule.",
                                                    )
                                                )
                                                    update(
                                                        { id: job.id, action: "run" },
                                                        "Requested. Refresh to see the outcome.",
                                                    )
                                            }}
                                        >
                                            Generate now
                                        </Button>
                                    </div>
                                </Card>
                            )
                        })}
                    </div>
                    <p className="text-sm text-muted-foreground">
                        The scheduler checks hourly. Lead promotions and pinned explainers can defer
                        publication. Beyond the Headlines, Also worth reading and Tech Kenya article lists
                        reuse published work. Only the Pulse briefings on the Kenya page use AI.
                    </p>
                </>
            ) : (
                <Card className="space-y-5 p-5">
                    <h2 className="text-xl font-bold">Section management</h2>
                    <p className="text-sm text-muted-foreground">
                        Change how sections appear without moving articles or changing their web addresses.
                        Hiding a section removes its placement. Existing links and automation keep working.
                    </p>
                    <label className="block text-sm font-semibold">
                        Section
                        <select
                            className={input}
                            value={id}
                            disabled={busy}
                            onChange={(e) => {
                                select(e.target.value)
                                setItem(doc.items[e.target.value])
                                setNotice("")
                            }}
                        >
                            {[...new Set(Object.values(groups))].map((group) => (
                                <optgroup label={group} key={group}>
                                    {Object.keys(groups)
                                        .filter((key) => groups[key] === group)
                                        .map((key) => (
                                            <option key={key} value={key}>
                                                {doc.items[key].name}
                                                {doc.items[key].visible ? "" : " (hidden)"}
                                            </option>
                                        ))}
                                </optgroup>
                            ))}
                        </select>
                    </label>
                    <form
                        className="space-y-5 text-sm"
                        onSubmit={(e) => {
                            e.preventDefault()
                            void act(async () => {
                                const saved = await request("sections", "PUT", {
                                    id,
                                    value: item,
                                    version: doc.recordVersion,
                                })
                                setDoc(saved)
                                setItem(saved.items[id])
                            }, "Section saved. Changes appear on the next page load.")
                        }}
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <label>
                                Display name
                                <input
                                    className={input}
                                    required
                                    maxLength={80}
                                    value={item.name}
                                    onChange={(e) => setItem({ ...item, name: e.target.value })}
                                />
                            </label>
                            <label>
                                Subheading
                                <input
                                    className={input}
                                    maxLength={100}
                                    value={item.subheading}
                                    onChange={(e) => setItem({ ...item, subheading: e.target.value })}
                                />
                            </label>
                            <label>
                                Navigation label
                                <input
                                    className={input}
                                    placeholder="Use the existing label or renamed section"
                                    maxLength={40}
                                    value={item.nav}
                                    onChange={(e) => setItem({ ...item, nav: e.target.value })}
                                />
                            </label>
                            {visibleOrder && (
                                <label>
                                    Display order · lower appears first
                                    <input
                                        className={input}
                                        type="number"
                                        min="0"
                                        max="9999"
                                        required
                                        value={item.order}
                                        onChange={(e) => setItem({ ...item, order: Number(e.target.value) })}
                                    />
                                </label>
                            )}
                        </div>
                        {sectionPaths[id] && (
                            <p className="text-xs text-muted-foreground">
                                Navigation label applies to menu links to{" "}
                                <code className="break-all">{sectionPaths[id]}</code>.
                            </p>
                        )}
                        <label className="block">
                            Short description
                            <textarea
                                className={input}
                                maxLength={300}
                                value={item.description}
                                onChange={(e) => setItem({ ...item, description: e.target.value })}
                            />
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={item.visible}
                                onChange={(e) => setItem({ ...item, visible: e.target.checked })}
                            />
                            Show section
                        </label>
                        <div className="flex flex-wrap gap-3">
                            <Button disabled={busy}>Save section</Button>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={busy}
                                onClick={() => setItem(sectionDefaults[id])}
                            >
                                Restore defaults
                            </Button>
                        </div>
                    </form>
                </Card>
            )}
        </div>
    )
}
