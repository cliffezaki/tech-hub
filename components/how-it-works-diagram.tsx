"use client"

import { useState, useRef } from "react"

export interface DiagramStep {
    label: string
    detail: string
}

interface HowItWorksDiagramProps {
    steps: DiagramStep[]
    articleTitle?: string
}

export function HowItWorksDiagram({ steps, articleTitle }: HowItWorksDiagramProps) {
    const validSteps = steps.filter((s) => s?.label?.trim() && s?.detail?.trim()).slice(0, 5)
    const [activeIndex, setActiveIndex] = useState(0)
    const buttonRefs = useRef<(HTMLButtonElement | null)[]>([])

    if (validSteps.length < 2) return null

    const safeIndex = Math.min(activeIndex, validSteps.length - 1)
    const activeStep = validSteps[safeIndex]

    function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
        let next: number | null = null
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            next = (index + 1) % validSteps.length
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            next = (index - 1 + validSteps.length) % validSteps.length
        } else if (event.key === "Home") {
            next = 0
        } else if (event.key === "End") {
            next = validSteps.length - 1
        }
        if (next !== null) {
            event.preventDefault()
            setActiveIndex(next)
            buttonRefs.current[next]?.focus()
        }
    }

    return (
        <aside
            aria-label={articleTitle ? `How It Works: At a Glance — ${articleTitle}` : "How It Works: At a Glance"}
            className="mt-5 border-t border-border pt-4"
        >
            <div className="flex items-center justify-between gap-2">
                <p className="kicker text-brand-red">How It Works: At a Glance</p>
                <span className="text-[0.7rem] text-muted-foreground">
                    Step {safeIndex + 1} of {validSteps.length}
                </span>
            </div>

            {/* Connected sequence of interactive nodes */}
            <ol
                className="mt-3 flex flex-wrap items-center gap-y-2"
                role="list"
            >
                {validSteps.map((step, index) => {
                    const isActive = index === safeIndex
                    return (
                        <li key={`${step.label}-${index}`} className="flex items-center">
                            <button
                                ref={(el) => {
                                    buttonRefs.current[index] = el
                                }}
                                type="button"
                                aria-pressed={isActive}
                                aria-controls="hiw-step-detail"
                                onClick={() => setActiveIndex(index)}
                                onMouseEnter={() => setActiveIndex(index)}
                                onFocus={() => setActiveIndex(index)}
                                onKeyDown={(e) => handleKeyDown(e, index)}
                                className={[
                                    "group inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
                                    isActive
                                        ? "border-brand-red bg-brand-red/10 text-foreground"
                                        : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                                ].join(" ")}
                            >
                                <span
                                    aria-hidden="true"
                                    className={[
                                        "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[0.625rem] font-bold transition-colors",
                                        isActive
                                            ? "bg-brand-solid text-brand-on-solid"
                                            : "bg-muted text-muted-foreground group-hover:text-foreground",
                                    ].join(" ")}
                                >
                                    {index + 1}
                                </span>
                                <span className="leading-tight">{step.label}</span>
                            </button>

                            {index < validSteps.length - 1 && (
                                <span
                                    aria-hidden="true"
                                    className="mx-1.5 select-none text-xs text-muted-foreground/70"
                                >
                                    →
                                </span>
                            )}
                        </li>
                    )
                })}
            </ol>

            {/* Active step explanation */}
            <div
                id="hiw-step-detail"
                aria-live="polite"
                className="mt-3 border-l-2 border-brand-red bg-card/80 px-3.5 py-2.5 transition-opacity duration-200"
            >
                <p className="text-xs font-semibold text-foreground">
                    {safeIndex + 1}. {activeStep.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {activeStep.detail}
                </p>
            </div>
        </aside>
    )
}
