"use client"

import { useLayoutEffect, useRef, useState } from "react"

type PreviewProps = {
    paragraphs: string[]
    fallback?: string
    className?: string
}

function excerpt(body: string, end: number) {
    return (
        body
            .slice(0, end)
            .trimEnd()
            .replace(/[.,:;…–—]+$/, "") + "…"
    ).split("\n\n")
}

export function FittedPreview({
    paragraphs,
    fallback,
    className = "mt-5 max-w-[62ch] space-y-3.5 font-serif text-[1.02rem] leading-[1.7] text-foreground/90 md:text-[1.0625rem]",
}: PreviewProps) {
    const ref = useRef<HTMLDivElement>(null)
    const body = paragraphs.join("\n\n").trim()
    const [end, setEnd] = useState<number | null>(null)
    const stacked = paragraphs.slice(0, 2).join("\n\n").trim()
    const visible =
        end !== null
            ? excerpt(body, end)
            : fallback
              ? [fallback]
              : body
                ? excerpt(
                      body,
                      Math.min(
                          stacked.length,
                          body.lastIndexOf(" ") > 0 ? body.lastIndexOf(" ") : body.length,
                      ),
                  )
                : []

    useLayoutEffect(() => {
        const preview = ref.current
        const column = preview?.closest("[data-preview-column]")
        const media = column?.nextElementSibling
        const footer = preview?.nextElementSibling
        if (!preview || !column || !media || !footer || !body) return

        // Every whitespace boundary is a possible cut. Keep the final word in the full story.
        const ends = Array.from(body.matchAll(/\s+/g), (match) => match.index)
        if (!ends.length) return
        const measure = () => {
            const right = media.getBoundingClientRect()
            const box = preview.getBoundingClientRect()
            if (right.left < box.right || !box.width) return setEnd(null)
            const available = right.bottom - box.top - footer.getBoundingClientRect().height
            const probe = preview.cloneNode(false) as HTMLElement
            probe.setAttribute("aria-hidden", "true")
            Object.assign(probe.style, {
                position: "absolute",
                visibility: "hidden",
                width: box.width + "px",
                margin: "0",
                top: "0",
                left: "0",
                clipPath: "inset(100%)",
            })
            preview.after(probe)
            let low = -1,
                high = ends.length
            try {
                // Measure the actual inline ellipsis too, including when it wraps to a new line.
                while (low + 1 < high) {
                    const mid = Math.floor((low + high) / 2)
                    probe.replaceChildren(
                        ...excerpt(body, ends[mid]).map((text) => {
                            const p = document.createElement("p")
                            p.textContent = text
                            return p
                        }),
                    )
                    if (probe.getBoundingClientRect().height <= available + 0.1) low = mid
                    else high = mid
                }
            } finally {
                probe.remove()
            }
            // A very short rail should not collapse the story to a few words.
            setEnd(low >= 8 ? ends[low] : null)
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(media)
        // Include the photo, headline, byline and wrapping action row, even inside a lead link.
        let child: Element = preview
        while (child !== column && child.parentElement) {
            for (const sibling of Array.from(child.parentElement.children)) {
                if (sibling !== child) observer.observe(sibling)
            }
            child = child.parentElement
        }
        window.addEventListener("resize", measure)
        document.fonts.addEventListener("loadingdone", measure)
        return () => {
            observer.disconnect()
            window.removeEventListener("resize", measure)
            document.fonts.removeEventListener("loadingdone", measure)
        }
    }, [body])

    return (
        <div ref={ref} className={className}>
            {visible.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
            ))}
        </div>
    )
}
