import { ARTICLE_SECTIONS, SECTION_META } from "@/lib/types"
import { KENYA_TOPICS } from "@/lib/kenya-topics"
import type { MenuItem } from "@/lib/menu-layout"

export type Section = {
    name: string
    subheading: string
    description: string
    nav: string
    visible: boolean
    order: number
}
export type Sections = Record<string, Section>
const defaults: Sections = {}
export const groups: Record<string, string> = {}
function add(group: string, id: string, name: string, description = "", subheading = "") {
    groups[id] = group
    defaults[id] = {
        name,
        description,
        subheading,
        nav: "",
        visible: true,
        order: (Object.keys(defaults).length + 1) * 10,
    }
}
for (const id of ARTICLE_SECTIONS) add("Site sections", id, SECTION_META[id].label)
add("Homepage", "ticker", "The latest")
add("Homepage", "lead", "Lead story")
add("Homepage", "facts", "At a Glance")
add("Homepage", "trending", "Trending Now", "News summaries · Linked to original reporting", "Tech briefing")
add("Homepage", "also", "Also worth reading")
add("Homepage", "beyond", "Beyond the Headlines")
add("Homepage", "featured", "Featured", "Worth your time, from across Tech Hub")
add("Homepage", "more", "More news")
add("Homepage", "directory", "More from Tech Hub", "Browse the rest of the site by section")
add("News", "headlines", "More headlines")
add("News", "desk", "From the news desk")
add("News", "latest", "Latest stories")
add("Reviews", "spotlight", "Review spotlight")
add("Reviews", "recentReviews", "Latest Reviews")
add("Reviews", "moreReviews", "More Reviews")
add(
    "How Stuff Works",
    "everyday",
    "Everyday Explained",
    "A little more understanding of the world around you.",
    "Explainer",
)
add("How Stuff Works", "earlier", "Earlier editions")
add("How Stuff Works", "explainer", "Featured explainer")
add("How Stuff Works", "related", "Related explainers")
add("How Stuff Works", "subjects", "Browse by subject", "", "Topics")
add(
    "How Stuff Works",
    "library",
    "Explainer library",
    "Recent and foundational guides across technology and everyday science",
)
add("How Stuff Works", "collections", "Topic Collections")
add(
    "How Stuff Works",
    "across",
    "Also across Your Tech Hub",
    "Latest reporting and reviews from the newsroom",
)
add("Tech Kenya", "kenyaDesk", "Latest from the desk")
add(
    "Tech Kenya",
    "pulse",
    "Kenya Tech Pulse",
    "Verified developments across Kenya’s mobile, telecom, startup, and digital markets.",
    "Automated briefing",
)
add("Tech Kenya", "landscape", "Inside Kenya’s technology landscape", "", "Explore by topic")
add("Tech Kenya", "kenyaArchive", "All Tech Kenya reporting", "", "Archive")
for (const topic of KENYA_TOPICS)
    add(
        "Kenya topics",
        topic.id,
        topic.label,
        topic.description,
        topic.id === "smartphones" ? "Mobile Market in Kenya" : "",
    )
export const sectionDefaults = defaults
export function validateSection(id: string, value: Section): Section {
    if (
        !Object.hasOwn(defaults, id) ||
        typeof value?.visible !== "boolean" ||
        !Number.isInteger(value.order) ||
        value.order < 0 ||
        value.order > 9999
    )
        throw Error("Invalid section or order")
    const field = (text: string, max: number) => {
        if (typeof text !== "string" || text.length > max) throw Error("Invalid section text")
        return text.trim()
    }
    const name = field(value.name, 80)
    if (!name) throw Error("Enter a display name")
    return {
        name,
        visible: value.visible,
        order: value.order,
        nav: field(value.nav, 40),
        subheading: field(value.subheading, 100),
        description: field(value.description, 300),
    }
}
export function sectionLinks(items: MenuItem[], s: Sections) {
    const sectionId = (item: MenuItem) =>
        ARTICLE_SECTIONS.find((id) => item.href === "/" + id) ||
        Object.keys(sectionPaths).find((id) => sectionPaths[id] === item.href)
    const result = items
        .filter((i) => {
            const id = sectionId(i)
            return !id || s[id].visible
        })
        .map((item) => {
            const id = sectionId(item)
            if (!id) return item
            const section = s[id]
            const label =
                section.nav ||
                (section.name !== defaults[id].name
                    ? section.name
                    : id === "tech-kenya" && item.name === "Tech Kenya"
                      ? "Kenya"
                      : item.name)
            return { ...item, name: label }
        })
    // Keep custom links and saved menu ordering unless the editor explicitly changes rank.
    if (ARTICLE_SECTIONS.some((id) => s[id].order !== defaults[id].order)) {
        for (const menu of new Set(result.map((i) => i.menu))) {
            const indexes = result.flatMap((i, n) => (i.menu === menu && sectionId(i) ? [n] : []))
            const sorted = indexes
                .map((n) => result[n])
                .sort((a, b) => s[sectionId(a)!].order - s[sectionId(b)!].order)
            indexes.forEach((n, i) => (result[n] = sorted[i]))
        }
    }
    return result
}

// Optional subsection links point to permanent anchors. Never derive URLs from a label.
export const sectionPaths: Record<string, string> = {
    ticker: "/#latest-ticker",
    lead: "/#lead-story",
    facts: "/#lead-facts",
    trending: "/#trending-heading",
    also: "/#also",
    beyond: "/#beyond",
    featured: "/#featured",
    more: "/#more-news",
    directory: "/#directory",
    headlines: "/news#headlines",
    desk: "/news#desk",
    latest: "/news#latest",
    spotlight: "/reviews#spotlight",
    recentReviews: "/reviews#recent-reviews",
    moreReviews: "/reviews#more-reviews",
    everyday: "/how-stuff-works/everyday-explained",
    kenyaDesk: "/tech-kenya#kenya-desk",
    pulse: "/tech-kenya#kenya-pulse-heading",
    landscape: "/tech-kenya#landscape",
    kenyaArchive: "/tech-kenya#kenya-archive",
}
for (const key of ["earlier", "explainer", "related", "subjects", "library", "collections", "across"])
    sectionPaths[key] = "/how-stuff-works#" + key
for (const topic of KENYA_TOPICS) sectionPaths[topic.id] = "/tech-kenya#topic-" + topic.id
