import assert from "node:assert/strict";
import { chapter, series, seriesDetail, spreadSVG, syntheticUI } from "./helpers/synthetic-ui.mjs";
import { checkSplitCenter } from "./helpers/split-center.mjs";

const portrait = { width: 390, height: 844 };
const work = { ...chapter("Mobile", 1), readable_page_count: 2 };
const id = work.candidate_id;
const identity = { candidate_id: id, work_identity_id: work.work_identity_id,
  page_manifest_id: `${id}-manifest`, manifest_hash: `${id}-hash`, count: 2 };

async function exercise(engine) {
  let missing = true, offline = false, remote = null;
  const writes = [];
  const ui = await syntheticUI({ engine, mobile: true, production: true, viewport: portrait,
    routeAPI: async ({ route, request, url, json }) => {
      switch (url.pathname) {
        case "/api/shelf": case "/api/works": case "/api/series":
          return json({ total: 2, items: [work, series("Demo", 3)] });
        case "/api/work": return json({ work, related: {}, series: [], mark: null });
        case "/api/metadata-overrides": return json({ overrides: {}, provenance: {}, target_type: "work", target_id: id });
        case "/api/series-detail": return json(seriesDetail("Demo", 3));
        case "/api/series-progress": return json({ group_id: "Demo", progress: null });
        case "/api/pages": return json({ ...identity, readable: true, pages: [0, 1].map(index => ({ index, extension: ".svg" })) });
        case "/page": return missing ? json({ error: "Unavailable" }, 503)
          : route.fulfill({ contentType: "image/svg+xml", body: spreadSVG });
        case "/api/progress": {
          if (request.method() === "GET") return json({ ...identity, progress: remote });
          if (offline) return route.abort("internetdisconnected");
          const payload = request.postDataJSON();
          writes.push(payload);
          return json({ ok: true, stored: true, progress: { ...payload, progress_status: "normal" } });
        }
        default: return false;
      }
    },
  });
  const { page } = ui;
  const button = name => page.getByRole("button", { name });
  const synced = () => page.locator('.reader-sync-state[data-state="synced"]').waitFor({ state: "attached" });
  try {
    await page.goto(ui.base + "/v2/?view=library");
    await page.locator(".book-card").filter({ hasText: work.title }).first().tap();
    await page.locator(".detail-actions .primary").tap();
    await page.locator(".reader-error-layer").waitFor();
    assert.equal(writes.length, 0, "unavailable pages must not move progress");
    missing = false;
    await button("Retry this page").tap();
    await page.locator(".reader-image").waitFor();
    await page.locator(".reader-tools-toggle").tap();
    await button("Split wide pages").tap();
    await checkSplitCenter(page, 0);
    await synced();
    offline = true;
    const interrupted = page.waitForEvent("requestfailed", request => request.url().includes("/api/progress")
      && request.method() === "POST" && request.postDataJSON().reader_split_panel === 1);
    await button(/Left half/).tap();
    await checkSplitCenter(page, 1);
    await interrupted;
    await page.locator('.reader-sync-state[data-state="pending"]').waitFor({ state: "attached" });
    await page.setViewportSize({ width: 844, height: 390 });
    await checkSplitCenter(page, 1);
    await page.setViewportSize(portrait);
    await checkSplitCenter(page, 1);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    const saved = page.waitForResponse(r => r.url().includes("/api/progress") && r.request().method() === "POST"
      && r.ok() && r.request().postDataJSON().reader_split_panel === 1);
    const refreshed = page.waitForResponse(r => r.url().includes("/api/progress") && r.request().method() === "GET" && r.ok());
    offline = false;
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await saved;
    await refreshed;
    await synced();
    remote = { ...identity, index: 1, updated_at: new Date(Date.now() + 5000).toISOString(), progress_status: "normal", reader_fit_mode: "fit-page" };
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.locator(".reader-resume").waitFor();
    await checkSplitCenter(page, 1);
    assert(writes.every(item => item.index === 0), "foreground refresh silently advanced the reader");
    await button("Resume here").tap();
    await page.waitForFunction(() => document.querySelector(".reader-page-count")?.textContent === "02 / 02"
      && document.querySelector(".reader-image")?.complete && !document.querySelector(".reader-stage.is-loading"));
    ui.assertClean();

    // A suspended tab asks for the old hash after an upgrade. Restore the asset on reload.
    await page.goto(ui.base + "/v2/?view=library");
    const directory = page.locator(".book-card[data-kind=series]").first();
    await page.route(/\/v2\/assets\/SeriesDirectory-[\w-]+\.js$/, route => route.fulfill({ status: 404, body: "removed" }), { times: 1 });
    await directory.tap();
    const fallback = page.locator(".detail-panel .async-region-error");
    await fallback.waitFor();
    assert(await directory.isVisible());
    await Promise.all([page.waitForEvent("load"), fallback.getByRole("button", { name: "Reload page" }).tap()]);
    await directory.waitFor();
    if (!await page.locator(".detail-panel").count()) await directory.tap();
    await page.locator(".series-directory").waitFor();
    await button("Close details").first().tap();
    await page.locator(".detail-panel").waitFor({ state: "detached" });
    assert(await directory.isEnabled());
    ui.assertClean();
    console.log(`${engine}: page retry, rotated split, offline save, foreground resume and chunk recovery passed`);
  } finally { await ui.close(); }
}

for (const engine of ["chromium", "webkit"]) await exercise(engine);
