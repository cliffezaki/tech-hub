"use client"
import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { track } from "@/components/tracking"
type Ad = {
    slot:string
    id: string
    placement: string
    creative: {
        name?: string
        imageUrl?: string
        mobileImageUrl?: string
        alt?: string
        text?: string
        cta?: string
        destination: string
    }
}
// All mounted placements on this page share one request. Never cache tracking events.
const emptyAds:Ad[]=[]
let request:{path:string;until:number;result:Promise<Ad[]>}|undefined
function adsFor(path:string){
    if(!request || request.path!==path || request.until<Date.now()){
        const result=fetch("/api/public/ads?slot=*&path="+encodeURIComponent(path))
            .then(r=>r.json()).then(rows=>Array.isArray(rows)?rows:[])
        request={path,until:Date.now()+10000,result}
    }
    return request.result
}
export function AdSlot({ slot }: { slot: string }) {
    const path = usePathname()
    const [loaded,setLoaded]=useState<{path:string;slot:string;ads:Ad[]}>()
    const ads=loaded?.path===path && loaded.slot===slot?loaded.ads:emptyAds
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        let active = true
        adsFor(path).then(rows=>{
            if(active)setLoaded({path,slot,ads:rows.filter(row=>row.slot===slot)})
        }).catch(()=>{})
        return () => { active = false }
    }, [slot, path])
    useEffect(() => {
        if (!ref.current || !ads.length) return
        const seen = new Set<string>()
        const observer = new IntersectionObserver((entries) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue
                    const ad = ads.find(item => item.id === (entry.target as HTMLElement).dataset.campaign)
                    if (!ad || seen.has(ad.id)) continue
                    seen.add(ad.id)
                    track("impression", { campaign: ad.id, placement: ad.placement })
                }
            },
            { threshold: 0.5 }
        )
        ref.current.querySelectorAll("[data-campaign]").forEach(node => observer.observe(node))
        return () => observer.disconnect()
    }, [ads])
    if (!ads.length) return null
    return (
        <div ref={ref} className="site-container my-6">
            {ads.map((ad) => (
                <aside
                    key={ad.id}
                    data-campaign={ad.id}
                    className="mx-auto max-w-5xl overflow-hidden rounded-lg border"
                >
                    <p className="bg-muted px-4 py-1 text-center text-[10px] uppercase tracking-widest">
                        Advertisement
                    </p>
                    <a
                        href={ad.creative.destination}
                        rel="sponsored noopener noreferrer"
                        target="_blank"
                        className="block text-center"
                        onClick={() =>
                            track("click", {
                                campaign: ad.id,
                                placement: ad.placement,
                            })
                        }
                    >
                        {ad.creative.imageUrl && (
                            <picture>
                                {ad.creative.mobileImageUrl && (
                                    <source
                                        media="(max-width: 640px)"
                                        srcSet={ad.creative.mobileImageUrl}
                                    />
                                )}
                                <img
                                    src={ad.creative.imageUrl}
                                    alt={
                                        ad.creative.alt ||
                                        ad.creative.name ||
                                        "Advertisement"
                                    }
                                    loading="lazy"
                                    className="mx-auto max-h-72 w-full object-contain"
                                />
                            </picture>
                        )}
                        {ad.creative.text && (
                            <p className="p-4">{ad.creative.text}</p>
                        )}
                        {ad.creative.cta && (
                            <p className="pb-4 font-semibold underline">
                                {ad.creative.cta}
                            </p>
                        )}
                    </a>
                </aside>
            ))}
        </div>
    )
}
