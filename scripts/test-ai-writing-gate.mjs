import assert from "node:assert/strict"
import test from "node:test"
import { mayRefreshBriefings } from "../lib/ai-briefing-gate.mjs"
import { headers, valid } from "../lib/everyday-auth.mjs"

test("briefing runs only when an authenticated check explicitly returns running", async () => {
    const options = { siteUrl: "https://example.com", secret: "test-secret", sign: headers }
    for (const [status, payload, expected] of [
        [200, { paused: false }, true],
        [200, { paused: true }, false],
        [200, {}, false],
        [403, { paused: false }, false],
        [503, { paused: false }, false],
    ]) {
        const fetcher = async (url, init) => {
            assert.equal(url.href, "https://example.com/api/ai-writing")
            assert.equal(init.method, "POST")
            assert.equal(init.redirect, "error")
            assert.ok(valid(options.secret, new Request(url, init), init.body))
            return Response.json(payload, { status })
        }
        assert.equal(await mayRefreshBriefings({ ...options, fetcher }), expected)
    }
    assert.equal(await mayRefreshBriefings({ ...options, fetcher: async () => { throw Error("offline") } }), false)
    assert.equal(await mayRefreshBriefings({ ...options, siteUrl: "http://example.com" }), false)
})
