import Link from "next/link"
import { EverydayFeature } from "@/components/everyday-feature"

export async function HomepageExplainers() {
    return (
        <section
            aria-label="Everyday Explained"
            className="border-t bg-background"
        >
            <div className="site-container py-12 md:py-16">
                <EverydayFeature variant="homepage" />
                <div className="mt-5 flex justify-end">
                    <Link
                        href="/how-stuff-works"
                        className="inline-flex items-center gap-1 text-sm font-semibold text-brand-red hover:underline"
                    >
                        Explore How Stuff Works <span aria-hidden="true">↗</span>
                    </Link>
                </div>
            </div>
        </section>
    )
}
