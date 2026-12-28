import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowsClockwise,
  CheckCircle,
  Compass,
  Disc,
  FolderPlus,
  ListChecks,
  Plus,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { Titlebar } from "./components/Titlebar";
import { Sidebar, ActiveTab } from "./components/Sidebar";
import { DropZone } from "./components/DropZone";
import { ScanView } from "./components/ScanView";
import { InspectDrawer } from "./components/InspectDrawer";
import { InjectView } from "./components/InjectView";
import { ConvertView } from "./components/ConvertView";
import { SettingsModal } from "./components/SettingsModal";
import { FolderPickerModal } from "./components/FolderPickerModal";
import { LandingPage } from "./components/LandingPage";
import { shouldAutostartStudio } from "./data/landingData";
import {
  ConvertItemResult,
  InjectItemResult,
  ProgressEvent,
  ScanItem,
} from "./types/injector";
import {
  isTauriEnvironment,
  onInjectorProgress,
  pickAudioFiles,
  pickLibraryFolder,
  registerFolderPicker,
  runConvert,
  runInject,
  runInspect,
  runScan,
} from "./lib/tauriClient";

interface AppleToast {
  id: number;
  type: "success" | "error" | "info";
  title: string;
  message: string;
}

// The sample files ship with the repository, not with the desktop installer.
const HAS_DEMO_LIBRARY = !isTauriEnvironment();

type ViewMode = "landing" | "studio" | "notFound";

const MAX_INSPECT_CACHE = 50;

function resolveInitialViewMode(
  search: string,
  hash: string,
  pathname: string = "/"
): ViewMode {
  if (shouldAutostartStudio(search, hash)) {
    return "studio";
  }
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  if (normalizedPath !== "/" && normalizedPath !== "/index.html") {
    return "notFound";
  }
  const params = new URLSearchParams(search);
  const viewParam = params.get("view")?.toLowerCase();
  const normalizedHash = hash.toLowerCase();

  if (
    viewParam === "404" ||
    normalizedHash === "#404" ||
    (viewParam && viewParam !== "landing" && viewParam !== "studio")
  ) {
    return "notFound";
  }
  return "landing";
}

