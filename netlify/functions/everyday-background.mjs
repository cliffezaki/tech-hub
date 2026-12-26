import { managed } from "../../lib/worker-control.mjs"
import { sendDesk, gather, writeJSON, attachSources, reviewStory } from "../../lib/editorial-research.mjs"
import { headers, valid } from "../../lib/everyday-auth.mjs"

const TOPIC_PILLARS = [
    "everyday electronics and consumer hardware (sensors, batteries, screens, wireless charging, speakers, microphones)",
    "internet, networking, and digital infrastructure (routing, encryption, GPS, fibre optics, cellular handoffs, QR codes)",
    "acoustics, optics, and light (lenses, polarised sunglasses, noise cancellation, e-ink, LEDs, cameras)",
    "transport, energy, and urban engineering (traffic lights, regenerative braking, induction cookers, elevators, grid frequency)",
    "materials, thermal physics, and kitchen science (refrigerators, microwaves, non-stick coatings, tempered glass, thermoses)",
    "measurement, timekeeping, and everyday precision (quartz watches, atomic clocks, barometers, barcode scanners, RFID)",
]

const MAX_ATTEMPTS = 2

function countWords(paragraphs) {
    return paragraphs.join(" ").trim().split(/\s+/).filter(Boolean).length
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

async function generateAndVerify(start, attempt) {
    const pillarIndex = (start.titles.length + attempt - 1) % TOPIC_PILLARS.length
    const pillar = TOPIC_PILLARS[pillarIndex]

    const draftInstructions = [
        "You are an editor for Your Tech Hub writing the daily 'Everyday Explained' column.",
        `Write about the exact mechanism in the supplied reporting notebook. Domain: ${pillar}.`,
        "Exclude every topic already in the supplied previous titles list, as well as product launches, company earnings, medical advice, and dangerous instructions.",
        "Write 520–680 words of clear, vivid, concrete explanatory prose in 8 or 9 natural paragraphs of around 70 words each for curious ordinary readers.",
        "Editorial voice: crisp, grounded, intelligent, human. Open with a relatable everyday scene, explain the underlying mechanism step by step, and avoid clichés ('in today's world', 'have you ever wondered', 'in conclusion', 'delve', 'tapestry').",
        "No bullet points, no subheadings, no recap paragraph, and no inline URLs or citation brackets inside paragraphs.",
        "Do not use em dashes or en dashes anywhere in the editorial copy. Use full stops, commas, or wording such as from 10 to 15.",
        "Ground every factual claim in the notebook. Select only sources supporting the claims, with at least two independent authoritative publishers.",
        "Return ONLY valid JSON with keys: slug (lowercase hyphenated), title (sharp editorial question or statement), description (1-2 sentence deck), paragraphs (array of strings), steps (array of 3 to 5 sequential objects {label: short 2-5 word step title, detail: 1-2 sentence plain-English explanation of that step grounded in the article}), sourceIds (array of the numeric ids of supporting sources from evidence.sources), photoQuery (2-4 concrete descriptive words for Wikimedia Commons search), fallbackPhotoQuery (broader 2-word Wikimedia Commons query).",
    ].join(" ")

    console.log(
        `[everyday-background] Attempt ${attempt}/${MAX_ATTEMPTS}: drafting explainer (pillar ${pillarIndex + 1})`,
    )
    const previousTitles = start.titles
    const evidence = await gather({ domain: pillar, previousTitles, date: start.date })
    const story = await writeJSON(false, draftInstructions, { evidence, previousTitles })
    attachSources(story, evidence)
    if (
        !Array.isArray(story.paragraphs) ||
        story.paragraphs.length < 3 ||
        !Array.isArray(story.steps) ||
        story.steps.length < 3 ||
        story.steps.length > 5 ||
        story.steps.some((s) => !s.label?.trim() || !s.detail?.trim())
    )
        throw Error("Missing article paragraphs or steps")
    let words = countWords(story.paragraphs)
    if (words < 450) {
        console.log("[everyday-background] Extending", words, "word draft")
        const extra = await writeJSON(
            false,
            "Edit this same explainer. Write ONLY additional paragraphs to insert before the final paragraph. Supply at least " +
                (560 - words) +
                " words in natural paragraphs of 70 words each. Develop a concrete example or misconception supported by the cited notes. Do not repeat the draft, pad, recap or use headings. JSON {additions:string[]}.",
            { story, evidence },
        )
        if (!Array.isArray(extra.additions)) throw Error("Missing additional detail")
        story.paragraphs.splice(-1, 0, ...extra.additions)
        words = countWords(story.paragraphs)
    }
    if (words < 450 || words > 800) throw Error("Revised explainer out of range: " + words)
    return reviewStory(false, story, evidence, { previousTitles })
}

async function everydayBackground(request, context) {
    const secret = Netlify.env.get("ADMIN_SESSION_SECRET")
    const raw = await request.text()
    if (!valid(secret, request, raw)) {
        console.error("[everyday-background] Rejected invalid HMAC signature")
        return new Response(null, { status: 403 })
    }
    const { mode, job } = JSON.parse(raw)
    const siteUrl = context?.site?.url || Netlify.env.get("URL") || "https://mytechhub.online"
    const deskUrl = new URL("/api/everyday-explained", siteUrl)

    async function desk(action, values = {}) {
        const body = JSON.stringify({ action, mode, job, ...values })
        const r = await sendDesk(deskUrl, {
            method: "POST",
            redirect: "error",
            headers: {
                ...headers(secret, body),
                origin: deskUrl.origin,
            },
            body,
        })
        if (!r.ok) {
            const detail = await r.text().catch(() => "")
            console.error(
                `[everyday-background] Editorial desk rejected ${action}: HTTP ${r.status} ${detail.slice(0, 240)}`,
            )
            throw new Error(`Editorial desk rejected ${action} (${r.status})`)
        }
        return r.json()
    }

    const start = await desk("start")
    if (start.skip) {
        console.log(
            "[everyday-background] Skipped daily job (already published, paused, pinned, or in progress)",
        )
        return { message: start.evaluation?.reason || start.reason || "Skipped by editorial rules" }
    }

    let lastError = null
    const deadline = Date.now() + 9 * 60000
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
            const verifiedStory = await generateAndVerify(start, attempt)
            const result = await desk("finish", {
                token: start.token,
                version: start.version,
                date: start.date,
                story: verifiedStory,
            })
            if (result.skip) return {message:"Edition superseded"}
            console.log(`[everyday-background] Successfully completed ${mode} job: "${verifiedStory.title}"`)
            return {success:true,message:mode==="daily"?"Edition published":"Draft ready"}
        } catch (error) {
            lastError = error
            console.error(
                `[everyday-background] Attempt ${attempt}/${MAX_ATTEMPTS} failed:`,
                error?.message || error,
            )
            if (error.status || error.message==="Automation stopped" || Date.now() > deadline || error.message.includes("Editorial desk rejected")) break
            if (attempt < MAX_ATTEMPTS) {
                await sleep(attempt * 3000)
            }
        }
    }

    const reason = String(lastError?.message || "Generation failed").slice(0, 160)
    await desk("failed", { reason, token: start.token }).catch((err) => {
        console.error("[everyday-background] Could not report failure to desk:", err?.message || err)
    })
    throw lastError || new Error(reason)
}

export default managed(["everyday"], everydayBackground)
