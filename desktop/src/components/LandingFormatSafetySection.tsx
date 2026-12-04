import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck, Terminal } from "@phosphor-icons/react";
import {
  FORMAT_MATRIX,
  FormatCategory,
  SafetyMode,
  filterFormatRows,
  getSafetyWritePlan,
} from "../data/landingData";

const FORMAT_FILTERS: Array<{ id: FormatCategory; label: string }> = [
  { id: "all", label: "All formats" },
  { id: "lossless", label: "Lossless" },
  { id: "lossy", label: "Lossy" },
  { id: "uncompressed", label: "Uncompressed" },
];

const SPRING_TAB = {
  type: "spring" as const,
  duration: 0.4,
  bounce: 0,
};

const BASE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const LandingFormatSafetySection: React.FC = () => {
  const [formatFilter, setFormatFilter] = useState<FormatCategory>("all");
  const [safetyMode, setSafetyMode] = useState<SafetyMode>("dry-run");

  const visibleRows = filterFormatRows(FORMAT_MATRIX, formatFilter);
  const writePlan = getSafetyWritePlan(safetyMode);

  return (
    <section
      id="formats"
      className="py-16 sm:py-24 scroll-mt-24"
      aria-labelledby="formats-heading"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-16 sm:gap-20">
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.7, ease: BASE_EASE }}
          className="flex flex-col gap-8"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-[680px]">
              <p className="caption-3 text-[#0A84FF]">Format matrix</p>
              <h2
                id="formats-heading"
                className="heading-3 text-[#F5F5F7] mt-2"
              >
                Container specification and lossless write rules
              </h2>
              <p className="mt-3 body-3 text-[#A1A1A6]">
                Every supported container follows strict tagging standards and
                stream copy rules so audio samples are never needlessly decoded
                or degraded.
              </p>
            </div>

            <div
              className="rounded-xl bg-[#181818] border border-white/10 p-1 inline-flex flex-wrap items-center gap-1 self-start lg:self-auto"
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
                    className={`relative rounded-lg px-3 py-2 button-xsm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "text-[#F5F5F7]"
                        : "text-[#A1A1A6] hover:text-[#F5F5F7]"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="format-filter-pill"
                        transition={SPRING_TAB}
                        className="absolute inset-0 rounded-lg bg-[#272727] border border-white/15"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#181818] border border-white/10 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-[#1F1F1F] border-b border-white/10">
                    <th className="py-3 px-4 caption-3 text-[#A1A1A6]">
                      Container
                    </th>
                    <th className="py-3 px-4 caption-3 text-[#A1A1A6]">
                      Tag standard
                    </th>
                    <th className="py-3 px-4 caption-3 text-[#A1A1A6]">
                      Artwork handling
                    </th>
                    <th className="py-3 px-4 caption-3 text-[#A1A1A6]">
                      Stream write mode
                    </th>
                    <th className="py-3 px-4 caption-3 text-[#A1A1A6]">
                      Mapped fields
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {visibleRows.map((row) => (
                    <tr
                      key={row.format}
                      className="hover:bg-[#1F1F1F] transition-colors align-top"
                    >
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="title-4 font-mono text-[#F5F5F7]">
                          {row.format}
                        </div>
                        <div className="caption-5 font-mono text-[#6E6E73] mt-1">
                          {row.extensions}
                        </div>
                      </td>
                      <td className="py-4 px-4 body-5 text-[#F5F5F7]">
                        {row.tagStandard}
                      </td>
                      <td className="py-4 px-4 body-6 text-[#A1A1A6]">
                        {row.artworkSupport}
                      </td>
                      <td className="py-4 px-4 caption-4 font-mono text-[#0A84FF]">
                        {row.streamWriteMode}
                      </td>
                      <td className="py-4 px-4 caption-5 font-mono text-[#A1A1A6]">
                        {row.writtenFields}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </motion.div>

        <motion.div
          id="safety"
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.7, ease: BASE_EASE }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start scroll-mt-24"
        >
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div className="flex items-center gap-2 caption-3 text-[#0A84FF]">
              <ShieldCheck size={16} weight="bold" className="shrink-0" />
              <span>Library safety architecture</span>
            </div>
            <h3 className="heading-3 text-[#F5F5F7]">
              Verify every tag diff before touching a master file
            </h3>
            <p className="body-3 text-[#A1A1A6]">
              Pointing an automated tagger at an archival FLAC collection should
              never be a leap of faith. Run any folder in dry run mode first to
              inspect exact confidence scores and proposed tags, then commit
              using FFmpeg stream copy so compressed and lossless audio frames
              pass through untouched.
            </p>

            <div
              className="mt-2 rounded-xl bg-[#181818] border border-white/10 p-1 inline-flex flex-wrap items-center gap-1 self-start"
              role="group"
              aria-label="Compare dry run preview and live stream copy"
            >
              <button
                type="button"
                onClick={() => setSafetyMode("dry-run")}
                aria-pressed={safetyMode === "dry-run"}
                className={`relative rounded-lg px-3 py-2 button-xsm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  safetyMode === "dry-run"
                    ? "text-[#FFFFFF]"
                    : "text-[#A1A1A6] hover:text-[#F5F5F7]"
                }`}
              >
                {safetyMode === "dry-run" && (
                  <motion.span
                    layoutId="safety-mode-pill"
                    transition={SPRING_TAB}
                    className="absolute inset-0 rounded-lg bg-[#0A84FF]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">Dry run preview</span>
              </button>

              <button
                type="button"
                onClick={() => setSafetyMode("live-write")}
                aria-pressed={safetyMode === "live-write"}
                className={`relative rounded-lg px-3 py-2 button-xsm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  safetyMode === "live-write"
                    ? "text-[#FFFFFF]"
                    : "text-[#A1A1A6] hover:text-[#F5F5F7]"
                }`}
              >
                {safetyMode === "live-write" && (
                  <motion.span
                    layoutId="safety-mode-pill"
                    transition={SPRING_TAB}
                    className="absolute inset-0 rounded-lg bg-[#0A84FF]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">Live stream copy</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-3xl bg-[#181818] border border-white/10 p-4 sm:p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={safetyMode}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.35, ease: BASE_EASE }}
                className="flex flex-col gap-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="title-3 text-[#F5F5F7]">
                      {writePlan.modeLabel}
                    </div>
                    <div className="caption-2 text-[#A1A1A6] mt-1">
                      {writePlan.audioStreamPolicy}
                    </div>
                  </div>
                  <div
                    className={`caption-3 font-mono tabular-nums sm:shrink-0 rounded-lg px-3 py-1 border self-start sm:self-auto ${
                      safetyMode === "dry-run"
                        ? "bg-[#30D158]/15 border-[#30D158]/30 text-[#30D158]"
                        : "bg-[#0A84FF]/15 border-[#0A84FF]/30 text-[#0A84FF]"
                    }`}
                  >
                    {writePlan.diskImpact}
                  </div>
                </div>

                <div className="rounded-lg bg-[#000000] border border-white/10 p-4 flex items-start gap-3 overflow-x-auto">
                  <Terminal
                    size={16}
                    className="text-[#6E6E73] mt-0.5 shrink-0"
                  />
                  <code className="caption-4 font-mono text-[#F5F5F7] break-words">
                    {writePlan.commandPreview}
                  </code>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {writePlan.safeguards.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg bg-[#1F1F1F] border border-white/10 p-4"
                    >
                      <dt className="caption-4 text-[#A1A1A6]">{item.label}</dt>
                      <dd className="mt-1 caption-3 font-mono text-[#F5F5F7]">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </div>
    </section>
  );
};
