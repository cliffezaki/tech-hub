import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import vm from "node:vm"
import ts from "typescript"
import { classifyKenyaItem, filterAndPrioritizeKenyaItems } from "../lib/kenya-briefings.mjs"

function loadTs(source, imports) {
    const exports = {}
    const code = ts.transpileModule(source, {
        compilerOptions: {
            module: ts.ModuleKind.CommonJS,
            target: ts.ScriptTarget.ES2022,
            esModuleInterop: true,
        },
    }).outputText
    vm.runInNewContext(code, {
        exports,
        Date,
        Math,
        Number,
        String,
        Array,
        Error,
        require(name) {
            if (name === "server-only") return {}
            if (name in imports) return imports[name]
            throw new Error(`Unexpected import: ${name}`)
        },
    })
    return exports
}

const visMod = loadTs(await readFile("lib/article-visibility.ts", "utf8"), {})
const leadMod = loadTs(await readFile("lib/lead-fallback.ts", "utf8"), {
    "@/lib/article-visibility": visMod,
})

const now = Date.parse("2026-12-09T16:00:00Z")
const hoursAgo = (h) => new Date(now - h * 3600000).toISOString()

// 1. Lead fallback skips when manual article published < 72h ago
const recent = leadMod.evaluateLeadFallbackStatus(
    [{ id: "1", title: "Fresh News", status: "published", publishedAt: hoursAgo(24) }],
    null,
    now
)
assert.equal(recent.due, false)
assert.equal(recent.hoursSinceLast, 24)

// 2. Lead fallback activates when >= 72h since last qualifying article (ignoring draft & demo)
const stale = leadMod.evaluateLeadFallbackStatus(
    [
        { id: "1", title: "Old News", status: "published", publishedAt: hoursAgo(80) },
        { id: "2", title: "Draft News", status: "draft", publishedAt: hoursAgo(2) },
        { id: "3", title: "Demo News", status: "published", demo: true, publishedAt: hoursAgo(1) },
    ],
    null,
    now
)
assert.equal(stale.due, true)
assert.equal(stale.hoursSinceLast, 80)

// 3. Lead fallback timer resets after an automatic Lead Story publication
const afterAuto = leadMod.evaluateLeadFallbackStatus(
    [{ id: "1", title: "Old News", status: "published", publishedAt: hoursAgo(90) }],
    { lastAutoPublishedAt: hoursAgo(12), lastAutoTitle: "Auto Lead" },
    now
)
assert.equal(afterAuto.due, false)
assert.equal(afterAuto.hoursSinceLast, 12)

// 4. Draft validation enforces editorial structure & sources
const validBody = Array(90).fill("Verified technology reporting explains real impact.").join(" ")
leadMod.validateLeadDraft({
    title: "Major Mobile Chip Breakthrough Arrives in 2026",
    slug: "major-mobile-chip-breakthrough-2026",
    excerpt: "A verified breakdown of what the new mobile processor architecture changes for battery life and AI.",
    content: "## What changed\n\n" + validBody,
    category: "News",
    section: "news",
    tags: ["chips", "smartphones"],
    quickFacts: ["Fact one", "Fact two", "Fact three"],
    imageUrl: "https://upload.wikimedia.org/example.jpg",
    imageAlt: "Processor wafer",
    imageCredit: "Author · CC BY 4.0",
    sources: [
        { name: "Source A", title: "Report A", url: "https://example.org/a" },
        { name: "Source B", title: "Report B", url: "https://example.com/b" },
    ],
})
assert.throws(() => leadMod.validateLeadDraft({ title: "Too short" }))

console.log("PASS: 72-hour Lead Story fallback timing, draft/demo exclusion, timer reset, and editorial validation.")

// 5. Kenya Tech Pulse smartphone discovery & prioritization
const phoneItem = classifyKenyaItem(
    {
        id: "p1",
        title: "Tecno Camon 40 Series Launches With Upgraded Camera and KSh 28,999 Price Tag",
        text: "Hands-on review of the new Android smartphone and availability in local stores.",
        source: "Techweez",
        publishedAt: hoursAgo(5),
    },
    true
)
assert.equal(phoneItem?.pillar, "smartphones", "Kenyan outlet smartphone launch must be retained and tagged smartphones")

const panAfricanUnrelated = classifyKenyaItem(
    {
        id: "p2",
        title: "Lagos startup raises seed round in Nigeria",
        text: "Nigerian logistics company expands in West Africa.",
        source: "TechCabal",
        publishedAt: hoursAgo(5),
    },
    false
)
assert.equal(panAfricanUnrelated, null, "Pan-African outlet without Kenya relevance must be excluded")

const prioritized = filterAndPrioritizeKenyaItems(
    [
        {
            isKenyanOutlet: true,
            items: [
                { id: "e1", title: "Kenya fintech regulation update", text: "Nairobi startups react", source: "Techweez", publishedAt: hoursAgo(3) },
                { id: "s1", title: "Samsung Galaxy A56 review and specs", text: "Midrange Android smartphone", source: "Techweez", publishedAt: hoursAgo(4) },
                { id: "t1", title: "Safaricom 5G home fibre speeds", text: "Kenya internet bundle changes", source: "Techweez", publishedAt: hoursAgo(2) },
                { id: "c1", title: "TikTok Kenya creator monetization rules", text: "Kenyan creators earn more", source: "Techweez", publishedAt: hoursAgo(1) },
            ],
        },
    ],
    now
)
assert.equal(prioritized[0].id, "s1", "Smartphone item should be prioritized upfront in the evidence pool")
assert.equal(prioritized.length, 4)

console.log("PASS: Kenya Tech Pulse smartphone classification, Kenyan relevance filtering, and pillar prioritization.")
