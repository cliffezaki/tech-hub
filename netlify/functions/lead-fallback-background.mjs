import OpenAI from "openai"
import { headers, valid } from "../../lib/everyday-auth.mjs"

const MAX_ATTEMPTS = 2

function normalizeUrl(raw) {
    try {
        const u = new URL(raw)
        u.hash = ""
        const host = u.hostname.toLowerCase().replace(/^www\./, "")
        const pathname = u.pathname.replace(/\/+$/, "") || "/"
        return `${u.protocol}//${host}${pathname}${u.search}`
    } catch {
        return String(raw || "").trim()
    }
}

function sourceMatchesRetrieved(url, retrievedSet) {
    if (retrievedSet.has(url)) return true
    const target = normalizeUrl(url)
    for (const candidate of retrievedSet) {
        if (normalizeUrl(candidate) === target) return true
    }
    return false
}

async function research(instructions, input) {
    const apiKey = process.env.OPENAI_API_KEY || Netlify.env.get("OPENAI_API_KEY")
    const baseURL = process.env.OPENAI_BASE_URL || Netlify.env.get("OPENAI_BASE_URL")
    if (!apiKey) throw new Error("AI Gateway / OPENAI_API_KEY is not available")
    const client = new OpenAI({ apiKey, ...(baseURL ? { baseURL } : {}) })
    const data = await client.responses.create({
        model: Netlify.env.get("LEAD_FALLBACK_MODEL") || Netlify.env.get("EVERYDAY_MODEL") || "gpt-4.1",
        tools: [{ type: "web_search" }],
        tool_choice: "required",
        include: ["web_search_call.action.sources"],
        instructions,
        input,
    })
    if (data.status !== "completed") throw new Error("Incomplete research response")
    const retrieved = new Set(
        (data.output || [])
            .flatMap((i) => i.action?.sources || [])
            .map((s) => s.url)
            .filter(Boolean)
    )
    const result = (data.output || [])
        .flatMap((i) => i.content || [])
        .filter((c) => c.type === "output_text")
    for (const c of result) {
        for (const a of c.annotations || []) {
            if (a.type === "url_citation" && a.url) retrieved.add(a.url)
        }
    }
    const text = result
        .map((c) => c.text)
        .join("")
        .replace(/^\s*```(?:json)?|```\s*$/g, "")
        .trim()
    return { value: JSON.parse(text), retrieved }
}

async function photoLookup(query) {
    const cleanQuery = String(query || "").trim()
    if (!cleanQuery) return []
    const params = new URLSearchParams({
        action: "query",
        format: "json",
        generator: "search",
        gsrnamespace: "6",
        gsrsearch: cleanQuery + " filetype:bitmap",
        gsrlimit: "10",
        prop: "imageinfo",
        iiprop: "url|mime|extmetadata|size",
        iiurlwidth: "1400",
    })
    const r = await fetch("https://commons.wikimedia.org/w/api.php?" + params, {
        headers: { "User-Agent": "MyTechHubEditorial/1.0 (https://mytechhub.online/contact)" },
    })
    if (!r.ok) return []
    const payload = await r.json()
    return Object.values(payload.query?.pages || {}).flatMap((p) => {
        const i = p.imageinfo?.[0]
        const m = i?.extmetadata
        const license = m?.LicenseShortName?.value
        if (
            !i ||
            i.mime !== "image/jpeg" ||
            i.width < 1000 ||
            !["CC0", "Public domain", "CC BY 4.0", "CC BY 3.0", "CC BY 2.0", "CC BY-SA 4.0", "CC BY-SA 3.0"].includes(license) ||
            m?.Restrictions?.value
        ) {
            return []
        }
        const author = (m.Artist?.value || "").replace(/<[^>]*>/g, "").trim()
        if (!author) return []
        return [
            {
                imageUrl: i.thumburl || i.url,
                imageAlt: p.title.replace(/^File:/, "").replace(/\.jpe?g$/i, ""),
                imageCredit: author + " · " + license + " · " + (m.LicenseUrl?.value || i.descriptionurl),
                imageSource: i.descriptionurl,
            },
        ]
    })
}

async function generateVerifiedLead(start) {
    const draftPrompt = [
        "You are the senior technology editor of Your Tech Hub (https://mytechhub.online).",
        "No new Lead Story has been published in 72+ hours. Research ONE timely, significant, verifiable technology story from the past 72 hours using web_search (such as a major AI release, smartphone/hardware launch, cybersecurity advisory, platform shift, or major African/global tech development).",
        "Exclude every topic already covered in existingTitles. Do NOT fabricate quotes, statistics, prices, dates, or events.",
        "Write an original, authoritative 550–850 word Lead Story in Markdown with clear ## subheadings, crisp editorial voice, and grounded analysis explaining why it matters to everyday readers.",
        "Consult at least TWO independent, credible primary or major news sources actually retrieved via web_search.",
        "Return ONLY valid JSON with keys: title, slug (lowercase hyphenated), excerpt (1–2 punchy sentences), content (Markdown with ## subheadings, no inline bare URLs), category (e.g. News, AI, Security, Smartphones), section ('news' or 'tech-kenya'), tags (array of 3–5 strings), quickFacts (array of 4–6 concise 'At a Glance' factual bullet strings), seoTitle (<= 65 chars), metaDescription (<= 155 chars), sources (array of {name, title, url}), photoQuery (2–4 descriptive words for Wikimedia Commons), fallbackPhotoQuery (2 broad words).",
    ].join(" ")

    const draft = await research(
        draftPrompt,
        JSON.stringify({ existingTitles: start.existingTitles, date: new Date().toISOString().slice(0, 10) })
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

    const queries = [story.photoQuery, story.fallbackPhotoQuery, story.category].filter(Boolean)
    let photos = []
    for (const q of queries) {
        photos = await photoLookup(q)
        if (photos.length) break
    }
    if (!photos.length) throw new Error("No licensed Wikimedia Commons photograph found")

    const verifyPrompt = [
        "Independently fact-check this Lead Story draft against its linked sources using web_search.",
        "Reject if any material claim, quote, date, or statistic is unsupported, if it duplicates an existing title, or if no supplied photo is relevant.",
        "Return ONLY valid JSON: {approved: boolean, photoIndex: number, alt: string, reason?: string}.",
    ].join(" ")

    const review = await research(
        verifyPrompt,
        JSON.stringify({ story, photos, existingTitles: start.existingTitles })
    )
    const selected = photos[review.value.photoIndex]
    if (
        review.value.approved !== true ||
        !selected ||
        !review.value.alt ||
        !story.sources.every((s) => sourceMatchesRetrieved(s.url, review.retrieved))
    ) {
        throw new Error(review.value.reason ? `Lead verification rejected: ${review.value.reason}` : "Lead verification incomplete")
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
            console.log(`[lead-fallback-background] Attempt ${attempt}/${MAX_ATTEMPTS}: generating verified Lead Story`)
            const draft = await generateVerifiedLead(start)
            const result = await callApi("finish", { windowKey: start.windowKey, draft })
            console.log("[lead-fallback-background] Published automatic Lead Story:", result.title || result.slug)
            return
        } catch (err) {
            lastError = err
            console.error(`[lead-fallback-background] Attempt ${attempt} failed:`, err?.message || err)
        }
    }

    const reason = String(lastError?.message || "Lead fallback failed").slice(0, 200)
    await callApi("failed", { windowKey: start.windowKey, reason }).catch(() => {})
    throw lastError || new Error(reason)
}

export default leadFallbackBackground
export const config = { background: true }
