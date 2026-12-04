import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowsClockwise,
  CheckCircle,
  Disc,
  Minus,
  Plus,
  Pulse,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import {
  checkSystemHealth,
  closeWindow,
  maximizeWindow,
  minimizeWindow,
} from "../lib/tauriClient";
import { HealthStatus } from "../types/injector";

interface TitlebarProps {
  onReturnToLanding?: () => void;
}

export const Titlebar: React.FC<TitlebarProps> = React.memo(function Titlebar({
  onReturnToLanding,
}) {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const fetchHealth = async () => {
    setRefreshing(true);
    try {
      const status = await checkSystemHealth();
      setHealth(status);
    } catch (err) {
      console.error("Health check error:", err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  useEffect(() => {
    if (!popoverOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setPopoverOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPopoverOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [popoverOpen]);

  const isOffline = health?.python_version === "Offline";
  const ffmpegOk = Boolean(health?.ffmpeg.available);
  const fpcalcOk = Boolean(health?.fpcalc.available);
  const acoustidOk = Boolean(health?.env_status.acoustid_configured);
  const allReady = Boolean(health) && !isOffline && ffmpegOk && fpcalcOk && acoustidOk;
  const hasCriticalIssue = isOffline || (Boolean(health) && !ffmpegOk);

  const overallDotColor = !health
    ? "bg-[#6E6E73]"
    : hasCriticalIssue
      ? "bg-[#FF453A]"
      : allReady
        ? "bg-[#30D158]"
        : "bg-[#FF9F0A]";

  const overallLabel = !health
    ? "Checking engine"
    : allReady
      ? "Engine ready"
      : "Attention needed";

  const statusRows = [
    {
      label: "Runtime",
      value: health?.python_version || "Connecting",
      ok: Boolean(health) && !isOffline,
      critical: isOffline,
      detail: health?.in_venv ? "Isolated environment active" : "Local audio bridge",
    },
    {
      label: "FFmpeg",
      value: ffmpegOk ? "Available" : "Missing",
      ok: ffmpegOk,
      critical: Boolean(health) && !ffmpegOk,
      detail: health?.ffmpeg.path || "Required for stream copy and FLAC encoding",
    },
    {
      label: "Chromaprint",
      value: fpcalcOk ? "Available" : "Optional",
      ok: fpcalcOk,
      critical: false,
      detail: health?.fpcalc.path || "Enables acoustic waveform fingerprinting",
    },
    {
      label: "AcoustID",
      value: acoustidOk ? "Configured" : "Not configured",
      ok: acoustidOk,
      critical: false,
      detail: acoustidOk
        ? "API key ready for acoustic lookup"
        : "Add an API key in Settings for acoustic matches",
    },
  ];

  return (
    <header
      data-tauri-drag-region
      className="h-12 w-full flex items-center justify-between px-4 select-none z-50 border-b border-white/10 bg-[#181818]/85 backdrop-blur-xl shrink-0"
    >
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        <div className="hidden sm:flex group items-center gap-2 pointer-events-auto shrink-0">
          <button
            type="button"
            onClick={closeWindow}
            title="Close window"
            aria-label="Close window"
            className="w-3 h-3 rounded-full traffic-light-close flex items-center justify-center transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
          >
            <X
              size={8}
              weight="bold"
              className="text-black/75 opacity-0 group-hover:opacity-100 transition-opacity"
            />
          </button>
          <button
            type="button"
            onClick={minimizeWindow}
            title="Minimize window"
            aria-label="Minimize window"
            className="w-3 h-3 rounded-full traffic-light-minimize flex items-center justify-center transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
          >
            <Minus
              size={8}
              weight="bold"
              className="text-black/75 opacity-0 group-hover:opacity-100 transition-opacity"
            />
          </button>
          <button
            type="button"
            onClick={maximizeWindow}
            title="Zoom window"
            aria-label="Zoom window"
            className="w-3 h-3 rounded-full traffic-light-maximize flex items-center justify-center transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
          >
            <Plus
              size={8}
              weight="bold"
              className="text-black/75 opacity-0 group-hover:opacity-100 transition-opacity"
            />
          </button>
        </div>

        <div className="flex items-center gap-2 min-w-0 pointer-events-none">
          <div className="w-6 h-6 rounded-lg bg-[#0A84FF] flex items-center justify-center shrink-0">
            <Disc size={14} weight="fill" className="text-white" />
          </div>
          <span className="title-4 text-[#F5F5F7] truncate">
            FLAC Meta Injector
          </span>
        </div>

        {onReturnToLanding && (
          <button
            type="button"
            onClick={onReturnToLanding}
            className="pointer-events-auto apple-btn-ghost rounded-lg button-xsm gap-1 px-2 py-1 text-[#A1A1A6] hover:text-[#F5F5F7] whitespace-nowrap shrink-0"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>Overview</span>
          </button>
        )}
      </div>

      <div
        ref={popoverRef}
        className="relative flex items-center gap-2 pointer-events-auto shrink-0"
      >
        <div className="hidden lg:flex items-center gap-2">
          <div
            title={health?.ffmpeg.path || "FFmpeg binary status"}
            className="flex items-center gap-2 px-2 py-1 rounded-full bg-[#1F1F1F] border border-white/10 caption-4 text-[#A1A1A6]"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                ffmpegOk ? "bg-[#30D158]" : health ? "bg-[#FF453A]" : "bg-[#6E6E73]"
              }`}
            />
            <span>FFmpeg</span>
          </div>
          <div
            title={health?.fpcalc.path || "Chromaprint fpcalc binary status"}
            className="flex items-center gap-2 px-2 py-1 rounded-full bg-[#1F1F1F] border border-white/10 caption-4 text-[#A1A1A6]"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                fpcalcOk ? "bg-[#30D158]" : health ? "bg-[#FF9F0A]" : "bg-[#6E6E73]"
              }`}
            />
            <span>Chromaprint</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setPopoverOpen((open) => !open)}
          aria-expanded={popoverOpen}
          aria-haspopup="dialog"
          aria-label="Inspect system health"
          className={`flex items-center gap-2 px-3 py-1 rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] ${
            popoverOpen
              ? "bg-[#313131] border-white/20 text-[#F5F5F7]"
              : "bg-[#272727] border-white/10 text-[#F5F5F7] hover:bg-[#313131]"
          }`}
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${overallDotColor}`} />
          <Pulse size={14} weight="regular" className="text-[#A1A1A6] shrink-0" />
          <span className="hidden sm:inline button-xsm whitespace-nowrap">
            {overallLabel}
          </span>
          <span className="sm:hidden button-xsm whitespace-nowrap">Status</span>
        </button>

        <AnimatePresence>
          {popoverOpen && (
            <motion.div
              role="dialog"
              aria-label="System health details"
              initial={{ opacity: 0, scale: 0.96, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: -4 }}
              transition={{ type: "spring", duration: 0.28, bounce: 0 }}
              style={{ transformOrigin: "top right" }}
              className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] apple-chrome rounded-2xl p-2 z-50"
            >
              <div className="flex items-center justify-between px-2 py-2">
                <div>
                  <div className="title-4 text-[#F5F5F7]">System health</div>
                  <div className="caption-5 text-[#A1A1A6]">
                    Local audio toolchain status
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full caption-4 border ${
                    hasCriticalIssue
                      ? "bg-[#FF453A]/15 text-[#FF453A] border-[#FF453A]/30"
                      : allReady
                        ? "bg-[#30D158]/15 text-[#30D158] border-[#30D158]/30"
                        : "bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/30"
                  }`}
                >
                  {allReady ? (
                    <CheckCircle size={12} weight="fill" />
                  ) : (
                    <WarningCircle size={12} weight="fill" />
                  )}
                  <span>{overallLabel}</span>
                </span>
              </div>

              <div className="space-y-1 mt-1">
                {statusRows.map((row) => (
                  <div
                    key={row.label}
                    className="rounded-lg bg-[#1F1F1F] border border-white/10 p-2 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="body-5 text-[#F5F5F7]">{row.label}</div>
                      <div className="caption-5 text-[#6E6E73] truncate">
                        {row.detail}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 pt-0.5">
                      <span className="caption-4 text-[#A1A1A6] tabular-nums whitespace-nowrap">
                        {row.value}
                      </span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          row.ok
                            ? "bg-[#30D158]"
                            : row.critical
                              ? "bg-[#FF453A]"
                              : "bg-[#FF9F0A]"
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={fetchHealth}
                  disabled={refreshing}
                  className="apple-btn-secondary w-full rounded-lg button-xsm gap-2"
                >
                  <ArrowsClockwise
                    size={14}
                    weight="bold"
                    className={refreshing ? "text-[#0A84FF]" : "text-[#A1A1A6]"}
                  />
                  <span>{refreshing ? "Refreshing status" : "Refresh status"}</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
});
