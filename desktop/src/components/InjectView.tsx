import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import {
  Sparkle,
  Cpu,
  Database,
  MusicNote,
  Sliders,
  CheckCircle,
  Clock,
  Disc,
  ShareNetwork,
  CaretDown,
  CaretUp,
  WarningCircle,
  Waveform,
} from "@phosphor-icons/react";
import { getUploadDownloadUrl } from "../lib/tauriClient";
import { InjectItemResult, ProgressEvent, ScanItem } from "../types/injector";

interface InjectViewProps {
  items: ScanItem[];
  isInjecting: boolean;
  currentProgress: ProgressEvent | null;
  lastResults: InjectItemResult[];
  onStartInject: (params: {
    paths: string[];
    threshold: number;
    dryRun: boolean;
    overwrite: boolean;
    convertWav: boolean;
  }) => void;
}

const AppleToggleRow: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
  label: string;
  description: string;
}> = ({ checked, onChange, label, description }) => (
  <div
    onClick={() => onChange(!checked)}
    className="flex items-center justify-between gap-4 py-3 cursor-pointer group"
  >
    <div className="min-w-0">
      <div className="body-5 text-[#F5F5F7]">{label}</div>
      <div className="caption-5 text-[#A1A1A6] mt-0.5">{description}</div>
    </div>
    <div onClick={(e) => e.stopPropagation()} className="shrink-0">
      <Switch
        aria-label={label}
        checked={checked}
        onCheckedChange={(val) => onChange(Boolean(val))}
      >
        <SwitchThumb />
      </Switch>
    </div>
  </div>
);

