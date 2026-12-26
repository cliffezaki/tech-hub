"use client"
import { useSections } from "@/components/section-context"
import { useRef, useState } from "react"
import type { KenyaStory } from "@/lib/kenya-feed"
export function KenyaPulse({stories}:{stories:KenyaStory[]}) {
    const s = useSections()
    const dialog=useRef<HTMLDialogElement>(null)
    const [story,setStory]=useState<KenyaStory>()
    function open(item:KenyaStory) { setStory(item); dialog.current?.showModal() }
    return <><h2 className="mt-2 font-serif text-2xl font-bold">{s.pulse.name}</h2>
        <div className="mt-5 grid gap-x-10 md:grid-cols-2">{stories.map(item=><article key={item.id} className="min-w-0 border-t py-5">
            <button aria-haspopup="dialog" className="text-pretty text-left font-serif text-xl md:text-2xl font-bold hover:underline" onClick={()=>open(item)}>{item.headline}</button>
            <p className="mt-2 max-w-[58ch] text-base leading-relaxed text-muted-foreground">{item.summary}</p>
            <button type="button" aria-haspopup="dialog" aria-label={`Read more about ${item.headline}`} className="mt-2 text-sm font-semibold text-brand-red hover:underline" onClick={()=>open(item)}>Read more ↗</button>
        </article>)}</div>
        <dialog ref={dialog} aria-labelledby="kenya-briefing" className="editorial-briefing fixed inset-0 m-auto max-h-[94dvh] w-[min(96vw,66rem)] overflow-auto rounded-xl border border-t-4 border-t-brand-red bg-card p-6 md:px-16 md:py-12 text-foreground shadow-xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
            <button autoFocus className="float-right ml-3 p-2" aria-label="Close briefing" onClick={()=>dialog.current?.close()}>✕</button>
            <p className="kicker text-brand-red">Kenya in Focus</p><h2 id="kenya-briefing" className="mt-2 font-serif text-3xl font-bold md:text-4xl">{story?.headline}</h2>
            <div className="mx-auto max-w-[72ch]">{story?.paragraphs.map((p,i)=><p key={i} className="mt-5 text-base leading-7 md:text-lg md:leading-8">{p}</p>)}</div>
        </dialog></>
}
