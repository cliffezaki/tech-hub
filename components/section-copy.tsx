import type { Section } from "@/lib/section-catalog"
export function SectionCopy({ item }: { item: Section }) {
    return (
        <>
            {item.subheading && <p className="mt-2 text-sm font-semibold">{item.subheading}</p>}
            {item.description && (
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
            )}
        </>
    )
}
