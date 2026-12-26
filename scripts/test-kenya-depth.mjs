import assert from "node:assert/strict"
import { refreshKenya, substantialBrief } from "../lib/kenya-briefings.mjs"

// Fictional fixtures. No database, feeds or paid model calls.
const draft = {
    headline: "Nairobi's example network changes how passengers buy day passes",
    summary:
        "Passengers on the test route can now use a mobile wallet for a day pass. The pilot covers a single corridor, with paper tickets still available from the ticket desk.",
    paragraphs: [
        "Nairobi passengers can pay for a day of travel on the trial route by phone. The operator has started accepting a mobile wallet at its terminals and will keep the existing paper tickets on sale at the same counters.",
        "Until the trial began, a passenger changing buses had to show a stamped slip to the conductor on each leg. A receipt saved on the handset now serves the same purpose, including on the return journey home from the city.",
        "To use the digital option, riders choose the destination at a kiosk, confirm the fare on their own screen and wait for a confirmation code before boarding. A member of staff checks that reference against the roster of valid tickets.",
        "The pass runs out when services finish for the evening. A buyer who pays late in the afternoon therefore gets fewer hours to use it than someone who travels early. Routes outside the pilot corridor still require a separate fare. Riders can check which stops qualify on the map displayed beside each ticket machine.",
    ],
}
const now = Date.now()
const evidence = [{ title: "Nairobi operator tests digital ticketing", text: "A new local trial." }]
assert.ok(substantialBrief(draft, evidence))
for (const bad of [
    { paragraphs: draft.paragraphs.map((p) => p.slice(0, 70)) },
    { paragraphs: [...draft.paragraphs.slice(0, 3), draft.paragraphs[0]] },
    { summary: draft.summary + " A ticket costs KSh 750." },
    { summary: draft.summary + " https://example.com/" },
])
    assert.equal(substantialBrief({ ...draft, ...bad }, evidence), false)
assert.equal(substantialBrief(draft, [{ title: "Unrelated", text: "Global announcement." }]), false)
const env = { OPENAI_API_KEY: "test", SUPABASE_URL: "https://test.supabase.co", SUPABASE_SECRET_KEY: "test" }
const records = new Map()
let approved = true,
    calls = 0,
    sources = 2
async function mock(input, init = {}) {
    const url = new URL(input)
    if (url.hostname === "test.supabase.co") {
        const id = url.searchParams.get("id")?.slice(3)
        if (!init.method) return Response.json(records.has(id) ? [{ payload: records.get(id) }] : [])
        const body = JSON.parse(init.body)
        if (init.method === "POST") {
            if (body.id !== "lock" || !records.has(body.id)) records.set(body.id, body.payload)
        } else records.set(id, body.payload)
        return Response.json([{ id }])
    }
    if (url.hostname === "api.openai.com") {
        calls++
        const data = JSON.parse(JSON.parse(init.body).messages[1].content)
        if (data.items) assert.ok(data.items.every((i) => i.text.length <= 800))
        else assert.ok(data.evidence.every((i) => i.text.length > 1800))
        const output = data.items
            ? { stories: [{ sourceIds: data.items.slice(0, sources).map((i) => i.id) }] }
            : data.draft
              ? { approved }
              : draft
        return Response.json({
            choices: [{ finish_reason: "stop", message: { content: JSON.stringify(output) } }],
        })
    }
    if (!["techweez.com", "tech-ish.com"].includes(url.hostname)) return new Response("", { status: 503 })
    return new Response(
        "<rss><channel><item><title>Nairobi transport technology</title><link>" +
            url.origin +
            "/pilot</link><pubDate>" +
            new Date(now - 5000).toUTCString() +
            "</pubDate><description>" +
            ("Test report from " + url.hostname + " about the local network. ").repeat(50) +
            "</description></item></channel></rss>",
    )
}
assert.equal((await refreshKenya(env, mock, now)).verified, 1)
assert.equal(calls, 3)
const saved = records.get("feed")
assert.equal(saved.stories[0].sources.length, 2)
assert.deepEqual(saved.stories[0].paragraphs, draft.paragraphs)
assert.equal(await refreshKenya(env, mock, now + 1000), "unchanged")
assert.equal(calls, 3)
assert.equal(await refreshKenya({...env,force:true},mock,now+1500),"unchanged")
assert.equal(calls,3,"A manual refresh must reuse unchanged evidence")
records.delete("processed")
approved = false
assert.equal((await refreshKenya({ ...env, force: true }, mock, now + 2000)).verified, 0)
assert.equal(records.get("feed"), saved)
records.delete("processed")
sources = 1
assert.equal((await refreshKenya({ ...env, force: true }, mock, now + 3000)).verified, 0)
assert.equal(calls, 7)
assert.equal(records.get("feed"), saved)
assert.equal(records.get("lock").until, 0)
console.log(
    "PASS: bounded selection, long evidence, verification, stored sources, rejection and last good feed",
)
