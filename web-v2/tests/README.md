# Synthetic browser regression tests

These tests launch their own loopback Vite child and headless browsers.
Every API, cover and page request is mocked. Unexpected API requests and external
origins fail closed. Fixtures are generated titles, identities and geometric SVGs;
no library, account, source service or private deployment is required or contacted.

Use Node 24.19.0, install the existing `web-v2` lockfile with `npm ci`, and keep
browser tooling separate from application dependencies:

```sh
npm install --prefix /tmp/bmanga-ui-tools --ignore-scripts --no-audit --no-fund --package-lock=false playwright-core@1.59.1
node /tmp/bmanga-ui-tools/node_modules/playwright-core/cli.js install --with-deps chromium webkit
export BMANGA_UI_SMOKE_TOOL_ROOT=/tmp/bmanga-ui-tools
cd web-v2
node tests/detail-opening-ui-smoke.mjs
node tests/webtoon-ui-smoke.mjs
node tests/reading-room-ui-smoke.mjs
node ../tools/build-web-assets.mjs
node tests/mobile-recovery-ui-smoke.mjs
```

On Windows set `BMANGA_UI_SMOKE_TOOL_ROOT` to the separate tooling directory.
The harness prefers `BMANGA_UI_SMOKE_BROWSER`, then Playwright's installed
Chromium matching the test-tool version (also used in Linux CI), and only then
system Chrome/Edge. Set `PLAYWRIGHT_BROWSERS_PATH` when using a separate browser
cache. Prefer the matching Chromium for final regression checks so that an older
system browser cannot mask a browser-specific race. No package/lockfile edits
or runtime browser dependency are needed.

Mobile recovery runs against the production build with touch input in Chromium
and WebKit. It tests page retry, a failed progress write followed by reconnect,
rotation while reading half a spread, foreground resume and a missing hashed
module after an upgrade. Device profiles and synthetic lifecycle events cannot
reproduce iOS memory pressure. On a physical phone, leave the reader in the
background, rotate, reconnect and return after an update. Check that the same
half stays centered or a working recovery action appears, and that a newer
position from another device is offered rather than applied silently.

The reading-room scenario covers appearance preferences, centering both halves
of a spread, mobile controls, opt-in resume, chapter and creator navigation,
failed pages, a missing directory module and top-level recovery. The mobile
strip scenario also checks page hide during a pending scroll save.

Coverage includes directory-first loading behind a deliberately held progress
response, failed-progress retry without an unread claim, stale response/session
fencing, genuine queued-progress ACKs, personal-mark responses, deliberate
directory collapse, preserved unsaved notes/focus/scroll across visibility and
resize, and 320px detail layout. The reader test uses three 1200×9600 synthetic
strips, checks page order and decoded one-pixel contrast, longest-edge to
width-quality refetch (including a deliberately delayed replacement), explicit
fit changes, settled width/height resize anchors, and
absence of premature completion, and a positive completion acknowledgement after
explicitly finishing the last strip. Settlement does not depend on the expected
scroll position; a fully decoded but incorrectly reset image still fails.

This validates Chromium rendering and request contracts with synthetic responses.
It does not claim real Safari/iOS, arbitrary comic files, source-site availability,
server thumbnail generation, or production network performance have been tested.
