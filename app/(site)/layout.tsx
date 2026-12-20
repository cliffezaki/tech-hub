import { publicNavigation } from "@/lib/navigation"
import { getSections } from "@/lib/sections"
import { SectionContext } from "@/components/section-context"
import { titleVariables } from "@/lib/title-typography"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { Footer } from "@/components/footer"
import { getSiteSettings } from "@/lib/content"
import { TrackingConsent } from "@/components/tracking"
import { AdSlot } from "@/components/ad-slot"
export const dynamic = "force-dynamic"

export default async function SiteLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const [settings,items,sections]=await Promise.all([getSiteSettings(),publicNavigation(),getSections()])

    return (
        <SectionContext value={sections}><div style={titleVariables(settings.titleTypography)} className="public-site flex min-h-screen flex-col">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-foreground focus:px-4 focus:py-2 focus:text-background"
            >
                Skip to content
            </a>
            <Navbar siteName={settings.siteName} identity={settings} links={items.filter(i=>i.menu==="main")} />
            <AdSlot slot="header" />
            <main id="main-content" className="flex-1">
                {children}
            </main>
            <AdSlot slot="footer" />
            <Footer />
            <Link href="/analytics-privacy" className="mx-auto mb-5 text-xs underline">Audience measurement &amp; privacy</Link>
            <TrackingConsent />
        </div></SectionContext>
    )
}
