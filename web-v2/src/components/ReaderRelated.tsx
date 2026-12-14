import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { getWork } from "../lib/api";
import { itemTitle, progressFor } from "../lib/catalogPresentation";
import { uniqueRelatedWorks } from "../lib/relatedWorksPresentation";
import type { WorkDetailResponse, WorkSummary } from "../types";
import { Cover } from "./CatalogCard";

export function ReaderRelated({ id, cached, onOpen }: {
  id: string; cached?: WorkDetailResponse; onOpen: (item: WorkSummary) => void;
}) {
  const [work, setWork] = useState(cached);
  const { locale, tr } = useI18n();
  useEffect(() => {
    if (cached) return;
    const controller = new AbortController();
    void getWork(id, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted && result.work.candidate_id === id) setWork(result);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [id, cached]);
  const others = uniqueRelatedWorks(work?.related?.creators, id)
    .filter(item => item.can_read)
    .sort((a, b) => Number(!!progressFor(a)?.completed) - Number(!!progressFor(b)?.completed)).slice(0, 4);
  if (!others.length) return null;
  return <section className="reader-related">
    <h3>{tr("继续读同作者作品", "More by this creator", "同じ作者の作品を読む")}</h3>
    <div>{others.map(item => <button type="button" key={item.candidate_id} onClick={() => onOpen(item)}>
      <Cover item={item} size={180} decorative /><span>{itemTitle(item, locale)}</span>
    </button>)}</div>
  </section>;
}
