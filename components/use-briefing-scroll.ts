import { useEffect, type RefObject } from "react"

// Only the idle animation writes scrollTop. The browser owns touch, wheel,
// momentum and scroll chaining between the list and the document.
export function useBriefingScroll(ref: RefObject<HTMLDivElement | null>, enabled: boolean) {
    useEffect(() => {
        const list = ref.current
        if (!list || !enabled) return
        const mobile = matchMedia("(max-width: 767px) and (prefers-reduced-motion: no-preference)")
        let stop: (() => void) | undefined
        function sync() {
            stop?.()
            stop = mobile.matches && list ? animateWhenIdle(list) : undefined
        }
        sync()
        mobile.addEventListener("change", sync)
        return () => {
            mobile.removeEventListener("change", sync)
            stop?.()
        }
    }, [ref, enabled])
}

function animateWhenIdle(list: HTMLDivElement) {
    const feed = list.closest("section")!
    const controller = new AbortController()
    const opts = { passive: true, signal: controller.signal }
    let visible = false
    let touching = false
    let hovering = false
    let frame = 0
    let timer = 0
    let last = 0
    let expected = list.scrollTop
    let fraction = 0
    const canMove = () =>
        visible &&
        !document.hidden &&
        !touching &&
        !hovering &&
        !feed.querySelector(":focus-visible") &&
        list.scrollTop < list.scrollHeight - list.clientHeight - 0.5

    function cancel() {
        window.clearTimeout(timer)
        cancelAnimationFrame(frame)
    }
    function schedule(delay = 4200) {
        cancel()
        if (!canMove()) return
        timer = window.setTimeout(() => {
            if (!canMove()) return
            last = performance.now()
            frame = requestAnimationFrame(step)
        }, delay)
    }
    function step(now: number) {
        fraction += Math.min(50, Math.max(0, now - last)) * 0.019
        last = now
        const pixels = Math.floor(fraction)
        fraction -= pixels
        if (pixels) {
            list.scrollTop += pixels
            expected = list.scrollTop
            if (expected >= list.scrollHeight - list.clientHeight - 0.5) return
        }
        frame = requestAnimationFrame(step)
    }
    const delay = () => schedule()
    // A native pan cancels pointer events before the finger lifts on iOS.
    // Track touch lifetime separately and wait for momentum to settle.
    feed.addEventListener(
        "touchstart",
        () => {
            touching = true
            cancel()
        },
        opts,
    )
    const release = (event: TouchEvent) => {
        touching = event.touches.length > 0
        delay()
    }
    feed.addEventListener("touchend", release, opts)
    feed.addEventListener("touchcancel", release, opts)
    feed.addEventListener(
        "pointerenter",
        (event) => {
            if (event.pointerType === "mouse") {
                hovering = true
                cancel()
            }
        },
        opts,
    )
    feed.addEventListener(
        "pointerleave",
        () => {
            hovering = false
            delay()
        },
        opts,
    )
    feed.addEventListener("pointerdown", delay, opts)
    feed.addEventListener("wheel", delay, opts)
    feed.addEventListener("keydown", delay, opts)
    feed.addEventListener("focusin", delay, opts)
    feed.addEventListener("focusout", delay, opts)
    list.addEventListener(
        "scroll",
        () => {
            if (Math.abs(list.scrollTop - expected) > 0.1) {
                expected = list.scrollTop
                delay()
            }
        },
        opts,
    )
    document.addEventListener("visibilitychange", delay, opts)
    const observer = new IntersectionObserver(
        ([entry]) => {
            visible = entry.isIntersecting && entry.intersectionRatio >= 0.5
            window.removeEventListener("scroll", delay)
            if (visible) window.addEventListener("scroll", delay, opts)
            schedule(2800)
        },
        { threshold: 0.5 },
    )
    observer.observe(list)
    return () => {
        cancel()
        controller.abort()
        observer.disconnect()
    }
}
