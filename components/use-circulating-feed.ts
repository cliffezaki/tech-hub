"use client"

import { type RefObject, useLayoutEffect, useSyncExternalStore } from "react"

const query = "(max-width: 1023px) and (prefers-reduced-motion: no-preference)"
const enabled = () => window.matchMedia(query).matches
function subscribe(listener: () => void) {
    const media = window.matchMedia(query)
    media.addEventListener("change", listener)
    return () => media.removeEventListener("change", listener)
}

// The middle list is the accessible original. Its neighbours continue the same sequence
// in either direction while native scrolling handles swipes, momentum and keyboard input.
export function useCirculatingFeed(ref: RefObject<HTMLDivElement | null>, count: number, paused: boolean) {
    const mobile = useSyncExternalStore(subscribe, enabled, () => false)
    const loop = mobile && count > 1
    useLayoutEffect(() => {
        const view = ref.current
        const list = view?.querySelector("ol:not([aria-hidden])")
        if (!view || !list || !loop) return
        let period = 0
        const measure = () => {
            const size = list.getBoundingClientRect().height
            if (!size || size === period) return
            const progress = period ? (view.scrollTop % period) / period : 0
            period = size
            view.scrollTop = period * (1 + progress)
        }
        measure()
        const resize = new ResizeObserver(measure)
        resize.observe(list)
        return () => {
            resize.disconnect()
            if (period) view.scrollTop %= period
        }
    }, [ref, loop])

    useLayoutEffect(() => {
        const view = ref.current
        const list = view?.querySelector("ol:not([aria-hidden])")
        if (!view || !list || !loop) return
        const controller = new AbortController()
        const options = { signal: controller.signal, passive: true }
        let visible = false,
            pressed = false,
            touching = false,
            hovering = view.matches(":hover") && window.matchMedia("(hover: hover)").matches,
            keyboard = !!view.querySelector(":focus-visible")
        let resume = 0,
            last = 0,
            remainder = 0,
            frame = 0,
            expected = view.scrollTop
        const delay = () => {
            resume = performance.now() + 2800
        }
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
        })
        observer.observe(view)
        view.addEventListener(
            "pointerenter",
            (e) => {
                hovering = e.pointerType === "mouse"
            },
            options,
        )
        view.addEventListener(
            "pointerleave",
            () => {
                hovering = false
            },
            options,
        )
        view.addEventListener(
            "pointerdown",
            () => {
                pressed = true
                keyboard = false
            },
            options,
        )
        const release = () => {
            if (pressed) {
                pressed = false
                delay()
            }
        }
        window.addEventListener("pointerup", release, options)
        window.addEventListener("pointercancel", release, options)
        view.addEventListener(
            "touchstart",
            () => {
                touching = true
            },
            options,
        )
        const touchEnd = (event: TouchEvent) => {
            touching = event.touches.length > 0
            delay()
        }
        view.addEventListener("touchend", touchEnd, options)
        view.addEventListener("touchcancel", touchEnd, options)
        view.addEventListener("wheel", delay, options)
        view.addEventListener(
            "keydown",
            () => {
                keyboard = true
            },
            options,
        )
        view.addEventListener(
            "focusin",
            (e) => {
                keyboard = e.target instanceof HTMLElement && e.target.matches(":focus-visible")
                delay()
            },
            options,
        )
        view.addEventListener(
            "focusout",
            () => {
                keyboard = false
                delay()
            },
            options,
        )
        view.addEventListener(
            "scroll",
            () => {
                // Only native user movement should postpone playback, including inertial scrolling.
                if (Math.abs(view.scrollTop - expected) > 0.1) delay()
            },
            options,
        )
        let period = list.getBoundingClientRect().height
        const sizeObserver = new ResizeObserver(() => {
            period = list.getBoundingClientRect().height
        })
        sizeObserver.observe(list)
        const tick = (now: number) => {
            frame = requestAnimationFrame(tick)
            const elapsed = Math.min(now - last, 50)
            last = now
            if (!visible || document.hidden || pressed || touching || keyboard || paused) return
            if (!period || period < view.clientHeight - 1) return
            let next = view.scrollTop
            if (!hovering && now >= resume) {
                remainder += elapsed * 0.019
                const distance = Math.floor(remainder)
                remainder -= distance
                next += distance
            }
            // At the seam the visible pixels match. Retain overshoot instead of restarting at zero.
            if (next >= 2 * period) next -= period
            else if (next < period / 2) next += period
            if (next !== view.scrollTop) {
                view.scrollTop = next
                expected = view.scrollTop
            }
        }
        delay()
        frame = requestAnimationFrame(tick)
        return () => {
            cancelAnimationFrame(frame)
            sizeObserver.disconnect()
            controller.abort()
            observer.disconnect()
        }
    }, [ref, loop, paused])
    return loop
}
