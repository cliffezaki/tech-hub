# Trending Now and AI scheduling

## Reading

Trending Now reads only the dedicated `/api/trending` feed, once per mount. It displays up to five verified AI briefings and falls back to previously saved briefings when unavailable. It never fills gaps from other desks. The standalone `/api/discover` archive remains available independently.

The list uses native vertical scrolling with document scroll chaining at both ends. It never wraps. Below 768 px, automatic scrolling runs only while the list is visible, has overflow, and the visitor allows motion. Interaction, momentum and opening a briefing suspend it. Pause and Resume are available on mobile. Wider screens are manual only.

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
