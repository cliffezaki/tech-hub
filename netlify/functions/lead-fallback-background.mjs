import {
    research as runResearch,
    sourceMatchesRetrieved,
    photoLookup,
} from "../../lib/editorial-research.mjs"
import { headers, valid } from "../../lib/everyday-auth.mjs"

const MAX_ATTEMPTS = 2
const research = (prompt, input) => runResearch(prompt, input, Netlify.env.get("LEAD_FALLBACK_MODEL"))

async function generateVerifiedLead(start) {
    const draftPrompt = [
        "You are the senior technology editor of Your Tech Hub (https://mytechhub.online).",
        "No new Lead Story has been published in 72+ hours. Research ONE timely, significant, verifiable technology story from the past 72 hours using web_search (such as a major AI release, smartphone/hardware launch, cybersecurity advisory, platform shift, or major African/global tech development).",
        "Exclude every topic already covered in existingTitles. Do NOT fabricate quotes, statistics, prices, dates, or events.",
        "Write an original, authoritative 550–850 word Lead Story in Markdown with clear ## subheadings, crisp editorial voice, and grounded analysis explaining why it matters to everyday readers.",
        "Use the supplied recent manual articles as style examples. Match their headline rhythm, deck, openings, paragraph length, British spelling, Markdown hierarchy, practical Kenyan context where relevant and At a Glance format. Never reuse sentences, invent first-hand experience or import facts from the examples.",
        "Use 9 to 12 compact paragraphs. Cover what changed, evidence, limitations and concrete reader impact. Do not include a Sources section or inline citation markers. Exclude the same underlying events even under new headlines.",
        "Consult at least TWO independent, credible primary or major news sources actually retrieved via web_search.",
        "Return ONLY valid JSON with keys: title, slug (lowercase hyphenated), excerpt (1–2 punchy sentences), content (Markdown with ## subheadings, no inline bare URLs), category (e.g. News, AI, Security, Smartphones), section ('news' or 'tech-kenya'), tags (array of 3–5 strings), quickFacts (array of 4–6 concise 'At a Glance' factual bullet strings), seoTitle (<= 65 chars), metaDescription (<= 155 chars), sources (array of {name, title, url}), photoQuery (2–4 descriptive words for Wikimedia Commons), fallbackPhotoQuery (2 broad words).",
    ].join(" ")

    const draft = await research(
        draftPrompt,
        JSON.stringify({
            existingTitles: start.existingTitles,
            examples: start.examples,
            asOf: new Date().toISOString(),
        }),
    )
    const story = draft.value
    if (
        !story ||
        !Array.isArray(story.sources) ||
        story.sources.length < 2 ||
        story.sources.some((s) => !s?.url || !sourceMatchesRetrieved(s.url, draft.retrieved)) ||
        new Set(story.sources.map((s) => new URL(s.url).hostname.replace(/^www\./, ""))).size < 2
    ) {
        throw new Error("Insufficient independently retrieved sources for Lead Story")
    }

    const words = String(story.content || "")
        .trim()
        .split(/\s+/).length
    if (words < 420 || words > 1400) {
        const edit = await research(
            "Return only JSON {content:string} with the revised full 650-word Markdown body. This body is " +
                words +
                " words. Preserve the style, facts and ## headings. Add concrete details about the change, limits and reader impact using only the linked sources. No padding or Sources section.",
            JSON.stringify({ story }),
        )
        story.content = edit.value.content
    }
    if (!/^##\s+.+/m.test(story.content) || !Array.isArray(story.quickFacts))
        throw Error("Missing editorial structure")
    const queries = [story.photoQuery, story.fallbackPhotoQuery, story.category].filter(Boolean)
    let photos = []
    for (const q of queries) {
        photos = await photoLookup(q)
        if (photos.length) break
    }
    if (!photos.length) throw new Error("No licensed Wikimedia Commons photograph found")

    const verifyPrompt = [
        "Independently fact-check this Lead Story draft using web_search. Open each linked source, verify independent publishers, confirm the new event is within 72 hours of asOf and compare the voice and formatting against the examples. Reject duplicated events or filler.",
        "Reject if any material claim, quote, date, or statistic is unsupported, if it duplicates an existing title, or if no supplied photo is relevant.",
        "Return ONLY valid JSON: {approved: boolean, photoIndex: number, alt: string, reason?: string}.",
    ].join(" ")

    const review = await research(
        verifyPrompt,
        JSON.stringify({
            story,
            photos,
            existingTitles: start.existingTitles,
            examples: start.examples,
            asOf: new Date().toISOString(),
        }),
    )
    const selected = photos[review.value.photoIndex]
    if (
        review.value.approved !== true ||
        !selected ||
        !review.value.alt ||
        !story.sources.every((s) => sourceMatchesRetrieved(s.url, review.retrieved))
    ) {
        throw new Error(
            review.value.reason
                ? `Lead verification rejected: ${review.value.reason}`
                : "Lead verification incomplete",
        )
    }

    delete story.photoQuery
    delete story.fallbackPhotoQuery
    return {
        ...story,
        ...selected,
        imageAlt: review.value.alt,
    }
}

async function leadFallbackBackground(request, context) {
    const secret = Netlify.env.get("ADMIN_SESSION_SECRET")
    const raw = await request.text()
    if (!valid(secret, request, raw)) {
        console.error("[lead-fallback-background] Rejected invalid HMAC signature")
        return new Response(null, { status: 403 })
    }
    const siteUrl = context?.site?.url || Netlify.env.get("URL") || "https://mytechhub.online"
    const apiUrl = new URL("/api/lead-fallback", siteUrl)

    async function callApi(action, values = {}) {
        const body = JSON.stringify({ action, ...values })
        const res = await fetch(apiUrl, {
            method: "POST",
            redirect: "error",
            headers: {
                ...headers(secret, body),
                origin: apiUrl.origin,
            },
            body,
        })
        if (!res.ok) {
            const detail = await res.text().catch(() => "")
            throw new Error(`Lead fallback API rejected ${action} (${res.status}): ${detail.slice(0, 180)}`)
        }
        return res.json()
    }

    const start = await callApi("start")
    if (start.skip) {
        console.log("[lead-fallback-background] Skipped:", start.evaluation?.reason || start.reason)
        return
    }

    let lastError = null
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
            console.log(
                `[lead-fallback-background] Attempt ${attempt}/${MAX_ATTEMPTS}: generating verified Lead Story`,
            )
            const draft = start.resume ? undefined : await generateVerifiedLead(start)
            const result = await callApi("finish", { windowKey: start.windowKey, token: start.token, draft })
            if (result.skip) return console.log("[lead-fallback-background] Superseded by a newer lead")
            console.log(
                "[lead-fallback-background] Published automatic Lead Story:",
                result.title || result.slug,
            )
            return
        } catch (err) {
            lastError = err
            console.error(`[lead-fallback-background] Attempt ${attempt} failed:`, err?.message || err)
            if (err.message.includes("API rejected")) break
        }
    }

    const reason = String(lastError?.message || "Lead fallback failed").slice(0, 200)
    await callApi("failed", { windowKey: start.windowKey, token: start.token, reason }).catch((e) =>
        console.error("[lead-fallback-background] Failed to record error", e.message),
    )
    throw lastError || new Error(reason)
}

export default leadFallbackBackground
export const config = { background: true }
