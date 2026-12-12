"use client"

import { useLayoutEffect, useRef, useState } from "react"

// Use whole sentences, leaving at least one paragraph for the full edition.
export function EverydayPreview({ paragraphs }: { paragraphs: string[] }) {
    const ref = useRef<HTMLDivElement>(null)
    const [visible, setVisible] = useState(() => paragraphs.slice(0, 2))

    useLayoutEffect(() => {
        const preview = ref.current
        const column = preview?.parentElement
        const media = column?.nextElementSibling
        const footer = preview?.nextElementSibling
        if (!preview || !column || !media || !footer) return

        const segmenter =
            typeof Intl.Segmenter === "function"
                ? new Intl.Segmenter("en", { granularity: "sentence" })
                : null
        const endings = paragraphs.slice(0, -1).flatMap((text, index) => {
            const sentences = segmenter
                ? Array.from(segmenter.segment(text), (s) => s.index + s.segment.length)
                : [text.length]
            return sentences.map((end) => [...paragraphs.slice(0, index), text.slice(0, end).trimEnd()])
        })
        if (!endings.length) return
        const stacked = paragraphs.slice(0, 2)
        function show(next: string[]) {
            setVisible((prev) =>
                prev.length === next.length && prev.every((p, i) => p === next[i]) ? prev : next,
            )
        }
        const measure = () => {
            const right = media.getBoundingClientRect()
            const box = preview.getBoundingClientRect()
            if (right.left < box.right || !box.width) return show(stacked)
            const available = right.bottom - box.top - footer.getBoundingClientRect().height
            // Probe outside normal flow so adding a sentence never changes the target height.
            const probe = preview.cloneNode(false) as HTMLElement
            probe.setAttribute("aria-hidden", "true")
            Object.assign(probe.style, {
                position: "absolute",
                visibility: "hidden",
                width: box.width + "px",
                margin: "0",
                top: "0",
                left: "0",
            })
            column.appendChild(probe)
            let low = 0,
                high = endings.length
            try {
                while (low + 1 < high) {
                    const mid = Math.floor((low + high) / 2)
                    probe.replaceChildren(
                        ...endings[mid].map((text) => {
                            const p = document.createElement("p")
                            p.textContent = text
                            return p
                        }),
                    )
                    if (probe.getBoundingClientRect().height <= available) low = mid
                    else high = mid
                }
            } finally {
                probe.remove()
            }
            show(endings[low])
        }
        measure()
        const observer = new ResizeObserver(measure)
        for (const element of [media, footer, ...Array.from(column.children)]) {
            if (element !== preview) observer.observe(element)
        }
        window.addEventListener("resize", measure)
        document.fonts.addEventListener("loadingdone", measure)
        return () => {
            observer.disconnect()
            window.removeEventListener("resize", measure)
            document.fonts.removeEventListener("loadingdone", measure)
        }
    }, [paragraphs])

    return (
        <div
            ref={ref}
            className="mt-5 max-w-[62ch] space-y-3.5 font-serif text-[1.02rem] leading-[1.7] text-foreground/90 md:text-[1.0625rem]"
        >
            {visible.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
            ))}
        </div>
    )
}
