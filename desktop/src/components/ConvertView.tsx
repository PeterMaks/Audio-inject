import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import {
  Disc,
  FolderOpen,
  CheckCircle,
  WarningCircle,
  Clock,
  Waveform,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import { ConvertItemResult, ProgressEvent, ScanItem } from "../types/injector";
import { getUploadDownloadUrl, pickLibraryFolder } from "../lib/tauriClient";

interface ConvertViewProps {
  items: ScanItem[];
  isConverting: boolean;
  currentProgress: ProgressEvent | null;
  lastResults: ConvertItemResult[];
  onStartConvert: (params: {
    paths: string[];
    outputDir?: string | null;
    inject: boolean;
    deleteOriginal: boolean;
    compressionLevel: number;
    threshold: number;
    dryRun: boolean;
  }) => void;
}

export const ConvertView: React.FC<ConvertViewProps> = ({
  items,
  isConverting,
  currentProgress,
  lastResults,
  onStartConvert,
}) => {
  const [compressionLevel, setCompressionLevel] = useState<number>(8);
  const [outputDir, setOutputDir] = useState<string>("");
  const [injectAfter, setInjectAfter] = useState<boolean>(true);
  const [deleteOriginal, setDeleteOriginal] = useState<boolean>(false);
  const [dryRun, setDryRun] = useState<boolean>(false);

  const wavFiles = items.filter((i) =>
    ["wav", "wave", "aiff", "aif"].includes(i.audio_format.toLowerCase())
  );

  const progressRatio = Math.max(
    0,
    Math.min(1, (currentProgress?.percent || 0) / 100)
  );

  const handleSelectOutputFolder = async () => {
    try {
      const folder = await pickLibraryFolder({
        title: "Choose output folder",
        confirmLabel: "Use folder",
      });
      if (folder) setOutputDir(folder);
    } catch (e) {
      console.error("Select output folder error:", e);
    }
  };

  const handleConvert = () => {
    onStartConvert({
      paths: wavFiles.map((w) => w.path),
      outputDir: outputDir ? outputDir : null,
      inject: injectAfter,
      deleteOriginal,
      compressionLevel,
      threshold: 0.7,
      dryRun,
    });
  };

  const toggleRows = [
    {
      label: "Auto tag after encoding",
      desc: "Immediately run the provider waterfall on newly encoded FLAC files",
      checked: injectAfter,
      setChecked: setInjectAfter,
    },
    {
      label: "Remove source WAV after check",
      desc: "Delete original uncompressed WAV only after FLAC integrity verification",
      checked: deleteOriginal,
      setChecked: setDeleteOriginal,
    },
    {
      label: "Dry run simulation",
      desc: "Preview target FLAC paths without encoding audio",
      checked: dryRun,
      setChecked: setDryRun,
    },
  ];

  return (
    <div className="flex flex-col h-full gap-4 overflow-y-auto pr-1">
      {wavFiles.length === 0 && (
        <section className="rounded-2xl apple-surface p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#181818] border border-white/[0.08] flex items-center justify-center text-[#0A84FF] shrink-0">
            <Waveform size={24} />
          </div>
          <div className="space-y-1">
            <h3 className="title-3 text-[#F5F5F7]">
              No uncompressed masters queued
            </h3>
            <p className="body-6 text-[#A1A1A6]">
              Uncompressed WAV or AIFF files appear here once scanned in the
              Library view. Every FLAC compression level preserves bit exact PCM
              audio.
            </p>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl apple-surface p-4 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="title-4 text-[#F5F5F7]">
                FLAC lossless compression
              </h2>
              <p className="caption-5 text-[#A1A1A6] mt-0.5">
                All levels preserve 100% bit exact PCM audio
              </p>
            </div>
            <span className="caption-3 tabular-nums text-[#0A84FF] bg-[#0A84FF]/15 px-3 py-1 rounded-lg border border-[#0A84FF]/30 shrink-0">
              Level {compressionLevel}
            </span>
          </div>

          <div className="rounded-xl apple-surface-subtle p-4 space-y-3">
            <input
              type="range"
              min="0"
              max="12"
              step="1"
              value={compressionLevel}
              aria-label="FLAC lossless compression level"
              onChange={(e) =>
                setCompressionLevel(parseInt(e.target.value, 10))
              }
              className="w-full apple-slider"
            />
            <div className="flex items-center justify-between caption-5 text-[#A1A1A6] tabular-nums">
              <span>0 Fastest</span>
              <span className="text-[#F5F5F7] caption-4">8 Standard</span>
              <span>12 Maximum</span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl apple-surface p-4 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="title-4 text-[#F5F5F7]">Output destination</h2>
              <p className="caption-5 text-[#A1A1A6] mt-0.5">
                Choose where encoded lossless masters are written
              </p>
            </div>
            {outputDir && (
              <button
                type="button"
                onClick={() => setOutputDir("")}
                className="apple-btn-ghost rounded-lg button-xsm gap-1 shrink-0"
              >
                <ArrowCounterClockwise size={14} />
                <span>Reset to source folder</span>
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#181818] border border-white/[0.08] caption-4 font-mono text-[#F5F5F7] truncate"
              title={outputDir || "Same folder as source WAV"}
            >
              {outputDir || "Same folder as source WAV"}
            </div>
            <button
              type="button"
              onClick={handleSelectOutputFolder}
              className="apple-btn-secondary rounded-xl button-xsm gap-2 shrink-0"
            >
              <FolderOpen size={16} className="text-[#0A84FF]" />
              <span>Choose folder</span>
            </button>
          </div>
        </section>
      </div>

      <section className="rounded-2xl apple-surface p-4">
        {toggleRows.map((row, idx) => (
          <React.Fragment key={row.label}>
            {idx > 0 && <div className="h-px bg-white/[0.08]" />}
            <div
              onClick={() => row.setChecked(!row.checked)}
              className="flex items-center justify-between gap-4 py-3 cursor-pointer group"
            >
              <div className="min-w-0">
                <div className="body-5 text-[#F5F5F7]">{row.label}</div>
                <div className="caption-5 text-[#A1A1A6] mt-0.5">
                  {row.desc}
                </div>
              </div>
              <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                <Switch
                  aria-label={row.label}
                  checked={row.checked}
                  onCheckedChange={(val) => row.setChecked(Boolean(val))}
                >
                  <SwitchThumb />
                </Switch>
              </div>
            </div>
          </React.Fragment>
        ))}
      </section>

      <AnimatePresence>
        {isConverting && (
          <motion.section
            key="convert-progress"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            className="rounded-2xl apple-surface p-4 space-y-3 border border-[#0A84FF]/40"
          >
            <div className="flex items-center justify-between gap-4 tabular-nums">
              <span className="body-5 text-[#F5F5F7] truncate">
                {currentProgress?.message ||
                  "Encoding audio files to lossless FLAC…"}
              </span>
              <span className="caption-3 text-[#0A84FF] shrink-0">
                {(currentProgress?.percent || 0).toFixed(0)}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#272727] overflow-hidden">
              <motion.div
                className="h-full w-full bg-[#0A84FF] rounded-full origin-left"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: progressRatio }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <section className="rounded-2xl apple-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="body-6 text-[#A1A1A6] tabular-nums">
          <span className="body-4 text-[#F5F5F7]">{wavFiles.length}</span>{" "}
          uncompressed {wavFiles.length === 1 ? "master" : "masters"} queued
        </div>

        <button
          type="button"
          onClick={handleConvert}
          disabled={isConverting || wavFiles.length === 0}
          className="apple-btn-primary rounded-xl button-sm gap-2 px-4 py-2 shrink-0"
        >
          <Disc size={16} weight="bold" />
          <span>
            {isConverting
              ? "Encoding…"
              : dryRun
                ? `Simulate encoding (${wavFiles.length})`
                : `Encode to lossless FLAC (${wavFiles.length})`}
          </span>
        </button>
      </section>

      {lastResults.length > 0 && (
        <section className="space-y-3">
          <h3 className="title-4 text-[#F5F5F7] tabular-nums px-1">
            Conversion log ({lastResults.length})
          </h3>
          <div className="space-y-2">
            {lastResults.map((res, i) => {
              const isConverted = res.status === "converted";
              const isDryRun = res.status === "dry_run";
              const downloadUrl =
                isConverted && res.destination ? getUploadDownloadUrl(res.destination) : null;

              return (
                <div
                  key={`${res.source}-${i}`}
                  className="rounded-2xl apple-surface p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {isConverted ? (
                      <CheckCircle
                        size={18}
                        weight="fill"
                        className="text-[#30D158] shrink-0"
                      />
                    ) : isDryRun ? (
                      <Clock
                        size={18}
                        weight="fill"
                        className="text-[#0A84FF] shrink-0"
                      />
                    ) : (
                      <WarningCircle
                        size={18}
                        weight="fill"
                        className="text-[#FF453A] shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="caption-4 font-mono text-[#F5F5F7] truncate">
                        {res.destination || res.source}
                      </div>
                      {res.error && (
                        <div className="caption-5 text-[#FF453A] truncate mt-0.5">
                          {res.error}
                        </div>
                      )}
                      {res.warning && (
                        <div className="caption-5 text-[#FF9F0A] mt-0.5">{res.warning}</div>
                      )}
                    </div>
                  </div>
                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      download
                      className="apple-btn-secondary rounded-lg button-xsm shrink-0"
                    >
                      Download copy
                    </a>
                  )}
                  <span
                    className={`px-3 py-1 rounded-full caption-4 capitalize shrink-0 ${
                      isConverted
                        ? "bg-[#30D158]/15 text-[#30D158]"
                        : isDryRun
                          ? "bg-[#0A84FF]/15 text-[#0A84FF]"
                          : "bg-[#FF453A]/15 text-[#FF453A]"
                    }`}
                  >
                    {res.status.replace(/_/g, " ")}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
