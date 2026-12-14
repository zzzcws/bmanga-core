import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";

import {
  ApiError,
  apiErrorText,
  getContinueTarget,
  getDiscover,
  getLibraryPageState,
  getPages,
  getProgress,
  getRandomWork,
  getReadingHistory,
  getSeries,
  getSeriesDetail,
  getSeriesProgressSummary,
  getShelf,
  getUserMark,
  getWork,
  getWorks,
  coverUrl,
  pageUrl,
  saveLibraryPageState,
  saveLibraryPageStates,
  saveProgress,
  saveUserMark,
} from "./lib/api";
import { LibraryMasthead, LibraryToolbar } from "./components/LibraryChrome";
import { Brand } from "./components/Brand";
import { BookCard, Cover } from "./components/CatalogCard";
import { CatalogSkeleton, Status } from "./components/CatalogFeedback";
import { Pagination } from "./components/Pagination";
import {
  ReaderControls,
  ReaderProgress,
  ReaderTopbar,
  type ActiveReaderFitMode,
} from "./components/ReaderChrome";
import { SectionHeader } from "./components/SectionHeader";
import {
  DiscoveryLead,
  DiscoveryModeRail,
  EditorialMasthead,
  EveningHero,
  MetricLedger,
  SearchLead,
  SearchStart,
} from "./components/BrowseChrome";
import { DetailCoverFrame, DetailHeader, PersonalNoteEditor } from "./components/DetailChrome";
import { AppearanceControl, useAppearance } from "./components/Appearance";
import { ReaderRelated } from "./components/ReaderRelated";
import { ReaderResume } from "./components/ReaderResume";
import { DetailContent } from "./components/Recovery";
import { PersonalMarkPanel } from "./components/PersonalMarkPanel";
import { AsyncRegionBoundary } from "./components/AsyncRegionBoundary";
import { RelatedWorks } from "./components/RelatedWorks";
import { MetadataOverrideEditor } from "./components/MetadataOverrideEditor";
import { RuntimeDiagnosticsLite } from "./components/RuntimeDiagnosticsLite";
import { useI18n } from "./i18n";
import { LOCALE_OPTIONS } from "./lib/locale";
import { previousSeriesReadable, nextSeriesReadable } from "./lib/seriesOrder";
import { preferredScrollBehavior } from "./lib/motion";
import { hasDiscoverAuxiliary, mergeDiscoverPayload, planDiscoverRequest } from "./lib/discoverState";
import {
  CatalogPageCache,
  adjacentCatalogOffsets,
  catalogCacheScopeKey,
  catalogPageCacheKey,
  favoritesCacheScopeKey,
  favoritesPageCacheKey,
  isFavoritesPageFresh,
  mergeCatalogResponse,
  mergeFavoritesResponse,
  nextFavoritesOffset,
  selectFavoritesDisplayItems,
  type CatalogCacheScope,
  type CatalogPage,
  type FavoritesCacheScope,
  type FavoritesPage,
} from "./lib/catalogPageCache";
import {
  CATALOG_PAGE_SIZE as PAGE_SIZE,
  FAVORITES_PAGE_SIZE,
  browseRouteKey,
  defaultBrowseRoute,
  libraryPageScopeOffset,
  parseBrowseURL,
  rememberLibraryPageScope,
  sanitizeBrowseRoute,
  serializeBrowseURL,
  type BrowseRouteState,
  type BrowseScopeState,
  type CatalogMode,
  type CatalogSort,
  type DiscoverMode,
  type LibraryPageScopes,
  type View,
} from "./lib/browseRoute";
import {
  acknowledgePendingProgress,
  discardPendingProgressForCandidate,
  enqueuePendingProgress,
  nextProgressTimestamp,
  pendingProgressCount,
  pendingProgressEntries,
} from "./lib/progressQueue";
import {
  acknowledgePendingLibraryPageMutation,
  buildLibraryPageMutation,
  clearCachedLibraryPageState,
  compactLibraryPageMutations,
  explicitLibraryPageParameters,
  libraryPageScopesFromState,
  parseLibraryPageState,
  pendingLibraryPageMutations,
  rebaseLibraryPageMutation,
  enqueuePendingLibraryPageMutation,
  reconcileLibraryPageStates,
  writeCachedLibraryPageState,
  type LibraryPageState,
  type LibraryPageStateMutation,
} from "./lib/libraryPageState";
import {
  acknowledgePendingUserMark,
  flushPendingUserMarks,
  hasPendingUserMark,
  queuePendingUserMark,
} from "./lib/userMarkQueue";
import {
  readerImageRequestKey,
  requestedSplitPanelForPage,
  readerStageClickAction,
  showReaderVisualLoading,
  shouldRefreshReaderChromeOnPointerMove,
} from "./lib/readerInteraction";
import { ReaderPageCache, ReaderPageCacheTimeoutError, RecentReaderPages } from "./lib/readerPageCache";
import { ReaderPace, prefetchReaderWindow, readerForwardPrefetchIndices, readerPrefetchDepth, type ReaderConnectionHints } from "./lib/readerPrefetch";
import {
  ReaderPreparationCache,
  safeReaderWarmIndex,
  waitForReaderPreparation,
} from "./lib/readerPreparationCache";
import { splitWideActive, splitWidePanelStep } from "./lib/readerSpread";
import {
  type ReaderScrollAnchor,
  type ReaderScrollGeometry,
  readerImageIsLongStrip,
  readerImageReadyForScroll,
  readerScrollAnchorForGeometry,
  readerScrollGeometryBeforeResize,
  readerScrollablePageFinished,
  readerScrollPositionForAnchor,
  readerUsesScrollableWidthLayout,
  readerUsesSourceQuality,
  snapReaderPixel,
} from "./lib/readerImage";
import {
  applySeriesProgressSummary,
  patchCatalogItemProgress,
  patchContinueTargetProgress,
  patchDetailProgress,
  patchHistoryEntryDetailProgress,
  type DetailState,
} from "./lib/detailProgress";
import type { PersonalMarkField } from "./lib/userMarks";
import {
  catalogModeOptionsFor,
  catalogSortOptionsFor,
  cleanTitle,
  isSeries,
  itemCoverID,
  itemID,
  itemKindDisplayLabel,
  itemKindLabel,
  itemTitle,
  pageMeta,
  progressFor,
} from "./lib/catalogPresentation";
import { uniqueRelatedWorks } from "./lib/relatedWorksPresentation";
import { workCreatorNames, workLanguageNames, workSeriesNames, workTranslationNames } from "./lib/workMetadataPresentation";
import type {
  CatalogItem,
  ContinueTarget,
  DiscoverResponse,
  PagesResponse,
  ProgressSavePayload,
  ReadingHistoryItem,
  ReadingProgress,
  SeriesDetailResponse,
  ShelfItem,
  TargetType,
  UserMark,
  UserMarkSavePayload,
  WorkDetailResponse,
  WorkSummary,
} from "./types";
import {
  type CatalogActiveRequest,
  type CatalogPrefetchEntry,
  type FavoritesActiveRequest,
  type FavoritesPrefetchEntry,
  type PersistReaderOptions,
  type ReaderContext,
  type ReaderIntent,
  type ReaderPageAsset,
  type ReaderPagePrefetchPlan,
  type ReaderState,
  type ToastState,
  type UiHistoryEntry,
  type UiHistoryMarker,
  type UiSnapshot,
  CATALOG_PREFETCH_LIMIT,
  EMPTY_CATALOG_ITEMS,
  EMPTY_SHELF_ITEMS,
  HOME_RECENT_LIMIT,
  MY_HISTORY_LIMIT,
  READER_FIT_KEY,
  browseRouteFromSnapshot,
  browseSnapshotOverrides,
  chapterLabel,
  compactNumber,
  detailHasUnsavedNote,
  detailMatchesTarget,
  detailReaderWarmTarget,
  discoverModesForLocale,
  favoriteFor,
  focusRelatedSection,
  formatDay,
  formatLastRead,
  greeting,
  heroCreator,
  heroNote,
  heroPosition,
  initialBrowseRoute,
  localDateKey,
  markLegacyLibrarySortHandled,
  navItemsForLocale,
  numberValue,
  persistBrowseScopes,
  persistLibraryPageScopes,
  replaceLibraryPageScopes,
  progressTimestamp,
  readerImageMax,
  readerNextItemLabel,
  recordValue,
  remainingMinutes,
  rememberReaderFit,
  sameManifest,
  seriesAggregateProgress,
  seriesContinueItem,
  shouldPrefetchReaderPages,
  storedBrowseScopes,
  storedLibraryPageScopes,
  storedReaderFit,
  userMarkMatchesPayload,
  viewLabelsForLocale,
  ReaderPageResponseError,
  loadReaderPageAsset,
  readerPreparationRequest,
} from "./appShared";

const SeriesDirectory = lazy(() => import("./components/SeriesDirectory").then((module) => ({ default: module.SeriesDirectory })));
const LIBRARY_PAGE_HYDRATION_TIMEOUT_MS = 1200;
const LIBRARY_PAGE_SYNC_DELAY_MS = 450;

type LibraryPageStartupMutationStage = {
  route: BrowseRouteState;
  scopes: LibraryPageScopes;
  generation: number;
  notBefore: number;
};

type ReaderResizeAnchor = ReaderScrollAnchor & {
  candidateID: string;
  index: number;
};

function readerStageScrollGeometry(stage: HTMLElement): ReaderScrollGeometry {
  return {
    clientHeight: Math.max(0, stage.clientHeight),
    clientWidth: Math.max(0, stage.clientWidth),
    scrollHeight: Math.max(0, stage.scrollHeight),
    scrollLeft: Math.max(0, stage.scrollLeft),
    scrollTop: Math.max(0, stage.scrollTop),
    scrollWidth: Math.max(0, stage.scrollWidth),
  };
}

function readerStageImageReady(stage: HTMLElement, current: ReaderState): boolean {
  return readerImageReadyForScroll(stage.querySelector<HTMLImageElement>(".reader-image"), {
    loading: current.imageLoading,
    url: current.imageURL,
    width: current.imageNaturalWidth,
    height: current.imageNaturalHeight,
  });
}

function libraryPageRouteSignature(value: BrowseRouteState): string {
  const route = sanitizeBrowseRoute(value);
  return `${route.sort}\u0000${route.catalogMode}\u0000${route.offset}`;
}

