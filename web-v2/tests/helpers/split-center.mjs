export async function checkSplitCenter(page, panel) {
  await page.waitForFunction(({ side, viewport }) => {
    if (viewport && (innerWidth !== viewport.width || innerHeight !== viewport.height)) return false;
    const image = document.querySelector(".reader-image.is-split-wide");
    if (!image || !image.complete || Number(image.closest(".reader-stage").dataset.splitPanel) !== side) return false;
    const rect = image.getBoundingClientRect();
    const stage = image.closest(".reader-stage").getBoundingClientRect();
    const mid = rect.left + rect.width * (side ? 0.25 : 0.75);
    const clip = getComputedStyle(image).clipPath;
    return Math.abs(mid - stage.left - stage.width / 2) < 2 && clip.includes("50%")
      && document.elementFromPoint(mid, stage.top + stage.height / 2) === image;
  }, { side: panel, viewport: page.viewportSize() });
}