export const InjectView: React.FC<InjectViewProps> = ({
  items,
  isInjecting,
  currentProgress,
  lastResults,
  onStartInject,
}) => {
  const [threshold, setThreshold] = useState<number>(0.7);
  const [dryRun, setDryRun] = useState<boolean>(false);
  const [overwrite, setOverwrite] = useState<boolean>(false);
  const [convertWav, setConvertWav] = useState<boolean>(true);
  const [onlyIncomplete, setOnlyIncomplete] = useState<boolean>(true);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  const getStageNodeIndex = (stage?: string): number => {
    if (!stage) return -1;
    switch (stage) {
      case "fingerprint":
        return 0;
      case "acoustid":
      case "musicbrainz":
        return 1;
      case "itunes":
      case "art":
      case "cover_art":
        return 2;
      case "deezer":
        return 3;
      case "spotify":
        return 4;
      case "songlink":
      case "merge":
      case "write":
        return 5;
      case "done":
      case "finished":
        return 6;
      default:
        return 0;
    }
  };

  const activeNodeIndex = getStageNodeIndex(currentProgress?.stage);

  const pipelineNodes = [
    { title: "Chromaprint", sub: "Acoustic ID", icon: Cpu },
    { title: "MusicBrainz", sub: "ISRC and MBID", icon: Database },
    { title: "Apple Music", sub: "3000px master", icon: MusicNote },
    { title: "Deezer", sub: "BPM and advisory", icon: Sliders },
    { title: "Spotify", sub: "Genres and release", icon: Disc },
    { title: "Songlink", sub: "Cross platform", icon: ShareNetwork },
  ];

  const targetItems = onlyIncomplete
    ? items.filter((i) => i.is_incomplete)
    : items;

  const progressRatio = Math.max(
    0,
    Math.min(1, (currentProgress?.percent || 0) / 100)
  );

  const formattedStage = currentProgress?.stage
    ? currentProgress.stage.replace(/_/g, " ")
    : "Resolving";

  const handleExecute = () => {
    onStartInject({
      paths: targetItems.map((i) => i.path),
      threshold,
      dryRun,
      overwrite,
      convertWav,
    });
  };

  const toggleRows = [
    {
      label: "Incomplete tracks only",
      description: "Skip tracks already fully tagged with verified artwork",
      checked: onlyIncomplete,
      onChange: setOnlyIncomplete,
    },
    {
      label: "Dry run simulation",
      description: "Preview resolved tags without modifying files on disk",
      checked: dryRun,
      onChange: setDryRun,
    },
    {
      label: "Overwrite existing metadata",
      description: "Replace populated tags with canonical provider values",
      checked: overwrite,
      onChange: setOverwrite,
    },
    {
      label: "Auto encode WAV masters",
      description: "Convert uncompressed WAV tracks to FLAC before tagging",
      checked: convertWav,
      onChange: setConvertWav,
    },
  ];

  return (
    <div className="flex flex-col h-full gap-4 overflow-y-auto pr-1">
      <section className="rounded-2xl apple-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="title-4 text-[#F5F5F7]">
              Resolution waterfall signal chain
            </h2>
            <p className="caption-5 text-[#A1A1A6] mt-0.5">
              Six synchronized metadata and artwork providers executed in sequence
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-2 caption-4 tabular-nums px-3 py-1 rounded-full border ${
              isInjecting
                ? "bg-[#0A84FF]/15 text-[#0A84FF] border-[#0A84FF]/35"
                : "bg-[#272727] text-[#A1A1A6] border-white/[0.08]"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isInjecting ? "bg-[#0A84FF]" : "bg-[#6E6E73]"
              }`}
            />
            <span className="capitalize">
              {isInjecting
                ? `Active · ${formattedStage}`
                : "Idle · 6 providers armed"}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {pipelineNodes.map((node, idx) => {
            const Icon = node.icon;
            const isCompleted = isInjecting && activeNodeIndex > idx;
            const isActive = isInjecting && activeNodeIndex === idx;

            return (
              <div
                key={node.title}
                className={`p-3 rounded-lg border transition-colors duration-300 flex flex-col items-center text-center gap-2 ${
                  isActive
                    ? "bg-[#0A84FF]/15 border-[#0A84FF]"
                    : isCompleted
                      ? "bg-[#30D158]/10 border-[#30D158]/40"
                      : "apple-surface-subtle"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors duration-300 ${
                    isActive
                      ? "bg-[#0A84FF] text-white"
                      : isCompleted
                        ? "bg-[#30D158]/20 text-[#30D158]"
                        : "bg-[#272727] text-[#A1A1A6]"
                  }`}
                >
                  <Icon size={16} weight={isActive || isCompleted ? "fill" : "regular"} />
                </div>
                <div className="space-y-0.5">
                  <div className="caption-3 text-[#F5F5F7]">{node.title}</div>
                  <div className="caption-5 text-[#A1A1A6]">{node.sub}</div>
                </div>
                <span
                  className={`caption-5 ${
                    isActive
                      ? "text-[#0A84FF]"
                      : isCompleted
                        ? "text-[#30D158]"
                        : "text-[#6E6E73]"
                  }`}
                >
                  {isActive ? "Active" : isCompleted ? "Verified" : "Idle"}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {items.length === 0 && (
        <section className="rounded-2xl apple-surface p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#181818] border border-white/[0.08] flex items-center justify-center text-[#0A84FF] shrink-0">
            <Waveform size={24} />
          </div>
          <div className="space-y-1">
            <h3 className="title-3 text-[#F5F5F7]">
              No tracks queued for metadata resolution
            </h3>
            <p className="body-6 text-[#A1A1A6]">
              Scan a folder or import audio files in the Library view to run
              Chromaprint acoustic fingerprinting, canonical tag matching, and
              3000px master artwork embedding.
            </p>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl apple-surface p-4 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="title-4 text-[#F5F5F7]">
                Match confidence threshold
              </h3>
              <p className="caption-5 text-[#A1A1A6] mt-0.5">
                Minimum RapidFuzz and duration similarity required to write tags
              </p>
            </div>
            <span className="caption-3 tabular-nums text-[#0A84FF] bg-[#0A84FF]/15 px-3 py-1 rounded-lg border border-[#0A84FF]/30 shrink-0">
              {(threshold * 100).toFixed(0)}%
            </span>
          </div>

          <div className="rounded-xl apple-surface-subtle p-4 space-y-3">
            <input
              type="range"
              min="0.40"
              max="0.95"
              step="0.05"
              value={threshold}
              aria-label="Match confidence threshold"
              onChange={(e) => setThreshold(parseFloat(e.target.value))}
              className="w-full apple-slider"
            />
            <div className="flex items-center justify-between caption-5 text-[#A1A1A6] tabular-nums">
              <span>40% Permissive</span>
              <span className="text-[#F5F5F7] caption-4">70% Standard</span>
              <span>95% Strict</span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl apple-surface p-4 flex flex-col justify-center">
          {toggleRows.map((row, idx) => (
            <React.Fragment key={row.label}>
              {idx > 0 && <div className="h-px bg-white/[0.08]" />}
              <AppleToggleRow
                checked={row.checked}
                onChange={row.onChange}
                label={row.label}
                description={row.description}
              />
            </React.Fragment>
          ))}
        </section>
      </div>

      <AnimatePresence>
        {isInjecting && (
          <motion.section
            key="inject-progress"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            className="rounded-2xl apple-surface p-4 space-y-3 border border-[#0A84FF]/40"
          >
            <div className="flex items-center justify-between gap-4 tabular-nums">
              <span className="body-5 text-[#F5F5F7] truncate">
                {currentProgress?.message ||
                  "Resolving metadata across providers…"}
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
          Ready to process{" "}
          <span className="body-4 text-[#F5F5F7]">{targetItems.length}</span> of{" "}
          <span className="text-[#F5F5F7]">{items.length}</span>{" "}
          {items.length === 1 ? "track" : "tracks"}
        </div>

        <button
          type="button"
          onClick={handleExecute}
          disabled={isInjecting || targetItems.length === 0}
          className="apple-btn-primary rounded-xl button-sm gap-2 px-4 py-2 shrink-0"
        >
          <Sparkle size={16} weight="bold" />
          <span>
            {isInjecting
              ? "Running waterfall…"
              : dryRun
                ? `Run dry simulation (${targetItems.length})`
                : `Inject metadata (${targetItems.length})`}
          </span>
        </button>
      </section>

      {lastResults.length > 0 && (
        <section className="space-y-3">
          <h3 className="title-4 text-[#F5F5F7] tabular-nums px-1">
            Verification log ({lastResults.length})
          </h3>
          <div className="space-y-2">
            {lastResults.map((res, i) => {
              const meta = res.metadata;
              const isExpanded = expandedRow === i;
              const isSuccess = res.status === "injected";
              const isError = res.status === "error";
              const isUnmatched = res.status === "unmatched";
              const downloadUrl = isSuccess ? getUploadDownloadUrl(res.file) : null;

              return (
                <div
                  key={`${res.file}-${i}`}
                  className="rounded-2xl apple-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {isSuccess ? (
                        <CheckCircle
                          size={18}
                          weight="fill"
                          className="text-[#30D158] shrink-0"
                        />
                      ) : isError ? (
                        <WarningCircle
                          size={18}
                          weight="fill"
                          className="text-[#FF453A] shrink-0"
                        />
                      ) : isUnmatched ? (
                        <WarningCircle
                          size={18}
                          weight="fill"
                          className="text-[#FF9F0A] shrink-0"
                        />
                      ) : (
                        <Clock
                          size={18}
                          weight="fill"
                          className="text-[#0A84FF] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="body-5 text-[#F5F5F7] truncate">
                          {meta ? `${meta.artist} · ${meta.title}` : res.file}
                        </div>
                        <div className="caption-5 text-[#A1A1A6] truncate tabular-nums mt-0.5">
                          {meta?.album || res.reason || res.error || "Verified"}
                          {meta?.isrc ? ` · ISRC ${meta.isrc}` : ""}
                          {meta?.bpm ? ` · ${meta.bpm} BPM` : ""}
                        </div>
                        {res.warning && (
                          <div className="caption-5 text-[#FF9F0A] mt-0.5">{res.warning}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      {meta?.source_provider && (
                        <span className="px-2 py-1 rounded-lg bg-[#272727] text-[#A1A1A6] caption-4 uppercase">
                          {meta.source_provider}
                        </span>
                      )}
                      {res.confidence_score !== undefined && (
                        <span className="px-2 py-1 rounded-lg bg-[#272727] text-[#F5F5F7] caption-4">
                          {(res.confidence_score * 100).toFixed(0)}% match
                        </span>
                      )}
                      <span
                        className={`px-3 py-1 rounded-full caption-4 capitalize ${
                          isSuccess
                            ? "bg-[#30D158]/15 text-[#30D158]"
                            : isError
                              ? "bg-[#FF453A]/15 text-[#FF453A]"
                              : isUnmatched
                                ? "bg-[#FF9F0A]/15 text-[#FF9F0A]"
                                : "bg-[#272727] text-[#F5F5F7]"
                        }`}
                      >
                        {res.status.replace(/_/g, " ")}
                      </span>
                      {downloadUrl && (
                        <a
                          href={downloadUrl}
                          download
                          className="apple-btn-secondary rounded-lg button-xsm"
                        >
                          Download copy
                        </a>
                      )}
                      {meta && (
                        <button
                          type="button"
                          onClick={() => setExpandedRow(isExpanded ? null : i)}
                          className="apple-btn-ghost w-8 h-8 p-0 rounded-lg"
                          aria-expanded={isExpanded}
                          aria-label="Toggle resolved tag details"
                          title="Inspect resolved tags"
                        >
                          {isExpanded ? (
                            <CaretUp size={16} />
                          ) : (
                            <CaretDown size={16} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isExpanded && meta && (
                      <motion.div
                        key="resolved-tags-disclosure"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{
                          type: "spring",
                          duration: 0.3,
                          bounce: 0,
                        }}
                      >
                        <div className="pt-3 space-y-3">
                          <div className="h-px bg-white/[0.08]" />
                          <div className="rounded-xl apple-surface-subtle p-3 grid grid-cols-2 sm:grid-cols-3 gap-3 caption-4 tabular-nums">
                            <div>
                              <span className="text-[#A1A1A6]">Year: </span>
                              <span className="text-[#F5F5F7]">
                                {meta.year || meta.date || "Not set"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#A1A1A6]">Label: </span>
                              <span className="text-[#F5F5F7]">
                                {meta.label || "Not set"}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#A1A1A6]">Barcode: </span>
                              <span className="text-[#F5F5F7] font-mono">
                                {meta.barcode || "Not set"}
                              </span>
                            </div>
                            <div className="col-span-full">
                              <span className="text-[#A1A1A6]">Genres: </span>
                              <span className="text-[#F5F5F7]">
                                {meta.genre?.length
                                  ? meta.genre.join(", ")
                                  : "Not set"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
