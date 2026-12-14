export type ReaderConnectionHints = { saveData?: boolean; effectiveType?: string; downlink?: number };
export type ReaderTransfer = { bytes: number; bodyMs: number };

// On a bandwidth-bound link, overlap the next request's round trip with
// the previous response's tail, rather than sharing the pipe from byte one.
// Header latency alone (slow origin, ZIP rendering) still benefits from overlap.
export function readerTransferSpacing(fetchMs: number, transfer?: ReaderTransfer): number {
  if (!transfer || transfer.bytes < 32 * 1024 || transfer.bodyMs < 400
    || transfer.bodyMs < fetchMs / 2 || transfer.bodyMs > fetchMs) return 0;
  return Math.min(5000, Math.round(transfer.bodyMs));
}

// Time spent waiting for a foreground page is not reading time. Measure from
// display to the next request, and ignore discontinuous jumps and long pauses.
export class ReaderPace {
  private last?: { key: string; index: number; shown: number };
  private dwellMs = 0;
  private downloadMs = 0;
  private consecutive = 0;

  observe(key: string, index: number, requested: number, shown: number, fetchMs: number,
    transfer?: ReaderTransfer) {
    const last = this.last;
    const delta = last?.key === key ? index - last.index : 0;
    const dwell = last ? requested - last.shown : 0;
    this.last = { key, index, shown };
    if (delta !== 1 || dwell <= 0 || dwell > 30_000) {
      this.dwellMs = this.downloadMs = this.consecutive = 0;
    } else {
      this.dwellMs = this.dwellMs ? this.dwellMs * 0.6 + dwell * 0.4 : dwell;
      this.consecutive++;
    }
    if (fetchMs > 0) this.downloadMs = this.downloadMs ? this.downloadMs * 0.6 + fetchMs * 0.4 : fetchMs;
    const backward = delta === -1;
    const settled = this.consecutive >= 2 && this.downloadMs > 0;
    const leisurely = settled && this.dwellMs > Math.max(1500, this.downloadMs * 2.5);
    const catchingUp = settled && this.dwellMs < this.downloadMs * 1.25;
    return {
      backward,
      depth: backward || leisurely ? 1 : 2,
      staggerMs: readerTransferSpacing(fetchMs, transfer) || (catchingUp ? 90 : 300),
    };
  }
}

/** At most two independent requests, no recursive/whole-chapter warming.
 * Failure of one speculative page must not block the rest of the window. */
export async function prefetchReaderWindow(
  keys: readonly string[],
  load: (key: string) => Promise<unknown>,
  options: { parallel?: boolean; staggerMs?: number; isCurrent: () => boolean },
): Promise<void> {
  const [next, after] = new Set(keys);
  const warm = async (key: string) => {
    if (!options.isCurrent()) return;
    try { await load(key); } catch { /* Foreground loads report errors/retry. */ }
  };
  if (next === undefined) return;
  const first = warm(next);
  if (after === undefined) return first;
  if (!options.parallel) {
    // Give the immediately following page priority. A slow transfer should
    // not hold up all work on the second page for the full network timeout.
    if (options.staggerMs) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const delay = new Promise<void>(resolve => { timer = setTimeout(resolve, options.staggerMs); });
      try { await Promise.race([first, delay]); }
      finally { clearTimeout(timer); }
    } else {
      await first;
    }
  }
  await Promise.all([first, warm(after)]);
}

/** Hints are optional (Safari has none). Never compete with reading on 2G or
 * data-saving connections; moderately slow links warm just the next page. */
export function readerConnectionDepth(connection?: ReaderConnectionHints): number {
  if (connection?.saveData || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g") return 0;
  const downlink = connection?.downlink;
  if (connection?.effectiveType === "3g" || (typeof downlink === "number" && Number.isFinite(downlink) && downlink > 0 && downlink < 1.5)) return 1;
  return 2;
}

export function readerPrefetchDepth(width: number, height: number, connection?: ReaderConnectionHints): number {
  const limit = readerConnectionDepth(connection);
  if (limit < 2) return limit;
  return width > 0 && height > 0 && width * height <= 8_000_000 && height / width < 3 ? 2 : 1;
}

export function readerForwardPrefetchIndices(
  currentIndex: number,
  pageCount: number,
  depth: number,
): number[] {
  const current = Math.max(0, Math.round(Number(currentIndex) || 0));
  const count = Math.max(0, Math.round(Number(pageCount) || 0));
  const limit = Math.min(4, Math.max(0, Math.round(Number(depth) || 0)));
  const indices: number[] = [];
  for (let offset = 1; offset <= limit && current + offset < count; offset += 1) {
    indices.push(current + offset);
  }
  return indices;
}
