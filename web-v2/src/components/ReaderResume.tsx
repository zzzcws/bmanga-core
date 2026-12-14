import { useEffect, useState } from "react";
import { getProgress } from "../lib/api";
import { pendingProgressEntries } from "../lib/progressQueue";
import { progressTimestamp, sameManifest, type ReaderState } from "../appShared";
import { useI18n } from "../i18n";

interface ResumeProps {
  reader: ReaderState;
  flush: () => Promise<void>;
  onResume: () => void;
}

export function ReaderResume({ reader, flush, onResume }: ResumeProps) {
  const { tr, number } = useI18n();
  const { item, pages, index, readAt, stageScrollTop, splitPanel } = reader;
  const [target, setTarget] = useState<number | null>(null);

  useEffect(() => {
    let current: AbortController | undefined;
    const refresh = async () => {
      if (document.hidden || current) return;
      const controller = new AbortController();
      current = controller;
      const timer = window.setTimeout(() => controller.abort(), 10_000);
      try {
        await flush();
        const id = item.candidate_id;
        const queued = () => pendingProgressEntries().some(entry => entry.payload.candidate_id === id);
        if (controller.signal.aborted || queued()) return;
        const response = await getProgress(id, { signal: controller.signal });
        const saved = response.progress;
        if (controller.signal.aborted || document.hidden || queued()) return;
        setTarget(null);
        if (!saved || !item.work_identity_id || response.work_identity_id !== item.work_identity_id ||
            response.candidate_id !== id || saved.candidate_id !== id || saved.work_identity_id !== item.work_identity_id ||
            !sameManifest(response, pages) || !sameManifest(saved, pages) || saved.progress_status !== "normal" ||
            progressTimestamp(saved.updated_at || saved.last_read_at) <= progressTimestamp(readAt) ||
            !Number.isInteger(saved.index) || saved.index < 0 || saved.index >= pages.count) return;
        if (saved.index !== index || (saved.reader_split_panel || 0) !== splitPanel ||
            Math.abs((saved.stage_scroll_top || 0) - stageScrollTop) > 2) setTarget(saved.index);
      } catch {
        // A failed optional read leaves the visible page and retry queue intact.
      } finally {
        window.clearTimeout(timer);
        current = undefined;
      }
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [flush, item, pages, index, readAt, splitPanel, stageScrollTop]);

  if (target === null) return null;
  return <aside className="reader-resume" role="status">
    <span>{tr("新进度 · 第 {n} 页", "New position · p. {n}", "新しい位置 · {n} ページ", { n: number(target + 1) })}</span>
    <button type="button" onClick={onResume}>{tr("跟随进度", "Resume here", "この位置に移動")}</button>
    <button type="button" aria-label={tr("留在当前页", "Stay here", "移動しない")} onClick={() => setTarget(null)}>×</button>
  </aside>;
}
