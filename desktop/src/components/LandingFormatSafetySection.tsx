import React, { useState } from "react";
import { ShieldCheck, Terminal } from "lucide-react";
import {
  FORMAT_MATRIX,
  FormatCategory,
  SafetyMode,
  filterFormatRows,
  getSafetyWritePlan,
} from "../data/landingData";

const FORMAT_FILTERS: Array<{ id: FormatCategory; label: string }> = [
  { id: "all", label: "All Formats" },
  { id: "lossless", label: "Lossless" },
  { id: "lossy", label: "Lossy" },
  { id: "uncompressed", label: "Uncompressed" },
];

export const LandingFormatSafetySection: React.FC = () => {
  const [formatFilter, setFormatFilter] = useState<FormatCategory>("all");
  const [safetyMode, setSafetyMode] = useState<SafetyMode>("dry-run");

  const visibleRows = filterFormatRows(FORMAT_MATRIX, formatFilter);
  const writePlan = getSafetyWritePlan(safetyMode);

  return (
    <section
      id="formats"
      className="py-16 sm:py-20 border-t border-white/10"
      aria-labelledby="formats-heading"
    >
      <div className="max-w-6xl mx-auto px-6">
        {/* Section Intro */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="max-w-2xl">
            <h2
              id="formats-heading"
              className="landing-headline text-2xl sm:text-3xl text-[#f0f6fc]"
            >
              Container specification &amp; non-destructive write guarantees
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#8b949e] leading-relaxed">
              Every supported container follows strict tagging standards and
              stream-copy rules so audio samples are never needlessly decoded or
              degraded.
            </p>
          </div>

          {/* Interactive Format Category Filter */}
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 border border-white/15 bg-[#0e1217]/80 self-start lg:self-auto"
            role="group"
            aria-label="Filter audio container formats"
          >
            {FORMAT_FILTERS.map((option) => {
              const active = option.id === formatFilter;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFormatFilter(option.id)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-[#00d2ff]/18 text-[#f0f6fc] border border-[#00d2ff]/60"
                      : "text-[#8b949e] border border-transparent hover:text-[#f0f6fc]"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Format & Tag Specification Matrix */}
        <div className="landing-surface overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-white/15 bg-black/35 text-xs text-[#8b949e]">
                <th className="py-3.5 px-4 font-semibold">Container</th>
                <th className="py-3.5 px-4 font-semibold">Tag Standard</th>
                <th className="py-3.5 px-4 font-semibold">Artwork Handling</th>
                <th className="py-3.5 px-4 font-semibold">Stream Write Mode</th>
                <th className="py-3.5 px-4 font-semibold">Mapped Fields</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 text-xs">
              {visibleRows.map((row) => (
                <tr
                  key={row.format}
                  className="hover:bg-white/[0.03] transition-colors align-top"
                >
                  <td className="py-4 px-4 whitespace-nowrap">
                    <div className="font-mono text-sm font-semibold text-[#f0f6fc]">
                      {row.format}
                    </div>
                    <div className="font-mono text-[11px] text-[#8b949e] mt-0.5">
                      {row.extensions}
                    </div>
                  </td>
                  <td className="py-4 px-4 text-[#f0f6fc] font-medium">
                    {row.tagStandard}
                  </td>
                  <td className="py-4 px-4 text-[#c9d1d9]">
                    {row.artworkSupport}
                  </td>
                  <td className="py-4 px-4 font-mono text-[11px] text-[#00d2ff]">
                    {row.streamWriteMode}
                  </td>
                  <td className="py-4 px-4 font-mono text-[11px] text-[#8b949e] leading-relaxed">
                    {row.writtenFields}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Dry-Run vs. Live Stream Copy Safety Explainer */}
        <div
          id="safety"
          className="mt-12 pt-12 border-t border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          <div className="lg:col-span-5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#00d2ff]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Library Safety Architecture</span>
            </div>
            <h3 className="landing-headline mt-2.5 text-xl sm:text-2xl text-[#f0f6fc]">
              Verify every tag diff before touching a master file
            </h3>
            <p className="mt-3 text-sm text-[#8b949e] leading-relaxed">
              Pointing an automated tagger at an archival FLAC collection should
              never be a leap of faith. Run any folder in Dry-Run mode first to
              inspect exact confidence scores and proposed tags, then commit
              using FFmpeg stream copy so compressed and lossless audio frames
              pass through untouched.
            </p>

            {/* Interactive Safety Mode Switch */}
            <div
              className="mt-6 inline-flex items-center gap-1 p-1 border border-white/15 bg-[#0e1217]/80"
              role="group"
              aria-label="Compare Dry-Run Preview and Live Stream Copy"
            >
              <button
                type="button"
                onClick={() => setSafetyMode("dry-run")}
                aria-pressed={safetyMode === "dry-run"}
                className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  safetyMode === "dry-run"
                    ? "bg-[#00d2ff]/20 text-[#f0f6fc] border border-[#00d2ff]"
                    : "bg-transparent text-[#8b949e] border border-transparent hover:text-[#f0f6fc]"
                }`}
              >
                Dry-Run Preview
              </button>
              <button
                type="button"
                onClick={() => setSafetyMode("live-write")}
                aria-pressed={safetyMode === "live-write"}
                className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  safetyMode === "live-write"
                    ? "bg-[#00d2ff]/20 text-[#f0f6fc] border border-[#00d2ff]"
                    : "bg-transparent text-[#8b949e] border border-transparent hover:text-[#f0f6fc]"
                }`}
              >
                Live Stream Copy
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 landing-surface p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-white/10">
              <div>
                <div className="text-sm font-semibold text-[#f0f6fc]">
                  {writePlan.modeLabel}
                </div>
                <div className="text-xs text-[#8b949e] mt-0.5">
                  {writePlan.audioStreamPolicy}
                </div>
              </div>
              <div
                className={`font-mono text-xs font-medium tabular-nums shrink-0 ${
                  safetyMode === "dry-run"
                    ? "text-[#3fb950]"
                    : "text-[#00d2ff]"
                }`}
              >
                {writePlan.diskImpact}
              </div>
            </div>

            {/* Command Execution Preview */}
            <div className="mt-4 bg-black/55 border border-white/10 px-3.5 py-3 flex items-start gap-2.5 overflow-x-auto">
              <Terminal className="w-3.5 h-3.5 text-[#8b949e] mt-0.5 shrink-0" />
              <code className="font-mono text-[11px] sm:text-xs text-[#f0f6fc] break-words leading-relaxed">
                {writePlan.commandPreview}
              </code>
            </div>

            {/* 2x2 Safeguard Breakdown */}
            <dl className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {writePlan.safeguards.map((item) => (
                <div
                  key={item.label}
                  className="pt-3 border-t border-white/10"
                >
                  <dt className="text-xs font-medium text-[#8b949e]">
                    {item.label}
                  </dt>
                  <dd className="mt-1 font-mono text-xs text-[#f0f6fc] leading-snug">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
};
