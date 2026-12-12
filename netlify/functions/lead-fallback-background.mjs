import { newsTopics, verifyNews } from "../../lib/lead-evidence.mjs"
import { sendDesk, writeJSON, attachSources, reviewStory } from "../../lib/editorial-research.mjs"
import { headers, valid } from "../../lib/everyday-auth.mjs"

const MAX_ATTEMPTS = 2
async function generateVerifiedLead(start, evidence) {
    const draftPrompt = [
        "You are the senior technology editor of Your Tech Hub (https://mytechhub.online).",
        "No new Lead Story has been published in 72+ hours. Report the one significant, verified event from the supplied notebook within the last 72 hours (such as a major AI release, smartphone/hardware launch, cybersecurity advisory, platform shift, or major African/global tech development).",
        "Exclude every topic already covered in existingTitles. Do NOT fabricate quotes, statistics, prices, dates, or events.",
        "Write an original, authoritative 550–850 word Lead Story in Markdown with clear ## subheadings, crisp editorial voice, and grounded analysis explaining why it matters to everyday readers.",
        "Use the supplied recent manual articles as style examples. Match their headline rhythm, deck, openings, paragraph length, British spelling, Markdown hierarchy, practical Kenyan context where relevant and At a Glance format. Never reuse sentences, invent first-hand experience or import facts from the examples.",
        "Use 9 to 12 compact paragraphs. Cover what changed, evidence, limitations and concrete reader impact. Do not include a Sources section or inline citation markers. Exclude the same underlying events even under new headlines.",
        "Report only the event covered by these publisher excerpts. Use at least TWO independent publisher groups, citing only relevant reports with evidence in their text field. Use measured analysis and plain language. No speculative claims, rumours, additional statistics, invented dates, or unrelated publishers. Every number must appear exactly as printed in a cited excerpt. Keep the title concise. If there is insufficient evidence, return an empty JSON object.",
        "Return ONLY valid JSON with keys: title, slug (lowercase hyphenated), excerpt (1–2 punchy sentences), content (Markdown with ## subheadings, no inline bare URLs), category (e.g. News, AI, Security, Smartphones), section ('news' or 'tech-kenya'), tags (array of 3–5 strings), quickFacts (array of 4–6 concise 'At a Glance' factual bullet strings), seoTitle (<= 65 chars), metaDescription (<= 155 chars), sourceIds (array of numeric ids of cited sources in evidence.sources), photoQuery (2–4 descriptive words for Wikimedia Commons), fallbackPhotoQuery (2 broad words).",
    ].join(" ")

    const asOf = new Date().toISOString()
    const previousTitles = start.existingTitles

    const context = { asOf, existingTitles: previousTitles, examples: start.examples }
    const story = await writeJSON(true, draftPrompt, { evidence, ...context })
    attachSources(story, evidence)
    if (story.content?.trim().split(/\s+/).length < 420) {
        const extra = await writeJSON(
            true,
            "Write only one additional 200 to 250 word Markdown section beginning with a ## heading. Use concrete sourced reader impact and limitations from the notebook that the draft does not already cover. No filler or repetition. Return JSON {section:string}.",
            { story, evidence },
        )
        if (!extra.section?.trim()) throw Error("Missing article detail")
        story.content += "\n\n" + extra.section
    }
    if (!/^##\s+.+/m.test(story.content) || !Array.isArray(story.quickFacts))
        throw Error("Missing editorial structure")
    verifyNews(story, evidence)
    return reviewStory(
        true,
        story,
        { ...evidence, sources: evidence.sources.filter((s) => story.sources.some((r) => r.url === s.url)) },
        context,
    )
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
        const res = await sendDesk(apiUrl, {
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

    let topics
    let lastError = null
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
            console.log(
                `[lead-fallback-background] Attempt ${attempt}/${MAX_ATTEMPTS}: generating verified Lead Story`,
            )
            if (!start.resume) {
                topics ??= await newsTopics(start.existingTitles)
                if (!topics.length) throw Error("No sufficiently corroborated current news")
            }
            const draft = start.resume
                ? undefined
                : await generateVerifiedLead(start, topics[(attempt - 1) % topics.length])
            if (start.verifyOnly) {
                console.log(
                    "[lead] Dry run passed after correction:",
                    draft.title,
                    draft.sources.map((s) => s.name),
                )
                return
            }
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
    if (start.verifyOnly) throw lastError
    await callApi("failed", { windowKey: start.windowKey, token: start.token, reason }).catch((e) =>
        console.error("[lead-fallback-background] Failed to record error", e.message),
    )
    throw lastError || new Error(reason)
}

export default leadFallbackBackground
export const config = { background: true }
