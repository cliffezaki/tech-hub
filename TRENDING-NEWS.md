# Trending Now and AI scheduling

## Reading

The homepage reads the last verified Trending feed once. The read route returns up to five source-checked summaries. Cached browser briefings are used if that request fails. The list never replaces itself on a timer. Native scrolling, the pause control and the briefing dialog share a single viewport. Near the end, the client requests the next eight published links from `/api/discover`. Each page has a publication time and ID cursor. The last response has a null cursor. Append-only rendering preserves the reader’s position.

Sanity supplies a bounded projection with one lookahead row. The Everyday Explained desk contributes publication metadata from its existing edition index, without loading saved revisions. The development file store reads the local JSON files. The client filters duplicate links, IDs and normalised titles. The archive endpoint has a short public cache lifetime and no generation path.

## Operations

Use **Dashboard → Editorial controls**. The only scheduled function is `automation-schedule`, at the start of each UTC hour. It calls the signed automation controller. Settings reads, site visits, application startup and builds do not dispatch jobs.

| Workflow | Default hours | Worker |
| --- | ---: | --- |
| Homepage lead | 72 | lead-fallback-background |
| Trending Now | 24 | trending-refresh-background |
| Everyday Explained | 72 | everyday-background |
| Kenya Tech Pulse | 4 | trending-refresh-background |

The two briefing workflows share code but have separate reservations and source checks. The worker runs only the requested desk. Beyond the Headlines, Also worth reading, article lists and topic collections use existing content. Register future AI workflows in `lib/automation.ts`, route them through `managed` and call `beforeInference` before each paid step. Report actual provider token usage through `recordUsage`.

The server uses the existing private Supabase `cms_records` table. Settings and run state use `automation/<workflow>`. The master switch remains at `editorial-controls/ai-writing`. The original Everyday pause is read until its new control record exists. A claim or version-checked update reserves a job before dispatch. A 16-minute lease and one-time start prevent overlapping workers. An interrupted attempt consumes its scheduling slot. Manual requests are limited to one per 15 minutes per workflow and move the next slot. The lead freshness check and editorial pin rules still protect publication. The Everyday editor’s draft button creates a draft. Generate now in Editorial controls can publish.

Paused jobs keep published content. Workers recheck permission before each provider call. Requests already in flight may incur charges. The panel shows reported tokens when available. Never interpret a missing usage field as zero cost.

The existing Functions-scoped Supabase credentials and session secret, canonical site URL, Sanity credentials and Netlify AI Gateway configuration are required in production. Do not expose private keys to the browser. Do not run a second scheduler for these functions.

## Verification

Run `node scripts/test-publishing.mjs`, `node scripts/test-discovery.mjs`, `node scripts/test-trending.mjs` and `node scripts/test-kenya-depth.mjs`. The publishing test exercises signed callbacks against temporary local storage and simulated providers. Use `npm run typecheck` and `npm run build` before release.