function App() {
  const { locale, setLocale, tr, number } = useI18n();
  const localizedDiscoverModes = useMemo(() => discoverModesForLocale(locale), [locale]);
  const localizedNavItems = useMemo(() => navItemsForLocale(locale), [locale]);
  const localizedViewLabels = useMemo(() => viewLabelsForLocale(locale), [locale]);
  const initialBrowseRef = useRef<BrowseRouteState | null>(null);
  if (!initialBrowseRef.current) initialBrowseRef.current = initialBrowseRoute(typeof window === "undefined" ? "/v2/" : window.location.href);
  const initialBrowse = initialBrowseRef.current;
  const browseScopesRef = useRef<BrowseScopeState | null>(null);
  if (!browseScopesRef.current) {
    browseScopesRef.current = storedBrowseScopes();
    browseScopesRef.current[initialBrowse.view] = initialBrowse;
  }
  const libraryPageScopesRef = useRef<LibraryPageScopes | null>(null);
  if (!libraryPageScopesRef.current) {
    libraryPageScopesRef.current = rememberLibraryPageScope(
      storedLibraryPageScopes(initialBrowse.sort, initialBrowse.view === "library"),
      initialBrowse,
    );
  }
  const initialLibraryPageParametersRef = useRef(explicitLibraryPageParameters(
    typeof window === "undefined" ? "/v2/" : window.location.href,
  ));
  const libraryPageCanonicalRef = useRef<LibraryPageState | null>(null);
  const libraryPagePendingRef = useRef<LibraryPageStateMutation[] | null>(null);
  if (libraryPagePendingRef.current === null) libraryPagePendingRef.current = pendingLibraryPageMutations();
  const libraryPageApplyingRemoteRef = useRef(false);
  const libraryPageDeferredStateRef = useRef<LibraryPageState | null>(null);
  const libraryPageDeferredStartupIntentRef = useRef(false);
  const libraryPageStartupIntentActiveRef = useRef(true);
  const libraryPageStartupMutationRef = useRef<LibraryPageStartupMutationStage | null>(null);
  const libraryPageNavigationGenerationRef = useRef(0);
  const libraryPageStartupGenerationRef = useRef(0);
  const libraryPageLastRouteSignatureRef = useRef("");
  const libraryPageSyncTimerRef = useRef<number | null>(null);
  const libraryPageStartupSyncTimerRef = useRef<number | null>(null);
  const libraryPageFlushRef = useRef<Promise<LibraryPageState | null> | null>(null);
  const libraryPageRefreshRef = useRef<Promise<boolean> | null>(null);
  const libraryPageStateConfirmedRef = useRef(false);
  const libraryPageEntryRefreshRef = useRef(false);
  const libraryPagePreviousViewRef = useRef<View>(initialBrowse.view);
  const [libraryPageStateReady, setLibraryPageStateReady] = useState(false);
  const [libraryPageStateConfirmed, setLibraryPageStateConfirmed] = useState(false);
  const [libraryPageEntryRefreshing, setLibraryPageEntryRefreshing] = useState(false);
  const [view, setView] = useState<View>(initialBrowse.view);
  const [history, setHistory] = useState<ReadingHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [continueTarget, setContinueTarget] = useState<ContinueTarget | null>(null);
  const [continueLoading, setContinueLoading] = useState(true);
  const [continueError, setContinueError] = useState("");
  const [recent, setRecent] = useState<ShelfItem[]>([]);
  const [recentTotal, setRecentTotal] = useState(0);
  const [recentLoading, setRecentLoading] = useState(true);
  const [recentError, setRecentError] = useState("");
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogDisplayScopeID, setCatalogDisplayScopeID] = useState("");
  const [catalogDisplayOffset, setCatalogDisplayOffset] = useState(-1);
  const [catalogMode, setCatalogMode] = useState<CatalogMode>(initialBrowse.catalogMode);
  const [sort, setSort] = useState<CatalogSort>(initialBrowse.sort);
  const [offset, setOffset] = useState(initialBrowse.view === "library" || initialBrowse.view === "search" ? initialBrowse.offset : 0);
  const [searchDraft, setSearchDraft] = useState(initialBrowse.searchQuery);
  const [searchQuery, setSearchQuery] = useState(initialBrowse.searchQuery);
  const [discover, setDiscover] = useState<DiscoverResponse | null>(null);
  const [discoverMode, setDiscoverMode] = useState<DiscoverMode>(initialBrowse.discoverMode);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState("");
  const [discoverErrorKind, setDiscoverErrorKind] = useState<"batch" | "random">("batch");
  const [discoverRevision, setDiscoverRevision] = useState(0);
  const [randomOpening, setRandomOpening] = useState(false);
  const [favorites, setFavorites] = useState<ShelfItem[]>([]);
  const [favoritesTotal, setFavoritesTotal] = useState(0);
  const [favoritesOffset, setFavoritesOffset] = useState(initialBrowse.view === "my" ? initialBrowse.offset : 0);
  const [favoritesDisplayOffset, setFavoritesDisplayOffset] = useState(-1);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesSettledKey, setFavoritesSettledKey] = useState("");
  const [favoritesError, setFavoritesError] = useState("");
  const [favoritesRevision, setFavoritesRevision] = useState(0);
  const appearance = useAppearance();
  const [readerFitPreference, setReaderFitPreference] = useState<ActiveReaderFitMode>(() => storedReaderFit(null));
  const [favoriteSavingIDs, setFavoriteSavingIDs] = useState<Set<string>>(() => new Set());
  const [noteDraft, setNoteDraft] = useState("");
  const [noteSaving, setNoteSaving] = useState(false);
  const [personalMarkSavingField, setPersonalMarkSavingField] = useState<PersonalMarkField | null>(null);
  const [personalMarkStatus, setPersonalMarkStatus] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [dataRevision, setDataRevision] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogSettledKey, setCatalogSettledKey] = useState("");
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogError, setCatalogError] = useState("");
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailIntent, setDetailIntent] = useState<CatalogItem | null>(null);
  const [detailError, setDetailError] = useState("");
  const [detailProgressRevision, setDetailProgressRevision] = useState(0);
  const [directoryLocateRevision, setDirectoryLocateRevision] = useState(0);
  const [reader, setReader] = useState<ReaderState | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerIntent, setReaderIntent] = useState<ReaderIntent | null>(null);
  const [readerRetryIntent, setReaderRetryIntent] = useState<ReaderIntent | null>(null);
  const [readerPageDraft, setReaderPageDraft] = useState("");
  const [readerStageSize, setReaderStageSize] = useState({ width: 0, height: 0 });
  const [readerSlowLoadingKey, setReaderSlowLoadingKey] = useState("");
  const [pendingProgressTotal, setPendingProgressTotal] = useState(() => pendingProgressCount());
  const [heroDetail, setHeroDetail] = useState<WorkDetailResponse | null>(null);
  const detailRef = useRef<DetailState | null>(null);
  const detailSessionRef = useRef(0);
  const detailPanelRef = useRef<HTMLElement | null>(null);
  const detailScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingDetailScrollTopRef = useRef<number | null>(null);
  const detailLoadingCloseRef = useRef<HTMLButtonElement | null>(null);
  const detailLoadAbortRef = useRef<AbortController | null>(null);
  const detailProgressReadRef = useRef<{
    id: string;
    session: number;
    controller: AbortController;
    result: Promise<{ progress: ReadingProgress | null; error: string }>;
    acknowledgements: Map<string, ReadingProgress>;
    acceptingAcknowledgements: boolean;
  } | null>(null);
  const readerSessionRef = useRef(0);
  const detailCloseRef = useRef<HTMLButtonElement | null>(null);
  const detailTriggerRef = useRef<HTMLElement | null>(null);
  const noteSavingRef = useRef(false);
  const readerCloseRef = useRef<HTMLButtonElement | null>(null);
  const readerLoadingCloseRef = useRef<HTMLButtonElement | null>(null);
  const readerDialogRef = useRef<HTMLElement | null>(null);
  const readerCalibrationRef = useRef<HTMLElement | null>(null);
  const readerCalibrationPrimaryRef = useRef<HTMLButtonElement | null>(null);
  const readerEndingRef = useRef<HTMLElement | null>(null);
  const readerTriggerRef = useRef<HTMLElement | null>(null);
  const readerStageRef = useRef<HTMLDivElement | null>(null);
  const readerLoadAbortRef = useRef<AbortController | null>(null);
  const readerPageAbortRef = useRef<AbortController | null>(null);
  const [recentPages] = useState(() => new RecentReaderPages());
  useEffect(() => {
    const clear = () => recentPages.clear();
    window.addEventListener("pagehide", clear);
    return () => { clear(); window.removeEventListener("pagehide", clear); };
  }, [recentPages]);
  const [readerPace] = useState(() => new ReaderPace());
  const readerPageCacheRef = useRef<ReaderPageCache<ReaderPageAsset> | null>(null);
  if (!readerPageCacheRef.current) {
    readerPageCacheRef.current = new ReaderPageCache((url, signal) => loadReaderPageAsset(url, signal, recentPages.take(url)), {
      dispose: (asset) => URL.revokeObjectURL(asset.objectURL),
      maxEntries: 4,
      timeoutMs: 25_000,
    });
  }
  const readerPreparationCacheRef = useRef<ReaderPreparationCache<PagesResponse> | null>(null);
  if (!readerPreparationCacheRef.current) {
    readerPreparationCacheRef.current = new ReaderPreparationCache(
      (candidateID, signal) => getPages(candidateID, { signal }),
      { maxEntries: 1, timeoutMs: 20_000, ttlMs: 12_000 },
    );
  }
  const readerImageCacheKeyRef = useRef("");
  const readerImageURLRef = useRef("");
  const readerDisplayedImagePlanRef = useRef<ReaderPagePrefetchPlan | null>(null);
  const readerPrefetchPlanRef = useRef<ReaderPagePrefetchPlan | null>(null);
  const readerPrefetchTimerRef = useRef<number | null>(null);
  const readerScrollTimerRef = useRef<number | null>(null);
  const pendingScrollRef = useRef<{ base: string; readAt: string } | null>(null);
  const readerResizeTimerRef = useRef<number | null>(null);
  const readerScrollGeometryRef = useRef<ReaderScrollGeometry | null>(null);
  const readerResizeAnchorRef = useRef<ReaderResizeAnchor | null>(null);
  const readerChromeTimerRef = useRef<number | null>(null);
  const readerPointerMoveAtRef = useRef(0);
  const readerTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const readerSuppressClickRef = useRef(false);
  const readerSuppressClickTimerRef = useRef<number | null>(null);
  const progressSaveErrorRef = useRef<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement | null>(null);
  const catalogTopRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const previousViewRef = useRef<View>(view);
  const paginationFocusIntentRef = useRef<"catalog" | "favorites" | null>(null);
  const paginationFocusSawBusyRef = useRef(false);
  const previousReaderEndingRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const favoriteSavingRef = useRef<Set<string>>(new Set());
  const catalogRequestRef = useRef(0);
  const catalogPageCacheRef = useRef(new CatalogPageCache<CatalogPage<CatalogItem>>(24));
  const catalogPrefetchRef = useRef<Map<string, CatalogPrefetchEntry>>(new Map());
  const catalogCoverWarmRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const catalogActiveRequestRef = useRef<CatalogActiveRequest | null>(null);
  const favoritesRequestRef = useRef(0);
  const favoritesPageCacheRef = useRef(new CatalogPageCache<FavoritesPage<ShelfItem>>(6));
  const favoritesPrefetchRef = useRef<Map<string, FavoritesPrefetchEntry>>(new Map());
  const favoritesActiveRequestRef = useRef<FavoritesActiveRequest | null>(null);
  const discoverRequestRef = useRef(0);
  const discoverAuxiliaryRevisionRef = useRef<number | null>(null);
  const uiRef = useRef<UiSnapshot | null>(null);
  const historySessionRef = useRef(typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `bmanga-${Date.now()}-${Math.random()}`);
  const historyEntriesRef = useRef<Map<number, UiHistoryEntry>>(new Map());
  const historyCurrentRef = useRef(0);
  const historyNextRef = useRef(0);
  const historyPositionRef = useRef(0);
  const historyReadyRef = useRef(false);
  const historyBouncingRef = useRef(false);
  const historyBounceExpectedRef = useRef<{ entry: number; position: number } | null>(null);
  const historyNavigatingRef = useRef(false);
  const historyPendingCollapseRef = useRef(false);
  const persistReaderRef = useRef<(current: ReaderState, options?: PersistReaderOptions) => Promise<ReadingProgress | null>>(async () => null);
  const resumeDetailRef = useRef<(item: CatalogItem, entry: number) => void>(() => undefined);
  const resumeReaderRef = useRef<(item: WorkSummary, requestedIndex: number | undefined, entry: number, context?: ReaderContext) => void>(() => undefined);
  const readerSaveSignatureRef = useRef<Map<string, string>>(new Map());
  const readerSaveSequenceRef = useRef<Map<string, number>>(new Map());
  const readerSaveAppliedRef = useRef<Map<string, number>>(new Map());
  const readerCatalogRefreshNeededRef = useRef(false);
  const readerFavoritesRefreshNeededRef = useRef(false);
  const readerMoveRef = useRef<(delta: number) => void>(() => undefined);
  const readerViewportRef = useRef<(direction: -1 | 1) => void>(() => undefined);
  const readerRetryRef = useRef<() => void>(() => undefined);
  const progressFlushRef = useRef<Promise<void> | null>(null);
  const randomRequestRef = useRef(0);
  const randomAbortRef = useRef<AbortController | null>(null);
  const seriesDetailCacheRef = useRef<Map<string, Promise<SeriesDetailResponse>>>(new Map());
  const seriesDetailResolvedRef = useRef<Map<string, SeriesDetailResponse>>(new Map());
  const discoverModeRef = useRef<DiscoverMode>(discoverMode);
  const detailTargetID = detail?.kind === "work" ? detail.data.work.candidate_id : detail?.data.series.group_id;
  const detailSavedNote = detail ? String(detail.data.mark?.notes || "") : "";
  const noteDirty = Boolean(detail && noteDraft !== detailSavedNote);
  const detailBusy = noteSaving || personalMarkSavingField !== null || Boolean(detailTargetID && favoriteSavingIDs.has(detailTargetID));
  const catalogCacheScope: CatalogCacheScope | null = view === "library" || view === "search"
    ? {
      dataRevision,
      requestRevision: catalogRevision,
      view,
        library: "",
        catalogMode,
        sort,
        searchQuery: view === "search" ? searchQuery : "",
        limit: PAGE_SIZE,
      }
    : null;
  const catalogCacheScopeID = catalogCacheScope ? catalogCacheScopeKey(catalogCacheScope) : "";
  const catalogRequestKey = ((view === "library" && libraryPageStateReady) || (view === "search" && searchQuery.trim()))
    ? JSON.stringify([view, catalogMode, sort, offset, view === "search" ? searchQuery : "", catalogRevision, dataRevision])
    : "";
  const catalogCurrentCacheKey = catalogCacheScope && catalogRequestKey
    ? catalogPageCacheKey(catalogCacheScope, offset)
    : "";
  const catalogCachedPage = catalogCurrentCacheKey
    ? catalogPageCacheRef.current.peek(catalogCurrentCacheKey)
    : undefined;
  const catalogPending = Boolean(catalogRequestKey && catalogSettledKey !== catalogRequestKey && !catalogCachedPage);
  const libraryPageHydrating = view === "library" && !libraryPageStateReady;
  const catalogBusy = libraryPageHydrating || Boolean(catalogRequestKey && !catalogCachedPage && (catalogLoading || catalogPending));
  const catalogStateMatchesScope = Boolean(catalogCacheScopeID && catalogDisplayScopeID === catalogCacheScopeID);
  const catalogStatePage = catalogStateMatchesScope
    ? { items: catalog, total: catalogTotal, offset: catalogDisplayOffset }
    : null;
  const catalogStateIsCurrent = Boolean(catalogStatePage && catalogDisplayOffset === offset);
  const catalogShowingStale = Boolean(catalogBusy && !catalogCachedPage && catalogStatePage?.items.length);
  const catalogPresentationPage = catalogCachedPage
    || (catalogStateIsCurrent || catalogShowingStale ? catalogStatePage : null);
  const catalogHasPresentationPage = Boolean(catalogPresentationPage);
  const catalogPageReady = Boolean(catalogCachedPage || (catalogStateIsCurrent && !catalogBusy));
  const catalogPresentationItems = catalogPresentationPage?.items || EMPTY_CATALOG_ITEMS;
  const catalogPresentationTotal = catalogPresentationPage?.total || 0;
  const catalogPresentationOffset = catalogPresentationPage?.offset ?? offset;
  const catalogVisibleError = !catalogBusy && !catalogCachedPage && catalogSettledKey === catalogRequestKey
    ? catalogError
    : "";
  const favoritesCacheScope: FavoritesCacheScope = {
    dataRevision,
    requestRevision: favoritesRevision,
    limit: FAVORITES_PAGE_SIZE,
  };
  const favoritesCacheScopeID = favoritesCacheScopeKey(favoritesCacheScope);
  const favoritesRequestKey = view === "my" ? favoritesPageCacheKey(favoritesCacheScope, favoritesOffset) : "";
  const favoritesPending = Boolean(favoritesRequestKey && favoritesSettledKey !== favoritesRequestKey);
  const favoritesBusy = favoritesLoading || favoritesPending;

  const invalidateCatalogPageCache = useCallback(() => {
    catalogPageCacheRef.current.clear();
    for (const entry of catalogPrefetchRef.current.values()) entry.controller.abort();
    catalogPrefetchRef.current.clear();
    const active = catalogActiveRequestRef.current;
    if (active) {
      catalogActiveRequestRef.current = null;
      if (catalogRequestRef.current === active.session) catalogRequestRef.current += 1;
      active.controller.abort();
    }
    setCatalogRevision((current) => current + 1);
  }, []);

  const invalidateFavoritesPageCache = useCallback(() => {
    favoritesPageCacheRef.current.clear();
    for (const entry of favoritesPrefetchRef.current.values()) entry.controller.abort();
    favoritesPrefetchRef.current.clear();
    const active = favoritesActiveRequestRef.current;
    if (!active) return;
    favoritesActiveRequestRef.current = null;
    if (favoritesRequestRef.current === active.session) favoritesRequestRef.current += 1;
    active.controller.abort();
  }, []);

  const warmCatalogCovers = useCallback((items: CatalogItem[]) => {
    if (typeof Image === "undefined" || !shouldPrefetchReaderPages()) return;
    const size = (window.devicePixelRatio || 1) >= 1.5 ? 640 : 420;
    if (document.hidden || uiRef.current?.reader || uiRef.current?.detail) return;
    for (const item of items.slice(0, window.innerWidth < 761 ? 2 : 4)) {
      const id = itemCoverID(item);
      if (!id) continue;
      const url = coverUrl(id, size);
      const existing = catalogCoverWarmRef.current.get(url);
      if (existing) {
        catalogCoverWarmRef.current.delete(url);
        catalogCoverWarmRef.current.set(url, existing);
        continue;
      }
      const image = new Image();
      image.decoding = "async";
      image.fetchPriority = "low";
      image.onload = () => {
        try {
          void image.decode().catch(() => undefined);
        } catch {
          // A completed network warmup is still useful when decode() is unavailable.
        }
      };
      image.onerror = () => {
        if (catalogCoverWarmRef.current.get(url) === image) catalogCoverWarmRef.current.delete(url);
      };
      catalogCoverWarmRef.current.set(url, image);
      image.src = url;
      while (catalogCoverWarmRef.current.size > 12) {
        const oldest = catalogCoverWarmRef.current.entries().next().value as [string, HTMLImageElement] | undefined;
        if (!oldest) break;
        catalogCoverWarmRef.current.delete(oldest[0]);
        oldest[1].src = "";
      }
    }
  }, []);

  const retryCatalogPage = useCallback(() => {
    if (catalogCurrentCacheKey) {
      catalogPageCacheRef.current.delete(catalogCurrentCacheKey);
      const prefetched = catalogPrefetchRef.current.get(catalogCurrentCacheKey);
      prefetched?.controller.abort();
      catalogPrefetchRef.current.delete(catalogCurrentCacheKey);
    }
    setCatalogRevision((current) => current + 1);
  }, [catalogCurrentCacheKey]);

  const retryFavoritesPage = useCallback(() => {
    if (favoritesRequestKey) {
      favoritesPageCacheRef.current.delete(favoritesRequestKey);
      const prefetched = favoritesPrefetchRef.current.get(favoritesRequestKey);
      prefetched?.controller.abort();
      favoritesPrefetchRef.current.delete(favoritesRequestKey);
    }
    setFavoritesRevision((current) => current + 1);
  }, [favoritesRequestKey]);

  useEffect(() => () => {
    for (const [key, entry] of catalogPrefetchRef.current) {
      if (entry.scopeKey !== catalogCacheScopeID) continue;
      entry.controller.abort();
      catalogPrefetchRef.current.delete(key);
    }
  }, [catalogCacheScopeID]);

  useEffect(() => () => {
    for (const image of catalogCoverWarmRef.current.values()) image.src = "";
    catalogCoverWarmRef.current.clear();
  }, []);

  useEffect(() => {
    for (const [key, entry] of favoritesPrefetchRef.current) {
      if (view === "my" && entry.scopeKey === favoritesCacheScopeID) continue;
      entry.controller.abort();
      favoritesPrefetchRef.current.delete(key);
    }
    return undefined;
  }, [favoritesCacheScopeID, view]);

  useEffect(() => {
    const intent = paginationFocusIntentRef.current;
    if (!intent) return undefined;
    if ((intent === "catalog" && view !== "library" && view !== "search") || (intent === "favorites" && view !== "my")) {
      paginationFocusIntentRef.current = null;
      paginationFocusSawBusyRef.current = false;
      return undefined;
    }
    const busy = intent === "catalog" ? catalogBusy : favoritesBusy;
    if (busy) {
      paginationFocusSawBusyRef.current = true;
      return undefined;
    }
    if (!paginationFocusSawBusyRef.current && !(intent === "catalog" && catalogPageReady)) return undefined;
    const frame = window.requestAnimationFrame(() => {
      const target = intent === "catalog"
        ? catalogTopRef.current
        : document.querySelector<HTMLElement>(".my-summary");
      target?.focus({ preventScroll: true });
      paginationFocusIntentRef.current = null;
      paginationFocusSawBusyRef.current = false;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [catalogBusy, catalogPageReady, catalogRequestKey, favoritesBusy, view]);

  useEffect(() => {
    if (!noteDirty) return undefined;
    const guardUnsavedNote = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guardUnsavedNote);
    return () => window.removeEventListener("beforeunload", guardUnsavedNote);
  }, [noteDirty]);

  noteSavingRef.current = noteSaving;
  discoverModeRef.current = discoverMode;
  uiRef.current = {
    view,
    detail,
    detailLoading,
    detailIntent,
    reader,
    readerLoading,
    readerIntent,
    noteDraft,
    offset,
    favoritesOffset,
    searchQuery,
    searchDraft,
    catalogMode,
    sort,
    discoverMode,
    scrollY: typeof window === "undefined" ? 0 : window.scrollY,
    detailScrollTop: detail && detailScrollRef.current ? Math.max(0, Math.round(detailScrollRef.current.scrollTop)) : 0,
  };

  const readDetailProgress = useCallback((id: string, session: number) => {
    const existing = detailProgressReadRef.current;
    if (existing?.id === id && existing.session === session && !existing.controller.signal.aborted) return existing;
    existing?.controller.abort();
    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => { timedOut = true; controller.abort(); }, 20_000);
    const result = getSeriesProgressSummary(id, { signal: controller.signal })
      .then((response) => {
        if (response.group_id !== id) throw new Error(tr("阅读进度与当前系列不匹配。", "Reading progress does not match this series.", "読書進捗がこのシリーズと一致しません。"));
        return { progress: response.progress, error: "" };
      })
      .catch((reason) => ({
        progress: null,
        error: timedOut
          ? tr("阅读进度核对超时，请重试。", "The reading progress check timed out. Please retry.", "読書進捗の確認がタイムアウトしました。再試行してください。")
          : apiErrorText(reason, locale),
      }))
      .finally(() => window.clearTimeout(timer));
    const request = { id, session, controller, result, acknowledgements: new Map<string, ReadingProgress>(), acceptingAcknowledgements: true };
    detailProgressReadRef.current = request;
    return request;
  }, [locale, tr]);

  useEffect(() => () => { detailProgressReadRef.current?.controller.abort(); }, []);

  const captureUiSnapshot = useCallback((overrides: Partial<UiSnapshot> = {}): UiSnapshot => {
    const current = uiRef.current;
    if (!current) throw new Error("bmanga V2 history is not ready");
    return {
      ...current,
      scrollY: typeof window === "undefined" ? current.scrollY : window.scrollY,
      detailScrollTop: current.detail && detailScrollRef.current
        ? Math.max(0, Math.round(detailScrollRef.current.scrollTop))
        : current.detailScrollTop,
      ...overrides,
    };
  }, []);

  const applyUiSnapshot = useCallback((snapshot: UiSnapshot) => {
    pendingDetailScrollTopRef.current = snapshot.detail ? Math.max(0, snapshot.detailScrollTop || 0) : null;
    if (!snapshot.reader && !snapshot.readerLoading) {
      detailProgressReadRef.current?.controller.abort();
      detailProgressReadRef.current = null;
      setDetailProgressRevision((revision) => revision + 1);
    }
    setView(snapshot.view);
    setDetail(snapshot.detail?.kind === "series" && !snapshot.reader && !snapshot.readerLoading
      ? { ...snapshot.detail, progressState: "loading", progressError: "" }
      : snapshot.detail);
    setDetailLoading(snapshot.detailLoading);
    setDetailIntent(snapshot.detailIntent);
    setReader(snapshot.reader);
    setReaderLoading(snapshot.readerLoading);
    setReaderIntent(snapshot.readerIntent);
    setNoteDraft(snapshot.noteDraft);
    setOffset(snapshot.offset);
    setFavoritesOffset(snapshot.favoritesOffset);
    setSearchQuery(snapshot.searchQuery);
    setSearchDraft(snapshot.searchDraft);
    setCatalogMode(snapshot.catalogMode);
    setSort(snapshot.sort);
    setDiscoverMode(snapshot.discoverMode);
  }, []);

  useLayoutEffect(() => {
    const scrollTop = pendingDetailScrollTopRef.current;
    const scroller = detailScrollRef.current;
    if (!detail || scrollTop === null || !scroller) return;
    scroller.scrollTop = scrollTop;
    const frame = window.requestAnimationFrame(() => {
      if (pendingDetailScrollTopRef.current === scrollTop && detailScrollRef.current) {
        detailScrollRef.current.scrollTop = scrollTop;
        pendingDetailScrollTopRef.current = null;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [detail]);

  const pushUiSnapshot = useCallback((routeKey: string, overrides: Partial<UiSnapshot>, previousOverrides: Partial<UiSnapshot> = {}): number | null => {
    if (historyNavigatingRef.current) return null;
    const next = captureUiSnapshot(overrides);
    if (!historyReadyRef.current) {
      applyUiSnapshot(next);
      return -1;
    }
    const currentID = historyCurrentRef.current;
    const currentEntry = historyEntriesRef.current.get(currentID);
    if (currentEntry?.routeKey === routeKey) return null;
    if (currentEntry) currentEntry.snapshot = captureUiSnapshot(previousOverrides);
    const entry = historyNextRef.current + 1;
    const position = historyPositionRef.current + 1;
    historyNextRef.current = entry;
    historyEntriesRef.current.set(entry, { parent: currentID, position, routeKey, snapshot: next });
    const marker: UiHistoryMarker = { bmangaV2: 1, session: historySessionRef.current, entry, position };
    window.history.pushState(marker, "", serializeBrowseURL(window.location.href, browseRouteFromSnapshot(next)));
    historyCurrentRef.current = entry;
    historyPositionRef.current = position;
    applyUiSnapshot(next);
    return entry;
  }, [applyUiSnapshot, captureUiSnapshot]);

  const replaceUiSnapshot = useCallback((routeKey: string, overrides: Partial<UiSnapshot>) => {
    const next = captureUiSnapshot(overrides);
    if (!historyReadyRef.current) {
      applyUiSnapshot(next);
      return;
    }
    const currentID = historyCurrentRef.current;
    const currentEntry = historyEntriesRef.current.get(currentID);
    historyEntriesRef.current.set(currentID, {
      parent: currentEntry?.parent ?? null,
      position: currentEntry?.position ?? historyPositionRef.current,
      routeKey,
      snapshot: next,
    });
    const marker: UiHistoryMarker = { bmangaV2: 1, session: historySessionRef.current, entry: currentID, position: historyPositionRef.current };
    window.history.replaceState(marker, "", serializeBrowseURL(window.location.href, browseRouteFromSnapshot(next)));
    applyUiSnapshot(next);
  }, [applyUiSnapshot, captureUiSnapshot]);

  const rememberBrowseScope = useCallback((snapshot: UiSnapshot) => {
    if (snapshot.view === "home") return;
    const route = browseRouteFromSnapshot(snapshot);
    const scopes = browseScopesRef.current || {};
    scopes[snapshot.view] = route;
    browseScopesRef.current = scopes;
    persistBrowseScopes(scopes);
    if (snapshot.view === "library") {
      const libraryScopes = persistLibraryPageScopes(rememberLibraryPageScope(
        libraryPageScopesRef.current || storedLibraryPageScopes(route.sort, true),
        route,
      ), route.catalogMode);
      libraryPageScopesRef.current = libraryScopes;
    }
  }, []);

  const cancelLibraryPageStartupMutation = useCallback(() => {
    libraryPageStartupMutationRef.current = null;
    if (libraryPageStartupSyncTimerRef.current !== null) {
      window.clearTimeout(libraryPageStartupSyncTimerRef.current);
      libraryPageStartupSyncTimerRef.current = null;
    }
  }, []);

  const releaseLibraryPageStartupMutation = useCallback(() => {
    const staged = libraryPageStartupMutationRef.current;
    if (!staged) return;
    staged.notBefore = 0;
    if (libraryPageStartupSyncTimerRef.current !== null) {
      window.clearTimeout(libraryPageStartupSyncTimerRef.current);
      libraryPageStartupSyncTimerRef.current = null;
    }
  }, []);

  const promoteLibraryPageStartupMutation = useCallback((force = false): LibraryPageStateMutation | null => {
    const staged = libraryPageStartupMutationRef.current;
    if (!staged || (!force && Date.now() < staged.notBefore)) return null;
    const current = uiRef.current;
    if (
      staged.generation !== libraryPageNavigationGenerationRef.current
      || current?.view !== "library"
      || libraryPageRouteSignature(browseRouteFromSnapshot(current)) !== libraryPageRouteSignature(staged.route)
    ) {
      cancelLibraryPageStartupMutation();
      return null;
    }
    const mutation = buildLibraryPageMutation(staged.scopes, staged.route.catalogMode, { offset: staged.route.offset });
    libraryPageStartupMutationRef.current = null;
    if (libraryPageStartupSyncTimerRef.current !== null) {
      window.clearTimeout(libraryPageStartupSyncTimerRef.current);
      libraryPageStartupSyncTimerRef.current = null;
    }
    const memoryPending = compactLibraryPageMutations([...(libraryPagePendingRef.current || []), mutation]);
    const storedPending = enqueuePendingLibraryPageMutation(mutation);
    libraryPagePendingRef.current = compactLibraryPageMutations([...memoryPending, ...storedPending]);
    return mutation;
  }, [cancelLibraryPageStartupMutation]);

  const commitBrowseTransition = useCallback((value: BrowseRouteState, options: { replace?: boolean; scroll?: boolean; searchDraft?: string; previousSnapshot?: Partial<UiSnapshot> } = {}) => {
    const route = sanitizeBrowseRoute(value);
    const current = uiRef.current;
    if (!libraryPageApplyingRemoteRef.current) {
      libraryPageNavigationGenerationRef.current += 1;
      cancelLibraryPageStartupMutation();
    }
    if (current && !libraryPageApplyingRemoteRef.current) rememberBrowseScope(current);
    const draft = options.searchDraft ?? (current?.view === "search" && route.view === "search" ? current.searchDraft : route.searchQuery);
    const overrides: Partial<UiSnapshot> = {
      ...browseSnapshotOverrides(route, draft),
      detail: null,
      detailLoading: false,
      detailIntent: null,
      reader: null,
      readerLoading: false,
      readerIntent: null,
      scrollY: 0,
    };
    const next = captureUiSnapshot(overrides);
    rememberBrowseScope(next);
    const routeKey = browseRouteKey(route);
    const changed = !current
      || Boolean(current.detail || current.reader)
      || browseRouteKey(browseRouteFromSnapshot(current)) !== routeKey;
    if (options.replace) replaceUiSnapshot(routeKey, overrides);
    else pushUiSnapshot(routeKey, overrides, options.previousSnapshot);
    if (options.scroll !== false) window.scrollTo({ top: 0, behavior: "auto" });
    return changed;
  }, [cancelLibraryPageStartupMutation, captureUiSnapshot, pushUiSnapshot, rememberBrowseScope, replaceUiSnapshot]);

  const applyLibraryPageCanonicalState = useCallback((value: unknown, updateVisibleRoute = true): boolean => {
    const state = reconcileLibraryPageStates(value, libraryPageCanonicalRef.current);
    const scopes = libraryPageScopesFromState(state);
    if (!state || !scopes) return false;
    libraryPageCanonicalRef.current = state;
    libraryPageStateConfirmedRef.current = true;
    setLibraryPageStateConfirmed(true);
    writeCachedLibraryPageState(state);
    libraryPageScopesRef.current = replaceLibraryPageScopes(scopes);

    const current = uiRef.current;
    const remembered = browseScopesRef.current?.library;
    const routeSource = current?.view === "library"
      ? browseRouteFromSnapshot(current)
      : remembered || defaultBrowseRoute("library");
    const route = sanitizeBrowseRoute({
      ...routeSource,
      view: "library",
      sort: state.sort,
      offset: state.positions[routeSource.catalogMode].offset,
    });
    const browseScopes = browseScopesRef.current || {};
    browseScopes.library = route;
    browseScopesRef.current = browseScopes;
    persistBrowseScopes(browseScopes);
    libraryPageLastRouteSignatureRef.current = libraryPageRouteSignature(route);

    if (!updateVisibleRoute || current?.view !== "library") return true;
    if (current.detail || current.detailLoading || current.reader || current.readerLoading) {
      libraryPageDeferredStateRef.current = state;
      return true;
    }
    libraryPageDeferredStateRef.current = null;
    libraryPageApplyingRemoteRef.current = true;
    try {
      commitBrowseTransition(route, { replace: true, scroll: false });
    } finally {
      libraryPageApplyingRemoteRef.current = false;
    }
    return true;
  }, [commitBrowseTransition]);

  const flushLibraryPageState = useCallback((options: { keepalive?: boolean } = {}): Promise<LibraryPageState | null> => {
    if (libraryPageFlushRef.current) return libraryPageFlushRef.current;
    const task = (async () => {
      let canonical = libraryPageCanonicalRef.current;
      let singleMutationFallback = false;
      for (;;) {
        const pending = compactLibraryPageMutations(libraryPagePendingRef.current || []);
        if (!pending.length) {
          if (promoteLibraryPageStartupMutation()) {
            singleMutationFallback = false;
            continue;
          }
          break;
        }
        const delivery = singleMutationFallback ? pending.slice(0, 1) : pending;
        try {
          const response = singleMutationFallback
            ? await saveLibraryPageState(delivery[0]!, { keepalive: options.keepalive })
            : await saveLibraryPageStates(delivery, { keepalive: options.keepalive });
          const nextState = reconcileLibraryPageStates(response.state, libraryPageCanonicalRef.current);
          if (nextState) {
            canonical = nextState;
            libraryPageCanonicalRef.current = nextState;
            libraryPageStateConfirmedRef.current = true;
            setLibraryPageStateConfirmed(true);
            writeCachedLibraryPageState(nextState);
          } else {
            canonical = libraryPageCanonicalRef.current;
          }
          const expectedEventIDs = new Set(delivery.map((item) => item.event_id));
          const responseAcknowledged = Array.isArray(response.acknowledged_event_ids)
            ? new Set(response.acknowledged_event_ids.filter((eventID) => expectedEventIDs.has(eventID)))
            : null;
          if (!singleMutationFallback && (
            !responseAcknowledged
            || responseAcknowledged.size !== expectedEventIDs.size
            || [...expectedEventIDs].some((eventID) => !responseAcknowledged.has(eventID))
          )) break;
          const acknowledged = singleMutationFallback ? expectedEventIDs : responseAcknowledged!;
          const memoryRemaining = (libraryPagePendingRef.current || []).filter((item) => !acknowledged.has(item.event_id));
          let storedRemaining = pendingLibraryPageMutations();
          for (const eventID of acknowledged) storedRemaining = acknowledgePendingLibraryPageMutation(eventID);
          libraryPagePendingRef.current = compactLibraryPageMutations([...memoryRemaining, ...storedRemaining]);
        } catch (reason) {
          if (reason instanceof ApiError && reason.status === 400) {
            if (delivery.length > 1) {
              singleMutationFallback = true;
              continue;
            }
            const invalidEventID = delivery[0]!.event_id;
            const memoryRemaining = (libraryPagePendingRef.current || []).filter((item) => item.event_id !== invalidEventID);
            const storedRemaining = acknowledgePendingLibraryPageMutation(invalidEventID);
            const errorPayload = reason.payload && typeof reason.payload === "object"
              ? reason.payload as Record<string, unknown>
              : null;
            const rebased = errorPayload?.code === "future_timestamp"
              ? rebaseLibraryPageMutation(delivery[0], errorPayload.server_time, libraryPageCanonicalRef.current)
              : null;
            if (rebased) {
              const storedWithRebased = enqueuePendingLibraryPageMutation(rebased);
              libraryPagePendingRef.current = compactLibraryPageMutations([
                ...memoryRemaining,
                ...storedRemaining,
                rebased,
                ...storedWithRebased,
              ]);
            } else {
              libraryPagePendingRef.current = compactLibraryPageMutations([...memoryRemaining, ...storedRemaining]);
            }
            continue;
          }
          break;
        }
      }
      if (!(libraryPagePendingRef.current || []).length && !libraryPageStartupMutationRef.current && canonical) {
        applyLibraryPageCanonicalState(canonical);
      }
      return canonical;
    })().finally(() => {
      libraryPageFlushRef.current = null;
    });
    libraryPageFlushRef.current = task;
    return task;
  }, [applyLibraryPageCanonicalState, promoteLibraryPageStartupMutation]);

  const queueLibraryPageState = useCallback((routeValue: BrowseRouteState, scopesValue: LibraryPageScopes): LibraryPageStateMutation => {
    const route = sanitizeBrowseRoute(routeValue);
    const mutation = buildLibraryPageMutation(scopesValue, route.catalogMode, { offset: route.offset });
    const memoryPending = compactLibraryPageMutations([...(libraryPagePendingRef.current || []), mutation]);
    const storedPending = enqueuePendingLibraryPageMutation(mutation);
    libraryPagePendingRef.current = compactLibraryPageMutations([...memoryPending, ...storedPending]);
    if (libraryPageSyncTimerRef.current !== null) window.clearTimeout(libraryPageSyncTimerRef.current);
    libraryPageSyncTimerRef.current = window.setTimeout(() => {
      libraryPageSyncTimerRef.current = null;
      void flushLibraryPageState();
    }, LIBRARY_PAGE_SYNC_DELAY_MS);
    return mutation;
  }, [flushLibraryPageState]);

  const queueLibraryPageStartupState = useCallback((routeValue: BrowseRouteState, scopesValue: LibraryPageScopes) => {
    cancelLibraryPageStartupMutation();
    const route = sanitizeBrowseRoute(routeValue);
    libraryPageStartupMutationRef.current = {
      route,
      scopes: scopesValue,
      generation: libraryPageNavigationGenerationRef.current,
      notBefore: Date.now() + LIBRARY_PAGE_SYNC_DELAY_MS,
    };
    libraryPageStartupSyncTimerRef.current = window.setTimeout(() => {
      libraryPageStartupSyncTimerRef.current = null;
      void flushLibraryPageState().finally(() => {
        const staged = libraryPageStartupMutationRef.current;
        if (
          staged
          && Date.now() >= staged.notBefore
          && !(libraryPagePendingRef.current || []).length
          && libraryPageFlushRef.current === null
        ) {
          void flushLibraryPageState();
        }
      });
    }, LIBRARY_PAGE_SYNC_DELAY_MS);
  }, [cancelLibraryPageStartupMutation, flushLibraryPageState]);

  const applyExplicitLibraryPageStartupRoute = useCallback((canonical: LibraryPageState | null) => {
    const current = uiRef.current;
    const stillInStartupContext = current !== null
      && libraryPageStartupIntentActiveRef.current
      && libraryPageNavigationGenerationRef.current === libraryPageStartupGenerationRef.current
      && current.view === "library"
      && !current.detail
      && !current.detailLoading
      && !current.reader
      && !current.readerLoading;
    if (!stillInStartupContext) {
      libraryPageStartupIntentActiveRef.current = false;
      libraryPageDeferredStartupIntentRef.current = false;
      if (canonical) applyLibraryPageCanonicalState(canonical, false);
      return;
    }
    const explicitParameters = initialLibraryPageParametersRef.current;
    const remoteScopes = libraryPageScopesFromState(canonical);
    const resolvedSort = explicitParameters.sort ? initialBrowse.sort : canonical?.sort || initialBrowse.sort;
    const resolvedOffset = explicitParameters.offset
      ? initialBrowse.offset
      : canonical?.sort === resolvedSort
        ? canonical.positions[initialBrowse.catalogMode].offset
        : 0;
    const route = sanitizeBrowseRoute({ ...initialBrowse, sort: resolvedSort, offset: resolvedOffset });
    const baseScopes: LibraryPageScopes = remoteScopes?.sort === resolvedSort
      ? remoteScopes
      : { sort: resolvedSort, offsets: { all: 0, doujin: 0, series: 0 } };
    const scopes = replaceLibraryPageScopes(rememberLibraryPageScope(baseScopes, route));
    libraryPageScopesRef.current = scopes;
    libraryPageLastRouteSignatureRef.current = libraryPageRouteSignature(route);
    libraryPageDeferredStartupIntentRef.current = false;
    libraryPageStartupIntentActiveRef.current = false;
    libraryPageApplyingRemoteRef.current = true;
    try {
      commitBrowseTransition(route, { replace: true, scroll: false });
    } finally {
      libraryPageApplyingRemoteRef.current = false;
    }
    queueLibraryPageStartupState(route, scopes);
  }, [applyLibraryPageCanonicalState, commitBrowseTransition, initialBrowse, queueLibraryPageStartupState]);

  const initialPageRead = useRef(false);
  const refreshLibraryPageState = useCallback((): Promise<boolean> => {
    if (initialPageRead.current) return Promise.resolve(false);
    if (libraryPageRefreshRef.current) return libraryPageRefreshRef.current;
    const task = (async () => {
      if ((libraryPagePendingRef.current || []).length || libraryPageStartupMutationRef.current) {
        await flushLibraryPageState();
        if ((libraryPagePendingRef.current || []).length || libraryPageStartupMutationRef.current) return false;
      }
      try {
        const response = await getLibraryPageState({ signal: AbortSignal.timeout(10_000) });
        const state = parseLibraryPageState(response.state);
        // A local navigation may have been queued while this GET was in flight.
        // Let that newer event flush instead of briefly replacing it with stale remote state.
        if ((libraryPagePendingRef.current || []).length || libraryPageStartupMutationRef.current) return false;
        libraryPageStateConfirmedRef.current = true;
        setLibraryPageStateConfirmed(true);
        if (!state) {
          libraryPageCanonicalRef.current = null;
          clearCachedLibraryPageState();
          libraryPageLastRouteSignatureRef.current = "";
        }
        if (libraryPageDeferredStartupIntentRef.current) {
          applyExplicitLibraryPageStartupRoute(state);
        } else if (state) {
          applyLibraryPageCanonicalState(state);
        }
        return true;
      } catch {
        // The current origin-local page remains available until shared state can be read again.
        return false;
      }
    })().finally(() => {
      libraryPageRefreshRef.current = null;
    });
    libraryPageRefreshRef.current = task;
    return task;
  }, [applyExplicitLibraryPageStartupRoute, applyLibraryPageCanonicalState, flushLibraryPageState]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    let displayTimer: number | undefined;
    let active = true;
    let startupRetryTimer: number | null = null;
    const hydrate = async () => {
      const explicitParameters = initialLibraryPageParametersRef.current;
      const explicit = initialBrowse.view === "library" && (explicitParameters.offset || explicitParameters.sort);
      const explicitFullySpecified = explicitParameters.offset && explicitParameters.sort;
      const deferExplicitStartupRoute = () => {
        libraryPageDeferredStartupIntentRef.current = true;
        libraryPageLastRouteSignatureRef.current = libraryPageRouteSignature(initialBrowse);
      };
      if ((libraryPagePendingRef.current || []).length) {
        if (initialBrowse.view === "library") {
          libraryPageLastRouteSignatureRef.current = libraryPageRouteSignature(initialBrowse);
        }
        if (libraryPageSyncTimerRef.current !== null) {
          window.clearTimeout(libraryPageSyncTimerRef.current);
          libraryPageSyncTimerRef.current = null;
        }
        const flushTask = flushLibraryPageState();
        if (!explicit) {
          if (active) setLibraryPageStateReady(true);
          await flushTask;
          window.clearTimeout(timeout);
          return;
        }
        let pendingWaitTimer: number | null = null;
        const canonical = await Promise.race([
          flushTask,
          new Promise<null>((resolve) => {
            pendingWaitTimer = window.setTimeout(() => resolve(null), LIBRARY_PAGE_HYDRATION_TIMEOUT_MS);
          }),
        ]);
        if (pendingWaitTimer !== null) window.clearTimeout(pendingWaitTimer);
        if (active) {
          const resolvedCanonical = canonical || libraryPageCanonicalRef.current;
          if (resolvedCanonical || libraryPageStateConfirmedRef.current || explicitFullySpecified) {
            applyExplicitLibraryPageStartupRoute(resolvedCanonical);
          } else {
            deferExplicitStartupRoute();
          }
          setLibraryPageStateReady(true);
        }
        window.clearTimeout(timeout);
        return;
      }
      // Display the remembered shelf without manufacturing a page turn. Keep
      // the original read alive so a late server position can still win.
      initialPageRead.current = true;
      displayTimer = window.setTimeout(() => {
        if (active) setLibraryPageStateReady(true);
      }, initialBrowse.offset > 0 && !explicit ? 700 : LIBRARY_PAGE_HYDRATION_TIMEOUT_MS);
      try {
        const response = await getLibraryPageState({ signal: controller.signal });
        if (!active) return;
        const state = parseLibraryPageState(response.state);
        libraryPageStateConfirmedRef.current = true;
        setLibraryPageStateConfirmed(true);
        if (state) {
          libraryPageCanonicalRef.current = state;
          writeCachedLibraryPageState(state);
        } else {
          libraryPageCanonicalRef.current = null;
          clearCachedLibraryPageState();
        }
        if (explicit) {
          applyExplicitLibraryPageStartupRoute(state);
          return;
        }
        if (!state) return;
        applyLibraryPageCanonicalState(state);
      } catch {
        if (!active) return;
        // A failed/slow read is not proof that the server has no state. Mark the
        // current route as observed so merely opening an old local page cannot overwrite it.
        if (explicit) {
          if (libraryPageCanonicalRef.current || explicitFullySpecified) {
            applyExplicitLibraryPageStartupRoute(libraryPageCanonicalRef.current);
          } else {
            deferExplicitStartupRoute();
          }
        } else if (initialBrowse.view === "library") {
          libraryPageLastRouteSignatureRef.current = libraryPageRouteSignature(initialBrowse);
        }
        startupRetryTimer = window.setTimeout(() => {
          startupRetryTimer = null;
          if (active) void refreshLibraryPageState();
        }, LIBRARY_PAGE_SYNC_DELAY_MS + 350);
      } finally {
        window.clearTimeout(timeout);
        window.clearTimeout(displayTimer);
        if (active) {
          initialPageRead.current = false;
          setLibraryPageStateReady(true);
        }
      }
    };
    void hydrate();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      initialPageRead.current = false;
      window.clearTimeout(displayTimer);
      if (startupRetryTimer !== null) window.clearTimeout(startupRetryTimer);
      controller.abort();
    };
  }, [applyExplicitLibraryPageStartupRoute, applyLibraryPageCanonicalState, flushLibraryPageState, initialBrowse, refreshLibraryPageState]);

  useEffect(() => {
    if (!libraryPageStateReady || !libraryPageStateConfirmed || !libraryPageDeferredStartupIntentRef.current) return;
    applyExplicitLibraryPageStartupRoute(libraryPageCanonicalRef.current);
  }, [applyExplicitLibraryPageStartupRoute, libraryPageStateConfirmed, libraryPageStateReady]);

  useEffect(() => {
    const previousView = libraryPagePreviousViewRef.current;
    libraryPagePreviousViewRef.current = view;
    if (!libraryPageStateReady || view !== "library" || previousView === "library") return undefined;
    let active = true;
    libraryPageEntryRefreshRef.current = true;
    setLibraryPageEntryRefreshing(true);
    void refreshLibraryPageState().then((confirmed) => {
      if (!active || confirmed) return;
      libraryPageStateConfirmedRef.current = false;
      setLibraryPageStateConfirmed(false);
    }).finally(() => {
      if (!active) return;
      libraryPageEntryRefreshRef.current = false;
      setLibraryPageEntryRefreshing(false);
    });
    return () => {
      active = false;
      libraryPageEntryRefreshRef.current = false;
      setLibraryPageEntryRefreshing(false);
    };
  }, [libraryPageStateReady, refreshLibraryPageState, view]);

  useEffect(() => {
    if (!libraryPageStateReady || view !== "library") return;
    if (detail || detailLoading || reader || readerLoading) return;
    if (libraryPageEntryRefreshRef.current) return;
    if (!libraryPageStateConfirmedRef.current && !(libraryPagePendingRef.current || []).length) {
      void refreshLibraryPageState();
      return;
    }
    const route = uiRef.current ? browseRouteFromSnapshot(uiRef.current) : defaultBrowseRoute("library");
    const signature = libraryPageRouteSignature(route);
    if (libraryPageLastRouteSignatureRef.current === signature) return;
    libraryPageLastRouteSignatureRef.current = signature;
    const scopes = persistLibraryPageScopes(rememberLibraryPageScope(
      libraryPageScopesRef.current || storedLibraryPageScopes(route.sort, true),
      route,
    ), route.catalogMode);
    libraryPageScopesRef.current = scopes;
    queueLibraryPageState(route, scopes);
  }, [catalogMode, detail, detailLoading, libraryPageEntryRefreshing, libraryPageStateConfirmed, libraryPageStateReady, offset, queueLibraryPageState, reader, readerLoading, refreshLibraryPageState, sort, view]);

  useEffect(() => {
    const state = libraryPageDeferredStateRef.current;
    if (!libraryPageStateReady || !state || view !== "library") return;
    if (detail || detailLoading || reader || readerLoading) return;
    applyLibraryPageCanonicalState(state);
  }, [applyLibraryPageCanonicalState, detail, detailLoading, libraryPageStateReady, reader, readerLoading, view]);

  useEffect(() => {
    if (!libraryPageStateReady) return undefined;
    let followupTimer: number | null = null;
    let refreshSequence = 0;
    const refresh = () => {
      const sequence = ++refreshSequence;
      void refreshLibraryPageState().finally(() => {
        if (sequence !== refreshSequence || document.visibilityState !== "visible") return;
        if (followupTimer !== null) window.clearTimeout(followupTimer);
        followupTimer = window.setTimeout(() => {
          followupTimer = null;
          if (document.visibilityState === "visible") void refreshLibraryPageState();
        }, LIBRARY_PAGE_SYNC_DELAY_MS + 350);
      });
    };
    const stopScheduledSync = () => {
      refreshSequence += 1;
      if (followupTimer !== null) {
        window.clearTimeout(followupTimer);
        followupTimer = null;
      }
      if (libraryPageSyncTimerRef.current !== null) {
        window.clearTimeout(libraryPageSyncTimerRef.current);
        libraryPageSyncTimerRef.current = null;
      }
    };
    const flushWhenHidden = () => {
      stopScheduledSync();
      releaseLibraryPageStartupMutation();
      void flushLibraryPageState({ keepalive: true });
    };
    const flushOnPageHide = () => {
      stopScheduledSync();
      promoteLibraryPageStartupMutation(true);
      const pending = compactLibraryPageMutations(libraryPagePendingRef.current || []);
      // Send one self-contained snapshot even if a previous flush is in flight.
      // The server orders/idempotently merges the whole batch; localStorage remains
      // as a retry journal because a pagehide response cannot be relied upon for ACK.
      if (pending.length) void saveLibraryPageStates(pending, { keepalive: true });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
      else flushWhenHidden();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flushOnPageHide);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flushOnPageHide);
      if (followupTimer !== null) window.clearTimeout(followupTimer);
    };
  }, [flushLibraryPageState, libraryPageStateReady, promoteLibraryPageStartupMutation, refreshLibraryPageState, releaseLibraryPageStartupMutation]);

  useEffect(() => () => {
    if (libraryPageSyncTimerRef.current !== null) window.clearTimeout(libraryPageSyncTimerRef.current);
  }, []);

  const requestHistoryBack = useCallback((fallback: () => void) => {
    if (historyNavigatingRef.current) return;
    const entry = historyEntriesRef.current.get(historyCurrentRef.current);
    if (historyReadyRef.current && entry?.parent !== null && entry?.parent !== undefined) {
      historyNavigatingRef.current = true;
      window.history.back();
      return;
    }
    fallback();
  }, []);

  const closeDetail = useCallback(() => {
    const current = uiRef.current;
    if (detailHasUnsavedNote(current?.detail || null, current?.noteDraft || "")) {
      setToast({ message: tr("私人备注尚未保存。请先保存，或在备注区撤销修改后再关闭。", "Your private note has not been saved. Save it or undo the draft before closing.", "非公開メモはまだ保存されていません。保存するか、下書きを元に戻してから閉じてください。") });
      return;
    }
    detailLoadAbortRef.current?.abort();
    detailLoadAbortRef.current = null;
    detailProgressReadRef.current?.controller.abort();
    detailProgressReadRef.current = null;
    requestHistoryBack(() => {
      detailSessionRef.current += 1;
      setDetailLoading(false);
      setDetailIntent(null);
      setDetail(null);
    });
  }, [requestHistoryBack]);

  const cancelReaderRequests = useCallback((options: { preservePageCache?: boolean } = {}) => {
    readerLoadAbortRef.current?.abort();
    readerLoadAbortRef.current = null;
    readerPageAbortRef.current?.abort();
    readerPageAbortRef.current = null;
    if (readerScrollTimerRef.current !== null) window.clearTimeout(readerScrollTimerRef.current);
    if (readerResizeTimerRef.current !== null) window.clearTimeout(readerResizeTimerRef.current);
    if (readerChromeTimerRef.current !== null) window.clearTimeout(readerChromeTimerRef.current);
    if (readerSuppressClickTimerRef.current !== null) window.clearTimeout(readerSuppressClickTimerRef.current);
    readerScrollTimerRef.current = null;
    pendingScrollRef.current = null;
    readerResizeTimerRef.current = null;
    readerChromeTimerRef.current = null;
    readerPointerMoveAtRef.current = 0;
    readerSuppressClickTimerRef.current = null;
    readerSuppressClickRef.current = false;
    if (readerPrefetchTimerRef.current !== null) window.clearTimeout(readerPrefetchTimerRef.current);
    readerPrefetchTimerRef.current = null;
    readerDisplayedImagePlanRef.current = null;
    readerPrefetchPlanRef.current = null;
    readerScrollGeometryRef.current = null;
    readerResizeAnchorRef.current = null;
    readerImageCacheKeyRef.current = "";
    readerImageURLRef.current = "";
    readerPageCacheRef.current?.setPinnedKey("");
    if (!options.preservePageCache) readerPageCacheRef.current?.clear();
  }, []);

  const readerWithLiveScroll = useCallback((current: ReaderState): ReaderState => {
    const stage = readerStageRef.current;
    if (!stage || current.restoreScroll || !readerStageImageReady(stage, current)
      || !readerUsesScrollableWidthLayout(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight)) return current;
    const liveGeometry = readerStageScrollGeometry(stage);
    const previousGeometry = readerScrollGeometryRef.current;
    readerScrollGeometryRef.current = readerScrollGeometryBeforeResize(previousGeometry, liveGeometry);
    const pending = pendingScrollRef.current;
    return {
      ...current,
      readAt: pending?.base === current.readAt ? pending.readAt : current.readAt,
      stageScrollTop: Math.max(0, Math.round(liveGeometry.scrollTop)),
      stageScrollLeft: Math.max(0, Math.round(liveGeometry.scrollLeft)),
    };
  }, []);

  const closeReader = useCallback(() => {
    const current = uiRef.current?.reader;
    if (current) void persistReaderRef.current(readerWithLiveScroll(current), { silent: true });
    if (readerCatalogRefreshNeededRef.current) {
      readerCatalogRefreshNeededRef.current = false;
      setCatalogRevision((revision) => revision + 1);
    }
    if (readerFavoritesRefreshNeededRef.current) {
      readerFavoritesRefreshNeededRef.current = false;
      setFavoritesRevision((revision) => revision + 1);
    }
    cancelReaderRequests();
    requestHistoryBack(() => {
      readerSessionRef.current += 1;
      setReaderLoading(false);
      setReaderIntent(null);
      setReader(null);
    });
  }, [cancelReaderRequests, readerWithLiveScroll, requestHistoryBack]);

  const collapseToNearestView = useCallback(() => {
    let entryID = historyCurrentRef.current;
    let steps = 0;
    const currentEntry = historyEntriesRef.current.get(entryID);
    if (currentEntry?.routeKey.startsWith("resolved:") && currentEntry.parent !== null) {
      entryID = currentEntry.parent;
      steps = 1;
    }
    while (steps < 30) {
      const entry = historyEntriesRef.current.get(entryID);
      if (!entry) break;
      if (!entry.snapshot.detail && !entry.snapshot.detailLoading && !entry.snapshot.detailIntent && !entry.snapshot.reader && !entry.snapshot.readerLoading && !entry.snapshot.readerIntent) {
        if (steps > 0) {
          historyNavigatingRef.current = true;
          window.history.go(-steps);
        }
        return;
      }
      if (entry.parent === null) break;
      entryID = entry.parent;
      steps += 1;
    }
    replaceUiSnapshot(`view:${view}`, { detail: null, detailLoading: false, detailIntent: null, reader: null, readerLoading: false, readerIntent: null });
  }, [replaceUiSnapshot, view]);

  const goToNearestView = useCallback(() => {
    if (historyNavigatingRef.current || historyBouncingRef.current) {
      historyPendingCollapseRef.current = true;
      return;
    }
    collapseToNearestView();
  }, [collapseToNearestView]);

  const retireFailedHistoryEntry = useCallback((entryID: number, layer: "detail" | "reader") => {
    const entry = historyEntriesRef.current.get(entryID);
    if (!entry) return;
    const snapshot = layer === "detail"
      ? { ...entry.snapshot, detail: null, detailLoading: false, detailIntent: null }
      : { ...entry.snapshot, reader: null, readerLoading: false, readerIntent: null };
    entry.routeKey = `failed:${entry.routeKey}:${Date.now()}`;
    entry.snapshot = snapshot;
    if (historyCurrentRef.current === entryID) uiRef.current = snapshot;
  }, []);

  const returnToMy = useCallback(() => {
    const current = historyEntriesRef.current.get(historyCurrentRef.current);
    const parent = current?.parent === null || current?.parent === undefined ? null : historyEntriesRef.current.get(current.parent);
    if (parent?.snapshot.view === "my" && !parent.snapshot.detail && !parent.snapshot.reader) {
      requestHistoryBack(() => undefined);
      return;
    }
    commitBrowseTransition(browseScopesRef.current?.my || defaultBrowseRoute("my"), { replace: true });
  }, [commitBrowseTransition, requestHistoryBack]);

  useEffect(() => {
    const previousScrollRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    if (!historyReadyRef.current) {
      const guard: UiHistoryMarker = { bmangaV2: 1, session: historySessionRef.current, entry: -1, position: -1, guard: 1 };
      const marker: UiHistoryMarker = { bmangaV2: 1, session: historySessionRef.current, entry: 0, position: 0 };
      const snapshot = captureUiSnapshot();
      const href = serializeBrowseURL(window.location.href, browseRouteFromSnapshot(snapshot));
      historyEntriesRef.current.set(0, { parent: null, position: 0, routeKey: browseRouteKey(browseRouteFromSnapshot(snapshot)), snapshot });
      const existing = recordValue(window.history.state) as Partial<UiHistoryMarker>;
      if (existing.bmangaV2 === 1) {
        window.history.replaceState(marker, "", href);
      } else {
        window.history.replaceState(guard, "", href);
        window.history.pushState(marker, "", href);
      }
      historyPositionRef.current = 0;
      historyReadyRef.current = true;
    }
    const onPopState = (event: PopStateEvent) => {
      if (libraryPageStartupIntentActiveRef.current) libraryPageNavigationGenerationRef.current += 1;
      const marker = recordValue(event.state) as Partial<UiHistoryMarker>;
      const knownMarker = marker.bmangaV2 === 1
        && marker.session === historySessionRef.current
        && typeof marker.entry === "number"
        && typeof marker.position === "number"
        && (marker.guard === 1 || historyEntriesRef.current.has(marker.entry));
      if (!knownMarker) {
        if (window.location.pathname !== "/v2" && !window.location.pathname.startsWith("/v2/")) return;
        const current = historyEntriesRef.current.get(historyCurrentRef.current);
        if (current) {
          current.snapshot = captureUiSnapshot();
          if (current.snapshot.reader) void persistReaderRef.current(readerWithLiveScroll(current.snapshot.reader), { silent: true });
        }
        cancelReaderRequests();
        detailSessionRef.current += 1;
        readerSessionRef.current += 1;
        const route = parseBrowseURL(window.location.href);
        const recovered = captureUiSnapshot({
          ...browseSnapshotOverrides(route),
          detail: null,
          detailLoading: false,
          detailIntent: null,
          reader: null,
          readerLoading: false,
          readerIntent: null,
          scrollY: 0,
        });
        const entry = historyNextRef.current + 1;
        const position = typeof marker.position === "number" ? marker.position : historyPositionRef.current - 1;
        historyNextRef.current = entry;
        historyCurrentRef.current = entry;
        historyPositionRef.current = position;
        historyEntriesRef.current.set(entry, { parent: null, position, routeKey: browseRouteKey(route), snapshot: recovered });
        historyNavigatingRef.current = false;
        const active: UiHistoryMarker = { bmangaV2: 1, session: historySessionRef.current, entry, position };
        window.history.replaceState(active, "", serializeBrowseURL(window.location.href, route));
        applyUiSnapshot(recovered);
        window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "auto" }));
        return;
      }
      const markerEntry = marker.entry as number;
      const markerPosition = marker.position as number;
      const flushPendingCollapse = () => {
        if (!historyPendingCollapseRef.current) return;
        historyPendingCollapseRef.current = false;
        window.queueMicrotask(goToNearestView);
      };
      if (historyBouncingRef.current) {
        const expected = historyBounceExpectedRef.current;
        if (expected && markerEntry === expected.entry && markerPosition === expected.position) {
          historyBouncingRef.current = false;
          historyBounceExpectedRef.current = null;
          historyNavigatingRef.current = false;
          flushPendingCollapse();
          return;
        }
        if (expected) {
          const correction = expected.position - markerPosition;
          if (correction !== 0) {
            window.history.go(correction);
            return;
          }
        }
        historyBouncingRef.current = false;
        historyBounceExpectedRef.current = null;
        historyNavigatingRef.current = false;
        return;
      }
      const current = historyEntriesRef.current.get(historyCurrentRef.current);
      const target = marker.guard === 1 ? historyEntriesRef.current.get(0) : historyEntriesRef.current.get(markerEntry);
      if (!target || !current) {
        historyNavigatingRef.current = false;
        return;
      }
      historyNavigatingRef.current = true;
      current.snapshot = captureUiSnapshot();
      const currentDetailID = current.snapshot.detail?.kind === "work"
        ? current.snapshot.detail.data.work.candidate_id
        : current.snapshot.detail?.data.series.group_id;
      const targetDetailID = target.snapshot.detail?.kind === "work"
        ? target.snapshot.detail.data.work.candidate_id
        : target.snapshot.detail?.data.series.group_id;
      const closesDirtyDetail = Boolean(
        currentDetailID
        && currentDetailID !== targetDetailID
        && detailHasUnsavedNote(current.snapshot.detail, current.snapshot.noteDraft),
      );
      const closesBusyDetail = Boolean(currentDetailID && currentDetailID !== targetDetailID && (noteSavingRef.current || favoriteSavingRef.current.has(currentDetailID)));
      if (closesBusyDetail || closesDirtyDetail) {
        if (closesDirtyDetail) setToast({ message: tr("私人备注尚未保存。请先保存，或在备注区撤销修改后再离开。", "Your private note has not been saved. Save it or undo the draft before leaving.", "非公開メモはまだ保存されていません。保存するか、下書きを元に戻してから移動してください。") });
        const returnDistance = historyPositionRef.current - markerPosition;
        if (returnDistance === 0) {
          const active: UiHistoryMarker = {
            bmangaV2: 1,
            session: historySessionRef.current,
            entry: historyCurrentRef.current,
            position: historyPositionRef.current,
          };
          window.history.replaceState(active, "", serializeBrowseURL(window.location.href, browseRouteFromSnapshot(current.snapshot)));
          historyNavigatingRef.current = false;
          return;
        }
        historyBouncingRef.current = true;
        historyBounceExpectedRef.current = { entry: historyCurrentRef.current, position: historyPositionRef.current };
        window.history.go(returnDistance);
        return;
      }
      if (marker.guard === 1) {
        const active: UiHistoryMarker = { bmangaV2: 1, session: historySessionRef.current, entry: 0, position: 0 };
        if (current.snapshot.reader && (!target.snapshot.reader || target.snapshot.reader.item.candidate_id !== current.snapshot.reader.item.candidate_id)) {
          void persistReaderRef.current(readerWithLiveScroll(current.snapshot.reader), { silent: true });
        }
        cancelReaderRequests();
        detailSessionRef.current += 1;
        readerSessionRef.current += 1;
        historyCurrentRef.current = 0;
        historyPositionRef.current = 0;
        historyNavigatingRef.current = false;
        applyUiSnapshot(target.snapshot);
        window.history.pushState(active, "", serializeBrowseURL(window.location.href, browseRouteFromSnapshot(target.snapshot)));
        window.requestAnimationFrame(() => window.scrollTo({ top: target.snapshot.scrollY || 0, behavior: "auto" }));
        flushPendingCollapse();
        return;
      }
      if (current.snapshot.reader && (!target.snapshot.reader || target.snapshot.reader.item.candidate_id !== current.snapshot.reader.item.candidate_id)) {
        void persistReaderRef.current(readerWithLiveScroll(current.snapshot.reader), { silent: true });
      }
      cancelReaderRequests();
      detailSessionRef.current += 1;
      readerSessionRef.current += 1;
      historyCurrentRef.current = markerEntry;
      historyPositionRef.current = markerPosition;
      const restoredSnapshot = target.snapshot.reader
        ? {
          ...target.snapshot,
          reader: null,
          readerLoading: true,
          readerIntent: {
            item: target.snapshot.reader.item,
            seriesID: target.snapshot.reader.seriesID,
            nextItem: target.snapshot.reader.nextItem,
          },
        }
        : target.snapshot;
      target.snapshot = restoredSnapshot;
      applyUiSnapshot(restoredSnapshot);
      historyNavigatingRef.current = false;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: target.snapshot.scrollY, behavior: "auto" });
        if (target.snapshot.detailLoading && target.snapshot.detailIntent) {
          resumeDetailRef.current(target.snapshot.detailIntent, marker.entry as number);
        }
        if (target.snapshot.readerLoading && target.snapshot.readerIntent) {
          resumeReaderRef.current(target.snapshot.readerIntent.item, target.snapshot.readerIntent.requestedIndex, marker.entry as number, target.snapshot.readerIntent);
        }
      });
      flushPendingCollapse();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.history.scrollRestoration = previousScrollRestoration;
      window.removeEventListener("popstate", onPopState);
    };
  }, [applyUiSnapshot, cancelReaderRequests, captureUiSnapshot, goToNearestView, readerWithLiveScroll]);

  useEffect(() => {
    if (!historyReadyRef.current) return;
    const current = historyEntriesRef.current.get(historyCurrentRef.current);
    if (!current) return;
    current.snapshot = captureUiSnapshot();
  }, [captureUiSnapshot, catalogMode, detail, detailIntent, detailLoading, discoverMode, favoritesOffset, noteDraft, offset, reader, readerIntent, readerLoading, searchDraft, searchQuery, sort, view]);

  useEffect(() => {
    if (!historyReadyRef.current) return;
    const current = historyEntriesRef.current.get(historyCurrentRef.current);
    if (!current) return;
    const snapshot = captureUiSnapshot();
    current.snapshot = snapshot;
    rememberBrowseScope(snapshot);
    const marker: UiHistoryMarker = {
      bmangaV2: 1,
      session: historySessionRef.current,
      entry: historyCurrentRef.current,
      position: historyPositionRef.current,
    };
    window.history.replaceState(marker, "", serializeBrowseURL(window.location.href, browseRouteFromSnapshot(snapshot)));
  }, [captureUiSnapshot, catalogMode, discoverMode, favoritesOffset, offset, rememberBrowseScope, searchQuery, sort, view]);

  useEffect(() => {
    if (view !== "home" && view !== "my") return undefined;
    const controller = new AbortController();
    if (view === "home") {
      setContinueLoading(true);
      setContinueError("");
      setRecentLoading(true);
      setRecentError("");
      getContinueTarget({ signal: controller.signal })
        .then((data) => {
          setContinueTarget(data.target || null);
        })
        .catch((reason) => {
          if (reason?.name !== "AbortError") setContinueError(apiErrorText(reason, locale));
        })
        .finally(() => {
          if (!controller.signal.aborted) setContinueLoading(false);
        });
      getShelf({ limit: HOME_RECENT_LIMIT, offset: 0, sort: "added_desc" }, { signal: controller.signal })
        .then((shelfData) => {
          setRecent(shelfData.items || []);
          setRecentTotal(numberValue(shelfData.total, shelfData.items?.length || 0));
        })
        .catch((reason) => {
          if (reason?.name !== "AbortError") setRecentError(apiErrorText(reason, locale));
        })
        .finally(() => {
          if (!controller.signal.aborted) setRecentLoading(false);
        });
    } else {
      setHistoryLoading(true);
      setHistoryError("");
      getReadingHistory({ limit: MY_HISTORY_LIMIT }, { signal: controller.signal })
        .then((historyData) => {
          setHistory(historyData.items || []);
        })
        .catch((reason) => {
          if (reason?.name !== "AbortError") setHistoryError(apiErrorText(reason, locale));
        })
        .finally(() => {
          if (!controller.signal.aborted) setHistoryLoading(false);
        });
    }
    return () => controller.abort();
  }, [dataRevision, locale, view]);

  useEffect(() => {
    if (view !== "library" && view !== "search") return;
    if (view === "library" && !libraryPageStateReady) return;
    const session = catalogRequestRef.current + 1;
    catalogRequestRef.current = session;
    if (view === "search" && !searchQuery.trim()) {
      setCatalog([]);
      setCatalogTotal(0);
      setCatalogDisplayScopeID("");
      setCatalogDisplayOffset(-1);
      setCatalogError("");
      setCatalogSettledKey("");
      setCatalogLoading(false);
      return () => {
        if (catalogRequestRef.current === session) catalogRequestRef.current += 1;
      };
    }
    const scope = catalogCacheScope;
    if (!scope) return;
    const cacheKey = catalogPageCacheKey(scope, offset);

    const routeIsCurrent = () => {
      if (catalogRequestRef.current !== session) return false;
      const active = uiRef.current;
      return Boolean(active
        && active.view === view
        && active.offset === offset
        && active.catalogMode === catalogMode
        && active.sort === sort
        && (view !== "search" || active.searchQuery === searchQuery));
    };
    const requestCatalogPage = (requestOffset: number, signal: AbortSignal) => {
      const query = { limit: PAGE_SIZE, offset: requestOffset, sort, q: view === "search" ? searchQuery : "" };
      return catalogMode === "doujin"
        ? getWorks({ ...query, type: "doujin" }, { signal })
        : catalogMode === "series"
          ? getSeries(query, { signal })
          : getShelf(query, { signal });
    };
    const fetchAndCachePage = (requestOffset: number, signal: AbortSignal) => requestCatalogPage(requestOffset, signal)
      .then((data) => mergeCatalogResponse<CatalogItem>(catalogPageCacheRef.current, scope, requestOffset, data));
    const prefetchAdjacent = (pageData: CatalogPage<CatalogItem>) => {
      for (const nextOffset of adjacentCatalogOffsets(scope, pageData)) {
        const nextKey = catalogPageCacheKey(scope, nextOffset);
        if (catalogPageCacheRef.current.has(nextKey) || catalogPrefetchRef.current.has(nextKey)) continue;
        while (catalogPrefetchRef.current.size >= CATALOG_PREFETCH_LIMIT) {
          const oldest = catalogPrefetchRef.current.entries().next().value as [string, CatalogPrefetchEntry] | undefined;
          if (!oldest) break;
          oldest[1].controller.abort();
          catalogPrefetchRef.current.delete(oldest[0]);
        }
        const prefetchController = new AbortController();
        const prefetchPromise = fetchAndCachePage(nextOffset, prefetchController.signal)
          .then((result) => {
            if (!result.exact) return null;
            warmCatalogCovers(result.page.items);
            return result.page;
          })
          .catch(() => null)
          .finally(() => {
            if (catalogPrefetchRef.current.get(nextKey)?.controller === prefetchController) {
              catalogPrefetchRef.current.delete(nextKey);
            }
          });
        catalogPrefetchRef.current.set(nextKey, {
          scopeKey: catalogCacheScopeID,
          controller: prefetchController,
          promise: prefetchPromise,
        });
      }
    };
    const applyPage = (pageData: CatalogPage<CatalogItem>) => {
      if (!routeIsCurrent()) return;
      setCatalogTotal(pageData.total);
      setCatalogSettledKey(catalogRequestKey);
      if (offset !== pageData.offset) {
        const active = uiRef.current;
        const current = active ? browseRouteFromSnapshot(active) : defaultBrowseRoute(view);
        commitBrowseTransition(sanitizeBrowseRoute({ ...current, offset: pageData.offset }), { replace: true, scroll: false });
        return;
      }
      setCatalog(pageData.items);
      setCatalogDisplayScopeID(catalogCacheScopeID);
      setCatalogDisplayOffset(pageData.offset);
      prefetchAdjacent(pageData);
    };

    setCatalogError("");
    const cached = catalogPageCacheRef.current.get(cacheKey);
    if (cached) {
      setCatalogLoading(false);
      applyPage(cached);
      return () => {
        if (catalogRequestRef.current === session) catalogRequestRef.current += 1;
      };
    }

    setCatalogLoading(true);
    const controller = new AbortController();
    const activeRequest: CatalogActiveRequest = { session, controller };
    catalogActiveRequestRef.current = activeRequest;
    const prefetched = catalogPrefetchRef.current.get(cacheKey);
    const request = prefetched
      ? prefetched.promise.then((pageData) => pageData || fetchAndCachePage(offset, controller.signal).then((result) => result.page))
      : fetchAndCachePage(offset, controller.signal).then((result) => result.page);
    request
      .then(applyPage)
      .catch((reason) => {
        if (catalogRequestRef.current === session && reason?.name !== "AbortError") {
          setCatalogError(apiErrorText(reason, locale));
          setCatalogSettledKey(catalogRequestKey);
        }
      })
      .finally(() => {
        if (catalogActiveRequestRef.current === activeRequest) catalogActiveRequestRef.current = null;
        if (catalogRequestRef.current === session) setCatalogLoading(false);
      });
    return () => {
      controller.abort();
      if (catalogActiveRequestRef.current === activeRequest) catalogActiveRequestRef.current = null;
      if (catalogRequestRef.current === session) catalogRequestRef.current += 1;
    };
  }, [catalogCacheScopeID, catalogMode, catalogRequestKey, catalogRevision, commitBrowseTransition, dataRevision, libraryPageStateReady, locale, offset, searchQuery, sort, view, warmCatalogCovers]);

  useEffect(() => {
    if (view !== "discover") return;
    const controller = new AbortController();
    const session = discoverRequestRef.current + 1;
    const requestPlan = planDiscoverRequest(discoverMode, dataRevision, discoverAuxiliaryRevisionRef.current);
    discoverRequestRef.current = session;
    setDiscoverLoading(true);
    setDiscoverError("");
    setDiscoverErrorKind("batch");
    getDiscover(requestPlan.query, { signal: controller.signal })
      .then((data) => {
        if (discoverRequestRef.current !== session || uiRef.current?.view !== "discover" || discoverModeRef.current !== discoverMode) return;
        setDiscover((current) => mergeDiscoverPayload(current, data));
        if (requestPlan.includeAuxiliary && hasDiscoverAuxiliary(data)) {
          discoverAuxiliaryRevisionRef.current = dataRevision;
        }
      })
      .catch((reason) => {
        if (discoverRequestRef.current === session && reason?.name !== "AbortError") {
          setDiscoverErrorKind("batch");
          setDiscoverError(apiErrorText(reason, locale));
        }
      })
      .finally(() => { if (discoverRequestRef.current === session) setDiscoverLoading(false); });
    return () => {
      controller.abort();
      if (discoverRequestRef.current === session) discoverRequestRef.current += 1;
    };
  }, [dataRevision, discoverMode, discoverRevision, locale, view]);

  useEffect(() => {
    if (view !== "my") return;
    const session = favoritesRequestRef.current + 1;
    favoritesRequestRef.current = session;
    const scope = favoritesCacheScope;
    const scopeKey = favoritesCacheScopeID;
    const requestKey = favoritesRequestKey;
    const requestedOffset = favoritesOffset;
    const routeIsCurrent = () => favoritesRequestRef.current === session
      && uiRef.current?.view === "my"
      && uiRef.current.favoritesOffset === requestedOffset;
    const fetchAndCachePage = (requestOffset: number, signal: AbortSignal) => getShelf(
      { mark: "favorite", limit: FAVORITES_PAGE_SIZE, offset: requestOffset, sort: "added_desc" },
      { signal },
    ).then((data) => mergeFavoritesResponse<ShelfItem>(favoritesPageCacheRef.current, scope, requestOffset, data));
    const prefetchNext = (pageData: FavoritesPage<ShelfItem>) => {
      const nextOffset = nextFavoritesOffset(scope, pageData);
      if (nextOffset === null) return;
      const nextKey = favoritesPageCacheKey(scope, nextOffset);
      if (favoritesPageCacheRef.current.has(nextKey) || favoritesPrefetchRef.current.has(nextKey)) return;
      for (const [key, entry] of favoritesPrefetchRef.current) {
        if (key === nextKey) continue;
        entry.controller.abort();
        favoritesPrefetchRef.current.delete(key);
      }
      const prefetchController = new AbortController();
      const prefetchPromise = fetchAndCachePage(nextOffset, prefetchController.signal)
        .then((result) => result.exact ? result.page : null)
        .catch(() => null)
        .finally(() => {
          if (favoritesPrefetchRef.current.get(nextKey)?.controller === prefetchController) {
            favoritesPrefetchRef.current.delete(nextKey);
          }
        });
      favoritesPrefetchRef.current.set(nextKey, {
        scopeKey,
        controller: prefetchController,
        promise: prefetchPromise,
      });
    };
    const applyPage = (pageData: FavoritesPage<ShelfItem>, shouldPrefetch = true) => {
      if (!routeIsCurrent()) return;
      setFavoritesTotal(pageData.total);
      if (requestedOffset !== pageData.offset) {
        const current = uiRef.current ? browseRouteFromSnapshot(uiRef.current) : defaultBrowseRoute("my");
        commitBrowseTransition(sanitizeBrowseRoute({ ...current, view: "my", offset: pageData.offset }), { replace: true, scroll: false });
        return;
      }
      setFavorites(pageData.items);
      setFavoritesDisplayOffset(pageData.offset);
      setFavoritesSettledKey(requestKey);
      if (shouldPrefetch) prefetchNext(pageData);
    };

    setFavoritesError("");
    const cacheKey = favoritesPageCacheKey(scope, requestedOffset);
    const cached = favoritesPageCacheRef.current.get(cacheKey);
    if (cached) {
      const fresh = isFavoritesPageFresh(cached);
      setFavoritesLoading(false);
      applyPage(cached, fresh);
      if (fresh) {
        return () => {
          if (favoritesRequestRef.current === session) favoritesRequestRef.current += 1;
        };
      }
    }

    setFavoritesLoading(true);
    const controller = new AbortController();
    const activeRequest: FavoritesActiveRequest = { session, controller };
    favoritesActiveRequestRef.current = activeRequest;
    const prefetched = favoritesPrefetchRef.current.get(cacheKey);
    const request = prefetched
      ? prefetched.promise.then((pageData) => pageData || fetchAndCachePage(requestedOffset, controller.signal).then((result) => result.page))
      : fetchAndCachePage(requestedOffset, controller.signal).then((result) => result.page);
    request
      .then(applyPage)
      .catch((reason) => {
        if (routeIsCurrent() && reason?.name !== "AbortError") {
          setFavoritesError(apiErrorText(reason, locale));
          setFavoritesSettledKey(requestKey);
        }
      })
      .finally(() => {
        if (favoritesActiveRequestRef.current === activeRequest) favoritesActiveRequestRef.current = null;
        if (favoritesRequestRef.current === session) setFavoritesLoading(false);
      });
    return () => {
      controller.abort();
      if (favoritesActiveRequestRef.current === activeRequest) favoritesActiveRequestRef.current = null;
      if (favoritesRequestRef.current === session) favoritesRequestRef.current += 1;
    };
  }, [commitBrowseTransition, favoritesCacheScopeID, favoritesOffset, favoritesRequestKey, favoritesRevision, locale, view]);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    randomAbortRef.current?.abort();
    detailLoadAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    randomRequestRef.current += 1;
    randomAbortRef.current?.abort();
    randomAbortRef.current = null;
    setRandomOpening(false);
  }, [discoverMode, view]);

  detailRef.current = detail;
  const detailWarmTarget = detailReaderWarmTarget(detail);
  const detailWarmCandidateID = detailWarmTarget?.candidateID || "";

  useEffect(() => {
    if (!detailWarmTarget || !shouldPrefetchReaderPages()) return undefined;
    const preparationCache = readerPreparationCacheRef.current;
    const pageCache = readerPageCacheRef.current;
    if (!preparationCache || !pageCache) return undefined;
    let active = true;
    let warmedPageURL = "";
    const timer = window.setTimeout(() => {
      void preparationCache.load(detailWarmTarget.candidateID).then((pages) => {
        if (!active) return;
        const index = safeReaderWarmIndex(pages, detailWarmTarget.progress, detailWarmTarget.requestedIndex);
        if (index === null) return;
        warmedPageURL = pageUrl(
          detailWarmTarget.candidateID,
          index,
          pages.page_manifest_id,
          readerImageMax(detailWarmTarget.fitMode, detailWarmTarget.preserveSource),
          detailWarmTarget.preserveSource,
          detailWarmTarget.fitMode === "fit-width",
        );
        void pageCache.load(warmedPageURL).catch(() => undefined);
      }).catch(() => undefined);
    }, 160);
    return () => {
      active = false;
      window.clearTimeout(timer);
      preparationCache.invalidate(detailWarmTarget.candidateID);
      if (warmedPageURL && readerImageCacheKeyRef.current !== warmedPageURL) pageCache.invalidate(warmedPageURL);
    };
    // Candidate identity is the lifetime of this single-target warmup. Detail mark
    // updates must not restart it or discard an in-flight request used by the reader.
  }, [detailWarmCandidateID]);

  const continueWarmCandidateID = view === "home" && continueTarget?.item?.can_read
    ? continueTarget.item.candidate_id
    : "";
  const continueWarmProgress = continueTarget?.progress
    || (continueTarget?.item?.progress as ReadingProgress | undefined)
    || null;
  const continueWarmManifestKey = [
    continueWarmCandidateID,
    String(continueWarmProgress?.page_manifest_id || ""),
    String(continueWarmProgress?.manifest_hash || ""),
    String(continueWarmProgress?.index ?? ""),
    readerFitPreference,
  ].join("|");

  useEffect(() => {
    if (!continueWarmCandidateID || !shouldPrefetchReaderPages()) return undefined;
    const preparationCache = readerPreparationCacheRef.current;
    const pageCache = readerPageCacheRef.current;
    if (!preparationCache || !pageCache) return undefined;
    const item = continueTarget?.item;
    if (!item || item.candidate_id !== continueWarmCandidateID) return undefined;
    const preferredFit = String(continueWarmProgress?.reader_fit_mode || "");
    const fitMode = preferredFit === "auto" || preferredFit === "fit-page" || preferredFit === "fit-width" || preferredFit === "split-wide"
      ? preferredFit
      : readerFitPreference;
    const preserveSource = readerUsesSourceQuality(item.candidate_type);
    let active = true;
    let warmedPageURL = "";
    const timer = window.setTimeout(() => {
      void preparationCache.load(continueWarmCandidateID).then((pages) => {
        if (!active) return;
        const index = safeReaderWarmIndex(pages, continueWarmProgress);
        if (index === null) return;
        warmedPageURL = pageUrl(
          continueWarmCandidateID,
          index,
          pages.page_manifest_id,
          readerImageMax(fitMode, preserveSource),
          preserveSource,
          fitMode === "fit-width",
        );
        void pageCache.load(warmedPageURL).catch(() => undefined);
      }).catch(() => undefined);
    }, 900);
    return () => {
      active = false;
      window.clearTimeout(timer);
      preparationCache.invalidate(continueWarmCandidateID);
      if (warmedPageURL && readerImageCacheKeyRef.current !== warmedPageURL) pageCache.invalidate(warmedPageURL);
    };
  }, [continueWarmCandidateID, continueWarmManifestKey]);

  const showToast = useCallback((next: ToastState) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast(next);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, next.actionLabel && next.onAction ? 16_000 : next.kind === "error" ? 10_000 : 8000);
  }, []);

  useEffect(() => {
    const contextTitle = reader
      ? tr("阅读 {title}", "Reading {title}", "{title}を読書中", { title: cleanTitle(itemTitle(reader.item, locale)) })
      : detail
        ? cleanTitle(itemTitle(detail.kind === "work" ? detail.data.work : detail.data.series, locale))
        : localizedViewLabels[view];
    document.title = `${contextTitle} · bmanga`;
  }, [detail, locale, localizedViewLabels, reader, tr, view]);

  useEffect(() => {
    const previous = previousViewRef.current;
    previousViewRef.current = view;
    if (previous === view) return undefined;
    const frame = window.requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [view]);

  const detailOpen = Boolean(detail);
  const detailLayerOpen = detailLoading || detailOpen;
  useEffect(() => {
    if (!detailLayerOpen) return undefined;
    return () => {
      if (detailTriggerRef.current?.isConnected) detailTriggerRef.current.focus({ preventScroll: true });
    };
  }, [detailLayerOpen]);

  useEffect(() => {
    if (!detailLoading || detail) return undefined;
    const timer = window.setTimeout(() => detailLoadingCloseRef.current?.focus({ preventScroll: true }), 0);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDetail();
      } else if (event.key === "Tab") {
        event.preventDefault();
        detailLoadingCloseRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [closeDetail, detail, detailLoading]);

  // Focus once per opened work, not on progress/mark refreshes. Re-focusing the
  // header after a background refresh can scroll a mobile detail view to its top.
  const detailFocusIdentity = detail ? `${detail.kind}:${detail.kind === "series" ? detail.data.series.group_id : detail.data.work.candidate_id}` : "";
  useEffect(() => {
    if (!detailFocusIdentity) return undefined;
    const timer = window.setTimeout(() => detailCloseRef.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, [detailFocusIdentity]);

  useEffect(() => {
    if (!detail) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (reader) return;
      if (event.key === "Escape" && !detailBusy) {
        event.preventDefault();
        closeDetail();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(detailPanelRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
      ) || []).filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== "none" && style.visibility !== "hidden" && !element.closest("[inert]");
      });
      const first = focusable.at(0);
      const last = focusable.at(-1);
      if (!first || !last) return;
      if (!detailPanelRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [closeDetail, detail, detailBusy, reader]);

  const readerOpen = Boolean(reader);
  const readerLayerOpen = readerLoading || readerOpen;
  const readerCalibrationOpen = Boolean(reader?.calibration);
  const readerEndingOpen = Boolean(reader?.ending);
  useEffect(() => {
    if (!readerLayerOpen) return undefined;
    return () => {
      if (readerTriggerRef.current?.isConnected) readerTriggerRef.current.focus();
    };
  }, [readerLayerOpen]);

  useEffect(() => {
    if (!readerOpen) return undefined;
    const timer = window.setTimeout(() => {
      if (readerCalibrationOpen) {
        const primary = readerCalibrationPrimaryRef.current;
        if (primary && !primary.disabled) primary.focus();
        else readerCalibrationRef.current?.focus();
      }
      else readerStageRef.current?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [readerCalibrationOpen, readerOpen]);

  useEffect(() => {
    const previous = previousReaderEndingRef.current;
    previousReaderEndingRef.current = readerEndingOpen;
    if (!readerOpen || previous === readerEndingOpen) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (readerEndingOpen) readerEndingRef.current?.focus({ preventScroll: true });
      else if (!readerCalibrationOpen) readerStageRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [readerCalibrationOpen, readerEndingOpen, readerOpen]);

  useEffect(() => {
    if (!readerLoading || reader) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeReader();
      } else if (event.key === "Tab") {
        event.preventDefault();
        readerLoadingCloseRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeReader, reader, readerLoading]);

  useEffect(() => {
    if (!readerOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      const current = uiRef.current?.reader;
      if (!current) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (current.calibrationSaving) return;
        closeReader();
        return;
      }
      if (event.key === "Tab") {
        if (!current.chromeVisible && !current.calibration) {
          event.preventDefault();
          setReader((current) => current ? { ...current, chromeVisible: true } : current);
          window.requestAnimationFrame(() => readerCloseRef.current?.focus());
          return;
        }
        const scope = current.calibration ? readerCalibrationRef.current : readerDialogRef.current;
        const focusable = Array.from(scope?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) || []).filter((element) => {
          const style = getComputedStyle(element);
          return style.display !== "none" && style.visibility !== "hidden" && !element.closest("[inert]");
        });
        const first = focusable.at(0);
        const last = focusable.at(-1);
        if (!first || !last) {
          if (current.calibration) {
            event.preventDefault();
            readerCalibrationRef.current?.focus();
          }
          return;
        }
        if (!scope?.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }
      if (current.calibration) return;
      const target = event.target;
      if (target instanceof Element && (target.closest("input, textarea, select") || (target instanceof HTMLElement && target.isContentEditable))) return;
      const activatesControl = target instanceof Element && Boolean(target.closest("button, a, summary, [role='button']"));
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        readerMoveRef.current(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        readerMoveRef.current(1);
      } else if (event.key === "ArrowDown" || event.key === "PageDown" || (event.key === " " && !activatesControl)) {
        event.preventDefault();
        readerViewportRef.current(1);
      } else if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        readerViewportRef.current(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeReader, readerOpen]);

  const activateView = useCallback((next: View) => {
    const current = uiRef.current;
    if (detailHasUnsavedNote(current?.detail || null, current?.noteDraft || "")) {
      setToast({ message: tr("私人备注尚未保存。请先保存，或在备注区撤销修改后再离开。", "Your private note has not been saved. Save it or undo the draft before leaving.", "非公開メモはまだ保存されていません。保存するか、下書きを元に戻してから移動してください。") });
      return;
    }
    if (current?.view === next && !current.detail && !current.reader) {
      if (next === "search") window.setTimeout(() => searchRef.current?.focus(), 80);
      return;
    }
    const remembered = browseScopesRef.current?.[next];
    const persistentLibrary = libraryPageScopesRef.current;
    let route = remembered || defaultBrowseRoute(next);
    if (next === "library" && persistentLibrary) {
      const mode = remembered?.catalogMode || "all";
      const persistentOffset = libraryPageScopeOffset(persistentLibrary, mode, persistentLibrary.sort);
      if (!remembered) {
        route = sanitizeBrowseRoute({
          view: "library",
          catalogMode: mode,
          sort: persistentLibrary.sort,
          offset: persistentOffset,
        });
      } else if (remembered.sort === persistentLibrary.sort && remembered.offset === 0 && persistentOffset > 0) {
        route = sanitizeBrowseRoute({ ...remembered, offset: persistentOffset });
      }
    }
    commitBrowseTransition(route);
    setCatalogError("");
    if (next === "search") window.setTimeout(() => searchRef.current?.focus(), 80);
  }, [commitBrowseTransition]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "k") return;
      if (detailBusy || reader) return;
      event.preventDefault();
      activateView("search");
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [activateView, detailBusy, reader]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const query = searchDraft.trim();
    const repeatsCurrentSearch = uiRef.current?.view === "search" && query === searchQuery;
    const base = uiRef.current?.view === "search"
      ? browseRouteFromSnapshot(uiRef.current)
      : browseScopesRef.current?.search || defaultBrowseRoute("search");
    commitBrowseTransition(sanitizeBrowseRoute({ ...base, view: "search", searchQuery: query, offset: 0 }), {
      searchDraft: query,
      previousSnapshot: uiRef.current?.view === "search" ? { searchDraft: searchQuery } : undefined,
    });
    if (repeatsCurrentSearch && query) retryCatalogPage();
  };

  const loadDetailForEntry = useCallback(async (item: CatalogItem, entry: number) => {
    const id = itemID(item);
    if (!id) return;
    detailLoadAbortRef.current?.abort();
    const controller = new AbortController();
    detailLoadAbortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20_000);
    const session = detailSessionRef.current + 1;
    detailSessionRef.current = session;
    detailProgressReadRef.current?.controller.abort();
    detailProgressReadRef.current = null;
    setDetailError("");
    setReaderRetryIntent(null);
    setPersonalMarkStatus("");
    try {
      if (isSeries(item)) {
        readDetailProgress(id, session);
        const data = await getSeriesDetail(id, { signal: controller.signal });
        if (detailSessionRef.current !== session || (entry >= 0 && historyCurrentRef.current !== entry)) return;
        seriesDetailCacheRef.current.set(id, Promise.resolve(data));
        seriesDetailResolvedRef.current.set(id, data);
        setDetailIntent(null);
        setNoteDraft(String(data.mark?.notes || ""));
        setDetail({ kind: "series", data, progress: null, progressState: "loading" });
      } else {
        const data = await getWork(id, { signal: controller.signal });
        if (detailSessionRef.current !== session || (entry >= 0 && historyCurrentRef.current !== entry)) return;
        setDetailIntent(null);
        setNoteDraft(String(data.mark?.notes || ""));
        setDetail({ kind: "work", data });
      }
    } catch (reason) {
      if (controller.signal.aborted && !timedOut) return;
      if (detailSessionRef.current === session && (entry < 0 || historyCurrentRef.current === entry)) {
        if (entry >= 0) retireFailedHistoryEntry(entry, "detail");
        setDetailIntent(null);
        setDetailError(timedOut ? tr("作品详情读取超时，请检查网络后重试。", "Loading the work details timed out. Check your connection and try again.", "作品詳細の読み込みがタイムアウトしました。接続を確認して再試行してください。") : apiErrorText(reason, locale));
        closeDetail();
      }
    } finally {
      window.clearTimeout(timeout);
      if (detailLoadAbortRef.current === controller) detailLoadAbortRef.current = null;
      if (detailSessionRef.current === session && (entry < 0 || historyCurrentRef.current === entry)) setDetailLoading(false);
    }
  }, [closeDetail, locale, readDetailProgress, retireFailedHistoryEntry]);
  resumeDetailRef.current = (item, entry) => { void loadDetailForEntry(item, entry); };

  const detailProgressSeriesID = detail?.kind === "series" ? detail.data.series.group_id : "";
  useEffect(() => {
    if (!detailProgressSeriesID) return undefined;
    const session = detailSessionRef.current;
    const request = readDetailProgress(detailProgressSeriesID, session);
    let active = true;
    void request.result.then(({ progress, error }) => {
      if (!active || detailProgressReadRef.current !== request || detailSessionRef.current !== session || request.controller.signal.aborted && !error) return;
      const acknowledgements = [...request.acknowledgements.values()];
      request.acceptingAcknowledgements = false;
      request.acknowledgements.clear();
      if (pendingDetailScrollTopRef.current === null && detailScrollRef.current) {
        pendingDetailScrollTopRef.current = detailScrollRef.current.scrollTop;
      }
      setDetail((current) => {
        if (current?.kind !== "series" || current.data.series.group_id !== detailProgressSeriesID) return current;
        return error
          ? { ...current, progressState: "error", progressError: error }
          : applySeriesProgressSummary(current, detailProgressSeriesID, progress, acknowledgements,
            tr("最新进度对应的条目已变化，请重新打开详情后再试。", "The entry for the latest progress has changed. Reopen the details and try again.", "最新の進捗に対応する項目が変わりました。詳細を開き直して再試行してください。"));
      });
    });
    return () => { active = false; };
  }, [detailProgressSeriesID, detailProgressRevision, readDetailProgress, tr]);

  const retryDetailProgress = useCallback(() => {
    detailProgressReadRef.current?.controller.abort();
    detailProgressReadRef.current = null;
    setDetail((current) => current?.kind === "series" ? { ...current, progressState: "loading", progressError: "" } : current);
    setDetailProgressRevision((revision) => revision + 1);
  }, []);

  const openDetail = useCallback((item: CatalogItem) => {
    const id = itemID(item);
    if (!id) return;
    if (favoriteSavingRef.current.has(id)) {
      showToast({ message: tr("收藏状态正在确认，请稍候再打开详情。", "The favorite state is still being confirmed. Wait a moment before opening details.", "お気に入り状態を確認中です。少し待ってから詳細を開いてください。") });
      return;
    }
    if (document.activeElement instanceof HTMLElement) detailTriggerRef.current = document.activeElement;
    const entry = pushUiSnapshot(`detail:${isSeries(item) ? "series" : "work"}:${id}`, {
      detail: null,
      detailLoading: true,
      detailIntent: item,
      reader: null,
      readerLoading: false,
      readerIntent: null,
      scrollY: window.scrollY,
      detailScrollTop: 0,
    });
    if (entry === null) return;
    void loadDetailForEntry(item, entry);
  }, [loadDetailForEntry, pushUiSnapshot, showToast]);

  const openRandomDiscoverWork = useCallback(async () => {
    if (randomOpening) return;
    const mode = discoverMode;
    const request = randomRequestRef.current + 1;
    randomRequestRef.current = request;
    randomAbortRef.current?.abort();
    const controller = new AbortController();
    randomAbortRef.current = controller;
    setRandomOpening(true);
    setDiscoverError("");
    setDiscoverErrorKind("random");
    try {
      const response = await getRandomWork({ randomMode: mode }, { signal: controller.signal });
      if (randomRequestRef.current !== request || uiRef.current?.view !== "discover" || discoverModeRef.current !== mode) return;
      if (!response.item || !itemID(response.item)) throw new Error(tr("当前条件下没有可抽取的作品。", "No work is available for the current filter.", "現在の条件で選べる作品がありません。"));
      openDetail(response.item);
    } catch (reason) {
      if (randomRequestRef.current === request && (reason as { name?: string })?.name !== "AbortError") {
        setDiscoverErrorKind("random");
        setDiscoverError(apiErrorText(reason, locale));
      }
    } finally {
      if (randomRequestRef.current === request) {
        randomAbortRef.current = null;
        setRandomOpening(false);
      }
    }
  }, [discoverMode, locale, openDetail, randomOpening]);

  const applyFavoriteState = useCallback((item: CatalogItem, favorite: boolean, mark?: UserMark) => {
    const id = itemID(item);
    if (!id) return;
    const patchEntry = (entry: CatalogItem): CatalogItem => itemID(entry) === id ? { ...entry, user_favorite: favorite } : entry;
    catalogPageCacheRef.current.updateAll((page) => ({ ...page, items: page.items.map(patchEntry) }));
    invalidateFavoritesPageCache();
    setRecent((current) => current.map((entry) => patchEntry(entry) as ShelfItem));
    setHistory((current) => current.map((entry) => patchEntry(entry) as ReadingHistoryItem));
    setCatalog((current) => current.map(patchEntry));
    setDiscover((current) => current ? {
      ...current,
      random_items: current.random_items.map((entry) => patchEntry(entry) as WorkSummary),
      history: current.history.map((entry) => patchEntry(entry) as ReadingHistoryItem),
    } : null);
    setFavorites((current) => {
      const exists = current.some((entry) => itemID(entry) === id);
      if (!favorite) return current.filter((entry) => itemID(entry) !== id);
      const updated = current.map((entry) => patchEntry(entry) as ShelfItem);
      return exists ? updated : [patchEntry(item) as ShelfItem, ...updated].slice(0, FAVORITES_PAGE_SIZE);
    });
    setDetail((current) => {
      if (!current) return current;
      if (current.kind === "work" && current.data.work.candidate_id === id) {
        return {
          ...current,
          data: {
            ...current.data,
            work: { ...current.data.work, user_favorite: favorite },
            mark: mark || (current.data.mark ? { ...current.data.mark, favorite } : current.data.mark),
          },
        };
      }
      if (current.kind === "series" && current.data.series.group_id === id) {
        return {
          ...current,
          data: {
            ...current.data,
            series: { ...current.data.series, user_favorite: favorite },
            mark: mark || (current.data.mark ? { ...current.data.mark, favorite } : current.data.mark),
          },
        };
      }
      return current;
    });
    setHeroDetail((current) => current?.work.candidate_id === id ? {
      ...current,
      work: { ...current.work, user_favorite: favorite },
      mark: mark || (current.mark ? { ...current.mark, favorite } : current.mark),
    } : current);
  }, [invalidateFavoritesPageCache]);

  const changeFavorite = useCallback(async (
    item: CatalogItem,
    favorite: boolean,
    previous = favoriteFor(item),
    offerUndo = true,
  ) => {
    const id = itemID(item);
    if (!id || favoriteSavingRef.current.has(id) || favorite === previous) return;
    const targetType: TargetType = isSeries(item) ? "series" : "work";
    const queuedPayload = queuePendingUserMark({
      target_type: targetType,
      target_id: id,
      favorite,
      client_updated_at: new Date().toISOString(),
    });
    favoriteSavingRef.current.add(id);
    setFavoriteSavingIDs((current) => new Set(current).add(id));
    applyFavoriteState(item, favorite);
    setFavoritesTotal((current) => Math.max(0, current + (favorite ? 1 : -1)));
    try {
      const response = await saveUserMark(queuedPayload);
      if (!response.mark) throw new Error(tr("收藏保存后未返回可确认的状态。", "The save response did not include a verifiable favorite state.", "保存応答に確認可能なお気に入り状態が含まれていません。"));
      acknowledgePendingUserMark(queuedPayload);
      const actualFavorite = Boolean(response.mark.favorite);
      const favoriteRejected = Boolean(response.rejected_fields?.includes("favorite"));
      applyFavoriteState(item, actualFavorite, response.mark);
      if (actualFavorite !== favorite) {
        setFavoritesTotal((current) => Math.max(0, current + (actualFavorite ? 1 : 0) - (favorite ? 1 : 0)));
      }
      const title = cleanTitle(itemTitle(item, locale));
      showToast({
        kind: favoriteRejected ? "error" : "success",
        message: favoriteRejected
          ? tr("《{title}》在其他页面已有更新，服务器保留了较新的收藏状态。", "{title} was updated on another page; the server kept the newer favorite state.", "{title} は別のページで更新されたため、サーバー上の新しいお気に入り状態を保持しました。", { title })
          : actualFavorite
            ? tr("已收藏《{title}》", "Added {title} to favorites", "{title} をお気に入りに追加しました", { title })
            : tr("已将《{title}》移出收藏", "Removed {title} from favorites", "{title} をお気に入りから外しました", { title }),
        actionLabel: !favoriteRejected && offerUndo && actualFavorite === favorite ? tr("撤销", "Undo", "元に戻す") : undefined,
        onAction: !favoriteRejected && offerUndo && actualFavorite === favorite ? () => { void changeFavorite(item, previous, favorite, false); } : undefined,
      });
    } catch (reason) {
      try {
        const reconciled = await getUserMark(targetType, id);
        if (!reconciled.mark) throw new Error(tr("收藏状态暂时无法读取。", "The favorite state is temporarily unavailable.", "お気に入り状態を一時的に読み取れません。"));
        const actualFavorite = Boolean(reconciled.mark.favorite);
        if (actualFavorite === favorite) {
          acknowledgePendingUserMark(queuedPayload);
          applyFavoriteState(item, actualFavorite, reconciled.mark);
          showToast({ kind: "success", message: tr("保存响应曾中断，但收藏状态已经重新核对。", "The save response was interrupted, but the favorite state has been verified.", "保存応答は中断されましたが、お気に入り状態を再確認しました。") });
        } else if (hasPendingUserMark(queuedPayload)) {
          showToast({ kind: "error", message: tr("{error} 收藏操作已在本机暂存，联网后会自动重试。", "{error} The favorite change is queued locally and will retry when connected.", "{error} お気に入りの変更をローカルに保留し、接続後に自動再試行します。", { error: apiErrorText(reason, locale) }) });
        } else {
          applyFavoriteState(item, actualFavorite, reconciled.mark);
          setFavoritesTotal((current) => Math.max(0, current + (actualFavorite ? 1 : 0) - (favorite ? 1 : 0)));
          showToast({ kind: "error", message: tr("{error} 浏览器无法暂存这次操作，已恢复服务器状态。", "{error} The browser could not queue this change, so the server state was restored.", "{error} ブラウザーで変更を保留できなかったため、サーバーの状態に戻しました。", { error: apiErrorText(reason, locale) }) });
        }
      } catch {
        if (hasPendingUserMark(queuedPayload)) {
          showToast({ kind: "error", message: tr("{error} 收藏操作已在本机暂存，联网后会自动重试。", "{error} The favorite change is queued locally and will retry when connected.", "{error} お気に入りの変更をローカルに保留し、接続後に自動再試行します。", { error: apiErrorText(reason, locale) }) });
        } else {
          applyFavoriteState(item, previous);
          setFavoritesTotal((current) => Math.max(0, current + (previous ? 1 : 0) - (favorite ? 1 : 0)));
          showToast({ kind: "error", message: tr("{error} 浏览器无法暂存这次操作，页面已恢复原显示。", "{error} The browser could not queue this change, so the previous display was restored.", "{error} ブラウザーで変更を保留できなかったため、以前の表示に戻しました。", { error: apiErrorText(reason, locale) }) });
        }
      }
    } finally {
      setFavoritesRevision((current) => current + 1);
      favoriteSavingRef.current.delete(id);
      setFavoriteSavingIDs((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }, [applyFavoriteState, locale, showToast]);

  const applyMarkToDetailSession = useCallback((
    targetType: TargetType,
    targetID: string,
    mark: UserMark,
    session: number,
    syncDraft: boolean,
  ) => {
    if (detailSessionRef.current !== session || !detailMatchesTarget(detailRef.current, targetType, targetID)) return false;
    setDetail((current) => {
      if (!current || current.kind !== targetType) return current;
      const currentID = current.kind === "work" ? current.data.work.candidate_id : current.data.series.group_id;
      return currentID === targetID ? { ...current, data: { ...current.data, mark } } as DetailState : current;
    });
    if (syncDraft) setNoteDraft(String(mark.notes || ""));
    return true;
  }, []);

  const clearWorkProgressState = useCallback((candidateID: string) => {
    const clearProgress = <T extends CatalogItem,>(item: T): T => item.candidate_id === candidateID
      ? {
        ...item,
        progress: undefined,
        progress_index: undefined,
        progress_count: undefined,
        progress_percent: undefined,
        progress_completed: false,
        progress_status: "normal",
        progress_last_read_at: undefined,
        progress_updated_at: undefined,
      } as T
      : item;
    setPendingProgressTotal(discardPendingProgressForCandidate(candidateID));
    invalidateCatalogPageCache();
    invalidateFavoritesPageCache();
    setRecent((current) => current.filter((item) => item.candidate_id !== candidateID));
    setHistory((current) => current.filter((item) => item.candidate_id !== candidateID));
    setCatalog((current) => current.map(clearProgress));
    setFavorites((current) => current.map(clearProgress));
    setDiscover((current) => current ? {
      ...current,
      random_items: current.random_items.map(clearProgress),
      history: current.history.filter((item) => item.candidate_id !== candidateID),
    } : current);
    setDetail((current) => {
      if (!current) return current;
      if (current.kind === "work") {
        return current.data.work.candidate_id === candidateID
          ? { ...current, data: { ...current.data, work: clearProgress(current.data.work) } }
          : current;
      }
      const items = current.data.items.map(clearProgress);
      return {
        ...current,
        data: { ...current.data, items },
        progress: current.progress?.candidate_id === candidateID ? null : current.progress,
      };
    });
    setHeroDetail((current) => current?.work.candidate_id === candidateID
      ? { ...current, work: clearProgress(current.work) }
      : current);
  }, [invalidateCatalogPageCache, invalidateFavoritesPageCache]);

  const saveDetailPersonalMark = useCallback(async (payload: UserMarkSavePayload, field: PersonalMarkField) => {
    const currentDetail = detailRef.current;
    if (!currentDetail || personalMarkSavingField !== null) return;
    const targetType: TargetType = currentDetail.kind;
    const targetID = currentDetail.kind === "work" ? currentDetail.data.work.candidate_id : currentDetail.data.series.group_id;
    if (payload.target_type !== targetType || payload.target_id !== targetID) return;
    const session = detailSessionRef.current;
    const queuedPayload = queuePendingUserMark(payload);
    setPersonalMarkSavingField(field);
    setPersonalMarkStatus("");
    try {
      const response = await saveUserMark(queuedPayload);
      if (!response.mark) throw new Error(tr("个人标记保存后未返回可确认的状态。", "The save response did not include a verifiable personal mark.", "保存応答に確認可能な個人マークが含まれていません。"));
      acknowledgePendingUserMark(queuedPayload);
      applyMarkToDetailSession(targetType, targetID, response.mark, session, false);
      setHeroDetail((current) => current?.work.candidate_id === targetID ? { ...current, mark: response.mark } : current);
      const rejected = Boolean(response.rejected_fields?.includes(field))
        || (field === "read_status" && response.read_status_stored === false);
      if (targetType === "work" && queuedPayload.read_status === "unread" && response.reset_stored === true) {
        clearWorkProgressState(targetID);
      }
      invalidateCatalogPageCache();
      setDataRevision((current) => current + 1);
      setPersonalMarkStatus(rejected
        ? tr("服务器保留了其他页面中较新的值。", "The server kept a newer value from another page.", "サーバーは別のページから届いた新しい値を保持しました。")
        : tr("已保存。", "Saved.", "保存しました。"));
    } catch (reason) {
      let reconciled = false;
      try {
        const latest = await getUserMark(targetType, targetID);
        if (!latest.mark) throw new Error(tr("个人标记状态暂时无法读取。", "The personal mark is temporarily unavailable.", "個人マークを一時的に読み取れません。"));
        applyMarkToDetailSession(targetType, targetID, latest.mark, session, false);
        setHeroDetail((current) => current?.work.candidate_id === targetID ? { ...current, mark: latest.mark } : current);
        if (targetType === "work" && queuedPayload.read_status === "unread" && latest.mark.read_status === "unread") {
          const progress = await getProgress(targetID);
          if (!progress.progress) clearWorkProgressState(targetID);
        }
        reconciled = userMarkMatchesPayload(latest.mark, queuedPayload, field);
        if (reconciled) acknowledgePendingUserMark(queuedPayload);
      } catch {
        // The durable local queue remains the fallback when reconciliation is unavailable.
      }
      if (reconciled) {
        invalidateCatalogPageCache();
        setDataRevision((current) => current + 1);
        setPersonalMarkStatus(tr("保存响应曾中断，但服务器状态已经重新核对。", "The save response was interrupted, but the server state has been verified.", "保存応答は中断されましたが、サーバーの状態を再確認しました。"));
      } else if (hasPendingUserMark(queuedPayload)) {
        setPersonalMarkStatus(tr("保存失败，已在本机暂存，联网后会自动重试：{error}", "Save failed. The change is queued locally and will retry when connected: {error}", "保存に失敗しました。変更をローカルに保留し、接続後に自動再試行します：{error}", { error: apiErrorText(reason, locale) }));
      } else {
        setPersonalMarkStatus(tr("保存失败，且浏览器无法暂存这次操作：{error}", "Save failed, and the browser could not queue this change: {error}", "保存に失敗し、ブラウザーでも変更を保留できませんでした：{error}", { error: apiErrorText(reason, locale) }));
      }
    } finally {
      setPersonalMarkSavingField(null);
    }
  }, [applyMarkToDetailSession, clearWorkProgressState, invalidateCatalogPageCache, locale, personalMarkSavingField]);

  const savePersonalNote = useCallback(async () => {
    if (!detail || noteSaving) return;
    const targetType: TargetType = detail.kind;
    const targetID = detail.kind === "work" ? detail.data.work.candidate_id : detail.data.series.group_id;
    const noteValue = noteDraft.slice(0, 4000);
    const session = detailSessionRef.current;
    const queuedPayload = queuePendingUserMark({
      target_type: targetType,
      target_id: targetID,
      notes: noteValue,
      client_updated_at: new Date().toISOString(),
    });
    setNoteSaving(true);
    try {
      const response = await saveUserMark(queuedPayload);
      if (!response.mark) throw new Error(tr("备注保存后未返回可确认的状态。", "The save response did not include a verifiable note state.", "保存応答に確認可能なメモ状態が含まれていません。"));
      acknowledgePendingUserMark(queuedPayload);
      const sameSession = detailSessionRef.current === session;
      applyMarkToDetailSession(targetType, targetID, response.mark, session, false);
      if (!sameSession && detailMatchesTarget(detailRef.current, targetType, targetID)) {
        const reopenedSession = detailSessionRef.current;
        try {
          const latest = await getUserMark(targetType, targetID);
          if (!latest.mark) throw new Error(tr("备注状态暂时无法读取。", "The note state is temporarily unavailable.", "メモ状態を一時的に読み取れません。"));
          applyMarkToDetailSession(targetType, targetID, latest.mark, reopenedSession, true);
        } catch (reason) {
          showToast({ kind: "error", message: tr("备注已保存，但重新打开的详情暂时无法刷新：{error}", "The note was saved, but the reopened details could not refresh: {error}", "メモは保存されましたが、開き直した詳細を更新できませんでした：{error}", { error: apiErrorText(reason, locale) }) });
          return;
        }
      }
      setHeroDetail((current) => current?.work.candidate_id === targetID ? { ...current, mark: response.mark } : current);
      const noteRejected = Boolean(response.rejected_fields?.includes("notes"));
      showToast(noteRejected
        ? { kind: "error", message: sameSession
          ? tr("其他页面已经保存了更新的私人备注；这次较早的写入已忽略，当前草稿仍保留。", "Another page saved a newer private note. This older write was ignored and your current draft was kept.", "別のページで新しい非公開メモが保存されました。この古い書き込みは無視され、現在の下書きは保持されます。")
          : tr("其他页面已经保存了更新的私人备注；这次较早的写入已忽略，详情已显示服务器版本。", "Another page saved a newer private note. This older write was ignored and the details now show the server version.", "別のページで新しい非公開メモが保存されました。この古い書き込みは無視され、詳細にはサーバー版を表示しています。") }
        : { message: noteValue.trim() ? tr("私人备注已保存。", "Private note saved.", "非公開メモを保存しました。") : tr("私人备注已清空。", "Private note cleared.", "非公開メモを消去しました。") });
    } catch (reason) {
      try {
        const reconciled = await getUserMark(targetType, targetID);
        if (!reconciled.mark) throw new Error(tr("备注状态暂时无法读取。", "The note state is temporarily unavailable.", "メモ状態を一時的に読み取れません。"));
        if (String(reconciled.mark.notes || "") === noteValue) {
          acknowledgePendingUserMark(queuedPayload);
          const currentSession = detailSessionRef.current;
          applyMarkToDetailSession(targetType, targetID, reconciled.mark, currentSession, currentSession !== session);
          setHeroDetail((current) => current?.work.candidate_id === targetID ? { ...current, mark: reconciled.mark } : current);
          showToast({ message: tr("保存响应曾中断，但私人备注已经重新核对。", "The save response was interrupted, but the private note has been verified.", "保存応答は中断されましたが、非公開メモを再確認しました。") });
        } else if (hasPendingUserMark(queuedPayload)) {
          showToast({ kind: "error", message: tr("{error} 备注已在本机暂存，联网后会自动重试。", "{error} The note is queued locally and will retry when connected.", "{error} メモをローカルに保留し、接続後に自動再試行します。", { error: apiErrorText(reason, locale) }) });
        } else {
          const currentSession = detailSessionRef.current;
          applyMarkToDetailSession(targetType, targetID, reconciled.mark, currentSession, true);
          setHeroDetail((current) => current?.work.candidate_id === targetID ? { ...current, mark: reconciled.mark } : current);
          showToast({ kind: "error", message: tr("{error} 浏览器无法暂存草稿，已恢复服务器备注。", "{error} The browser could not queue the draft, so the server note was restored.", "{error} ブラウザーで下書きを保留できなかったため、サーバーのメモに戻しました。", { error: apiErrorText(reason, locale) }) });
        }
      } catch {
        showToast({ kind: "error", message: hasPendingUserMark(queuedPayload)
          ? tr("{error} 备注已在本机暂存，联网后会自动重试。", "{error} The note is queued locally and will retry when connected.", "{error} メモをローカルに保留し、接続後に自動再試行します。", { error: apiErrorText(reason, locale) })
          : tr("{error} 浏览器无法暂存草稿，也暂时无法确认服务器状态。", "{error} The browser could not queue the draft or confirm the server state.", "{error} ブラウザーで下書きを保留できず、サーバーの状態も確認できません。", { error: apiErrorText(reason, locale) }) });
      }
    } finally {
      setNoteSaving(false);
    }
  }, [applyMarkToDetailSession, detail, locale, noteDraft, noteSaving, showToast]);

  const applyWorkMetadataUpdate = useCallback((data: WorkDetailResponse) => {
    const candidateID = data.work.candidate_id;
    setDetail((current) => current?.kind === "work" && current.data.work.candidate_id === candidateID
      ? { kind: "work", data }
      : current,
    );
    setHeroDetail((current) => current?.work.candidate_id === candidateID ? data : current);
    seriesDetailCacheRef.current.clear();
    seriesDetailResolvedRef.current.clear();
    invalidateCatalogPageCache();
    invalidateFavoritesPageCache();
    setDataRevision((current) => current + 1);
    setFavoritesRevision((current) => current + 1);
  }, [invalidateCatalogPageCache, invalidateFavoritesPageCache]);

  const flushPendingMarks = useCallback(async () => {
    const result = await flushPendingUserMarks((payload) => saveUserMark(payload));
    if (!result.sent.length) return;
    for (const sent of result.sent) {
      const { payload, response } = sent;
      if (!response.mark) continue;
      applyMarkToDetailSession(payload.target_type, payload.target_id, response.mark, detailSessionRef.current, false);
      setHeroDetail((current) => current?.work.candidate_id === payload.target_id ? { ...current, mark: response.mark } : current);
      if (payload.target_type === "work" && payload.read_status === "unread" && response.mark.read_status === "unread") {
        if (response.reset_stored === true) {
          clearWorkProgressState(payload.target_id);
        } else {
          try {
            const progress = await getProgress(payload.target_id);
            if (!progress.progress) clearWorkProgressState(payload.target_id);
          } catch {
            // A later refresh will reconcile progress if this read is temporarily unavailable.
          }
        }
      }
    }
    invalidateCatalogPageCache();
    setDataRevision((current) => current + 1);
    setFavoritesRevision((current) => current + 1);
  }, [applyMarkToDetailSession, clearWorkProgressState, invalidateCatalogPageCache]);

  const loadReaderForEntry = useCallback(async (
    item: WorkSummary,
    requestedIndex: number | undefined,
    entry: number,
    context: ReaderContext = {},
  ) => {
    cancelReaderRequests({ preservePageCache: true });
    const openedAt = nextProgressTimestamp();
    const session = readerSessionRef.current + 1;
    readerSessionRef.current = session;
    const controller = new AbortController();
    readerLoadAbortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 30_000);
    setDetailError("");
    setReaderRetryIntent(null);
    try {
      const readBundle = () => Promise.all([
        readerPreparationRequest(
          tr("书页清单", "page manifest", "ページ一覧"),
          readerPreparationCacheRef.current
            ? waitForReaderPreparation(readerPreparationCacheRef.current.load(item.candidate_id), controller.signal)
            : getPages(item.candidate_id, { signal: controller.signal }),
          locale,
        ),
        readerPreparationRequest(tr("阅读进度", "reading progress", "読書進捗"), getProgress(item.candidate_id, { signal: controller.signal }), locale),
      ]);
      let [pages, progressData] = await readBundle();
      if (!sameManifest(pages, progressData)) {
        readerPreparationCacheRef.current?.invalidate(item.candidate_id);
        [pages, progressData] = await readBundle();
      }
      if (readerSessionRef.current !== session || (entry >= 0 && historyCurrentRef.current !== entry)) return;
      if (!pages.readable || pages.count < 1) throw new Error(tr("这部作品暂时没有可阅读页面。", "This work has no readable pages yet.", "この作品にはまだ読めるページがありません。"));
      if (!sameManifest(pages, progressData)) throw new Error(tr("书页清单正在更新，请稍后重新打开。", "The page manifest is being updated. Reopen the work in a moment.", "ページ一覧を更新中です。少し待ってから作品を開き直してください。"));
      const saved = progressData.progress;
      const progressStatus = String(saved?.progress_status || "normal").trim() || "normal";
      const savedTime = progressTimestamp(saved?.updated_at || saved?.last_read_at);
      const queued = pendingProgressEntries()
        .filter((pending) => pending.payload.candidate_id === item.candidate_id)
        .sort((left, right) => {
          const timeDifference = progressTimestamp(right.payload.updated_at || right.queuedAt) - progressTimestamp(left.payload.updated_at || left.queuedAt);
          return timeDifference || right.sequence - left.sequence;
        });
      const pendingWinner = queued[0];
      const pendingWinnerTime = progressTimestamp(pendingWinner?.payload.updated_at || pendingWinner?.queuedAt);
      const pendingWins = Boolean(pendingWinner && (!saved || pendingWinnerTime > savedTime));
      let cleanedPendingCount: number | undefined;
      for (const pending of queued) {
        if (!pendingWins || pending.entryID !== pendingWinner?.entryID) {
          cleanedPendingCount = acknowledgePendingProgress(pending.entryID);
        }
      }
      if (cleanedPendingCount !== undefined) setPendingProgressTotal(cleanedPendingCount);
      const pendingMatches = Boolean(pendingWins && pendingWinner && sameManifest(pendingWinner.payload, pages));
      const effective = pendingMatches ? pendingWinner?.payload : saved;
      const stalePending = pendingWins && pendingWinner && !pendingMatches
        ? { entryID: pendingWinner.entryID }
        : undefined;
      const tentative = stalePending && pendingWinner ? pendingWinner.payload : effective;
      const start = Math.max(0, Math.min(pages.count - 1, requestedIndex ?? numberValue(tentative?.index)));
      const calibration = stalePending && pendingWinner
        ? { status: "local_pending_stale", oldIndex: numberValue(pendingWinner.payload.index), oldCount: numberValue(pendingWinner.payload.count) }
        : saved && progressStatus !== "normal" && !pendingMatches
        ? { status: progressStatus, oldIndex: numberValue(saved.index), oldCount: numberValue(saved.count) }
        : null;
      const requestedFit = String(tentative?.reader_fit_mode || "");
      const fitMode: ActiveReaderFitMode = requestedFit === "auto" || requestedFit === "fit-width" || requestedFit === "fit-page" || requestedFit === "split-wide"
        ? requestedFit
        : storedReaderFit(saved);
      const restoringSamePage = requestedIndex === undefined || requestedIndex === numberValue(tentative?.index);
      const stageScrollTop = (fitMode === "fit-width" || fitMode === "auto") && restoringSamePage ? Math.max(0, numberValue(tentative?.stage_scroll_top)) : 0;
      const stageScrollLeft = (fitMode === "fit-width" || fitMode === "auto") && restoringSamePage ? Math.max(0, numberValue(tentative?.stage_scroll_left)) : 0;
      const splitPanel: 0 | 1 = fitMode === "split-wide" && restoringSamePage && numberValue(tentative?.reader_split_panel) >= 1 ? 1 : 0;
      setReaderIntent(null);
      setReader({
        item,
        pages,
        index: start,
        readAt: openedAt,
        requestedIndex: start,
        savedIndex: calibration ? -1 : numberValue(saved?.index, -1),
        imageURL: "",
        pageRevision: 0,
        imageLoading: true,
        error: "",
        fitMode,
        splitPanel,
        requestedSplitPanel: splitPanel,
        imageNaturalWidth: 0,
        imageNaturalHeight: 0,
        autoLongStrip: false,
        stageScrollTop,
        stageScrollLeft,
        restoreScroll: true,
        ending: false,
        chromeVisible: true,
        seriesID: context.seriesID,
        nextItem: context.nextItem,
        stalePending,
        calibration,
      });
    } catch (reason) {
      if (controller.signal.aborted && !timedOut) return;
      if (readerSessionRef.current === session && (entry < 0 || historyCurrentRef.current === entry)) {
        if (entry >= 0) retireFailedHistoryEntry(entry, "reader");
        setReaderIntent(null);
        setReaderRetryIntent({ item, requestedIndex, ...context });
        setDetailError(timedOut ? tr("准备书页超时，请检查网络后重试。", "Preparing the pages timed out. Check your connection and try again.", "ページの準備がタイムアウトしました。接続を確認して再試行してください。") : apiErrorText(reason, locale));
        closeReader();
      }
    } finally {
      window.clearTimeout(timeout);
      if (readerLoadAbortRef.current === controller) readerLoadAbortRef.current = null;
      if (readerSessionRef.current === session && (entry < 0 || historyCurrentRef.current === entry)) setReaderLoading(false);
    }
  }, [cancelReaderRequests, closeReader, locale, retireFailedHistoryEntry]);
  resumeReaderRef.current = (item, requestedIndex, entry, context = {}) => { void loadReaderForEntry(item, requestedIndex, entry, context); };

  const openReader = useCallback((item: WorkSummary, requestedIndex?: number, context: ReaderContext = {}) => {
    if (document.activeElement instanceof HTMLElement) readerTriggerRef.current = document.activeElement;
    const intent: ReaderIntent = { item, requestedIndex, ...context };
    const entry = pushUiSnapshot(`reader:${item.candidate_id}`, {
      reader: null,
      readerLoading: true,
      readerIntent: intent,
      scrollY: window.scrollY,
    });
    if (entry === null) return;
    void loadReaderForEntry(item, requestedIndex, entry, context);
  }, [loadReaderForEntry, pushUiSnapshot]);

  const applyProgressState = useCallback((
    candidateID: string,
    progress: ReadingProgress,
    sourceItem?: WorkSummary,
    sourceNextItem?: WorkSummary,
    sourceSeries?: ContinueTarget["series"],
  ) => {
    const expectedWorkIdentityID = String(progress.work_identity_id || sourceItem?.work_identity_id || "");
    const pendingRead = detailProgressReadRef.current;
    if (pendingRead?.acceptingAcknowledgements && !pendingRead.controller.signal.aborted && expectedWorkIdentityID) {
      pendingRead.acknowledgements.set(expectedWorkIdentityID, { ...progress, work_identity_id: expectedWorkIdentityID });
      if (pendingRead.acknowledgements.size > 80) pendingRead.acknowledgements.delete(pendingRead.acknowledgements.keys().next().value!);
    }
    const patchItem = <T extends CatalogItem,>(item: T): T => item.candidate_id === candidateID
      ? patchCatalogItemProgress(item, candidateID, progress, expectedWorkIdentityID)
      : item;
    const affectedSeries = (item: CatalogItem) => isSeries(item) && (
      item.selected_candidate_id === candidateID
      || Boolean(sourceSeries?.group_id && item.group_id === sourceSeries.group_id)
    );
    const dirtyCatalogKeys: string[] = [];
    catalogPageCacheRef.current.updateAll((page, key) => {
      if (page.items.some(affectedSeries)) dirtyCatalogKeys.push(key);
      return { ...page, items: page.items.map((item) => patchItem(item)) };
    });
    const dirtyFavoriteKeys: string[] = [];
    favoritesPageCacheRef.current.updateAll((page, key) => {
      if (page.items.some(affectedSeries)) dirtyFavoriteKeys.push(key);
      return { ...page, items: page.items.map((item) => patchItem(item)) };
    });
    for (const key of dirtyCatalogKeys) catalogPageCacheRef.current.delete(key);
    for (const key of dirtyFavoriteKeys) favoritesPageCacheRef.current.delete(key);
    if (dirtyCatalogKeys.length) readerCatalogRefreshNeededRef.current = true;
    if (dirtyFavoriteKeys.length) readerFavoritesRefreshNeededRef.current = true;
    patchHistoryEntryDetailProgress(historyEntriesRef.current.values(), candidateID, progress, expectedWorkIdentityID);
    setContinueTarget((current) => patchContinueTargetProgress(current, candidateID, progress, sourceItem, sourceNextItem, sourceSeries, expectedWorkIdentityID));
    setRecent((current) => current.map((item) => patchItem(item)));
    setHistory((current) => {
      const patched = current.map((item) => patchItem(item));
      if (patched.some((item) => item.candidate_id === candidateID) || !sourceItem) return patched;
      const inserted = { ...sourceItem, progress, progress_index: progress.index, progress_count: progress.count, progress_percent: progress.progress_percent, progress_completed: progress.completed, progress_status: progress.progress_status } as ReadingHistoryItem;
      return [inserted, ...patched].slice(0, MY_HISTORY_LIMIT);
    });
    setCatalog((current) => current.map((item) => patchItem(item)));
    setFavorites((current) => current.map((item) => patchItem(item)));
    setDiscover((current) => current ? {
      ...current,
      random_items: discoverMode === "unread"
        ? current.random_items.filter((item) => item.candidate_id !== candidateID)
        : current.random_items.map((item) => patchItem(item)),
      history: (() => {
        const patched = current.history.map((item) => patchItem(item));
        if (patched.some((item) => item.candidate_id === candidateID) || !sourceItem) return patched;
        const inserted = { ...sourceItem, progress, progress_index: progress.index, progress_count: progress.count, progress_percent: progress.progress_percent, progress_completed: progress.completed, progress_status: progress.progress_status } as ReadingHistoryItem;
        return [inserted, ...patched].slice(0, 8);
      })(),
    } : current);
    setDetail((current) => patchDetailProgress(current, candidateID, progress, expectedWorkIdentityID));
    setHeroDetail((current) => current?.work.candidate_id === candidateID
      ? { ...current, work: patchItem(current.work) }
      : current);
  }, [discoverMode]);

  const flushPendingProgress = useCallback((): Promise<void> => {
    if (progressFlushRef.current) return progressFlushRef.current;
    const task = (async () => {
      let didMutate = false;
      for (const entry of pendingProgressEntries()) {
        try {
          const manifest = await getProgress(entry.payload.candidate_id);
          if (!sameManifest(entry.payload, manifest)) continue;
          const requestSequence = (readerSaveSequenceRef.current.get(entry.payload.candidate_id) ?? 0) + 1;
          readerSaveSequenceRef.current.set(entry.payload.candidate_id, requestSequence);
          const response = await saveProgress(entry.payload);
          if (response.discard_pending) {
            setPendingProgressTotal(acknowledgePendingProgress(entry.entryID));
            didMutate = true;
            progressSaveErrorRef.current.delete(entry.payload.candidate_id);
            if (!response.progress) continue;
          }
          if (!response.progress) continue;
          if (!response.discard_pending) {
            setPendingProgressTotal(acknowledgePendingProgress(entry.entryID));
            didMutate = true;
          }
          progressSaveErrorRef.current.delete(entry.payload.candidate_id);
          const appliedSequence = readerSaveAppliedRef.current.get(entry.payload.candidate_id) ?? 0;
          if (requestSequence >= appliedSequence) {
            readerSaveAppliedRef.current.set(entry.payload.candidate_id, requestSequence);
            applyProgressState(entry.payload.candidate_id, response.progress);
            const manifestID = String(entry.payload.page_manifest_id || entry.payload.manifest_hash || "unknown");
            setReader((latest) => latest?.item.candidate_id === entry.payload.candidate_id
              && String(latest.pages.page_manifest_id || latest.pages.manifest_hash || "unknown") === manifestID
              ? { ...latest, savedIndex: numberValue(response.progress?.index, latest.savedIndex) }
              : latest);
          }
        } catch (reason) {
          if (reason instanceof ApiError && reason.status === 409) continue;
          if (!(reason instanceof ApiError) || reason.status === 0 || reason.status >= 500) break;
        }
      }
      if (!didMutate) setPendingProgressTotal(pendingProgressCount());
    })().finally(() => {
      progressFlushRef.current = null;
    });
    progressFlushRef.current = task;
    return task;
  }, [applyProgressState]);

  const persistReader = useCallback(async (current: ReaderState, options: PersistReaderOptions = {}): Promise<ReadingProgress | null> => {
    if ((current.calibration && !options.force) || !current.imageURL || current.imageLoading ||
        current.error || current.restoreScroll || current.requestedIndex !== current.index) return null;
    const candidateID = current.item.candidate_id;
    const manifestID = String(current.pages.page_manifest_id || current.pages.manifest_hash || "unknown");
    const saveKey = `${candidateID}\u0000${manifestID}`;
    const stage = readerStageRef.current;
    const liveGeometry = stage && !current.restoreScroll && readerStageImageReady(stage, current)
      ? readerStageScrollGeometry(stage) : null;
    const scrollableWidthLayout = readerUsesScrollableWidthLayout(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight);
    const liveScrollTop = scrollableWidthLayout && liveGeometry ? Math.max(0, Math.round(liveGeometry.scrollTop)) : Math.max(0, Math.round(current.stageScrollTop));
    const liveScrollLeft = scrollableWidthLayout && liveGeometry ? Math.max(0, Math.round(liveGeometry.scrollLeft)) : Math.max(0, Math.round(current.stageScrollLeft));
    const currentSplitWide = splitWideActive(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight);
    const completed = current.index >= current.pages.count - 1
      && !current.imageLoading
      && (!current.restoreScroll || current.ending)
      && !current.error
      && (!currentSplitWide || current.splitPanel >= 1)
      && readerScrollablePageFinished(scrollableWidthLayout, current.ending, liveGeometry);
    // A resize, tab suspension or delayed decode is not a new reading event.
    const signature = current.readAt;
    if (!options.force && readerSaveSignatureRef.current.get(saveKey) === signature) return null;
    readerSaveSignatureRef.current.set(saveKey, signature);
    const payload: ProgressSavePayload = {
      candidate_id: candidateID,
      index: current.index,
      count: current.pages.count,
      completed,
      page_manifest_id: current.pages.page_manifest_id,
      manifest_hash: current.pages.manifest_hash,
      reader_fit_mode: current.fitMode,
      reader_split_panel: currentSplitWide ? current.splitPanel : 0,
      stage_scroll_top: liveScrollTop,
      stage_scroll_left: liveScrollLeft,
      updated_at: current.readAt,
    };
    const pending = enqueuePendingProgress(payload, current.item.work_identity_id);
    setPendingProgressTotal(pending.logicalPendingCount);
    const requestSequence = (readerSaveSequenceRef.current.get(candidateID) ?? 0) + 1;
    readerSaveSequenceRef.current.set(candidateID, requestSequence);
    try {
      const response = await saveProgress(payload, { keepalive: options.silent });
      if (response.timestamp_rejected && !options.silent) {
        showToast({
          kind: "error",
          message: tr("设备时间与服务器相差过大，这次位置没有写入；校准系统时间后请重试。", "Your device clock differs too much from the server. This position was not saved; correct the clock and try again.", "端末の時刻がサーバーと大きくずれているため、位置を保存しませんでした。時刻を合わせて再試行してください。"),
        });
      }
      if (response.discard_pending && !response.progress) {
        setPendingProgressTotal(acknowledgePendingProgress(pending.entryID));
        progressSaveErrorRef.current.delete(candidateID);
        if (!options.silent && !response.timestamp_rejected) {
          showToast({
            kind: "error",
            message: tr("这次位置早于最近一次阅读状态变更，已安全忽略；重新打开作品即可继续。", "This position predates the latest reading update and was safely ignored. Reopen the work to continue.", "この位置は最新の読書状態より古いため、安全に無視しました。作品を開き直して続けてください。"),
          });
        }
        return null;
      }
      if (!response.progress) throw new Error(tr("服务器没有返回可确认的阅读位置。", "The server did not return a verifiable reading position.", "サーバーから確認可能な読書位置が返されませんでした。"));
      if (options.force && (String(response.progress.progress_status || "") !== "normal" || !sameManifest(response.progress, current.pages))) {
        throw new Error(tr("服务器尚未确认新的页面清单，请重试。", "The server has not confirmed the new page manifest yet. Try again.", "サーバーが新しいページ一覧をまだ確認していません。再試行してください。"));
      }
      let remainingPendingCount = acknowledgePendingProgress(pending.entryID);
      if (options.force && current.stalePending) remainingPendingCount = acknowledgePendingProgress(current.stalePending.entryID);
      setPendingProgressTotal(remainingPendingCount);
      progressSaveErrorRef.current.delete(candidateID);
      const appliedSequence = readerSaveAppliedRef.current.get(candidateID) ?? 0;
      if (requestSequence >= appliedSequence) {
        readerSaveAppliedRef.current.set(candidateID, requestSequence);
        const sourceSeries = current.seriesID
          ? {
            group_id: current.seriesID,
            series_title: String(
              current.item.series_title
              || (detailRef.current?.kind === "series" && detailRef.current.data.series.group_id === current.seriesID
                ? detailRef.current.data.series.series_title
                : "")
              || itemTitle(current.item, locale),
            ),
          }
          : null;
        applyProgressState(candidateID, response.progress, current.item, current.nextItem, sourceSeries);
        const savedIndex = numberValue(response.progress.index, current.index);
        setReader((latest) => latest?.item.candidate_id === candidateID && String(latest.pages.page_manifest_id || latest.pages.manifest_hash || "unknown") === manifestID
          ? { ...latest, savedIndex }
          : latest,
        );
      }
      return response.progress;
    } catch (reason) {
      setPendingProgressTotal(pendingProgressCount());
      if (!options.silent && !progressSaveErrorRef.current.has(candidateID)) {
        progressSaveErrorRef.current.add(candidateID);
        showToast({
          kind: "error",
          message: reason instanceof ApiError && reason.status === 409
            ? tr("书页清单已经变化，这次位置已安全留在本机；请退出后重新打开。", "The page manifest changed. This position is safely queued locally; exit and reopen the work.", "ページ一覧が変更されました。この位置は安全にローカル保留されています。終了して作品を開き直してください。")
            : tr("阅读位置已留在本机，联网后会自动同步：{error}", "The reading position is queued locally and will sync when connected: {error}", "読書位置をローカルに保留し、接続後に自動同期します：{error}", { error: apiErrorText(reason, locale) }),
          actionLabel: options.force ? undefined : tr("立即重试", "Retry now", "今すぐ再試行"),
          onAction: options.force ? undefined : () => { void flushPendingProgress(); },
        });
      }
      return null;
    }
  }, [applyProgressState, flushPendingProgress, locale, showToast]);
  persistReaderRef.current = persistReader;

  const confirmReaderCalibration = useCallback(async () => {
    if (!reader?.calibration || reader.calibrationSaving) return;
    const candidateID = reader.item.candidate_id;
    const manifestID = String(reader.pages.page_manifest_id || reader.pages.manifest_hash || "unknown");
    setReader((current) => current?.item.candidate_id === candidateID ? { ...current, calibrationSaving: true } : current);
    const confirmed = { ...reader, readAt: nextProgressTimestamp(), calibration: null, calibrationSaving: true, savedIndex: -1 };
    const progress = await persistReader(confirmed, { force: true });
    setReader((current) => {
      if (!current || current.item.candidate_id !== candidateID || String(current.pages.page_manifest_id || current.pages.manifest_hash || "unknown") !== manifestID) return current;
      return progress
        ? {
          ...current, calibration: null, calibrationSaving: false, stalePending: undefined,
          readAt: current.readAt === reader.readAt ? confirmed.readAt : current.readAt,
          savedIndex: numberValue(progress.index, reader.index),
        }
        : { ...current, calibrationSaving: false };
    });
  }, [persistReader, reader]);

  const revealReaderChrome = useCallback((hold = false) => {
    if (readerChromeTimerRef.current !== null) window.clearTimeout(readerChromeTimerRef.current);
    readerChromeTimerRef.current = null;
    const current = uiRef.current?.reader;
    if (!current) return;
    if (!current.chromeVisible) setReader((latest) => latest ? { ...latest, chromeVisible: true } : latest);
    if (hold || current.calibration || current.ending) return;
    readerChromeTimerRef.current = window.setTimeout(() => {
      const latest = uiRef.current?.reader;
      if (!latest || latest.calibration || latest.ending || latest.imageLoading) return;
      const active = document.activeElement;
      const focusedChrome = active instanceof Element
        && Boolean(readerDialogRef.current?.contains(active) && active.closest(".reader-topbar, .reader-controls"));
      if (focusedChrome) return;
      setReader((active) => active ? { ...active, chromeVisible: false } : active);
      readerChromeTimerRef.current = null;
    }, 3_200);
  }, []);

  const handleReaderPointerMove = useCallback(() => {
    if (!shouldRefreshReaderChromeOnPointerMove(uiRef.current?.reader?.chromeVisible)) return;
    const now = window.performance?.now() ?? Date.now();
    if (readerPointerMoveAtRef.current > 0 && now - readerPointerMoveAtRef.current < 220) return;
    readerPointerMoveAtRef.current = now;
    revealReaderChrome();
  }, [revealReaderChrome]);

  const goToReaderPage = useCallback((requested: number, retry = false, requestedSplitPanel?: 0 | 1, revealChrome = true) => {
    const current = uiRef.current?.reader;
    if (!current) return;
    const target = Math.max(0, Math.min(current.pages.count - 1, Math.round(requested)));
    const targetSplitPanel = requestedSplitPanelForPage(
      target,
      current.index,
      current.requestedIndex,
      current.splitPanel,
      current.requestedSplitPanel,
      requestedSplitPanel,
    );
    const sameRequestedPanel = targetSplitPanel === current.requestedSplitPanel;
    if (target === current.requestedIndex && sameRequestedPanel && !retry && !current.error) return;
    if (target !== current.index) {
      readerScrollGeometryRef.current = null;
      readerResizeAnchorRef.current = null;
    }
    setReader({
      ...current,
      requestedIndex: target,
      readAt: nextProgressTimestamp(),
      pageRevision: retry || target === current.requestedIndex ? current.pageRevision + 1 : current.pageRevision,
      imageLoading: true,
      error: "",
      ending: false,
      chromeVisible: revealChrome ? true : current.chromeVisible,
      requestedSplitPanel: targetSplitPanel,
      stageScrollTop: target === current.index ? current.stageScrollTop : 0,
      stageScrollLeft: target === current.index ? current.stageScrollLeft : 0,
      restoreScroll: false,
    });
    if (revealChrome) revealReaderChrome();
  }, [revealReaderChrome]);

  const openNextReader = useCallback((explicit?: WorkSummary, related = false) => {
    const current = uiRef.current?.reader;
    const next = explicit || current?.nextItem;
    if (!current || !next?.can_read) return;
    void persistReaderRef.current(readerWithLiveScroll(current), { silent: true });
    cancelReaderRequests({ preservePageCache: true });
    const seriesDetail = detailRef.current?.kind === "series" && (!current.seriesID || detailRef.current.data.series.group_id === current.seriesID)
      ? detailRef.current.data
      : current.seriesID ? seriesDetailResolvedRef.current.get(current.seriesID) : undefined;
    const context: ReaderContext = related ? {} : {
      seriesID: current.seriesID,
      nextItem: seriesDetail ? nextSeriesReadable(seriesDetail, next.candidate_id) : undefined,
    };
    const intent: ReaderIntent = { item: next, ...context };
    replaceUiSnapshot(`reader:${next.candidate_id}`, {
      reader: null,
      readerLoading: true,
      readerIntent: intent,
    });
    void loadReaderForEntry(next, undefined, historyCurrentRef.current, context);
  }, [cancelReaderRequests, loadReaderForEntry, readerWithLiveScroll, replaceUiSnapshot]);

  const moveReader = useCallback((delta: number, revealChrome = true) => {
    const current = uiRef.current?.reader;
    if (!current || current.calibration || delta === 0) return;
    if (current.ending) {
      if (delta < 0) {
        setReader({ ...current, ending: false, chromeVisible: true });
        revealReaderChrome();
      } else if (current.nextItem) {
        openNextReader();
      }
      return;
    }
    const direction = delta > 0 ? 1 : -1;
    const currentSplitWide = !current.imageLoading
      && splitWideActive(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight);
    const panelStep = splitWidePanelStep(current.splitPanel, direction, currentSplitWide);
    if (panelStep.handled) {
      const next = {
        ...current,
        readAt: nextProgressTimestamp(),
        splitPanel: panelStep.panel,
        requestedSplitPanel: panelStep.panel,
        chromeVisible: revealChrome ? true : current.chromeVisible,
      };
      setReader(next);
      void persistReaderRef.current(next, { silent: true });
      if (revealChrome) revealReaderChrome();
      return;
    }
    const base = current.requestedIndex;
    if (direction > 0 && base >= current.pages.count - 1) {
      if (current.index >= current.pages.count - 1 && !current.imageLoading) {
        const completed = readerWithLiveScroll({ ...current, readAt: nextProgressTimestamp(), ending: true, chromeVisible: true });
        setReader(completed);
        void persistReaderRef.current(completed, { silent: true });
        revealReaderChrome(true);
      }
      return;
    }
    goToReaderPage(base + direction, false, direction < 0 && current.fitMode === "split-wide" ? 1 : 0, revealChrome);
  }, [goToReaderPage, openNextReader, readerWithLiveScroll, revealReaderChrome]);
  readerMoveRef.current = moveReader;

  const moveReaderViewport = useCallback((direction: -1 | 1, revealChrome = true) => {
    const current = uiRef.current?.reader;
    const stage = readerStageRef.current;
    if (!current || current.calibration) return;
    if (!readerUsesScrollableWidthLayout(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight) || !stage || current.ending) {
      moveReader(direction, revealChrome);
      return;
    }
    const maxScroll = Math.max(0, stage.scrollHeight - stage.clientHeight);
    const atBoundary = direction > 0 ? stage.scrollTop >= maxScroll - 8 : stage.scrollTop <= 8;
    if (atBoundary) {
      moveReader(direction, revealChrome);
      return;
    }
    stage.scrollBy({ top: direction * Math.max(180, stage.clientHeight * 0.84), behavior: preferredScrollBehavior() });
    if (revealChrome) revealReaderChrome();
  }, [moveReader, revealReaderChrome]);
  readerViewportRef.current = moveReaderViewport;

  const retryReaderPage = useCallback(() => {
    const current = uiRef.current?.reader;
    if (current) goToReaderPage(current.requestedIndex, true);
  }, [goToReaderPage]);
  readerRetryRef.current = retryReaderPage;

  const changeReaderFit = useCallback((mode: ActiveReaderFitMode) => {
    const current = uiRef.current?.reader;
    if (!current || current.fitMode === mode) return;
    rememberReaderFit(mode);
    setReaderFitPreference(mode);
    readerScrollGeometryRef.current = null;
    readerResizeAnchorRef.current = null;
    // Each mode has a distinct server-side pixel budget. Reusing the previous
    // blob here is what made a longest-edge thumbnail look blurry after an
    // 整页 → 适宽 switch on phones.
    const next = {
      ...current,
      readAt: nextProgressTimestamp(),
      fitMode: mode,
      splitPanel: 0 as const,
      requestedSplitPanel: 0 as const,
      stageScrollTop: 0,
      stageScrollLeft: 0,
      restoreScroll: true,
      chromeVisible: true,
      pageRevision: current.pageRevision + 1,
      imageLoading: true,
      error: "",
    };
    // This is the user's explicit fit change, not deferred work that may run
    // after a later image/fit has already been scrolled.
    readerStageRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
    setReader(next);
    void persistReaderRef.current(next, { silent: true });
    revealReaderChrome();
  }, [revealReaderChrome]);

  const handleReaderScroll = useCallback(() => {
    const current = uiRef.current?.reader;
    const stage = readerStageRef.current;
    if (!current || !stage || current.restoreScroll || !readerStageImageReady(stage, current)
      || !readerUsesScrollableWidthLayout(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight)) return;
    const liveGeometry = readerStageScrollGeometry(stage);
    const previousGeometry = readerScrollGeometryRef.current;
    readerScrollGeometryRef.current = readerScrollGeometryBeforeResize(previousGeometry, liveGeometry);
    if (readerResizeAnchorRef.current || readerResizeTimerRef.current !== null ||
        (Math.round(liveGeometry.scrollTop) === current.stageScrollTop &&
         Math.round(liveGeometry.scrollLeft) === current.stageScrollLeft)) return;
    if (readerScrollTimerRef.current !== null) window.clearTimeout(readerScrollTimerRef.current);
    // Record intent immediately for close/pagehide, without rendering on every scroll frame.
    const pending = { base: current.readAt, readAt: nextProgressTimestamp() };
    pendingScrollRef.current = pending;
    readerScrollTimerRef.current = window.setTimeout(() => {
      readerScrollTimerRef.current = null;
      pendingScrollRef.current = null;
      const latest = uiRef.current?.reader;
      const latestStage = readerStageRef.current;
      if (!latest || latest.readAt !== pending.base || !latestStage || latest.restoreScroll || !readerStageImageReady(latestStage, latest)
        || !readerUsesScrollableWidthLayout(latest.fitMode, latest.imageNaturalWidth, latest.imageNaturalHeight)) return;
      const scrolled = {
        ...latest,
        readAt: pending.readAt,
        stageScrollTop: Math.max(0, Math.round(latestStage.scrollTop)),
        stageScrollLeft: Math.max(0, Math.round(latestStage.scrollLeft)),
      };
      setReader(scrolled);
      void persistReaderRef.current(scrolled, { silent: true });
    }, 460);
  }, []);

  const commitReaderPageDraft = useCallback(() => {
    const current = uiRef.current?.reader;
    if (!current) return;
    const parsed = Number.parseInt(readerPageDraft, 10);
    const page = Number.isFinite(parsed) ? Math.max(1, Math.min(current.pages.count, parsed)) : current.index + 1;
    setReaderPageDraft(String(page));
    goToReaderPage(page - 1);
  }, [goToReaderPage, readerPageDraft]);

  const handleReaderStageClick = useCallback((event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("button, input, a")) return;
    const current = uiRef.current?.reader;
    if (!current || current.calibration || current.ending) return;
    event.currentTarget.focus({ preventScroll: true });
    if (readerSuppressClickRef.current) {
      if (readerSuppressClickTimerRef.current !== null) window.clearTimeout(readerSuppressClickTimerRef.current);
      readerSuppressClickTimerRef.current = null;
      readerSuppressClickRef.current = false;
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = rect.width ? (event.clientX - rect.left) / rect.width : 0.5;
    const action = readerStageClickAction(ratio, current.chromeVisible);
    if (action.type === "navigate") moveReaderViewport(action.direction, action.revealChrome);
    else if (action.visible) revealReaderChrome();
    else setReader({ ...current, chromeVisible: false });
  }, [moveReaderViewport, revealReaderChrome]);

  const readerCandidateID = reader?.item.candidate_id || "";
  const readerManifestID = String(reader?.pages.page_manifest_id || reader?.pages.manifest_hash || "");
  const readerRequestedIndex = reader?.requestedIndex ?? -1;
  const readerPageRevision = reader?.pageRevision ?? 0;
  const readerFitMode = reader?.fitMode || "auto";
  const readerEnding = Boolean(reader?.ending);
  const readerScrollableWidthActive = Boolean(reader && readerUsesScrollableWidthLayout(
    reader.fitMode,
    reader.imageNaturalWidth,
    reader.imageNaturalHeight,
  ));
  const readerEffectiveFitMode: ActiveReaderFitMode = readerScrollableWidthActive
    ? "fit-width"
    : readerFitMode === "auto" ? "fit-page" : readerFitMode;
  const readerSplitWideActive = Boolean(reader && splitWideActive(reader.fitMode, reader.imageNaturalWidth, reader.imageNaturalHeight));
  const currentReaderImageRequestKey = readerImageRequestKey(
    reader?.item.candidate_id || "",
    readerManifestID,
    reader?.requestedIndex ?? -1,
    reader?.pageRevision ?? 0,
    Boolean(reader?.imageLoading),
    Boolean(reader?.ending),
  );
  const readerVisualLoading = showReaderVisualLoading(
    Boolean(reader?.imageLoading),
    reader?.imageURL || "",
    currentReaderImageRequestKey,
    readerSlowLoadingKey,
  );
  const readerLiveStatus = !reader || reader.calibration
    ? ""
    : reader.ending
      ? tr("本话读完。", "Chapter finished.", "この話を読み終えました。")
      : reader.imageLoading
        ? tr("正在载入第 {page} 页，共 {count} 页。", "Loading page {page} of {count}.", "{count}ページ中{page}ページを読み込んでいます。", { page: reader.requestedIndex + 1, count: reader.pages.count })
        : tr("第 {page} 页，共 {count} 页。{panel}{sync}", "Page {page} of {count}. {panel}{sync}", "{count}ページ中{page}ページ。{panel}{sync}", {
          page: reader.index + 1,
          count: reader.pages.count,
          panel: readerSplitWideActive
            ? reader.splitPanel === 0
              ? tr("当前为右半页。", "Showing the right half. ", "右半分を表示中。")
              : tr("当前为左半页。", "Showing the left half. ", "左半分を表示中。")
            : "",
          sync: pendingProgressTotal
            ? tr("有 {count} 条进度待同步。", "{count} progress update(s) are waiting to sync.", "{count}件の進捗が同期待ちです。", { count: pendingProgressTotal })
            : tr("阅读进度已同步。", "Reading progress is synced.", "読書進捗は同期済みです。"),
        });

  useEffect(() => {
    setReaderSlowLoadingKey("");
    if (!currentReaderImageRequestKey || !reader?.imageURL) return undefined;
    const timer = window.setTimeout(() => setReaderSlowLoadingKey(currentReaderImageRequestKey), 140);
    return () => window.clearTimeout(timer);
  }, [currentReaderImageRequestKey, reader?.imageURL]);

  const readerSplitImageStyle = useMemo(() => {
    if (!reader || !readerSplitWideActive || readerStageSize.width <= 0 || readerStageSize.height <= 0) return undefined;
    const halfWidth = reader.imageNaturalWidth / 2;
    const scale = Math.min(readerStageSize.width / halfWidth, readerStageSize.height / reader.imageNaturalHeight);
    const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
    const width = Math.max(1, snapReaderPixel(reader.imageNaturalWidth * scale, dpr));
    const height = Math.max(1, snapReaderPixel(reader.imageNaturalHeight * scale, dpr));
    const shift = snapReaderPixel((reader.splitPanel === 0 ? -1 : 1) * width * 0.25, dpr);
    return {
      width: `${width}px`,
      height: `${height}px`,
      maxWidth: "none",
      maxHeight: "none",
      transform: `translateX(${shift}px)`,
    };
  }, [reader, readerSplitWideActive, readerStageSize.height, readerStageSize.width]);

  useLayoutEffect(() => {
    if (!reader || reader.fitMode !== "split-wide") {
      setReaderStageSize((current) => current.width || current.height ? { width: 0, height: 0 } : current);
      return undefined;
    }
    const stage = readerStageRef.current;
    if (!stage) return undefined;
    let frame = 0;
    const measure = () => {
      const next = { width: stage.clientWidth, height: stage.clientHeight };
      setReaderStageSize((current) => current.width === next.width && current.height === next.height ? current : next);
    };
    const scheduleMeasure = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(scheduleMeasure);
    observer?.observe(stage);
    if (!observer) window.addEventListener("resize", scheduleMeasure);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener("resize", scheduleMeasure);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [reader?.fitMode, reader?.item.candidate_id, reader?.chromeVisible]);

  useEffect(() => {
    if (!readerCandidateID || !readerManifestID || readerRequestedIndex < 0 || readerEnding) return undefined;
    const current = uiRef.current?.reader;
    if (!current?.imageLoading) return undefined;
    readerPageAbortRef.current?.abort();
    const controller = new AbortController();
    readerPageAbortRef.current = controller;
    const preserveSource = readerUsesSourceQuality(current.item.candidate_type);
    let constrainWidth = readerFitMode === "fit-width"
      || (readerFitMode === "auto" && current.autoLongStrip);
    let imageMax = readerImageMax(constrainWidth ? "fit-width" : readerFitMode, preserveSource);
    let requestedURL = pageUrl(
      readerCandidateID,
      readerRequestedIndex,
      current.pages.page_manifest_id,
      imageMax,
      preserveSource,
      constrainWidth,
    );
    const pageCache = readerPageCacheRef.current;

    const load = async () => {
      try {
        if (!pageCache) throw new Error(tr("阅读缓存尚未准备好。", "The reader cache is not ready yet.", "リーダーキャッシュの準備ができていません。"));
        const requestedAt = performance.now();
        let asset = await pageCache.load(requestedURL);
        if (controller.signal.aborted) return;
        if (readerFitMode === "auto") {
          const decodedAsLongStrip = readerImageIsLongStrip(asset.width, asset.height);
          if (decodedAsLongStrip !== constrainWidth) {
            constrainWidth = decodedAsLongStrip;
            imageMax = readerImageMax(constrainWidth ? "fit-width" : "auto", preserveSource);
            requestedURL = pageUrl(
              readerCandidateID,
              readerRequestedIndex,
              current.pages.page_manifest_id,
              imageMax,
              preserveSource,
              constrainWidth,
            );
            asset = await pageCache.load(requestedURL);
          }
        }
        if (controller.signal.aborted) return;
        const latest = uiRef.current?.reader;
        if (!latest
          || latest.item.candidate_id !== readerCandidateID
          || String(latest.pages.page_manifest_id || latest.pages.manifest_hash || "") !== readerManifestID
          || latest.requestedIndex !== readerRequestedIndex
          || latest.pageRevision !== readerPageRevision
          || latest.fitMode !== readerFitMode
          || latest.ending) return;
        if (asset.reusable && !document.hidden) recentPages.remember(requestedURL, asset.reusable);
        readerImageCacheKeyRef.current = requestedURL;
        readerImageURLRef.current = asset.objectURL;
        const pace = readerPace.observe(readerManifestID, readerRequestedIndex,
          requestedAt, performance.now(), asset.fetchMs, asset.transfer);
        const connection = (navigator as Navigator & { connection?: ReaderConnectionHints }).connection;
        const displayedImagePlan: ReaderPagePrefetchPlan = {
          depth: Math.min(preserveSource ? 1 : pace.depth, readerPrefetchDepth(asset.width, asset.height, connection)),
          staggerMs: pace.staggerMs,
          cacheKey: requestedURL,
          candidateID: readerCandidateID,
          count: latest.pages.count,
          imageMax,
          imageURL: asset.objectURL,
          index: readerRequestedIndex,
          pageManifestID: latest.pages.page_manifest_id,
          preserveSource,
          constrainWidth,
        };
        // Prefetch work is consumed after the image commits, whereas resize
        // reconciliation must retain the exact request bucket for as long as
        // this image remains on screen.
        readerDisplayedImagePlanRef.current = displayedImagePlan;
        readerPrefetchPlanRef.current = displayedImagePlan;
        setReader({
          ...latest,
          index: readerRequestedIndex,
          imageURL: readerImageURLRef.current,
          imageLoading: false,
          error: "",
          splitPanel: latest.requestedSplitPanel,
          imageNaturalWidth: asset.width,
          imageNaturalHeight: asset.height,
          autoLongStrip: latest.fitMode === "auto" && readerImageIsLongStrip(asset.width, asset.height),
          restoreScroll: true,
          ending: false,
        });
      } catch (reason) {
        if (controller.signal.aborted) return;
        const latest = uiRef.current?.reader;
        if (!latest
          || latest.item.candidate_id !== readerCandidateID
          || String(latest.pages.page_manifest_id || latest.pages.manifest_hash || "") !== readerManifestID
          || latest.requestedIndex !== readerRequestedIndex
          || latest.pageRevision !== readerPageRevision) return;
        const message = reason instanceof ReaderPageCacheTimeoutError
          ? tr("第 {page} 页加载超时。", "Page {page} timed out.", "{page}ページの読み込みがタイムアウトしました。", { page: readerRequestedIndex + 1 })
          : reason instanceof ReaderPageResponseError && reason.status === 409
            ? tr("书页清单已经变化，请退出后重新打开。", "The page manifest changed. Exit and reopen the work.", "ページ一覧が変更されました。終了して作品を開き直してください。")
            : reason instanceof ReaderPageResponseError
              ? tr("第 {page} 页暂时无法读取（HTTP {status}）。", "Page {page} is temporarily unavailable (HTTP {status}).", "{page}ページを一時的に読み取れません（HTTP {status}）。", { page: readerRequestedIndex + 1, status: reason.status })
              : apiErrorText(reason, locale);
        setReader({
          ...latest,
          imageLoading: false,
          error: message,
          chromeVisible: true,
        });
        revealReaderChrome(true);
      } finally {
        if (readerPageAbortRef.current === controller) readerPageAbortRef.current = null;
      }
    };
    void load();
    return () => {
      controller.abort();
      if (readerPrefetchTimerRef.current !== null) window.clearTimeout(readerPrefetchTimerRef.current);
      readerPrefetchTimerRef.current = null;
    };
  }, [locale, readerCandidateID, readerEnding, readerFitMode, readerManifestID, readerPageRevision, readerRequestedIndex, revealReaderChrome]);

  useEffect(() => {
    if (!readerCandidateID) return undefined;
    let disposed = false;
    const reconcileWidthBucket = () => {
      readerResizeTimerRef.current = null;
      if (disposed) return;
      const current = uiRef.current?.reader;
      const plan = readerDisplayedImagePlanRef.current;
      if (!current || !plan || current.ending || current.error) {
        readerResizeAnchorRef.current = null;
        return;
      }
      const stage = readerStageRef.current;
      if (current.imageLoading || current.restoreScroll || !stage || !readerStageImageReady(stage, current)) {
        readerResizeTimerRef.current = window.setTimeout(reconcileWidthBucket, 180);
        return;
      }
      if (!readerUsesScrollableWidthLayout(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight)
        || !plan.constrainWidth
        || plan.candidateID !== current.item.candidate_id
        || plan.index !== current.requestedIndex) {
        readerResizeAnchorRef.current = null;
        return;
      }
      const storedResizeAnchor = readerResizeAnchorRef.current;
      const resizeAnchor = storedResizeAnchor
        && storedResizeAnchor.candidateID === current.item.candidate_id
        && storedResizeAnchor.index === current.index
        ? storedResizeAnchor
        : null;
      if (storedResizeAnchor && !resizeAnchor) readerResizeAnchorRef.current = null;
      let withScroll = current;
      if (stage && resizeAnchor) {
        const geometry = readerStageScrollGeometry(stage);
        const position = readerScrollPositionForAnchor(resizeAnchor, geometry);
        stage.scrollTo({ top: position.top, left: position.left, behavior: "auto" });
        const settledGeometry = readerStageScrollGeometry(stage);
        readerScrollGeometryRef.current = settledGeometry;
        withScroll = {
          ...current,
          stageScrollTop: Math.max(0, Math.round(settledGeometry.scrollTop)),
          stageScrollLeft: Math.max(0, Math.round(settledGeometry.scrollLeft)),
        };
        readerResizeAnchorRef.current = null;
      } else {
        withScroll = readerWithLiveScroll(current);
      }
      const nextImageMax = readerImageMax("fit-width", readerUsesSourceQuality(current.item.candidate_type));
      if (nextImageMax === plan.imageMax) {
        if (withScroll.stageScrollTop !== current.stageScrollTop || withScroll.stageScrollLeft !== current.stageScrollLeft) {
          setReader(withScroll);
          void persistReaderRef.current(withScroll, { silent: true });
        }
        return;
      }
      // Keep a content-relative anchor alive while the larger/smaller width
      // bucket is fetched. A second rotation during that request must not fall
      // back to the absolute pixel offset from the first viewport.
      if (stage) {
        const geometry = readerStageScrollGeometry(stage);
        readerScrollGeometryRef.current = geometry;
        readerResizeAnchorRef.current = {
          ...readerScrollAnchorForGeometry(geometry),
          candidateID: current.item.candidate_id,
          index: current.index,
        };
      }
      setReader({
        ...withScroll,
        pageRevision: withScroll.pageRevision + 1,
        imageLoading: true,
        error: "",
        restoreScroll: true,
      });
    };
    const schedule = () => {
      const current = uiRef.current?.reader;
      const stage = readerStageRef.current;
      if (current
        && stage
        && !current.imageLoading
        && !current.restoreScroll
        && readerStageImageReady(stage, current)
        && current.index === current.requestedIndex
        && !readerResizeAnchorRef.current
        && readerUsesScrollableWidthLayout(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight)) {
        readerResizeAnchorRef.current = {
          ...readerScrollAnchorForGeometry(readerScrollGeometryBeforeResize(
            readerScrollGeometryRef.current, readerStageScrollGeometry(stage),
          )),
          candidateID: current.item.candidate_id,
          index: current.index,
        };
      }
      if (readerResizeTimerRef.current !== null) window.clearTimeout(readerResizeTimerRef.current);
      readerResizeTimerRef.current = window.setTimeout(reconcileWidthBucket, 180);
    };
    window.addEventListener("resize", schedule);
    return () => {
      disposed = true;
      window.removeEventListener("resize", schedule);
      if (readerResizeTimerRef.current !== null) window.clearTimeout(readerResizeTimerRef.current);
      readerResizeTimerRef.current = null;
    };
  }, [readerCandidateID, readerWithLiveScroll]);

  useLayoutEffect(() => {
    const plan = readerPrefetchPlanRef.current;
    const pageCache = readerPageCacheRef.current;
    if (!plan || !pageCache || !reader?.imageURL
      || reader.imageURL !== plan.imageURL
      || reader.item.candidate_id !== plan.candidateID
      || reader.index !== plan.index) return undefined;
    readerPrefetchPlanRef.current = null;
    pageCache.setPinnedKey(plan.cacheKey);
    if (!shouldPrefetchReaderPages()) return undefined;

    if (reader.calibration || document.hidden || reader.ending) return;
    const windowKeys = readerForwardPrefetchIndices(plan.index, plan.count, plan.depth)
      .map(index => pageUrl(plan.candidateID, index, plan.pageManifestID,
        plan.imageMax, plan.preserveSource, plan.constrainWidth));
    void prefetchReaderWindow(windowKeys, key => pageCache.load(key), {
      staggerMs: plan.staggerMs,
      isCurrent: () => !document.hidden && readerDisplayedImagePlanRef.current === plan
        && uiRef.current?.reader?.requestedIndex === plan.index && !uiRef.current.reader.imageLoading,
    });
    if (readerPrefetchTimerRef.current !== null) window.clearTimeout(readerPrefetchTimerRef.current);
    if (plan.index > 0) {
      const previousURL = pageUrl(
        plan.candidateID,
        plan.index - 1,
        plan.pageManifestID,
        plan.imageMax,
        plan.preserveSource,
        plan.constrainWidth,
      );
      readerPrefetchTimerRef.current = window.setTimeout(() => {
        readerPrefetchTimerRef.current = null;
        if (readerImageCacheKeyRef.current === plan.cacheKey && pageCache.has(previousURL)) {
          void pageCache.load(previousURL).catch(() => undefined);
        }
      }, 240);
    }
    return () => {
      if (readerPrefetchTimerRef.current !== null) window.clearTimeout(readerPrefetchTimerRef.current);
      readerPrefetchTimerRef.current = null;
    };
  }, [reader?.imageURL, reader?.index, reader?.item.candidate_id]);

  useLayoutEffect(() => {
    if (!reader?.imageURL || !reader.restoreScroll || reader.imageLoading || reader.ending) return undefined;
    const stage = readerStageRef.current;
    const image = stage?.querySelector<HTMLImageElement>(".reader-image");
    if (!stage || !image) return undefined;
    const restore = () => {
      const latest = uiRef.current?.reader;
      if (!latest || !latest.restoreScroll || latest.ending || readerStageRef.current !== stage
        || latest.item.candidate_id !== reader.item.candidate_id
        || latest.index !== reader.index || latest.pageRevision !== reader.pageRevision
        || latest.fitMode !== reader.fitMode || latest.imageURL !== reader.imageURL
        || !readerStageImageReady(stage, latest)) return;
      const scrollableWidthLayout = readerUsesScrollableWidthLayout(latest.fitMode, latest.imageNaturalWidth, latest.imageNaturalHeight);
      const storedResizeAnchor = scrollableWidthLayout ? readerResizeAnchorRef.current : null;
      const resizeAnchor = storedResizeAnchor
        && storedResizeAnchor.candidateID === latest.item.candidate_id
        && storedResizeAnchor.index === latest.index
        ? storedResizeAnchor
        : null;
      const anchoredPosition = resizeAnchor
        ? readerScrollPositionForAnchor(resizeAnchor, readerStageScrollGeometry(stage))
        : null;
      const top = scrollableWidthLayout ? anchoredPosition?.top ?? latest.stageScrollTop : 0;
      const left = scrollableWidthLayout ? anchoredPosition?.left ?? latest.stageScrollLeft : 0;
      stage.scrollTo({ top, left, behavior: "auto" });
      readerResizeAnchorRef.current = null;
      const settledGeometry = readerStageScrollGeometry(stage);
      readerScrollGeometryRef.current = settledGeometry;
      const settled = {
        ...latest,
        stageScrollTop: Math.max(0, Math.round(settledGeometry.scrollTop)),
        stageScrollLeft: Math.max(0, Math.round(settledGeometry.scrollLeft)),
        restoreScroll: false,
      };
      setReader(settled);
      void persistReaderRef.current(settled, { silent: true });
    };
    // The cache's decoded Image is not the newly mounted DOM image. Keep the
    // anchor pending until this exact visible image has intrinsic dimensions.
    image.addEventListener("load", restore);
    restore();
    return () => image.removeEventListener("load", restore);
  }, [reader?.fitMode, reader?.imageURL, reader?.restoreScroll, reader?.imageLoading, reader?.ending, reader?.item.candidate_id, reader?.index, reader?.pageRevision]);

  useEffect(() => {
    if (!reader) {
      setReaderPageDraft("");
      return;
    }
    setReaderPageDraft(String(reader.index + 1));
  }, [reader?.index, reader?.item.candidate_id]);

  useEffect(() => {
    const seriesID = reader?.seriesID;
    const candidateID = reader?.item.candidate_id;
    if (!seriesID || !candidateID) return undefined;
    let active = true;
    let request = seriesDetailCacheRef.current.get(seriesID);
    if (!request) {
      request = getSeriesDetail(seriesID);
      seriesDetailCacheRef.current.set(seriesID, request);
      request.catch(() => {
        if (seriesDetailCacheRef.current.get(seriesID) === request) seriesDetailCacheRef.current.delete(seriesID);
      });
    }
    request.then((data) => {
      seriesDetailResolvedRef.current.set(seriesID, data);
      if (!active) return;
      const nextItem = nextSeriesReadable(data, candidateID);
      const previousItem = previousSeriesReadable(data, candidateID);
      setReader((current) => current?.seriesID === seriesID && current.item.candidate_id === candidateID
        ? { ...current, nextItem, previousItem }
        : current,
      );
    }).catch(() => undefined);
    return () => { active = false; };
  }, [reader?.item.candidate_id, reader?.seriesID]);

  useEffect(() => {
    const persistLiveReader = () => {
      const current = uiRef.current?.reader;
      if (current) void persistReaderRef.current(readerWithLiveScroll(current), { silent: true });
    };
    const onOnline = () => {
      void flushPendingProgress();
      void flushPendingMarks();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") persistLiveReader();
      else {
        void flushPendingProgress();
        void flushPendingMarks();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === READER_FIT_KEY || event.key === null) {
        const nextMode = event.newValue;
        setReaderFitPreference(nextMode === "auto" || nextMode === "fit-width" || nextMode === "fit-page" || nextMode === "split-wide" ? nextMode : "auto");
      }
      setPendingProgressTotal(pendingProgressCount());
      if (document.visibilityState === "visible") {
        void flushPendingProgress();
        void flushPendingMarks();
      }
    };
    void flushPendingProgress();
    void flushPendingMarks();
    window.addEventListener("online", onOnline);
    window.addEventListener("pagehide", persistLiveReader);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", persistLiveReader);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flushPendingMarks, flushPendingProgress, readerWithLiveScroll]);

  useEffect(() => () => {
    readerPreparationCacheRef.current?.clear();
    cancelReaderRequests();
  }, [cancelReaderRequests]);

  const continuedHero = continueTarget?.item || null;
  const newHero = recent.find((item) => !isSeries(item) && Boolean(item.candidate_id)) || recent[0] || null;
  const hero = continuedHero || newHero;
  const heroMode = continuedHero ? "continue" : "new";
  const heroCandidateID = hero && !isSeries(hero) ? String(hero.candidate_id || "") : "";
  const homeHeroLoading = !hero && (continueLoading || recentLoading);
  const homeHeroError = !hero ? [continueError, recentError].filter(Boolean).join(" · ") : "";

  useEffect(() => {
    if (!heroCandidateID) {
      setHeroDetail(null);
      return undefined;
    }
    setHeroDetail(null);
    const controller = new AbortController();
    getWork(heroCandidateID, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setHeroDetail(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHeroDetail(null);
      });
    return () => controller.abort();
  }, [heroCandidateID]);

  const totalWorks = view === "library" || view === "search"
    ? catalogPresentationTotal
    : recentTotal;
  const favoritesCachedPage = view === "my" && favoritesRequestKey
    ? favoritesPageCacheRef.current.peek(favoritesRequestKey)
    : undefined;
  const favoritesDisplayItems = view === "my"
    ? selectFavoritesDisplayItems(favoritesOffset, FAVORITES_PAGE_SIZE, favoritesDisplayOffset, favorites, favoritesCachedPage)
    : null;
  const favoritesPageReady = favoritesDisplayItems !== null;
  const visibleItems = view === "my" ? (favoritesDisplayItems || EMPTY_SHELF_ITEMS) : catalogPresentationItems;
  const visibleItemsOffset = view === "my" ? favoritesOffset : catalogPresentationOffset;
  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const pages = Math.max(1, Math.ceil(catalogPresentationTotal / PAGE_SIZE));
  const favoritesPage = Math.floor(favoritesOffset / FAVORITES_PAGE_SIZE) + 1;
  const favoritesPages = Math.max(1, Math.ceil(favoritesTotal / FAVORITES_PAGE_SIZE));
  const discoverModeInfo = localizedDiscoverModes.find((mode) => mode.id === discoverMode) || localizedDiscoverModes[0]!;

  const changeReaderFitPreference = useCallback((mode: ActiveReaderFitMode) => {
    setReaderFitPreference(mode);
    rememberReaderFit(mode);
  }, []);

  const changeCatalogPage = useCallback((nextOffset: number) => {
    const current = uiRef.current ? browseRouteFromSnapshot(uiRef.current) : defaultBrowseRoute("library");
    paginationFocusIntentRef.current = "catalog";
    paginationFocusSawBusyRef.current = false;
    commitBrowseTransition(sanitizeBrowseRoute({ ...current, offset: Math.max(0, nextOffset) }), { scroll: false });
    window.requestAnimationFrame(() => catalogTopRef.current?.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" }));
  }, [commitBrowseTransition]);

  const changeCatalogMode = useCallback((nextMode: CatalogMode) => {
    const snapshot = uiRef.current;
    const current = snapshot ? browseRouteFromSnapshot(snapshot) : defaultBrowseRoute("library");
    if (current.catalogMode === nextMode) return;
    if (snapshot?.view === "library") rememberBrowseScope(snapshot);
    const nextOffset = current.view === "library"
      ? libraryPageScopeOffset(libraryPageScopesRef.current, nextMode, current.sort)
      : 0;
    commitBrowseTransition(sanitizeBrowseRoute({ ...current, catalogMode: nextMode, offset: nextOffset }));
  }, [commitBrowseTransition, rememberBrowseScope]);

  const changeCatalogSort = useCallback((nextSort: CatalogSort) => {
    const current = uiRef.current ? browseRouteFromSnapshot(uiRef.current) : defaultBrowseRoute("library");
    if (current.sort === nextSort) return;
    if (current.view === "library") markLegacyLibrarySortHandled(nextSort);
    commitBrowseTransition(sanitizeBrowseRoute({ ...current, sort: nextSort, offset: 0 }));
  }, [commitBrowseTransition]);

  const changeDiscoverMode = useCallback((nextMode: DiscoverMode) => {
    if (nextMode === discoverModeRef.current) return;
    const current = uiRef.current ? browseRouteFromSnapshot(uiRef.current) : defaultBrowseRoute("discover");
    setDiscoverLoading(true);
    setDiscoverError("");
    setDiscoverErrorKind("batch");
    commitBrowseTransition(sanitizeBrowseRoute({ ...current, view: "discover", discoverMode: nextMode }));
  }, [commitBrowseTransition]);

  const changeFavoritesPage = useCallback((nextOffset: number) => {
    const current = uiRef.current ? browseRouteFromSnapshot(uiRef.current) : defaultBrowseRoute("my");
    paginationFocusIntentRef.current = "favorites";
    paginationFocusSawBusyRef.current = false;
    commitBrowseTransition(sanitizeBrowseRoute({ ...current, view: "my", offset: Math.max(0, nextOffset) }), { scroll: false });
    window.requestAnimationFrame(() => document.querySelector(".my-summary")?.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" }));
  }, [commitBrowseTransition]);

  const clearSearch = useCallback(() => {
    const current = uiRef.current ? browseRouteFromSnapshot(uiRef.current) : defaultBrowseRoute("search");
    commitBrowseTransition(sanitizeBrowseRoute({ ...current, view: "search", searchQuery: "", offset: 0 }), { searchDraft: "" });
    window.setTimeout(() => searchRef.current?.focus(), 0);
  }, [commitBrowseTransition]);

  const content = useMemo(() => {
    if (view === "home") {
      const heroProgress = hero ? progressFor(hero) : null;
      const heroPercent = Math.round(heroProgress?.percent || 0);
      const creator = heroCreator(heroDetail);
      const minutes = hero ? remainingMinutes(hero) : null;
      const lastRead = hero ? formatLastRead(hero, locale) : "";
      return (
        <section className="home-view">
          <EditorialMasthead
            className="home-intro"
            eyebrow={tr("今晚的书架", "YOUR EVENING SHELF", "今夜の本棚")}
            title={greeting(locale)}
            titleID="home-page-title"
            folio={tr("01 / 首页", "01 / HOME", "01 / ホーム")}
            meta={<time className="home-date" dateTime={localDateKey()}>{formatDay(locale)}</time>}
          />
          {homeHeroLoading ? <Status>{tr("正在整理今晚的书架…", "Preparing tonight's shelf…", "今夜の本棚を整えています…")}</Status> : homeHeroError ? <Status kind="error">{homeHeroError}</Status> : hero ? (
            <EveningHero
              cover={<Cover item={hero} eager />}
              eyebrow={heroMode === "continue" ? tr("继续阅读", "CONTINUE READING", "続きを読む") : tr("书架新入库", "NEW ON YOUR SHELF", "本棚の新着")}
              title={<>{cleanTitle(itemTitle(hero, locale))} <i>·</i> {heroPosition(hero, heroDetail, locale)}{heroProgress ? <> <i>·</i> {heroPercent}%</> : null}</>}
              subtitle={heroProgress
                ? tr("上次读到 {page} / {count} 页{creator}", "Last read: page {page} of {count}{creator}", "前回：{count}ページ中{page}ページ{creator}", { page: heroProgress.index + 1, count: heroProgress.count, creator: creator ? ` · ${creator}` : "" })
                : pageMeta(hero, locale)}
              progressPercent={heroProgress ? heroPercent : null}
              action={heroProgress?.completed
                ? tr("重新阅读", "Read again", "もう一度読む")
                : heroMode === "continue"
                  ? tr("继续阅读", "Continue reading", "続きを読む")
                  : isSeries(hero)
                    ? tr("查看系列", "View series", "シリーズを見る")
                    : tr("开始阅读", "Start reading", "読み始める")}
              onAction={() => isSeries(hero) ? openDetail(hero) : openReader(
                hero as WorkSummary,
                heroProgress?.completed ? 0 : undefined,
                hero === continuedHero && continueTarget?.series ? {
                  seriesID: continueTarget.series.group_id,
                  nextItem: continueTarget.next_item || undefined,
                } : {},
              )}
              note={heroNote(hero, heroDetail, locale)}
              noteLabel={String(heroDetail?.mark?.notes || "").trim() ? tr("私人备注", "PRIVATE NOTE", "非公開メモ") : tr("阅读提示", "READING NOTE", "読書メモ")}
              noteMeta={<><span>{minutes === 0
                ? tr("本章已读完", "Chapter finished", "この章は読了済み")
                : minutes
                  ? tr("预计剩余约 {minutes} 分钟", "About {minutes} min left", "残り約{minutes}分", { minutes })
                  : tr("暂无法估算剩余时间", "Time remaining unavailable", "残り時間を計算できません")}</span>{lastRead ? <time>{lastRead}</time> : null}</>}
              folio={heroProgress ? String(heroProgress.index + 1).padStart(2, "0") : "NEW"}
              coverBadge={heroMode === "continue" ? "READING" : "NEW"}
            />
          ) : <Status kind="empty">{tr("还没有阅读记录，先从书库挑一本吧。", "No reading history yet. Pick something from the library.", "読書履歴はまだありません。ライブラリから一冊選びましょう。")}</Status>}
          {continueLoading && hero ? <p className="home-refresh-note" role="status">{tr("正在核对最新书签…", "Checking the latest bookmark…", "最新のしおりを確認しています…")}</p> : null}
          {continueError ? <div className="catalog-inline-error home-history-error" role="alert"><span>{continueTarget
            ? tr("最新书签暂时无法同步，当前保留上次续读位置：{error}", "The latest bookmark could not sync; keeping the previous position: {error}", "最新のしおりを同期できないため、前回の位置を保持します：{error}", { error: continueError })
            : tr("续读记录暂时没有读取成功，当前先展示新入库作品：{error}", "Reading history could not load; showing new arrivals for now: {error}", "続きの履歴を読み込めないため、代わりに新着作品を表示します：{error}", { error: continueError })}</span><button type="button" onClick={() => setDataRevision((current) => current + 1)}>{tr("重新读取", "Reload", "再読み込み")}</button></div> : null}
          <section className="home-section">
            <SectionHeader title={tr("最近入库", "Recently added", "最近追加された作品")} eyebrow={tr("新入库", "NEW ARRIVALS", "新着")} action={tr("查看全部", "View all", "すべて見る")} onAction={() => activateView("library")} />
            {recent.length ? <><div className="book-grid home-book-grid">{recent.slice(0, 6).map((item, index) => <BookCard key={itemID(item)} item={item} index={index} context="new" onOpen={openDetail} />)}</div>{recentLoading ? <p className="catalog-refresh-note" role="status">{tr("正在同步最近入库…", "Syncing recent arrivals…", "新着作品を同期しています…")}</p> : null}{recentError ? <div className="catalog-inline-error" role="alert"><span>{tr("当前保留上次读取的最近入库作品：{error}", "Keeping the last loaded arrivals: {error}", "前回読み込んだ新着作品を保持します：{error}", { error: recentError })}</span><button type="button" onClick={() => setDataRevision((current) => current + 1)}>{tr("重新读取", "Reload", "再読み込み")}</button></div> : null}</> : recentLoading ? <CatalogSkeleton count={6} className="home-book-grid" /> : recentError ? <div className="catalog-inline-error" role="alert"><span>{recentError}</span><button type="button" onClick={() => setDataRevision((current) => current + 1)}>{tr("重新读取", "Reload", "再読み込み")}</button></div> : <Status kind="empty">{tr("最近还没有新入库的作品。", "No recent arrivals yet.", "最近追加された作品はまだありません。")}</Status>}
          </section>
        </section>
      );
    }

    if (view === "settings") {
      const readerFitLabel = readerFitPreference === "auto"
        ? tr("自动", "Auto", "自動")
        : readerFitPreference === "fit-page"
        ? tr("整页", "Fit page", "ページ全体")
        : readerFitPreference === "fit-width"
          ? tr("适宽", "Fit width", "幅に合わせる")
          : tr("横页拆分", "Split spreads", "見開きを分割");
      return (
        <section className="workspace-page settings-page">
          <button className="subpage-back" type="button" onClick={returnToMy}>← {tr("返回我的", "Back to My shelf", "マイページへ戻る")}</button>
          <EditorialMasthead
            className="settings-masthead"
            eyebrow={tr("阅读设置", "READING SETTINGS", "読書設定")}
            title={tr("阅读偏好", "Reading preferences", "読書設定")}
            titleID="settings-page-title"
            folio={tr("06 / 设置", "06 / SETTINGS", "06 / 設定")}
            meta={<span>{readerFitLabel}</span>}
          />
          <p className="page-lead settings-lead">{tr(
            "这里保存界面和阅读器布局偏好，并显示只读的本地运行状态；不会运行任何维护任务。单本作品已保存的布局与停留位置仍优先恢复。",
            "Choose the interface language and default reader layout, and view read-only local diagnostics. No maintenance task runs here. A saved layout and position for an individual book still takes priority.",
            "表示言語と既定のリーダーレイアウトを選び、読み取り専用のローカル診断を確認できます。ここではメンテナンスタスクを実行しません。作品ごとに保存されたレイアウトと位置が引き続き優先されます。",
          )}</p>
          <section className="settings-reader-card settings-language-card" aria-labelledby="interface-language-title">
            <span>{tr("界面语言", "INTERFACE LANGUAGE", "表示言語")}</span>
            <h2 id="interface-language-title">{tr("界面语言", "Interface language", "表示言語")}</h2>
            <p>{tr(
              "只切换应用界面的文字；不会翻译书籍内容、标题、作者或目录元数据。",
              "This changes interface text only. Book contents, titles, creators, and catalog metadata are not translated.",
              "切り替わるのは画面表示だけです。作品の内容、タイトル、作者、カタログのメタデータは翻訳されません。",
            )}</p>
            <div className="settings-choice settings-language-choice" role="group" aria-label={tr("界面语言", "Interface language", "表示言語")}>
              {LOCALE_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.id}
                  lang={option.id}
                  aria-pressed={locale === option.id}
                  onClick={() => setLocale(option.id)}
                >
                  <strong>{option.label}</strong>
                  <small>{option.id}</small>
                </button>
              ))}
            </div>
            <output aria-live="polite">{tr("当前界面：{language}", "Interface: {language}", "表示言語：{language}", { language: LOCALE_OPTIONS.find((option) => option.id === locale)?.label || locale })}</output>
          </section>
          <AppearanceControl {...appearance} />
          <section className="settings-reader-card" aria-labelledby="reader-preference-title">
            <span>{tr("阅读布局", "READING LAYOUT", "読書レイアウト")}</span>
            <h2 id="reader-preference-title">{tr("默认阅读布局", "Default reader layout", "既定の表示レイアウト")}</h2>
            <p>{tr("用于还没有保存过单本布局的作品。已经读过的作品仍优先恢复它自己的布局和滚动位置。", "Used for books without a saved layout. Previously opened books still restore their own layout and scroll position first.", "作品ごとのレイアウトが未保存の場合に使います。既読の作品では、その作品のレイアウトとスクロール位置が優先して復元されます。")}</p>
            <div className="settings-choice" role="group" aria-label={tr("默认阅读布局", "Default reader layout", "既定の表示レイアウト")}>
              <button type="button" aria-pressed={readerFitPreference === "auto"} onClick={() => changeReaderFitPreference("auto")}><strong>{tr("自动", "Auto", "自動")}</strong><small>{tr("普通页整页显示，超长条漫自动适宽滚动", "Show ordinary pages whole; fit tall strips to width for scrolling", "通常のページは全体表示、縦長の漫画は幅に合わせてスクロール")}</small></button>
              <button type="button" aria-pressed={readerFitPreference === "fit-page"} onClick={() => changeReaderFitPreference("fit-page")}><strong>{tr("整页", "Fit page", "ページ全体")}</strong><small>{tr("始终完整显示一页，方便检查整页结构", "Always show the full page to inspect its layout", "常にページ全体を表示し、構成を確認")}</small></button>
              <button type="button" aria-pressed={readerFitPreference === "fit-width"} onClick={() => changeReaderFitPreference("fit-width")}><strong>{tr("适宽", "Fit width", "幅に合わせる")}</strong><small>{tr("按屏幕宽度放大，适合手机长读", "Scale to screen width; ideal for long reading on phones", "画面幅に拡大。スマートフォンでの縦読み向け")}</small></button>
              <button type="button" aria-pressed={readerFitPreference === "split-wide"} onClick={() => changeReaderFitPreference("split-wide")}><strong>{tr("横页拆分", "Split spreads", "見開きを分割")}</strong><small>{tr("宽图按日漫顺序先右后左，竖页保持整页", "Read wide spreads right half first; portrait pages stay whole", "横長ページは右から左へ分割し、縦長ページは全体表示")}</small></button>
            </div>
            <output aria-live="polite">{tr("当前默认：{layout}", "Default: {layout}", "既定：{layout}", { layout: readerFitLabel })}</output>
          </section>
          <RuntimeDiagnosticsLite />
        </section>
      );
    }

    if (view === "discover") {
      const activeDiscover = discover?.random_mode === discoverMode ? discover : null;
      const randomItems = activeDiscover?.random_items || [];
      const discoverHistory = discover?.history || [];
      const stats = discover?.stats;
      return (
        <section className="catalog-page discover-view">
          <EditorialMasthead
            className="catalog-header discover-page-header"
            eyebrow={tr("发现空间", "DISCOVERY ROOM", "発見の部屋")}
            title={tr("发现一本意外之喜", "Find an unexpected favorite", "思いがけない一冊を見つける")}
            titleID="discover-page-title"
            folio={tr("03 / 发现", "03 / DISCOVER", "03 / 見つける")}
            meta={<span>{tr("不带维护任务，只保留闲逛的乐趣", "Browse for pleasure—no maintenance tasks", "メンテナンス作業なしで、気軽に本棚を巡ります")}</span>}
          />
          <DiscoveryLead
            modeLabel={discoverModeInfo.label}
            title={discoverModeInfo.title}
            copy={discoverModeInfo.copy}
            loading={discoverLoading}
            opening={randomOpening}
            onOpenRandom={() => { void openRandomDiscoverWork(); }}
            onRefresh={() => setDiscoverRevision((current) => current + 1)}
          />
          <DiscoveryModeRail
            active={discoverMode}
            options={localizedDiscoverModes.map((mode) => ({
              id: mode.id,
              label: mode.label,
              hint: mode.id === "unread"
                ? tr("第一次见", "First look", "初めて")
                : mode.id === "reading"
                  ? tr("接着读", "Continue", "続きから")
                  : mode.id === "liked"
                    ? tr("偏好里", "From your likes", "好みから")
                    : mode.id === "reread"
                      ? tr("再翻一次", "Open again", "もう一度")
                      : tr("全馆抽取", "Whole library", "全ライブラリ"),
            }))}
            onChange={changeDiscoverMode}
          />
              {discoverError ? <div className="catalog-inline-error" role="alert"><span>{discoverError}</span><button type="button" onClick={() => discoverErrorKind === "random" ? void openRandomDiscoverWork() : setDiscoverRevision((current) => current + 1)}>{discoverErrorKind === "random" ? tr("再抽一本", "Pick another", "もう一冊") : tr("重新载入书架", "Reload shelf", "本棚を再読み込み")}</button></div> : null}
          <div className="discover-shelf" ref={catalogTopRef} aria-busy={discoverLoading}>
            <SectionHeader title={tr("{mode}书架", "{mode} shelf", "{mode}の本棚", { mode: discoverModeInfo.label })} eyebrow={tr("今晚推荐 · {count}", "TONIGHT'S PICKS · {count}", "今夜のおすすめ · {count}", { count: discoverLoading && !activeDiscover ? "…" : randomItems.length })} action={activeDiscover ? tr("再换一批", "Refresh picks", "選び直す") : undefined} onAction={activeDiscover ? () => setDiscoverRevision((current) => current + 1) : undefined} />
            {discoverLoading && !activeDiscover ? <CatalogSkeleton count={12} /> : randomItems.length ? <div className="book-grid catalog-grid">{randomItems.map((item, index) => <BookCard key={itemID(item)} item={item} index={index} context="discover" priority={index < 2} onOpen={openDetail} />)}</div> : !discoverError ? <div className="catalog-state empty"><span>{tr("今晚暂无推荐", "NO PICKS TONIGHT", "今夜のおすすめなし")}</span><h2>{tr("这一格暂时没有书", "This shelf is empty for now", "この棚にはまだ本がありません")}</h2><p>{tr("换一个发现范围，或让整座书库替你做决定。", "Choose another discovery filter, or let the whole library decide.", "別の条件を選ぶか、ライブラリ全体に任せてみてください。")}</p><button type="button" onClick={() => discoverMode === "any" ? setDiscoverRevision((current) => current + 1) : changeDiscoverMode("any")}>{discoverMode === "any" ? tr("重新抽取", "Pick again", "選び直す") : tr("改为随缘", "Surprise me", "おまかせにする")}</button></div> : null}
            {discoverLoading && activeDiscover ? <p className="catalog-refresh-note" role="status">{tr("正在从书架深处换一批封面…", "Finding another set deeper in the shelf…", "本棚の奥から別の作品を探しています…")}</p> : null}
          </div>
          <MetricLedger
            className="discover-stats discover-stats-after-shelf"
            label={tr("私人阅读概览", "Private reading overview", "非公開の読書概要")}
            items={[
              { label: tr("留下书签", "Bookmarked", "しおり"), value: stats ? compactNumber(stats.history_count, locale) : "—" },
              { label: tr("收藏", "Favorites", "お気に入り"), value: stats ? compactNumber(stats.favorite_count, locale) : "—" },
              { label: tr("喜欢", "Liked", "好き"), value: stats ? compactNumber(stats.liked_count, locale) : "—" },
              { label: tr("想重读", "Reread", "再読"), value: stats ? compactNumber(stats.reread_count, locale) : "—" },
            ]}
          />
          {discoverHistory.length ? <section className="discover-history"><SectionHeader title={tr("最近留下书签", "Recent bookmarks", "最近のしおり")} eyebrow={tr("阅读足迹 · {count}", "READING TRAIL · {count}", "読書の足跡 · {count}", { count: discoverHistory.length })} action={tr("查看我的", "View My shelf", "マイページを見る")} onAction={() => activateView("my")} /><div className="book-grid compact-grid">{discoverHistory.slice(0, 6).map((item, index) => <BookCard key={itemID(item)} item={item} index={index} onOpen={openDetail} />)}</div></section> : null}
        </section>
      );
    }

    if (view === "search") {
      const hasQuery = Boolean(searchQuery.trim());
      const resultStart = catalogPresentationTotal ? offset + 1 : 0;
      const resultEnd = Math.min(offset + PAGE_SIZE, catalogPresentationTotal);
      return (
        <section className="catalog-page search-view">
          <EditorialMasthead
            className="catalog-header search-page-header"
            eyebrow={tr("在书库中查找", "FIND IN LIBRARY", "ライブラリを検索")}
            title={tr("搜索全部馆藏", "Search the whole library", "ライブラリ全体を検索")}
            titleID="search-page-title"
            folio={tr("04 / 搜索", "04 / SEARCH", "04 / 検索")}
            meta={hasQuery ? <span>{catalogBusy ? tr("正在检索", "Searching", "検索中") : tr("{count} 个结果", "{count} results", "{count}件", { count: number(catalogPresentationTotal) })}</span> : <span>{tr("标题 · 作者 · 汉化组", "Title · Creator · Translation group", "タイトル · 作者 · 翻訳グループ")}</span>}
          />
          <SearchLead draft={searchDraft} hasQuery={hasQuery} query={searchQuery} onDraftChange={setSearchDraft} onSubmit={submitSearch} />
          {!hasQuery ? <SearchStart onBrowse={() => activateView("library")} onDiscover={() => activateView("discover")} /> : (
            <>
              <div className="library-toolbar search-toolbar">
                <div className="filter-tabs" role="group" aria-label={tr("结果类型", "Result type", "結果の種類")}>
                  {catalogModeOptionsFor(locale).map((option) => <button type="button" className={`filter-chip ${catalogMode === option.id ? "active" : ""}`} aria-pressed={catalogMode === option.id} onClick={() => changeCatalogMode(option.id)} key={option.id}>{option.label}</button>)}
                </div>
                <label className="select-field"><span>{tr("排序", "Sort", "並び順")}</span><select value={sort} onChange={(event) => changeCatalogSort(event.target.value as CatalogSort)}>{catalogSortOptionsFor(locale).map((option) => <option value={option.id} key={option.id}>{option.label}</option>)}</select></label>
              </div>
              <div className="search-result-line" ref={catalogTopRef} role="status" tabIndex={-1}><span>{catalogBusy
                ? tr("正在核对馆藏…", "Checking the library…", "ライブラリを確認しています…")
                : catalogPresentationTotal
                  ? tr("显示 {start}–{end}，共 {count} 个结果", "Showing {start}–{end} of {count} results", "{count}件中{start}～{end}件を表示", { start: number(resultStart), end: number(resultEnd), count: number(catalogPresentationTotal) })
                  : tr("没有找到“{query}”", "No results for “{query}”", "「{query}」は見つかりませんでした", { query: searchQuery })}</span><button type="button" onClick={clearSearch}>{tr("清除关键词", "Clear search", "検索語を消去")}</button></div>
              <div className="catalog-results" aria-busy={catalogBusy}>
                {catalogBusy && !catalogHasPresentationPage ? <CatalogSkeleton count={18} /> : catalogVisibleError ? <div className="catalog-state error" role="alert"><span>{tr("搜索中断", "SEARCH INTERRUPTED", "検索が中断されました")}</span><h2>{tr("这次检索没有完成", "The search did not finish", "検索を完了できませんでした")}</h2><p>{catalogVisibleError}</p><button type="button" onClick={retryCatalogPage}>{tr("重试", "Retry", "再試行")}</button></div> : catalogPresentationItems.length ? <><div className={`book-grid catalog-grid ${catalogShowingStale ? "is-stale" : ""}`.trim()} aria-hidden={catalogShowingStale ? true : undefined} inert={catalogShowingStale ? true : undefined}>{catalogPresentationItems.map((item, index) => <BookCard key={itemID(item)} item={item} index={index + catalogPresentationOffset} context="search" priority={index < 2} onOpen={openDetail} />)}</div>{catalogShowingStale ? <p className="catalog-refresh-note" role="status">{tr("正在载入这一页结果…", "Loading this result page…", "この結果ページを読み込んでいます…")}</p> : null}</> : <div className="catalog-state empty"><span>{tr("0 个结果", "0 RESULTS", "0件")}</span><h2>{tr("没有找到相符的封面", "No matching covers found", "一致する表紙が見つかりません")}</h2><p>{tr("试试更短的标题、作者姓氏，或清除类型限制。", "Try a shorter title, a creator's surname, or remove the type filter.", "タイトルを短くする、作者の姓を使う、または種類の絞り込みを解除してみてください。")}</p><div><button type="button" onClick={clearSearch}>{tr("清除关键词", "Clear search", "検索語を消去")}</button><button type="button" onClick={() => activateView("library")}>{tr("浏览全部馆藏", "Browse all", "すべて閲覧")}</button></div></div>}
              </div>
              {catalogPageReady && !catalogBusy && catalogPresentationTotal > PAGE_SIZE ? <Pagination page={page} pages={pages} label={tr("搜索结果分页", "Search result pages", "検索結果のページ")} onPageChange={(nextPage) => changeCatalogPage((nextPage - 1) * PAGE_SIZE)} /> : null}
            </>
          )}
        </section>
      );
    }

    const listLoading = view === "my" ? favoritesBusy && !favoritesPageReady : catalogBusy && !catalogHasPresentationPage;
    const listError = view === "my" ? (favoritesPageReady ? "" : favoritesError) : catalogVisibleError;
    return (
      <section className={`catalog-page ${view === "library" ? "library-page" : view === "my" ? "my-page" : ""}`}>
        {view === "library" ? <LibraryMasthead error={Boolean(catalogVisibleError)} loading={catalogBusy} mode={catalogMode} page={page} pages={pages} total={catalogPresentationTotal} /> : (
          <EditorialMasthead
            className="catalog-header personal-page-header"
            eyebrow={tr("私人书架", "PERSONAL SHELF", "自分の本棚")}
            title={tr("我的阅读", "My reading", "マイリーディング")}
            titleID="personal-page-title"
            folio={tr("05 / 我的", "05 / PERSONAL", "05 / マイページ")}
            meta={<span>{tr("书签、收藏与私人偏好", "Bookmarks, favorites, and private preferences", "しおり、お気に入り、非公開設定")}</span>}
          />
        )}
        {view === "my" ? (
          <>
            <MetricLedger
              className="my-summary personal-ledger"
              label={tr("私人阅读概览", "Private reading overview", "非公開の読書概要")}
              tabIndex={-1}
              items={[
                { label: tr("收藏", "Favorites", "お気に入り"), value: number(favoritesTotal) },
                { label: tr("最近记录", "Recent", "最近の履歴"), value: number(history.length) },
              ]}
            />
            <div className="my-links"><button type="button" onClick={() => activateView("settings")}><strong>{tr("阅读设置", "Reading settings", "読書設定")}</strong><small>{tr("界面语言、默认布局与翻页偏好", "Interface language, default layout, and page-turning preferences", "表示言語、既定レイアウト、ページ送り設定")}</small><span>→</span></button></div>
            <div className="my-history">
              <SectionHeader title={tr("阅读足迹", "Reading trail", "読書の足跡")} eyebrow={tr("最近阅读 · {count}", "RECENTLY READ · {count}", "最近読んだ作品 · {count}", { count: history.length })} />
              {historyLoading && !history.length ? <CatalogSkeleton count={6} compact /> : historyError && !history.length ? <div className="catalog-inline-error" role="alert"><span>{historyError}</span><button type="button" onClick={() => setDataRevision((current) => current + 1)}>{tr("重新读取", "Reload", "再読み込み")}</button></div> : history.length ? <><div className="book-grid compact-grid">{history.slice(0, 6).map((item, index) => <BookCard key={itemID(item)} item={item} index={index} onOpen={openDetail} />)}</div>{historyLoading ? <p className="catalog-refresh-note" role="status">{tr("正在同步最新书签…", "Syncing the latest bookmarks…", "最新のしおりを同期しています…")}</p> : null}</> : <Status kind="empty">{tr("还没有阅读足迹。打开一本书后，阅读位置会自动留在这里。", "No reading trail yet. Open a book and its reading position will appear here automatically.", "読書の足跡はまだありません。作品を開くと、読書位置が自動的にここへ残ります。")}</Status>}
            </div>
            <SectionHeader title={tr("我的收藏", "My favorites", "お気に入り")} eyebrow={tr("收藏 · {count}", "FAVORITES · {count}", "お気に入り · {count}", { count: favoritesTotal })} />
          </>
        ) : null}
        {view === "library" ? (
          <LibraryToolbar ref={catalogTopRef} disabled={!libraryPageStateReady || !libraryPageStateConfirmed || libraryPageEntryRefreshing} error={Boolean(catalogVisibleError)} loading={catalogBusy} mode={catalogMode} page={page} pages={pages} sort={sort} onModeChange={changeCatalogMode} onSortChange={changeCatalogSort} />
        ) : null}
        {listLoading ? <CatalogSkeleton count={view === "my" ? 10 : 18} className={view === "library" ? "library-grid" : ""} /> : listError ? <div className="catalog-state error" role="alert"><span>{tr("书库中断", "LIBRARY INTERRUPTED", "ライブラリが中断されました")}</span><h2>{tr("书架暂时没有整理好", "The shelf is not ready yet", "本棚の準備ができていません")}</h2><p>{listError}</p><button type="button" onClick={view === "my" ? retryFavoritesPage : retryCatalogPage}>{tr("重试", "Retry", "再試行")}</button></div> : visibleItems.length ? (
          <div className={`book-grid catalog-grid ${view === "library" ? "library-grid" : ""} ${view === "library" && catalogShowingStale ? "is-stale" : ""}`.trim()} aria-busy={view === "my" ? favoritesBusy : catalogBusy} aria-hidden={view === "library" && catalogShowingStale ? true : undefined} inert={view === "library" && catalogShowingStale ? true : undefined}>{visibleItems.map((item, index) => <BookCard key={itemID(item)} item={item} index={index + visibleItemsOffset} priority={view === "library" && index < 2} onOpen={openDetail} />)}</div>
        ) : view === "my" && favoritesBusy ? <Status>{tr("正在同步这一页收藏…", "Syncing this page of favorites…", "このお気に入りページを同期しています…")}</Status> : <Status kind="empty">{view === "my" ? tr("还没有收藏。在作品详情中点“收藏”，它会留在这里。", "No favorites yet. Select Favorite in a work's details to keep it here.", "お気に入りはまだありません。作品詳細で「お気に入り」を選ぶと、ここに残ります。") : tr("当前条件下还没有作品。", "No works match the current filters.", "現在の条件に一致する作品はありません。")}</Status>}
        {view === "library" && catalogShowingStale ? <p className="catalog-refresh-note" role="status">{tr("正在载入这一页馆藏…", "Loading this library page…", "このライブラリページを読み込んでいます…")}</p> : null}
        {view === "my" && favoritesPageReady && visibleItems.length > 0 && favoritesBusy ? <p className="catalog-refresh-note" role="status">{tr("正在同步这一页收藏…", "Syncing this page of favorites…", "このお気に入りページを同期しています…")}</p> : null}
        {view === "my" && favoritesPageReady && favoritesError ? <div className="catalog-inline-error" role="alert"><span>{tr("当前保留上次读取的收藏：{error}", "Keeping the last loaded favorites: {error}", "前回読み込んだお気に入りを保持します：{error}", { error: favoritesError })}</span><button type="button" onClick={retryFavoritesPage}>{tr("重新读取", "Reload", "再読み込み")}</button></div> : null}
        {view === "library" && catalogPageReady && !catalogBusy && catalogPresentationTotal > PAGE_SIZE ? (
          <Pagination disabled={!libraryPageStateConfirmed || libraryPageEntryRefreshing} page={page} pages={pages} label={tr("书库分页", "Library pages", "ライブラリのページ")} kicker={tr("馆藏导航", "COLLECTION NAVIGATION", "コレクション移動")} onPageChange={(nextPage) => changeCatalogPage((nextPage - 1) * PAGE_SIZE)} />
        ) : null}
        {view === "my" && favoritesTotal > FAVORITES_PAGE_SIZE ? (
          <Pagination page={favoritesPage} pages={favoritesPages} label={tr("收藏分页", "Favorite pages", "お気に入りのページ")} onPageChange={(nextPage) => changeFavoritesPage((nextPage - 1) * FAVORITES_PAGE_SIZE)} />
        ) : null}
      </section>
    );
  }, [appearance, activateView, catalogBusy, catalogHasPresentationPage, catalogMode, catalogPageReady, catalogPresentationItems, catalogPresentationOffset, catalogPresentationTotal, catalogShowingStale, catalogVisibleError, changeCatalogMode, changeCatalogPage, changeCatalogSort, changeDiscoverMode, changeFavoritesPage, changeReaderFitPreference, clearSearch, continueError, continueLoading, continueTarget, continuedHero, discover, discoverError, discoverErrorKind, discoverLoading, discoverMode, discoverModeInfo, favorites, favoritesBusy, favoritesError, favoritesLoading, favoritesOffset, favoritesPage, favoritesPageReady, favoritesPages, favoritesTotal, hero, heroDetail, heroMode, history, historyError, historyLoading, homeHeroError, homeHeroLoading, libraryPageEntryRefreshing, libraryPageStateConfirmed, libraryPageStateReady, locale, offset, openDetail, openRandomDiscoverWork, openReader, page, pages, randomOpening, readerFitPreference, recent, recentError, recentLoading, retryCatalogPage, retryFavoritesPage, returnToMy, searchDraft, searchQuery, sort, totalWorks, view, visibleItems, visibleItemsOffset]);

  const closeDetailOnBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget && !detailBusy) closeDetail();
  };

  const searchShortcutLabel = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform)
    ? "⌘ K"
    : "Ctrl K";
  const browseSurfaceInert = detailLayerOpen;


  return (
    <div className="app-shell">
      <div className="app-surface" aria-hidden={reader || readerLoading ? true : undefined} inert={reader || readerLoading ? true : undefined}>
      <a className="skip-link" href="#main-content" aria-hidden={browseSurfaceInert ? true : undefined} inert={browseSurfaceInert ? true : undefined}>{tr("跳到正文", "Skip to content", "本文へ移動")}</a>
      <aside className="sidebar" aria-hidden={browseSurfaceInert ? true : undefined} inert={browseSurfaceInert ? true : undefined}>
        <Brand />
        <span className="sidebar-section-label">{tr("阅读空间", "READING ROOM", "読書スペース")}</span>
        <nav className="nav" aria-label={tr("主要导航", "Main navigation", "メインナビゲーション")}>
          {localizedNavItems.map((item) => <button type="button" className={`nav-item ${item.id === "my" ? "account-entry" : ""} ${view === item.id ? "active" : ""}`} aria-current={view === item.id ? "page" : undefined} onClick={() => activateView(item.id)} key={item.id}><small>{item.index}</small><strong>{item.label}</strong><span className="nav-arrow" aria-hidden="true">›</span></button>)}
        </nav>
        <div className="sidebar-spacer" />
        <span className="sidebar-section-label">{tr("偏好", "PREFERENCES", "設定")}</span>
        <nav className="nav secondary-nav" aria-label={tr("偏好导航", "Preference navigation", "設定ナビゲーション")}>
          <button type="button" className={`nav-item ${view === "settings" ? "active" : ""}`} aria-current={view === "settings" ? "page" : undefined} onClick={() => activateView("settings")}><small>↳</small><strong>{tr("阅读设置", "Reading settings", "読書設定")}</strong></button>
        </nav>
        <small className="library-count">{totalWorks > 0 ? tr("{count} 部作品", "{count} works", "{count}作品", { count: number(totalWorks) }) : tr("私人馆藏", "Private library", "非公開ライブラリ")}</small>
      </aside>

      <main ref={mainRef} id="main-content" className="main app-main" tabIndex={-1} aria-label={tr("{view}主内容", "{view} content", "{view}のメインコンテンツ", { view: localizedViewLabels[view] })} aria-hidden={browseSurfaceInert ? true : undefined} inert={browseSurfaceInert ? true : undefined}>
        <header className="topbar">
          <span className="room-title location-label">{tr("私人书架", "Private shelf", "非公開の本棚")}</span>
          <form className="search" role="search" onSubmit={submitSearch}>
            <input ref={searchRef} enterKeyHint="search" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder={tr("书名、作者或汉化组", "Title, creator or group", "タイトル・作者・翻訳者")} aria-label={tr("搜索作品、作者或汉化组", "Search works, creators, or translation groups", "作品、作者、翻訳グループを検索")} />
            <kbd>{searchShortcutLabel}</kbd>
          </form>
          <button className="theme-shortcut" type="button" aria-label={tr("切换昼夜配色", "Toggle night theme", "夜間テーマを切り替え")}
            onClick={() => appearance.update({ theme: document.documentElement.dataset.theme === "night" ? "paper" : "night" })}>
            <span aria-hidden="true">☾</span><span aria-hidden="true">☀</span>
          </button>
        </header>
        <div className="page-content">{content}</div>
      </main>

      <nav className="mobile-nav" aria-label={tr("手机导航", "Mobile navigation", "モバイルナビゲーション")} aria-hidden={browseSurfaceInert ? true : undefined} inert={browseSurfaceInert ? true : undefined}>
        {localizedNavItems.map((item) => { const active = view === item.id || (item.id === "my" && view === "settings"); return <button type="button" className={active ? "active" : ""} aria-current={active ? "page" : undefined} onClick={() => activateView(item.id)} key={item.id}><span>{item.index}</span>{item.label}</button>; })}
      </nav>

      {detailLayerOpen ? <div className="detail-overlay" onMouseDown={closeDetailOnBackdrop}>
        {!detail ? <section className="detail-panel pending-detail" role="dialog" aria-modal="true" aria-busy="true" aria-label={tr("正在打开作品", "Opening work", "作品を開いています")}><div className="detail-loading-card"><button ref={detailLoadingCloseRef} type="button" aria-label={tr("取消打开作品", "Cancel opening work", "作品を開くのを中止")} onClick={closeDetail}>×</button><span className="eyebrow">{tr("正在打开馆藏", "OPENING THE ARCHIVE", "アーカイブを開いています")}</span>{detailIntent ? <div className="detail-opening-preview"><Cover item={detailIntent} size={480} eager /><strong>{cleanTitle(itemTitle(detailIntent, locale))}</strong></div> : null}<Status>{tr("正在读取目录与标记…", "Loading the directory and marks…", "目次とマークを読み込み中…")}</Status><small>{tr("按 Esc 可取消", "Press Esc to cancel", "Escでキャンセル")}</small></div></section> : (
          <section ref={detailPanelRef} className="detail-panel" role="dialog" aria-modal="true" aria-hidden={readerLayerOpen ? true : undefined} inert={readerLayerOpen ? true : undefined} aria-labelledby="detail-heading" data-note-dirty={noteDirty ? "true" : "false"}>
            <AsyncRegionBoundary resetKey={`detail-${detail.kind}-${detailTargetID}`}
              title={tr("无法显示详情", "Details unavailable", "詳細を表示できません")}
              copy={tr("可以关闭详情继续浏览，或重新加载页面。", "Close to keep browsing, or reload this page.", "閉じて本棚に戻るか、ページを再読み込みしてください。")}
              close={{ label: tr("关闭详情", "Close details", "詳細を閉じる"), action: closeDetail }}>
              <DetailContent>{() => {
                const seriesProgressReady = detail?.kind === "series" && detail.progressState === "ready";
                const seriesProgressLoading = detail?.kind === "series" && detail.progressState !== "ready" && detail.progressState !== "error";
                const seriesProgressLabel = seriesProgressLoading
                  ? tr("核对中", "Checking", "確認中")
                  : tr("待核对", "Unconfirmed", "未確認");
                const seriesReaderTarget = detail?.kind === "series" ? seriesContinueItem(detail.data, detail.progress, seriesProgressReady) : undefined;
                const seriesReaderNextItem = detail?.kind === "series" && seriesReaderTarget
                  ? nextSeriesReadable(detail.data, seriesReaderTarget.candidate_id)
                  : undefined;
                const seriesReaderProgress = detail?.kind === "series" && seriesReaderTarget && detail.progress?.candidate_id === seriesReaderTarget.candidate_id
                  ? detail.progress
                  : seriesReaderTarget ? progressFor(seriesReaderTarget) : null;
                const seriesAggregate = detail?.kind === "series" ? seriesAggregateProgress(detail.data) : null;
                const detailWorkCreators = detail?.kind === "work" ? workCreatorNames(detail.data) : [];
                const detailWorkSeries = detail?.kind === "work" ? workSeriesNames(detail.data) : [];
                const detailWorkLanguages = detail?.kind === "work" ? workLanguageNames(detail.data) : [];
                const detailWorkTranslations = detail?.kind === "work" ? workTranslationNames(detail.data) : [];
                const detailRelatedEditionItems = detail?.kind === "work" ? uniqueRelatedWorks(detail.data.related?.editions, detail.data.work.candidate_id) : [];
                const detailRelatedSeriesItems = detail?.kind === "work" ? uniqueRelatedWorks(detail.data.related?.series, detail.data.work.candidate_id) : [];
                const detailRelatedCreatorItems = detail?.kind === "work" ? uniqueRelatedWorks(detail.data.related?.creators, detail.data.work.candidate_id) : [];
                return <>
                  <DetailHeader ref={detailCloseRef} kind={detail.kind} title={cleanTitle(detail.kind === "work" ? itemTitle(detail.data.work, locale) : itemTitle(detail.data.series, locale))} busy={detailBusy} onClose={closeDetail} />
                  {detail.kind === "work" ? (
                    <div ref={detailScrollRef} className="detail-body detail-work">
                      <div className="detail-work-intro detail-summary">
                        <DetailCoverFrame kind={tr("类型 · {kind}", "Type · {kind}", "種類 · {kind}", { kind: itemKindDisplayLabel(detail.data.work, locale) })} state={progressFor(detail.data.work) ? `${tr("已读", "READ", "既読")} ${Math.round(progressFor(detail.data.work)!.percent)}%` : tr("未读", "UNREAD", "未読")}>
                          <Cover item={detail.data.work} size={1200} eager />
                        </DetailCoverFrame>
                        <div className="detail-copy">
                          <span className="eyebrow">{tr("馆藏条目", "CATALOGUE ENTRY", "カタログ項目")}</span>
                          <h1 id="detail-heading">{cleanTitle(itemTitle(detail.data.work, locale))}</h1>
                          {detailWorkCreators.length || detailWorkSeries.length || detailWorkLanguages.length || detailWorkTranslations.length || detailRelatedEditionItems.length ? (
                            <dl className="detail-identities" aria-label={tr("作品元数据", "Work metadata", "作品メタデータ")}>
                              {detailRelatedEditionItems.length ? <div><dt>{tr("其他版本", "Other editions", "別の版")}</dt><dd><button type="button" onClick={() => focusRelatedSection("detail-related-editions-title")}>{tr("查看 {count} 本同作品版本", "View {count} other edition(s)", "同じ作品の別版を{count}件見る", { count: detailRelatedEditionItems.length })}</button></dd></div> : null}
                              {detailWorkCreators.length ? <div><dt>{tr("作者／社团", "Creator / circle", "作者／サークル")}</dt><dd><span>{detailWorkCreators.join(" · ")}</span>{detailRelatedCreatorItems.length ? <button type="button" onClick={() => focusRelatedSection("detail-related-creators-title")}>{tr("查看同作者作品", "View works by this creator", "同じ作者の作品を見る")}</button> : null}</dd></div> : null}
                              {detailWorkSeries.length ? <div><dt>{tr("系列", "Series", "シリーズ")}</dt><dd><span>{detailWorkSeries.join(" · ")}</span>{detailRelatedSeriesItems.length ? <button type="button" onClick={() => focusRelatedSection("detail-related-series-title")}>{tr("查看同系列作品", "View works in this series", "同じシリーズの作品を見る")}</button> : null}</dd></div> : null}
                              {detailWorkLanguages.length ? <div><dt>{tr("语言", "Language", "言語")}</dt><dd><span>{detailWorkLanguages.join(" · ")}</span></dd></div> : null}
                              {detailWorkTranslations.length ? <div><dt>{tr("汉化／翻译", "Translation", "翻訳")}</dt><dd><span>{detailWorkTranslations.join(" · ")}</span></dd></div> : null}
                            </dl>
                          ) : null}
                          <MetricLedger
                            className="detail-metric-ledger"
                            label={tr("作品信息", "Work information", "作品情報")}
                            items={[
                              { label: tr("可读页数", "Readable pages", "読めるページ"), value: numberValue(detail.data.work.readable_page_count) ? number(numberValue(detail.data.work.readable_page_count)) : "—" },
                              { label: tr("馆藏", "Library", "ライブラリ"), value: detail.data.work.display_library_name || detail.data.work.library_name || tr("本地", "Local", "ローカル") },
                              { label: tr("阅读进度", "Reading progress", "読書進捗"), value: progressFor(detail.data.work) ? `${Math.round(progressFor(detail.data.work)!.percent)}%` : tr("未读", "Unread", "未読") },
                            ]}
                          />
                          <div className="detail-actions">
                            <button className="button primary" type="button" disabled={!detail.data.work.can_read} onClick={() => openReader(detail.data.work, progressFor(detail.data.work)?.completed ? 0 : undefined, { seriesID: detail.data.series?.[0]?.group_id || undefined })}>{progressFor(detail.data.work)?.completed ? tr("重新阅读", "Read again", "もう一度読む") : progressFor(detail.data.work) ? tr("继续阅读", "Continue reading", "続きを読む") : tr("开始阅读", "Start reading", "読み始める")} <span>→</span></button>
                            <button className={`button favorite-button ${favoriteFor(detail.data.work, detail.data.mark) ? "active" : ""}`} type="button" aria-pressed={favoriteFor(detail.data.work, detail.data.mark)} disabled={favoriteSavingIDs.has(detail.data.work.candidate_id)} onClick={() => { const current = favoriteFor(detail.data.work, detail.data.mark); void changeFavorite(detail.data.work, !current, current); }}>{favoriteSavingIDs.has(detail.data.work.candidate_id) ? tr("保存中…", "Saving…", "保存中…") : favoriteFor(detail.data.work, detail.data.mark) ? tr("已收藏", "Favorited", "お気に入り済み") : tr("收藏", "Favorite", "お気に入り")}</button>
                          </div>
                        </div>
                      </div>
                      <RelatedWorks currentID={detail.data.work.candidate_id} editions={detail.data.related?.editions} series={detail.data.related?.series} creators={detail.data.related?.creators} onOpen={openDetail} />
                      <MetadataOverrideEditor detail={detail.data} disabled={detailBusy} onUpdated={applyWorkMetadataUpdate} />
                      <PersonalMarkPanel targetType="work" targetID={detail.data.work.candidate_id} mark={detail.data.mark} disabled={detailBusy} savingField={personalMarkSavingField} statusMessage={personalMarkStatus} onPatch={(payload, field) => { void saveDetailPersonalMark(payload, field); }} />
                      <div className="detail-lower-grid">
                        <PersonalNoteEditor title={tr("私人备注", "Private note", "非公開メモ")} placeholder={tr("留一句只属于这本书的话…", "Write a note just for this book…", "この作品だけのメモを残す…")} value={noteDraft} savedValue={String(detail.data.mark?.notes || "")} saving={noteSaving} onChange={setNoteDraft} onReset={() => setNoteDraft(String(detail.data.mark?.notes || ""))} onSave={() => { void savePersonalNote(); }} />
                        <section className="detail-section detail-about"><span>{tr("本地来源", "LOCAL SOURCE", "ローカルソース")}</span><h2>{tr("关于这本", "About this work", "この作品について")}</h2><p>{detail.data.work.relative_path || tr("本地书库作品", "Local library work", "ローカルライブラリの作品")}</p></section>
                      </div>
                    </div>
                  ) : (
                    <div ref={detailScrollRef} className="detail-body series-detail" data-progress-state={detail.progressState || "loading"}>
                      <div className="series-detail-intro">
                        <DetailCoverFrame kind={tr("系列", "SERIES", "シリーズ")} state={!seriesProgressReady ? seriesProgressLabel : seriesAggregate?.readPages ? `${tr("已读", "READ", "既読")} ${Math.round(seriesAggregate.percent)}%` : tr("未读", "UNREAD", "未読")}>
                          <Cover item={detail.data.series} size={1200} eager />
                        </DetailCoverFrame>
                        <div className="detail-copy">
                          <span className="eyebrow">{tr("馆藏条目 · 系列", "CATALOGUE ENTRY · SERIES", "カタログ項目 · シリーズ")}</span>
                          <h1 id="detail-heading">{cleanTitle(itemTitle(detail.data.series, locale))}</h1>
                          <p>{detail.data.sectioned ? detail.data.section_summary : (detail.data.series.item_summary || detail.data.section_summary)}</p>
                          <MetricLedger
                            className="detail-metric-ledger"
                            label={tr("系列信息", "Series information", "シリーズ情報")}
                            items={[
                              { label: tr("条目", "Entries", "項目"), value: number(numberValue(detail.data.series.counted_items, numberValue(detail.data.series.item_count))) || "—" },
                              { label: tr("分区", "Sections", "セクション"), value: number(numberValue(detail.data.series.section_count) || (detail.data.sectioned ? detail.data.sections.length : 1)) },
                              { label: tr("馆藏进度", "Library progress", "ライブラリ進捗"), value: !seriesProgressReady ? seriesProgressLabel : seriesAggregate?.readPages ? `${Math.round(seriesAggregate.percent)}%` : tr("未读", "Unread", "未読") },
                            ]}
                          />
                          <div className="detail-actions">
                            {seriesReaderTarget ? <button className="button primary" type="button" disabled={!seriesProgressReady} onClick={() => openReader(seriesReaderTarget, seriesReaderProgress?.completed ? 0 : undefined, { seriesID: detail.data.series.group_id, nextItem: seriesReaderNextItem })}>{!seriesProgressReady ? seriesProgressLoading ? tr("核对阅读进度中", "Checking reading progress", "読書進捗を確認中") : tr("确认进度后阅读", "Confirm progress to read", "進捗確認後に読む") : seriesReaderProgress?.completed ? tr("重新阅读", "Read again", "もう一度読む") : seriesReaderProgress ? tr("继续阅读", "Continue reading", "続きを読む") : tr("从{chapter}开始", "Start with {chapter}", "{chapter}から読む", { chapter: chapterLabel(seriesReaderTarget) })} <span>→</span></button> : null}
                            <button className={`button favorite-button ${favoriteFor(detail.data.series, detail.data.mark) ? "active" : ""}`} type="button" aria-pressed={favoriteFor(detail.data.series, detail.data.mark)} disabled={favoriteSavingIDs.has(detail.data.series.group_id)} onClick={() => { const current = favoriteFor(detail.data.series, detail.data.mark); void changeFavorite(detail.data.series, !current, current); }}>{favoriteSavingIDs.has(detail.data.series.group_id) ? tr("保存中…", "Saving…", "保存中…") : favoriteFor(detail.data.series, detail.data.mark) ? tr("已收藏系列", "Series favorited", "シリーズをお気に入り済み") : tr("收藏系列", "Favorite series", "シリーズをお気に入り")}</button>
                          </div>
                          {!seriesProgressReady ? <div className={`series-progress-check ${detail.progressState === "error" ? "is-error" : ""}`} role={detail.progressState === "error" ? "alert" : "status"}>
                            <span>{detail.progressState === "error"
                              ? tr("阅读进度未能确认：{error}。可重试，或直接选择章节单独核对。", "Reading progress could not be confirmed: {error}. Retry or choose a chapter to check it individually.", "読書進捗を確認できませんでした：{error}。再試行するか、章を選んで個別に確認できます。", { error: detail.progressError || seriesProgressLabel })
                              : tr("目录已就绪，正在核对上次阅读位置…", "The directory is ready. Checking your last reading position…", "目次を読み込みました。前回の読書位置を確認中…")}</span>
                            {detail.progressState === "error" ? <button type="button" onClick={retryDetailProgress}>{tr("重试进度核对", "Retry progress check", "進捗確認を再試行")}</button> : null}
                          </div> : null}
                          {seriesReaderTarget && seriesProgressReady ? <p className="series-resume-location"><span>{seriesReaderProgress
                            ? tr("继续位置：{chapter} · 第 {page}{count} 页", "Continue at {chapter} · page {page}{count}", "続き：{chapter} · {page}{count}ページ", { chapter: chapterLabel(seriesReaderTarget), page: seriesReaderProgress.index + 1, count: seriesReaderProgress.count ? ` / ${seriesReaderProgress.count}` : "" })
                            : tr("阅读起点：{chapter}", "Starting point: {chapter}", "開始位置：{chapter}", { chapter: chapterLabel(seriesReaderTarget) })}</span><button type="button" onClick={() => { pendingDetailScrollTopRef.current = null; setDirectoryLocateRevision((revision) => revision + 1); }}>{tr("在目录中定位", "Locate in directory", "目次で表示")}</button></p> : null}
                        </div>
                      </div>
                      <AsyncRegionBoundary resetKey={`series-directory-${detail.data.series.group_id}`} title={tr("章节目录暂时没有载入", "The chapter directory did not load", "章の目次を読み込めませんでした")} copy={tr("详情仍然保留。可能刚好遇到版本更新或短暂网络中断，请重新加载后再试。", "The details remain available. A version update or brief network interruption may have occurred; reload and try again.", "詳細はそのままです。更新や一時的なネットワーク中断の可能性があります。再読み込みしてお試しください。")}>
                        <Suspense fallback={<div className="series-directory-loading" role="status">{tr("正在排印章节目录…", "Preparing the chapter directory…", "章の目次を準備しています…")}</div>}>
                          <SeriesDirectory key={detail.data.series.group_id} data={detail.data} activeCandidateID={seriesProgressReady ? seriesReaderTarget?.candidate_id : undefined} progressLoading={seriesProgressLoading} progressUnknown={!seriesProgressReady} locateRevision={directoryLocateRevision} onOpen={(item, nextItem) => { const progress = seriesProgressReady ? progressFor(item) : null; openReader(item, progress?.completed ? 0 : undefined, { seriesID: detail.data.series.group_id, nextItem }); }} />
                        </Suspense>
                      </AsyncRegionBoundary>
                      <PersonalMarkPanel targetType="series" targetID={detail.data.series.group_id} mark={detail.data.mark} disabled={detailBusy} savingField={personalMarkSavingField} statusMessage={personalMarkStatus} onPatch={(payload, field) => { void saveDetailPersonalMark(payload, field); }} />
                      <PersonalNoteEditor title={tr("系列备注", "Series note", "シリーズメモ")} placeholder={tr("记录这个系列值得记住的地方…", "Record what you want to remember about this series…", "このシリーズで覚えておきたいことを記録…")} value={noteDraft} savedValue={String(detail.data.mark?.notes || "")} saving={noteSaving} onChange={setNoteDraft} onReset={() => setNoteDraft(String(detail.data.mark?.notes || ""))} onSave={() => { void savePersonalNote(); }} />
                    </div>
                  )}
                </>;
              }}</DetailContent>
            </AsyncRegionBoundary>
          </section>
        )}
      </div> : null}
      {detailError ? <div className="toast error" role="alert"><span>{detailError}</span>{readerRetryIntent ? <button type="button" onClick={() => { const { item, requestedIndex, ...context } = readerRetryIntent; setDetailError(""); setReaderRetryIntent(null); openReader(item, requestedIndex, context); }}>{tr("重试打开", "Try opening again", "もう一度開く")}</button> : null}<button type="button" onClick={() => { setDetailError(""); setReaderRetryIntent(null); }}>{tr("关闭", "Close", "閉じる")}</button></div> : null}

      </div>

      {toast ? <div className={`toast action-toast ${toast.kind === "error" ? "error" : "success"}`} role={toast.kind === "error" ? "alert" : "status"} aria-live="polite"><span>{toast.message}</span>{toast.actionLabel && toast.onAction ? <button type="button" onClick={() => { const action = toast.onAction; setToast(null); action?.(); }}>{toast.actionLabel}</button> : null}<button type="button" aria-label={tr("关闭提示", "Dismiss notification", "通知を閉じる")} onClick={() => setToast(null)}>×</button></div> : null}

      {readerLoading ? <section className="reader reader-loading" role="dialog" aria-modal="true" aria-label={tr("正在准备阅读", "Preparing the reader", "リーダーを準備しています")}><button ref={readerLoadingCloseRef} type="button" className="reader-loading-close" autoFocus onClick={closeReader} aria-label={tr("取消并退出阅读", "Cancel and exit the reader", "キャンセルしてリーダーを閉じる")}>×</button><Status>{tr("正在整理这本书的页序…", "Preparing this book's page order…", "この作品のページ順を準備しています…")}</Status></section> : null}
      {reader ? (
        <section ref={readerDialogRef} className={`reader ${readerEffectiveFitMode} ${reader.autoLongStrip ? "auto-long-strip" : ""} ${readerSplitWideActive ? "split-wide-active" : ""} ${reader.chromeVisible || reader.calibration || reader.ending ? "" : "reader-chrome-hidden"}`} role="dialog" aria-modal="true" aria-label={tr("正在阅读《{title}》", "Reading “{title}”", "『{title}』を読んでいます", { title: itemTitle(reader.item, locale) })} data-candidate-id={reader.item.candidate_id} data-next-candidate-id={reader.nextItem?.candidate_id || ""} data-auto-long-strip={reader.autoLongStrip ? "true" : "false"} data-split-wide-active={readerSplitWideActive ? "true" : "false"} data-split-panel={reader.splitPanel} onMouseMove={handleReaderPointerMove}>
          <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{readerLiveStatus}</span>
          <ReaderTopbar
            ref={readerCloseRef}
            title={cleanTitle(itemTitle(reader.item, locale))}
            kind={reader.seriesID ? "SERIES" : itemKindLabel(reader.item)}
            currentIndex={reader.index}
            requestedIndex={reader.requestedIndex}
            pageCount={reader.pages.count}
            imageLoading={reader.imageLoading}
            inactive={Boolean(reader.calibration)}
            onClose={closeReader}
            onReveal={() => revealReaderChrome()}
          />
          {reader.calibration ? <aside ref={readerCalibrationRef} className="reader-calibration" role="alertdialog" aria-modal="true" aria-busy={reader.calibrationSaving} aria-labelledby="reader-calibration-title" aria-describedby="reader-calibration-copy" tabIndex={-1}><span>{tr("阅读位置确认", "READING POSITION CHECK", "読書位置の確認")}</span><strong id="reader-calibration-title">{tr("旧书签需要重新确认", "Confirm the old bookmark", "以前のしおりを確認してください")}</strong><p id="reader-calibration-copy">{tr("旧记录在第 {oldPage} / {oldCount} 页。当前显示第 {page} / {count} 页；你可以先微调页码，确认前不会覆盖原有进度。", "The old bookmark was on page {oldPage} of {oldCount}. Page {page} of {count} is shown now. You can adjust the page first; the old progress will not be replaced until you confirm.", "以前のしおりは {oldCount} ページ中 {oldPage} ページ目でした。現在は {count} ページ中 {page} ページ目を表示しています。先にページを調整でき、確認するまでは以前の進捗を上書きしません。", { oldPage: number(reader.calibration.oldIndex + 1), oldCount: reader.calibration.oldCount ? number(reader.calibration.oldCount) : "?", page: number(reader.index + 1), count: number(reader.pages.count) })}</p><span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{reader.calibrationSaving ? tr("正在确认阅读位置，请稍候。", "Confirming the reading position. Please wait.", "読書位置を確認しています。しばらくお待ちください。") : reader.imageLoading ? tr("正在载入第 {page} 页，共 {count} 页。", "Loading page {page} of {count}.", "全 {count} ページ中 {page} ページ目を読み込んでいます。", { page: number(reader.requestedIndex + 1), count: number(reader.pages.count) }) : tr("当前是第 {page} 页，共 {count} 页。", "Page {page} of {count} is currently shown.", "現在、全 {count} ページ中 {page} ページ目です。", { page: number(reader.index + 1), count: number(reader.pages.count) })}</span>{reader.error ? <div className="reader-calibration-error" role="alert"><span>{reader.error}</span><button type="button" onClick={retryReaderPage}>{tr("重试当前页", "Retry this page", "このページを再試行")}</button></div> : null}<div className="reader-calibration-pages"><button type="button" disabled={reader.calibrationSaving || reader.requestedIndex <= 0} onClick={() => goToReaderPage(reader.requestedIndex - 1)}>{tr("← 前一页", "← Previous page", "← 前のページ")}</button><button type="button" disabled={reader.calibrationSaving || reader.requestedIndex >= reader.pages.count - 1} onClick={() => goToReaderPage(reader.requestedIndex + 1)}>{tr("后一页 →", "Next page →", "次のページ →")}</button></div><div><button type="button" disabled={reader.calibrationSaving} onClick={closeReader}>{tr("先退出", "Exit for now", "いったん閉じる")}</button><button ref={readerCalibrationPrimaryRef} type="button" className="primary" disabled={reader.calibrationSaving || reader.imageLoading || Boolean(reader.error)} onClick={() => { void confirmReaderCalibration(); }}>{reader.calibrationSaving ? tr("正在确认…", "Confirming…", "確認中…") : tr("以当前页继续", "Continue from this page", "このページから続ける")}</button></div></aside> : null}
          <div
            ref={readerStageRef}
            className={`reader-stage ${readerEffectiveFitMode} ${reader.autoLongStrip ? "auto-long-strip" : ""} ${readerSplitWideActive ? "split-wide-active" : ""} ${readerVisualLoading ? "is-loading" : ""}`}
            data-auto-long-strip={reader.autoLongStrip ? "true" : "false"}
            data-split-wide-active={readerSplitWideActive ? "true" : "false"}
            data-split-panel={reader.splitPanel}
            tabIndex={reader.calibration ? -1 : 0}
            aria-busy={reader.imageLoading}
            aria-hidden={reader.calibration ? true : undefined}
            inert={reader.calibration ? true : undefined}
            aria-label={tr("漫画页面。左右方向键翻页，上下方向键滚动或翻页，按 Tab 进入阅读控制。", "Comic page. Use Left and Right to turn pages, Up and Down to scroll or turn pages, and Tab to enter the reader controls.", "漫画ページです。左右キーでページを移動し、上下キーでスクロールまたはページ移動、Tabキーでリーダー操作へ移動します。")}
            onClick={handleReaderStageClick}
            onScroll={handleReaderScroll}
            onTouchStart={(event) => {
              if (event.touches.length !== 1) {
                readerTouchStartRef.current = null;
                return;
              }
              const touch = event.touches[0];
              readerTouchStartRef.current = touch && touch.clientX > 24 ? { x: touch.clientX, y: touch.clientY } : null;
            }}
            onTouchMove={(event) => { if (event.touches.length !== 1) readerTouchStartRef.current = null; }}
            onTouchEnd={(event) => {
              const start = readerTouchStartRef.current;
              const touch = event.changedTouches[0];
              readerTouchStartRef.current = null;
              if (!start || !touch) return;
              const stage = readerStageRef.current;
              const current = uiRef.current?.reader;
              if (current && readerUsesScrollableWidthLayout(current.fitMode, current.imageNaturalWidth, current.imageNaturalHeight) && stage && stage.scrollWidth > stage.clientWidth + 8) return;
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              if (Math.abs(dx) < 58 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
              readerSuppressClickRef.current = true;
              if (readerSuppressClickTimerRef.current !== null) window.clearTimeout(readerSuppressClickTimerRef.current);
              readerSuppressClickTimerRef.current = window.setTimeout(() => {
                readerSuppressClickRef.current = false;
                readerSuppressClickTimerRef.current = null;
              }, 520);
              moveReader(dx < 0 ? 1 : -1, false);
            }}
            onTouchCancel={() => { readerTouchStartRef.current = null; }}
          >
            {reader.ending ? (
              <article ref={readerEndingRef} className="reader-ending-card" data-kicker={tr("本话结束 / 继续", "END / CONTINUE", "終了 / 続ける")} tabIndex={-1}>
                <h2>{tr("本话读完", "Chapter finished", "この話を読み終えました")}</h2>
                <p>{reader.nextItem ? tr("下一话是《{title}》，可以直接接着读。", "Next is “{title}”. You can continue right away.", "次は『{title}』です。このまま続けて読めます。", { title: cleanTitle(itemTitle(reader.nextItem, locale)) }) : tr("这已经是当前目录里最后一个可读条目。", "This is the last readable entry in the current directory.", "現在の目次で読める最後の項目です。")}</p>
                <div className="reader-ending-actions"><button type="button" onClick={() => moveReader(-1)}>{tr("返回末页", "Return to last page", "最後のページに戻る")}</button>{reader.nextItem ? <button className="primary" type="button" onClick={() => openNextReader()}>{tr("阅读下一话", "Read next chapter", "次の話を読む")}</button> : null}<button type="button" onClick={closeReader}>{tr("退出阅读", "Exit reader", "リーダーを閉じる")}</button></div>
                {!reader.nextItem && <ReaderRelated key={reader.item.candidate_id} id={reader.item.candidate_id}
                  cached={detail?.kind === "work" && detail.data.work.candidate_id === reader.item.candidate_id ? detail.data : undefined}
                  onOpen={item => openNextReader(item, true)} />}
              </article>
            ) : (
              <>
                {reader.imageURL ? <img key={reader.imageURL} className={`reader-image ${readerSplitWideActive ? "is-split-wide" : ""}`} src={reader.imageURL} alt={readerSplitWideActive ? reader.splitPanel === 0 ? tr("第 {page} 页右半页", "Page {page}, right half", "{page} ページ目、右半分", { page: number(reader.index + 1) }) : tr("第 {page} 页左半页", "Page {page}, left half", "{page} ページ目、左半分", { page: number(reader.index + 1) }) : tr("第 {page} 页", "Page {page}", "{page} ページ目", { page: number(reader.index + 1) })} draggable={false} width={reader.imageNaturalWidth || undefined} height={reader.imageNaturalHeight || undefined} style={readerSplitImageStyle} /> : null}
                {readerVisualLoading ? <div className="reader-loading-layer"><span>{tr("正在显影第 {page} 页…", "Rendering page {page}…", "{page} ページ目を表示しています…", { page: number(reader.requestedIndex + 1) })}</span></div> : null}
                {reader.error ? <div className="reader-error-layer" role="alert"><div><h3>{tr("这一页没有顺利打开", "This page did not open", "このページを開けませんでした")}</h3><p>{reader.error}</p><div className="reader-error-actions"><button type="button" onClick={retryReaderPage}>{tr("重试本页", "Retry this page", "このページを再試行")}</button>{reader.requestedIndex > 0 ? <button type="button" onClick={() => moveReader(-1)}>{tr("上一页", "Previous page", "前のページ")}</button> : null}{reader.requestedIndex < reader.pages.count - 1 ? <button type="button" onClick={() => moveReader(1)}>{tr("下一页", "Next page", "次のページ")}</button> : null}<button type="button" onClick={closeReader}>{tr("退出", "Exit", "閉じる")}</button></div></div></div> : null}
              </>
            )}
          </div>
          <ReaderControls
            fitMode={reader.fitMode}
            pageDraft={readerPageDraft}
            pageCount={reader.pages.count}
            requestedIndex={reader.requestedIndex}
            calibrationOpen={Boolean(reader.calibration)}
            ending={reader.ending}
            hasNextItem={Boolean(reader.nextItem)}
            imageLoading={reader.imageLoading}
            splitWideActive={readerSplitWideActive}
            splitPanel={reader.splitPanel}
            pendingProgressCount={pendingProgressTotal}
            inactive={Boolean(reader.calibration)}
            onPrevious={() => moveReader(-1)}
            onNext={() => moveReader(1)}
            onFirst={() => goToReaderPage(0, false, 0)}
            onLast={() => goToReaderPage(reader.pages.count - 1, false, 0)}
            onOpenPreviousItem={reader.previousItem ? () => openNextReader(reader.previousItem) : undefined}
            onOpenNextItem={reader.nextItem ? () => openNextReader() : undefined}
            nextItemLabel={reader.nextItem ? readerNextItemLabel(reader.nextItem, locale) : undefined}
            onFitChange={changeReaderFit}
            onPageDraftChange={setReaderPageDraft}
            onPageDraftCommit={commitReaderPageDraft}
            onReveal={() => revealReaderChrome()}
          />
          {!reader.calibration && !reader.imageLoading && !reader.restoreScroll && !reader.error &&
            <ReaderResume key={reader.readAt} reader={reader} flush={flushPendingProgress} onResume={() => {
              const { item, seriesID, nextItem } = reader;
              replaceUiSnapshot(`reader:${item.candidate_id}`, {
                reader: null, readerLoading: true, readerIntent: { item, seriesID, nextItem },
              });
              void loadReaderForEntry(item, undefined, historyCurrentRef.current, { seriesID, nextItem });
            }} />}
          <ReaderProgress currentIndex={reader.index} pageCount={reader.pages.count} />
        </section>
      ) : null}
    </div>
  );
}

export default App;
