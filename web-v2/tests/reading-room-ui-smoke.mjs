import assert from "node:assert/strict";
import { chapter, spreadSVG, series, seriesDetail, syntheticUI } from "./helpers/synthetic-ui.mjs";

const work = { ...chapter("Color", 1), title: "Ink", display_title: "Ink", readable_page_count: 2 };
const second = { ...chapter("Color", 2), title: "Paper", display_title: "Paper" };
let remote, failPage = false;
const saves = [], assets = [];
const ui = await syntheticUI({ viewport: { width: 1440, height: 820 }, deviceScaleFactor: 1,
  routeAPI: async ({ route, request, url, json }) => {
    const id = url.searchParams.get("id");
    const identity = { candidate_id: id, work_identity_id: id + "-identity", count: 2,
      page_manifest_id: id + "-manifest", manifest_hash: id + "-hash" };
    if (["/api/works", "/api/series", "/api/shelf"].includes(url.pathname)) {
      return json({ total: 2, items: [work, series("Lines", 3)] });
    }
    if (url.pathname === "/api/runtime-diagnostics") return json({
      ok: true, version: "synthetic", uptime_seconds: 60, database: { status: "healthy" },
      cache: { file_count: 0, bytes: 0, complete: true, scan_errors: 0 },
    });
    if (url.pathname === "/api/work") return json({ work: id === work.candidate_id ? work : second,
      mark: null, related: { creators: [second, work, second] }, series: [] });
    if (url.pathname === "/api/metadata-overrides") return json({ overrides: {}, provenance: {}, target_type: "work", target_id: id });
    if (url.pathname === "/api/series-detail") return json(seriesDetail("Lines", 3));
    if (url.pathname === "/api/series-progress") return json({ group_id: "Lines", progress: null });
    if (url.pathname === "/api/pages") return json({ ...identity, readable: true, pages: [0, 1].map(index => ({ index, extension: ".svg" })) });
    if (url.pathname === "/api/progress") {
      if (request.method() === "GET") return json({ ...identity, progress: remote ? { ...identity, ...remote } : null });
      const body = request.postDataJSON();
      saves.push(body);
      return json({ ok: true, stored: true, progress: { ...body, progress_status: "normal" } });
    }
    if (url.pathname === "/page") {
      if (failPage) return json({ error: "Unavailable" }, 503);
      return route.fulfill({ contentType: "image/svg+xml", headers: { "Cache-Control": "no-store" },
        body: spreadSVG });
    }
    return false;
  },
});
const { page, base } = ui;
page.on("request", request => assets.push(request.url()));
const room = base + "/v2/?view=library";
const openWork = async () => {
  await page.locator(".book-card").filter({ hasText: "Ink" }).first().click();
  await page.locator(".detail-actions .primary").click();
};
const centered = async panel => {
  await page.waitForFunction(side => {
    const image = document.querySelector(".reader-image.is-split-wide");
    if (!image || !image.complete || Number(image.closest(".reader-stage").dataset.splitPanel) !== side) return false;
    const rect = image.getBoundingClientRect();
    const stage = image.closest(".reader-stage").getBoundingClientRect();
    const mid = rect.left + rect.width * (side ? 0.25 : 0.75);
    const clip = getComputedStyle(image).clipPath;
    return Math.abs(mid - stage.left - stage.width / 2) < 2 && clip.includes("50%")
      && document.elementFromPoint(mid, stage.top + stage.height / 2) === image;
  }, panel);
};
try {
  await page.goto(room);
  await page.locator(".theme-shortcut").click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "night");
  await page.getByRole("button", { name: /Reading settings/ }).first().click();
  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await page.goto(room);
  await page.locator("html[data-theme=night][data-density=compact]").waitFor();
  await openWork();
  await page.locator(".reader-image").waitFor();
  await page.getByRole("button", { name: "Split wide pages" }).click();
  await centered(0);
  await page.keyboard.press("ArrowRight");
  await centered(1);
  await page.setViewportSize({ width: 320, height: 660 });
  await centered(1);
  const tools = page.locator(".reader-tools-toggle");
  assert.equal(await tools.getAttribute("aria-expanded"), "false");
  await tools.click();
  assert(await page.locator(".reader-fit-toggle").isVisible());
  assert(await page.locator(".reader-controls").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await tools.click();
  await page.setViewportSize({ width: 1440, height: 820 });
  await centered(1);
  await page.waitForFunction(() => document.querySelector(".reader-sync-state")?.dataset.state === "synced");
  remote = { index: 1, updated_at: new Date(Date.now() + 1000).toISOString(), progress_status: "normal", reader_fit_mode: "fit-page" };
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.locator(".reader-resume").waitFor();
  assert(!saves.some(entry => entry.index === 1), "passive refresh moved the reader");
  await page.getByRole("button", { name: "Resume here" }).click();
  await page.waitForFunction(() => document.querySelector(".reader-page-count")?.textContent === "02 / 02"
    && document.querySelector(".reader-image")?.complete && !document.querySelector(".reader-stage.is-loading"));
  await page.keyboard.press("ArrowRight");
  await page.locator(".reader-ending-card").waitFor();
  assert.equal(await page.locator(".reader-related button").count(), 1);
  remote = null;
  failPage = true;
  await page.locator(".reader-related button").click();
  await page.locator(".reader-error-layer").waitFor();
  await page.locator(".reader-topbar button").first().click();
  await page.locator(".reader").waitFor({ state: "detached" });
  assert(!saves.some(entry => entry.candidate_id === second.candidate_id), "failed page saved progress");
  await page.goto(room);
  await page.locator(".book-card[data-kind=series]").first().click();
  await page.locator(".series-directory").waitFor();
  assert(!assets.some(address => /PersonalMarkPanel-[a-z0-9_-]+\.(js|css)/i.test(address)));
  assert(await page.locator(".series-directory").isVisible());
  failPage = false;
  await page.locator(".series-group-primary").nth(1).click();
  await page.locator('.reader[data-candidate-id="Lines-chapter-2"] .reader-image').waitFor();
  await page.waitForFunction(() => document.querySelector(".reader-sync-state")?.dataset.state === "synced");
  await page.locator(".reader-secondary-actions").getByRole("button", { name: "Previous chapter" }).click();
  await page.locator('.reader[data-candidate-id="Lines-chapter-1"] .reader-image').waitFor();
  ui.assertClean();

  // Simulate a stale directory module, then an unexpected render exception.
  await page.route("**/components/SeriesDirectory.tsx*", route => route.abort());
  await page.goto(room);
  await page.locator(".book-card[data-kind=series]").first().click();
  await page.locator(".detail-panel .async-region-error").waitFor();
  await page.getByRole("button", { name: "Close details", exact: true }).click();
  await page.locator(".detail-panel").waitFor({ state: "detached" });
  assert(await page.locator(".book-card").first().isEnabled());
  await page.route("**/src/App.tsx*", route => route.fulfill({ contentType: "text/javascript",
    body: "export default function BadApp(){document.body.style.cssText='position:fixed;top:-1200px;overflow:hidden';throw new Error('synthetic render');}" }));
  await page.goto(room);
  await page.getByRole("button", { name: "Reload page" }).waitFor();
  assert.equal(await page.locator("body").evaluate(node => node.style.position + node.style.top + node.style.overflow), "");
  assert.equal(await page.locator("#root a").getAttribute("href"), "/v2/");
  assert.deepEqual(ui.unexpected, []);
  console.log("Reading room: night, density, split centering, remote progress, related works and failed page passed.");
} finally { await ui.close(); }
