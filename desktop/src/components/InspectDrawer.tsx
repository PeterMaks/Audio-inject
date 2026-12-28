import React, { useState, useEffect } from "react";
import { AnimatePresence, motion, PanInfo, useDragControls } from "framer-motion";
import {
  X,
  Sparkle,
  CornersOut,
  Waveform,
  Fingerprint,
  Copy,
  Check,
  CaretLeft,
  CaretRight,
  WarningCircle,
} from "@phosphor-icons/react";
import { FingerprintResponse, ScanItem } from "../types/injector";
import { getUploadDownloadUrl, runFingerprint } from "../lib/tauriClient";

interface InspectDrawerProps {
  item: ScanItem | null;
  currentIndex?: number;
  totalCount?: number;
  onClose: () => void;
  onInject: (item: ScanItem) => void;
  onNavigate?: (direction: "prev" | "next") => void;
}

export const InspectDrawer: React.FC<InspectDrawerProps> = ({
  item,
  currentIndex = 0,
  totalCount = 0,
  onClose,
  onInject,
  onNavigate,
}) => {
  const [zoomArt, setZoomArt] = useState(false);
  const [fpData, setFpData] = useState<FingerprintResponse | null>(null);
  const [fpLoading, setFpLoading] = useState(false);
  const [fpError, setFpError] = useState<string | null>(null);
  const [copiedFp, setCopiedFp] = useState(false);
  const dragControls = useDragControls();

  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomArt) {
          setZoomArt(false);
        } else {
          onClose();
        }
      } else if (!zoomArt && e.key === "ArrowLeft") {
        onNavigate?.("prev");
      } else if (!zoomArt && e.key === "ArrowRight") {
        onNavigate?.("next");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, zoomArt, onClose, onNavigate]);

  useEffect(() => {
    setFpData(null);
    setFpError(null);
    setCopiedFp(false);
    setZoomArt(false);
  }, [item?.path]);

  const handleComputeFingerprint = async () => {
    if (!item) return;
    setFpLoading(true);
    setFpError(null);
    try {
      const res = await runFingerprint(item.path);
      setFpData(res);
    } catch (err) {
      setFpError(
        err instanceof Error
          ? err.message
          : "Unable to compute acoustic fingerprint via fpcalc."
      );
    } finally {
      setFpLoading(false);
    }
  };

  const handleCopyFingerprint = () => {
    if (!fpData?.fingerprint) return;
    navigator.clipboard.writeText(fpData.fingerprint);
    setCopiedFp(true);
    setTimeout(() => setCopiedFp(false), 2000);
  };

  const handleDragEnd = (
    _: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const projectedX = info.offset.x + info.velocity.x * 0.2;
    if (projectedX > 140) {
      onClose();
    }
  };

  const downloadUrl = item ? getUploadDownloadUrl(item.path) : null;
  const tagEntries = item ? Object.entries(item.existing_tags) : [];

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          key="inspect-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-end p-4 bg-black/70"
        >
          <motion.div
            key="inspect-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Track inspector"
            initial={{ x: 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 48, opacity: 0 }}
            transition={{ type: "spring", duration: 0.36, bounce: 0 }}
            drag="x"
            dragControls={dragControls}
            dragListener={false}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.05, right: 0.45 }}
            onDragEnd={handleDragEnd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl h-full rounded-3xl apple-sheet flex flex-col p-4 gap-4 overflow-hidden"
          >
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="flex items-start justify-between gap-3 shrink-0 touch-none cursor-grab active:cursor-grabbing"
            >
              <div className="min-w-0">
                <span className="caption-3 uppercase text-[#0A84FF]">
                  Track inspector
                </span>
                <h2 className="title-2 text-[#F5F5F7] truncate mt-0.5">
                  {item.existing_tags.TITLE?.[0] || item.filename}
                </h2>
                <p className="body-6 text-[#A1A1A6] truncate">
                  {item.existing_tags.ARTIST?.join(", ") || "Unknown artist"}
                </p>
              </div>

              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="flex items-center gap-2 shrink-0"
              >
                {totalCount > 1 && (
                  <div className="flex items-center gap-1">
                    <span className="caption-4 tabular-nums text-[#A1A1A6] mr-1">
                      {currentIndex + 1} of {totalCount}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate?.("prev")}
                      title="Previous track (Left arrow)"
                      aria-label="Previous track"
                      className="apple-btn-secondary w-8 h-8 p-0 rounded-lg"
                    >
                      <CaretLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate?.("next")}
                      title="Next track (Right arrow)"
                      aria-label="Next track"
                      className="apple-btn-secondary w-8 h-8 p-0 rounded-lg"
                    >
                      <CaretRight size={16} />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  title="Close track inspector (Esc)"
                  aria-label="Close track inspector"
                  className="apple-btn-secondary w-8 h-8 p-0 rounded-lg shrink-0"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="h-px bg-white/[0.08] shrink-0" />

            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <section className="rounded-lg apple-surface-subtle p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                {item.cover_art_data_url ? (
                  <button
                    type="button"
                    onClick={() => setZoomArt(true)}
                    aria-label="Preview master artwork"
                    className="relative group w-24 h-24 rounded-lg overflow-hidden bg-[#000000] border border-white/[0.12] shrink-0 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
                  >
                    <img
                      src={item.cover_art_data_url}
                      alt="Album cover"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                      <CornersOut size={18} className="text-white" />
                    </div>
                  </button>
                ) : (
                  <div className="w-24 h-24 rounded-lg bg-[#000000] border border-white/[0.08] shrink-0 flex items-center justify-center">
                    <span className="caption-5 text-[#6E6E73]">No artwork</span>
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#272727] border border-white/[0.12] caption-4 text-[#F5F5F7]">
                    <Waveform size={14} className="text-[#0A84FF]" />
                    <span>
                      {item.audio_format === "mp3"
                        ? "MPEG audio"
                        : item.bits_per_sample > 16 || item.sample_rate > 48000
                          ? "High resolution lossless"
                          : "Lossless PCM"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 caption-4 tabular-nums">
                    <div className="text-[#A1A1A6]">
                      Resolution:{" "}
                      <span className="text-[#F5F5F7]">
                        {item.bits_per_sample} bit /{" "}
                        {(item.sample_rate / 1000).toFixed(1)} kHz
                      </span>
                    </div>
                    <div className="text-[#A1A1A6]">
                      Duration:{" "}
                      <span className="text-[#F5F5F7]">
                        {Math.floor(item.duration_seconds / 60)}:
                        {Math.floor(item.duration_seconds % 60)
                          .toString()
                          .padStart(2, "0")}
                      </span>
                    </div>
                    <div className="text-[#A1A1A6]">
                      Channels:{" "}
                      <span className="text-[#F5F5F7]">
                        {item.channels === 2 ? "Stereo" : `${item.channels} ch`}
                      </span>
                    </div>
                    <div className="text-[#A1A1A6]">
                      Artwork:{" "}
                      <span className="text-[#F5F5F7]">
                        {item.cover_art_info
                          ? `${item.cover_art_info.width} × ${item.cover_art_info.height}`
                          : "Missing"}
                      </span>
                    </div>
                  </div>

                  <div
                    className="caption-5 font-mono text-[#6E6E73] truncate"
                    title={item.path}
                  >
                    {item.path}
                  </div>
                </div>
              </section>

              <section className="rounded-lg apple-surface-subtle p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Fingerprint
                      size={18}
                      className="text-[#0A84FF] shrink-0"
                    />
                    <span className="title-4 text-[#F5F5F7] truncate">
                      Chromaprint acoustic fingerprint
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleComputeFingerprint}
                    disabled={fpLoading}
                    className="apple-btn-secondary rounded-lg button-xsm shrink-0"
                  >
                    {fpLoading
                      ? "Computing…"
                      : fpData
                        ? "Recompute"
                        : "Generate fingerprint"}
                  </button>
                </div>

                {fpLoading && (
                  <div
                    className="space-y-2"
                    aria-busy="true"
                    aria-label="Computing Chromaprint fingerprint"
                  >
                    <div className="h-10 w-full rounded-lg skeleton-block" />
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-24 rounded-lg skeleton-block" />
                      <div className="h-6 w-32 rounded-lg skeleton-block" />
                    </div>
                  </div>
                )}

                {fpError && !fpLoading && (
                  <div className="rounded-lg bg-[#FF453A]/10 border border-[#FF453A]/30 p-3 flex items-start gap-2 caption-4 text-[#FF453A]">
                    <WarningCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{fpError}</span>
                  </div>
                )}

                {fpData && !fpLoading && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3 bg-[#000000] border border-white/[0.08] rounded-lg px-3 py-2">
                      <span className="font-mono caption-4 text-[#F5F5F7] truncate">
                        {fpData.fingerprint}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyFingerprint}
                        className="apple-btn-ghost rounded-lg button-xsm gap-1 px-2 py-1 shrink-0"
                        title="Copy acoustic fingerprint"
                      >
                        {copiedFp ? (
                          <>
                            <Check size={14} className="text-[#30D158]" />
                            <span className="text-[#30D158]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={14} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    {fpData.hints && Object.keys(fpData.hints).length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(fpData.hints).map(([k, v]) =>
                          v ? (
                            <span
                              key={k}
                              className="px-2 py-1 rounded-lg bg-[#272727] caption-5 text-[#A1A1A6]"
                            >
                              {k}:{" "}
                              <span className="text-[#F5F5F7] caption-4">
                                {String(v)}
                              </span>
                            </span>
                          ) : null
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h3 className="title-4 text-[#F5F5F7]">
                    {item.audio_format === "flac"
                      ? "Vorbis comment header"
                      : "ID3v2.4 frame header"}
                  </h3>
                  <span className="caption-4 text-[#A1A1A6] tabular-nums">
                    {tagEntries.length}{" "}
                    {tagEntries.length === 1 ? "field" : "fields"}
                  </span>
                </div>

                <div className="rounded-lg apple-surface-subtle overflow-hidden">
                  {tagEntries.length === 0 ? (
                    <div className="p-6 text-center body-6 text-[#A1A1A6]">
                      No metadata tags embedded in this file.
                    </div>
                  ) : (
                    tagEntries.map(([key, vals], idx) => (
                      <React.Fragment key={key}>
                        {idx > 0 && <div className="h-px bg-white/[0.06]" />}
                        <div className="flex items-baseline justify-between gap-4 px-3 py-2 hover:bg-[#272727]/60 transition-colors">
                          <span className="font-mono caption-4 text-[#A1A1A6] w-36 shrink-0">
                            {key}
                          </span>
                          <span className="caption-4 text-[#F5F5F7] text-right break-all">
                            {vals.join(", ")}
                          </span>
                        </div>
                      </React.Fragment>
                    ))
                  )}
                </div>
              </section>
            </div>

            <div className="h-px bg-white/[0.08] shrink-0" />

            <div className="flex items-center justify-between gap-3 shrink-0">
              <span
                className={`caption-4 tabular-nums ${
                  item.is_incomplete ? "text-[#FF9F0A]" : "text-[#30D158]"
                }`}
              >
                {item.is_incomplete
                  ? `${item.missing_fields.length} core ${
                      item.missing_fields.length === 1 ? "field" : "fields"
                    } missing`
                  : "All canonical fields verified"}
              </span>
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  download
                  className="apple-btn-secondary rounded-xl button-sm px-4 py-2 shrink-0 ml-auto"
                >
                  Download copy
                </a>
              )}
              <button
                type="button"
                onClick={() => onInject(item)}
                className="apple-btn-primary rounded-xl button-sm gap-2 px-4 py-2 shrink-0"
              >
                <Sparkle size={16} weight="bold" />
                <span>Resolve and inject track</span>
              </button>
            </div>
          </motion.div>

          <AnimatePresence>
            {zoomArt && item.cover_art_data_url && (
              <motion.div
                key="art-lightbox"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomArt(false);
                }}
                className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-6"
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ type: "spring", duration: 0.3, bounce: 0 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative max-w-2xl max-h-[85vh] rounded-2xl overflow-hidden apple-sheet p-2"
                >
                  <button
                    type="button"
                    onClick={() => setZoomArt(false)}
                    className="apple-btn-secondary absolute top-4 right-4 z-10 w-8 h-8 p-0 rounded-lg"
                    title="Close artwork preview (Esc)"
                    aria-label="Close artwork preview"
                  >
                    <X size={16} />
                  </button>
                  <img
                    src={item.cover_art_data_url}
                    alt="Master artwork"
                    className="w-full h-full object-contain rounded-lg max-h-[80vh]"
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