export const App: React.FC = () => {
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== "undefined"
      ? resolveInitialViewMode(
          window.location.search,
          window.location.hash,
          window.location.pathname
        )
      : "landing"
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("scan");
  const [scannedItems, setScannedItems] = useState<ScanItem[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [inspectedItem, setInspectedItem] = useState<ScanItem | null>(null);
  const [recursiveScan, setRecursiveScan] = useState<boolean>(true);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isInjecting, setIsInjecting] = useState<boolean>(false);
  const [isConverting, setIsConverting] = useState<boolean>(false);

  const [currentProgress, setCurrentProgress] = useState<ProgressEvent | null>(
    null
  );
  const [injectResults, setInjectResults] = useState<InjectItemResult[]>([]);
  const [convertResults, setConvertResults] = useState<ConvertItemResult[]>([]);
  const [toast, setToast] = useState<AppleToast | null>(null);
  const [folderPickerState, setFolderPickerState] = useState<{
    open: boolean;
    title: string;
    confirmLabel: string;
    resolve: ((value: string | null) => void) | null;
  }>({
    open: false,
    title: "Select library folder",
    confirmLabel: "Scan folder",
    resolve: null,
  });

  // LRU cache
  const inspectCache = useRef<Map<string, ScanItem>>(new Map());

  useEffect(() => {
    registerFolderPicker(
      (options) =>
        new Promise<string | null>((resolve) => {
          setFolderPickerState({
            open: true,
            title: options?.title || "Select library folder",
            confirmLabel: options?.confirmLabel || "Scan folder",
            resolve,
          });
        })
    );
    return () => registerFolderPicker(null);
  }, []);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 6000);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const cacheInspectItem = useCallback((path: string, item: ScanItem) => {
    if (inspectCache.current.size >= MAX_INSPECT_CACHE) {
      const oldestKey = inspectCache.current.keys().next().value;
      if (oldestKey) {
        inspectCache.current.delete(oldestKey);
      }
    }
    inspectCache.current.set(path, item);
  }, []);

  const showToast = useCallback(
    (type: "success" | "error" | "info", title: string, message: string) => {
      const id = Date.now();
      setToast({ id, type, title, message });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4000);
    },
    []
  );

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    onInjectorProgress((evt) => {
      setCurrentProgress(evt);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const handleInspect = useCallback(
    async (item: ScanItem) => {
      const cached = inspectCache.current.get(item.path);
      if (cached) {
        setInspectedItem(cached);
        return;
      }
      try {
        const full = await runInspect(item.path, true);
        cacheInspectItem(item.path, full);
        setInspectedItem(full);
      } catch (e) {
        console.error("Inspect failed:", e);
        setInspectedItem(item);
      }
    },
    [cacheInspectItem]
  );

  const inspectedIndex = useMemo(() => {
    if (!inspectedItem) return -1;
    return scannedItems.findIndex((i) => i.path === inspectedItem.path);
  }, [inspectedItem, scannedItems]);

  const handleNavigateInspect = useCallback(
    (direction: "prev" | "next") => {
      if (inspectedIndex === -1 || scannedItems.length === 0) return;
      const nextIndex =
        direction === "next"
          ? (inspectedIndex + 1) % scannedItems.length
          : (inspectedIndex - 1 + scannedItems.length) % scannedItems.length;
      handleInspect(scannedItems[nextIndex]);
    },
    [inspectedIndex, scannedItems, handleInspect]
  );

  const handleCloseInspect = useCallback(() => {
    setInspectedItem(null);
    if (activeTab === "inspect") {
      setActiveTab("scan");
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === "inspect" && !inspectedItem && scannedItems.length > 0) {
      const target =
        scannedItems.find((i) => selectedPaths.has(i.path)) || scannedItems[0];
      handleInspect(target);
    }
  }, [activeTab, inspectedItem, scannedItems, selectedPaths, handleInspect]);

  const handlePathsSelected = useCallback(
    async (
      paths: string[],
      append: boolean = false,
      targetTab: ActiveTab = "scan"
    ) => {
      if (!paths || paths.length === 0) return;
      setIsScanning(true);
      setConfirmClear(false);
      try {
        const res = await runScan(paths, recursiveScan, false);
        if (!append) inspectCache.current.clear();
        setScannedItems((prev) => {
          if (!append || prev.length === 0) {
            return res.items;
          }
          const existingMap = new Map(prev.map((item) => [item.path, item]));
          for (const item of res.items) {
            existingMap.set(item.path, item);
          }
          return Array.from(existingMap.values());
        });
        setActiveTab(targetTab);

        showToast(
          "success",
          "Library scanned",
          `Loaded ${res.items.length} audio tracks · ${res.incomplete} incomplete`
        );
      } catch (e) {
        console.error("Scanning failed:", e);
        showToast("error", "Scan failed", String(e));
      } finally {
        setIsScanning(false);
      }
    },
    [recursiveScan, showToast]
  );

  const handleLaunchStudio = useCallback(
    (options?: { tab?: ActiveTab; loadDemo?: boolean }) => {
      const nextTab = options?.tab ?? "scan";
      setViewMode("studio");
      setActiveTab(nextTab);
      if (options?.loadDemo && HAS_DEMO_LIBRARY && scannedItems.length === 0) {
        void handlePathsSelected(["demo-library"], false, nextTab);
      }
    },
    [handlePathsSelected, scannedItems.length]
  );

  const handleReturnToLanding = useCallback(() => {
    setViewMode("landing");
  }, []);

  const handleToggleSelect = useCallback((path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const handleSelectMany = useCallback((paths: string[]) => {
    setSelectedPaths(new Set(paths));
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedPaths(new Set());
  }, []);

  const handleQuickAddFiles = async () => {
    const files = await pickAudioFiles();
    if (files.length > 0) {
      await handlePathsSelected(files, true);
    }
  };

  const handleQuickAddFolder = async () => {
    const folder = await pickLibraryFolder();
    if (folder) {
      await handlePathsSelected([folder], true);
    }
  };

  const handleRescan = async () => {
    if (scannedItems.length === 0) return;
    const paths = scannedItems.map((i) => i.path);
    await handlePathsSelected(paths, false);
  };

  const handleClearLibrary = () => {
    inspectCache.current.clear();
    setScannedItems([]);
    setSelectedPaths(new Set());
    setInspectedItem(null);
    setInjectResults([]);
    setConvertResults([]);
    setConfirmClear(false);
    showToast("info", "Library cleared", "Removed loaded tracks from session");
  };

  const handleStartInject = async (params: {
    paths: string[];
    threshold: number;
    dryRun: boolean;
    overwrite: boolean;
    convertWav: boolean;
  }) => {
    setIsInjecting(true);
    setCurrentProgress(null);
    try {
      const res = await runInject({
        paths: params.paths,
        threshold: params.threshold,
        dryRun: params.dryRun,
        overwrite: params.overwrite,
        convertWav: params.convertWav,
      });
      setInjectResults(res.items);

      showToast(
        "success",
        params.dryRun ? "Dry run complete" : "Metadata injected",
        `Processed ${res.processed} tracks · ${res.success} succeeded`
      );

      if (scannedItems.length > 0) {
        inspectCache.current.clear();
        const convertedMap = new Map<string, string>();
        for (const item of res.items) {
          if (item.file && item.file.toLowerCase().endsWith(".flac")) {
            const oldWav = item.file.replace(/\.flac$/i, ".wav");
            convertedMap.set(oldWav, item.file);
          }
        }
        const updatedPaths = scannedItems.map(
          (i) => convertedMap.get(i.path) || i.path
        );
        const refreshed = await runScan(
          Array.from(new Set(updatedPaths)),
          false,
          false
        );
        setScannedItems(refreshed.items);
      }
    } catch (e) {
      console.error("Injection error:", e);
      showToast("error", "Injection failed", String(e));
    } finally {
      setIsInjecting(false);
    }
  };

  const handleInjectSingle = async (item: ScanItem) => {
    setActiveTab("inject");
    await handleStartInject({
      paths: [item.path],
      threshold: 0.7,
      dryRun: false,
      overwrite: false,
      convertWav: true,
    });
  };

  const handleInjectBatch = (items: ScanItem[]) => {
    setActiveTab("inject");
    handleStartInject({
      paths: items.map((i) => i.path),
      threshold: 0.7,
      dryRun: false,
      overwrite: false,
      convertWav: true,
    });
  };

  const handleStartConvert = async (params: {
    paths: string[];
    outputDir?: string | null;
    inject: boolean;
    deleteOriginal: boolean;
    compressionLevel: number;
    threshold: number;
    dryRun: boolean;
  }) => {
    setIsConverting(true);
    setCurrentProgress(null);
    try {
      const res = await runConvert(params);
      setConvertResults(res.items);

      showToast(
        "success",
        "WAV encoding complete",
        `Converted ${res.converted} files to lossless FLAC`
      );

      if (scannedItems.length > 0) {
        inspectCache.current.clear();
        const conversionMap = new Map<string, string>();
        for (const c of res.items) {
          if (c.source && c.destination) {
            conversionMap.set(c.source, c.destination);
          }
        }
        const updatedPaths = scannedItems.map(
          (item) => conversionMap.get(item.path) || item.path
        );
        const refreshed = await runScan(
          Array.from(new Set(updatedPaths)),
          false,
          false
        );
        setScannedItems(refreshed.items);
      }
    } catch (e) {
      console.error("Conversion failed:", e);
      showToast("error", "Conversion failed", String(e));
    } finally {
      setIsConverting(false);
    }
  };

  const handleConvertSingle = (item: ScanItem) => {
    setActiveTab("convert");
    handleStartConvert({
      paths: [item.path],
      outputDir: null,
      inject: true,
      deleteOriginal: false,
      compressionLevel: 8,
      threshold: 0.7,
      dryRun: false,
    });
  };

  const handleConvertBatch = (items: ScanItem[]) => {
    setActiveTab("convert");
    handleStartConvert({
      paths: items.map((i) => i.path),
      outputDir: null,
      inject: true,
      deleteOriginal: false,
      compressionLevel: 8,
      threshold: 0.7,
      dryRun: false,
    });
  };

  const { incompleteCount, wavCount } = useMemo(() => {
    let inc = 0;
    let wav = 0;
    for (const item of scannedItems) {
      if (item.is_incomplete) inc++;
      const fmt = item.audio_format.toLowerCase();
      if (fmt === "wav" || fmt === "wave" || fmt === "aiff" || fmt === "aif") {
        wav++;
      }
    }
    return { incompleteCount: inc, wavCount: wav };
  }, [scannedItems]);

  const viewMeta: Record<ActiveTab, { title: string; subtitle: string }> = {
    scan: {
      title: "Library",
      subtitle:
        scannedItems.length > 0
          ? `${scannedItems.length} tracks loaded · ${incompleteCount} awaiting metadata`
          : "Import FLAC, MP3, or uncompressed WAV masters",
    },
    inject: {
      title: "Waterfall injector",
      subtitle:
        "Multi provider acoustic resolution and 3000px master artwork embedding",
    },
    inspect: {
      title: "Track inspector",
      subtitle:
        "Inspect Vorbis comments, ID3v2.4 frames, Chromaprint hashes, and artwork",
    },
    convert: {
      title: "WAV to FLAC studio",
      subtitle: "Bit exact FFmpeg lossless encoding with automatic tagging",
    },
    settings: {
      title: "Settings",
      subtitle:
        "Configure streaming credentials, acoustic lookup, and thresholds",
    },
  };

  return (
    <MotionConfig reducedMotion="user">
      {viewMode === "notFound" ? (
        <div className="h-screen w-screen overflow-y-auto bg-[#000000] text-[#F5F5F7] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl bg-[#1F1F1F] border border-white/10 p-8 text-center flex flex-col items-center">
            <div className="rounded-2xl bg-[#272727] border border-white/10 p-4 mb-6">
              <Compass size={28} weight="regular" className="text-[#0A84FF]" />
            </div>
            <span className="caption-3 text-[#A1A1A6] uppercase">
              Route unavailable
            </span>
            <h1 className="heading-4 text-[#F5F5F7] mt-2">View not found</h1>
            <p className="body-6 text-[#A1A1A6] mt-2">
              The requested studio view does not exist. Return to the product
              overview or open the local audio workspace.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
              <button
                type="button"
                onClick={handleReturnToLanding}
                className="apple-btn-secondary rounded-xl button-sm gap-2 px-4 py-2"
              >
                <ArrowLeft size={16} weight="bold" />
                <span>Return to overview</span>
              </button>
              <button
                type="button"
                onClick={() => handleLaunchStudio({ tab: "scan" })}
                className="apple-btn-primary rounded-xl button-sm gap-2 px-4 py-2"
              >
                <Disc size={16} weight="fill" />
                <span>Open studio</span>
              </button>
            </div>
          </div>
        </div>
      ) : viewMode === "landing" ? (
        <LandingPage
          onLaunchStudio={handleLaunchStudio}
          hasActiveSession={scannedItems.length > 0}
          scannedCount={scannedItems.length}
        />
      ) : (
        <div className="relative flex flex-col h-screen w-screen overflow-hidden bg-[#000000] text-[#F5F5F7] antialiased">
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast.id}
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: -16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.96 }}
                transition={{ type: "spring", duration: 0.35, bounce: 0 }}
                className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] w-full max-w-md px-4 pointer-events-none"
              >
                <div className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl apple-chrome">
                  {toast.type === "error" ? (
                    <WarningCircle
                      size={18}
                      weight="fill"
                      className="text-[#FF453A] shrink-0"
                    />
                  ) : toast.type === "info" ? (
                    <Compass
                      size={18}
                      weight="fill"
                      className="text-[#0A84FF] shrink-0"
                    />
                  ) : (
                    <CheckCircle
                      size={18}
                      weight="fill"
                      className="text-[#30D158] shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="body-4 text-[#F5F5F7]">{toast.title}</div>
                    <div className="caption-4 text-[#A1A1A6] truncate">
                      {toast.message}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToast(null)}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#272727] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
                    title="Dismiss notification"
                    aria-label="Dismiss notification"
                  >
                    <X size={14} weight="bold" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <Titlebar onReturnToLanding={handleReturnToLanding} />

          <div className="flex flex-1 overflow-hidden relative z-10">
            <Sidebar
              activeTab={activeTab}
              onTabChange={setActiveTab}
              scannedCount={scannedItems.length}
              incompleteCount={incompleteCount}
              wavCount={wavCount}
            />

            <main className="flex-1 flex flex-col px-4 md:px-6 pt-4 pb-24 md:pb-4 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-white/10 shrink-0">
                <div className="min-w-0">
                  <h1 className="heading-5 text-[#F5F5F7]">
                    {viewMeta[activeTab].title}
                  </h1>
                  <p className="caption-2 text-[#A1A1A6] mt-0.5 tabular-nums">
                    {viewMeta[activeTab].subtitle}
                  </p>
                </div>

                {activeTab !== "settings" && (
                <div className="flex flex-wrap items-center gap-2">
                  {activeTab === "scan" && (
                    <button
                      type="button"
                      onClick={() => setRecursiveScan(!recursiveScan)}
                      aria-pressed={recursiveScan}
                      title="Toggle recursive subfolder scanning"
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg button-xsm border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] ${
                        recursiveScan
                          ? "bg-[#0A84FF]/15 text-[#0A84FF] border-[#0A84FF]/35"
                          : "bg-[#1F1F1F] text-[#A1A1A6] border-white/10 hover:text-[#F5F5F7]"
                      }`}
                    >
                      <ListChecks size={14} weight="bold" />
                      <span>Recursive {recursiveScan ? "on" : "off"}</span>
                    </button>
                  )}

                  {scannedItems.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={handleRescan}
                        disabled={isScanning}
                        title="Rescan current library tracks"
                        className="apple-btn-secondary rounded-lg button-xsm gap-2"
                      >
                        <ArrowsClockwise
                          size={14}
                          weight="bold"
                          className="text-[#30D158]"
                        />
                        <span>Rescan</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleQuickAddFiles}
                        disabled={isScanning}
                        className="apple-btn-secondary rounded-lg button-xsm gap-2"
                      >
                        <Plus
                          size={14}
                          weight="bold"
                          className="text-[#0A84FF]"
                        />
                        <span>Add tracks</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleQuickAddFolder}
                        disabled={isScanning}
                        className="apple-btn-secondary rounded-lg button-xsm gap-2"
                      >
                        <FolderPlus
                          size={14}
                          weight="bold"
                          className="text-[#0A84FF]"
                        />
                        <span>Add folder</span>
                      </button>

                      <span
                        aria-hidden="true"
                        className="hidden sm:block w-px h-6 bg-white/10 mx-1"
                      />
                      <div className="flex items-center">
                        {confirmClear ? (
                          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#1F1F1F] border border-[#FF453A]/35">
                            <button
                              type="button"
                              onClick={() => setConfirmClear(false)}
                              className="inline-flex items-center justify-center rounded-lg button-xsm px-2 py-1 text-[#A1A1A6] hover:text-[#F5F5F7] hover:bg-[#272727] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleClearLibrary}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg button-xsm bg-[#FF453A]/15 text-[#FF453A] hover:bg-[#FF453A]/25 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF453A]"
                            >
                              <Trash size={12} weight="fill" />
                              <span>Clear library</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClear(true)}
                            disabled={isScanning}
                            title="Clear library"
                            aria-label="Clear library"
                            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#A1A1A6] hover:text-[#FF453A] hover:bg-[#272727] disabled:opacity-40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
                          >
                            <Trash size={16} weight="regular" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
                )}
              </div>

              {scannedItems.length === 0 && activeTab === "scan" ? (
                <div className="flex-1 flex items-center justify-center max-w-xl mx-auto w-full">
                  <DropZone
                    onPathsSelected={handlePathsSelected}
                    isScanning={isScanning}
                    onLoadDemo={
                      HAS_DEMO_LIBRARY
                        ? () => handlePathsSelected(["demo-library"], false, "scan")
                        : undefined
                    }
                  />
                </div>
              ) : (
                <div className="flex-1 overflow-hidden">
                  {(activeTab === "scan" || activeTab === "inspect") &&
                    (scannedItems.length > 0 ? (
                      <ScanView
                        items={scannedItems}
                        selectedPaths={selectedPaths}
                        onToggleSelect={handleToggleSelect}
                        onSelectMany={handleSelectMany}
                        onClearSelection={handleClearSelection}
                        onInspect={handleInspect}
                        onInjectSingle={handleInjectSingle}
                        onInjectBatch={handleInjectBatch}
                        onConvertSingle={handleConvertSingle}
                        onConvertBatch={handleConvertBatch}
                      />
                    ) : (
                      <div className="flex-1 flex items-center justify-center max-w-xl mx-auto w-full h-full">
                        <DropZone
                          onPathsSelected={handlePathsSelected}
                          isScanning={isScanning}
                          onLoadDemo={
                            HAS_DEMO_LIBRARY
                              ? () => handlePathsSelected(["demo-library"], false, "scan")
                              : undefined
                          }
                        />
                      </div>
                    ))}

                  {activeTab === "inject" && (
                    <InjectView
                      items={scannedItems}
                      isInjecting={isInjecting}
                      currentProgress={currentProgress}
                      lastResults={injectResults}
                      onStartInject={handleStartInject}
                    />
                  )}

                  {activeTab === "convert" && (
                    <ConvertView
                      items={scannedItems}
                      isConverting={isConverting}
                      currentProgress={currentProgress}
                      lastResults={convertResults}
                      onStartConvert={handleStartConvert}
                    />
                  )}

                  {activeTab === "settings" && (
                    <SettingsModal
                      onSaved={() =>
                        showToast(
                          "success",
                          "Settings saved",
                          "Configuration updated on disk"
                        )
                      }
                    />
                  )}
                </div>
              )}
            </main>
          </div>

          <InspectDrawer
            item={inspectedItem}
            currentIndex={inspectedIndex >= 0 ? inspectedIndex : 0}
            totalCount={scannedItems.length}
            onClose={handleCloseInspect}
            onNavigate={handleNavigateInspect}
            onInject={(item) => {
              handleCloseInspect();
              handleInjectSingle(item);
            }}
          />

          <FolderPickerModal
            open={folderPickerState.open}
            title={folderPickerState.title}
            confirmLabel={folderPickerState.confirmLabel}
            onSelect={(folderPath) => {
              const resolveFn = folderPickerState.resolve;
              setFolderPickerState((prev) => ({
                ...prev,
                open: false,
                resolve: null,
              }));
              resolveFn?.(folderPath);
            }}
            onClose={() => {
              const resolveFn = folderPickerState.resolve;
              setFolderPickerState((prev) => ({
                ...prev,
                open: false,
                resolve: null,
              }));
              resolveFn?.(null);
            }}
          />
        </div>
      )}
    </MotionConfig>
  );
};
