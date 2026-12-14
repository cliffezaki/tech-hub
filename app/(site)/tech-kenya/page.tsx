import type { Metadata } from "next"

import { SectionPage } from "@/components/section-page"

export const metadata: Metadata = {
    title: { absolute: "Kenya Technology News | MyTechHub Online" },
    description: "Independent technology news from Kenya, covering smartphones, gadgets, AI, telecoms, startups and digital policy.",
    alternates: { canonical: "/tech-kenya" },
}

export const revalidate = 3600

export default function Page() {
    return <SectionPage section="tech-kenya" />
}
