import { useEffect, useRef, useState, type RefObject } from "react"
import { unique, type DiscoveryItem } from "@/lib/discovery"
import type { TrendingStory } from "@/lib/trending-types"

export function useDiscovery(
    ref: RefObject<HTMLDivElement | null>,
    briefings: TrendingStory[],
    ready: boolean,
    paused: boolean,
) {
    const [articles, setArticles] = useState<DiscoveryItem[]>([])
    const [after, setAfter] = useState<string | null>("")
    const [error, setError] = useState(false)
    const marker = useRef<HTMLLIElement>(null)
    const [retry, setRetry] = useState(0)
    useEffect(() => {
        const view = ref.current,
            target = marker.current
        if (!view || !target || !ready || after === null || error) return
        const controller = new AbortController()
        // Root the observer in the page so off-screen widgets do no archive work.
        const observer = new IntersectionObserver(
            async ([entry]) => {
                if (!entry.isIntersecting) return
                observer.disconnect()
                try {
                    const response = await fetch(
                        "/api/discover" + (after ? "?after=" + encodeURIComponent(after) : ""),
                        { signal: controller.signal },
                    )
                    if (!response.ok) throw Error()
                    const data = await response.json()
                    if (controller.signal.aborted) return
                    if (!Array.isArray(data.stories) || data.next === after) throw Error()
                    setArticles((old) => [
                        ...old,
                        ...unique(
                            data.stories,
                            old,
                            briefings.map((s) => s.headline),
                        ),
                    ])
                    setAfter(data.next)
                } catch {
                    if (!controller.signal.aborted) setError(true)
                }
            },
            { rootMargin: "100px" },
        )
        observer.observe(target)
        return () => {
            controller.abort()
            observer.disconnect()
        }
    }, [after, briefings, error, ready, ref, retry])
    useEffect(() => {
        const view = ref.current
        if (!ready || !view || paused) return
        let pressed = false,
            hover = false,
            visible = false,
            focused = false,
            frame = 0,
            remainder = 0
        let last = performance.now(),
            resume = last + 2800,
            expected = view.scrollTop
        const controller = new AbortController()
        const opts = { passive: true, signal: controller.signal }
        const delay = () => {
            resume = performance.now() + 4200
        }
        const release = () => {
            if (pressed) {
                pressed = false
                delay()
            }
        }
        view.addEventListener(
            "pointerdown",
            () => {
                pressed = true
                delay()
            },
            opts,
        )
        window.addEventListener("pointerup", release, opts)
        window.addEventListener("pointercancel", release, opts)
        view.addEventListener(
            "touchstart",
            () => {
                pressed = true
                delay()
            },
            opts,
        )
        view.addEventListener("touchend", release, opts)
        view.addEventListener("touchcancel", release, opts)
        view.addEventListener(
            "pointerenter",
            (e) => {
                hover = e.pointerType === "mouse"
            },
            opts,
        )
        view.addEventListener(
            "pointerleave",
            () => {
                hover = false
                delay()
            },
            opts,
        )
        view.addEventListener("wheel", delay, opts)
        view.addEventListener("keydown", delay, opts)
        view.addEventListener(
            "focusin",
            () => {
                focused = true
            },
            opts,
        )
        view.addEventListener(
            "focusout",
            () => {
                focused = false
                delay()
            },
            opts,
        )
        view.addEventListener(
            "scroll",
            () => {
                if (Math.abs(view.scrollTop - expected) > 0.1) delay()
            },
            opts,
        )
        function tick(now: number) {
            if (!view || !visible) return
            const elapsed = Math.min(now - last, 50)
            last = now
            if (!document.hidden && !hover && !focused && !pressed && now > resume) {
                remainder += elapsed * 0.019
                const step = Math.floor(remainder)
                remainder -= step
                if (step && view.scrollTop + view.clientHeight < view.scrollHeight - 0.5) {
                    view.scrollTop += step
                    expected = view.scrollTop
                } else if (view.scrollTop + view.clientHeight >= view.scrollHeight - 0.5) return
            }
            frame = requestAnimationFrame(tick)
        }
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
            cancelAnimationFrame(frame)
            if (visible) frame = requestAnimationFrame(tick)
        })
        observer.observe(view)
        return () => {
            cancelAnimationFrame(frame)
            controller.abort()
            observer.disconnect()
        }
    }, [ready, paused, ref, articles.length])
    return {
        marker,
        articles,
        error,
        done: after === null,
        again: () => {
            setError(false)
            setRetry((n) => n + 1)
        },
    }
}
