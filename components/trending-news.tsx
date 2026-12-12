"use client"

import { useEffect, useRef, useState } from "react"
import type { TrendingStory } from "@/lib/trending-types"
import { briefingParagraphs } from "@/lib/briefing-paragraphs"
import { useCirculatingFeed } from "./use-circulating-feed"
import { SourceLogos } from "./source-logos"
import styles from "./trending-news.module.css"

export function TrendingNews() {
    const [stories, setStories] = useState<TrendingStory[]>([])
    const [status, setStatus] = useState("loading")
    const [selected, setSelected] = useState<TrendingStory | null>(null)
    const [feedHeight, setFeedHeight] = useState<number | undefined>(undefined)
    const feedRef = useRef<HTMLElement>(null)
    const view = useRef<HTMLDivElement>(null)
    const [paused, setPaused] = useState(false)
    const loop = useCirculatingFeed(view, stories.length, paused || !!selected)
    const dialog = useRef<HTMLDialogElement>(null)
    const opener = useRef<HTMLButtonElement | null>(null)

    useEffect(() => {
        const controller = new AbortController()
        try {
            const cached = JSON.parse(localStorage.getItem("verified-briefings-v1") || "null")
            if (Array.isArray(cached) && cached.length) {
                setStories(cached.slice(0, 5))
                setStatus("delayed")
            }
        } catch {}
        async function refresh() {
            try {
                const response = await fetch("/api/trending", { signal: controller.signal })
                if (!response.ok) throw new Error("Unavailable")
                const feed = await response.json()
                if (!feed.stories?.length) throw new Error("Empty feed")
                const latest = feed.stories.slice(0, 5)
                setStories(latest)
                try {
                    localStorage.setItem("verified-briefings-v1", JSON.stringify(latest))
                } catch {}
                setStatus(feed.status)
            } catch {
                if (!controller.signal.aborted) {
                    setStatus("delayed")
                }
            }
        }
        void refresh()
        // Reads cached results only; visitors never trigger AI generation.
        const timer = setInterval(refresh, 5 * 60 * 1000)
        return () => {
            controller.abort()
            clearInterval(timer)
        }
    }, [])

    useEffect(() => {
        const feed = feedRef.current,
            list = view.current?.querySelector("ol:not([aria-hidden])"),
            viewport = view.current
        if (!feed || !list || !viewport) return
        const entries = Array.from(list.children).slice(0, 3)
        const desktop = window.matchMedia("(min-width: 1024px)")
        const measure = () => {
            const chrome = feed.offsetHeight - viewport.offsetHeight
            const visible = entries.slice(0, desktop.matches || window.innerWidth < 768 ? 2 : 3)
            const height = visible.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0)
            setFeedHeight(Math.ceil(chrome + height))
        }
        const observer = new ResizeObserver(measure)
        entries.forEach((entry) => observer.observe(entry))
        for (const child of Array.from(feed.children)) {
            if (child !== viewport && child.tagName !== "DIALOG") observer.observe(child)
        }
        window.addEventListener("resize", measure)
        desktop.addEventListener("change", measure)
        measure()
        return () => {
            observer.disconnect()
            window.removeEventListener("resize", measure)
            desktop.removeEventListener("change", measure)
        }
    }, [stories, loop, status])

    useEffect(() => {
        const element = dialog.current
        if (!selected || !element) return
        element.showModal()
        const overflow = document.body.style.overflow
        document.body.style.overflow = "hidden"
        return () => {
            element.close()
            document.body.style.overflow = overflow
            opener.current?.focus({ preventScroll: true })
        }
    }, [selected])

    return (
        <section
            ref={feedRef}
            style={{ height: feedHeight }}
            data-title-section="trending"
            className={styles.feed}
            aria-labelledby="trending-heading"
        >
            <header className={styles.header}>
                <h2 id="trending-heading">Trending Now</h2>
                <span className={styles.indicator}>
                    <span aria-hidden="true" />
                    Tech briefing
                </span>
            </header>
            <p className={styles.disclosure}>News summaries · Linked to original reporting</p>
            {stories.length ? (
                <div ref={view} className={styles.list} data-loop={loop || undefined}>
                    {(loop ? [-1, 0, 1] : [0]).map((copy) => (
                        <ol key={copy} aria-hidden={copy !== 0 || undefined}>
                            {stories.map((story) => (
                                <li key={story.id}>
                                    <button
                                        tabIndex={copy ? -1 : 0}
                                        className={styles.story}
                                        aria-haspopup="dialog"
                                        onClick={(event) => {
                                            opener.current = event.currentTarget
                                            setSelected(story)
                                        }}
                                    >
                                        <h3>{story.headline}</h3>
                                        <p>{story.summary}</p>
                                        <span className={styles.more}>
                                            Read the briefing <span aria-hidden="true">↗</span>
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ol>
                    ))}
                </div>
            ) : (
                <p className={styles.empty} role="status">
                    {status === "loading"
                        ? "Loading tech updates…"
                        : "Fresh briefings are not available right now. Please check back soon."}
                </p>
            )}
            {!!stories.length && (
                <p className={styles.footer}>
                    {status === "ready"
                        ? "Updated automatically"
                        : "Showing recent briefings · Updates temporarily delayed"}
                    {loop && (
                        <button
                            type="button"
                            className={styles.pause}
                            onClick={() => setPaused((p) => !p)}
                            aria-label={paused ? "Resume automatic scrolling" : "Pause automatic scrolling"}
                        >
                            {paused ? "Resume" : "Pause"}
                        </button>
                    )}
                </p>
            )}
            <dialog
                ref={dialog}
                className={`editorial-briefing ${styles.dialog}`}
                aria-labelledby="briefing-title"
                onCancel={() => setSelected(null)}
                onClose={() => setSelected(null)}
                onClick={(event) => {
                    if (event.target === event.currentTarget) {
                        const box = event.currentTarget.getBoundingClientRect()
                        if (
                            event.clientX < box.left ||
                            event.clientX > box.right ||
                            event.clientY < box.top ||
                            event.clientY > box.bottom
                        )
                            setSelected(null)
                    }
                }}
            >
                {selected && (
                    <div className={styles.panel}>
                        <header className={styles.panelHeader}>
                            <span>MY TECH HUB / TECH BRIEFING</span>
                            <button
                                autoFocus
                                className={styles.close}
                                onClick={() => setSelected(null)}
                                aria-label="Close news preview"
                            >
                                ×
                            </button>
                        </header>
                        <h2 id="briefing-title">{selected.headline}</h2>
                        <p className={styles.disclosure}>AI-generated summary of linked reporting</p>
                        <div aria-label="News briefing">
                            {briefingParagraphs(selected).map((paragraph, index) => (
                                <p key={index} className={styles.detail}>
                                    {paragraph}
                                </p>
                            ))}
                            <h3 className={styles.subheading}>Why it matters</h3>
                            <p className={styles.detail}>{selected.whyItMatters}</p>
                        </div>
                        <h3 className={styles.subheading}>Read the original reporting</h3>
                        <SourceLogos sources={selected.sources} />

                        <p className={styles.note}>
                            This briefing is automatically prepared from the sources above. Refer to their
                            reporting for full detail and subsequent corrections.
                        </p>
                        <button className={styles.back} onClick={() => setSelected(null)}>
                            Back to reading
                        </button>
                    </div>
                )}
            </dialog>
        </section>
    )
}
