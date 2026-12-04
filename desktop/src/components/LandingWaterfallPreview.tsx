import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowCounterClockwise,
  ArrowRight,
  CaretRight,
  Check,
  Pause,
  Play,
  Waveform,
} from "@phosphor-icons/react";
import {
  SAMPLE_SCENARIOS,
  SampleTrackScenario,
  computeCumulativeConfidence,
} from "../data/landingData";
import { ActiveTab } from "./Sidebar";

interface LandingWaterfallPreviewProps {
  onOpenStudio: (options?: { tab?: ActiveTab; loadDemo?: boolean }) => void;
}

const SPRING_TAB = {
  type: "spring" as const,
  duration: 0.4,
  bounce: 0,
};

const BASE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SleeveArtworkGraphic: React.FC<{
  scenario: SampleTrackScenario;
  upgraded: boolean;
}> = ({ scenario, upgraded }) => {
  const accentHex =
    scenario.artworkTheme === "amber"
      ? "#FF9F0A"
      : scenario.artworkTheme === "green"
        ? "#30D158"
        : "#0A84FF";

  return (
    <motion.div
      key={`${scenario.id}-${upgraded ? "master" : "placeholder"}`}
      initial={{ opacity: 0.72, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: BASE_EASE }}
      className="relative w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-lg border border-white/10 bg-[#000000] overflow-hidden"
      aria-label={
        upgraded
          ? `3000 by 3000 pixel master cover artwork for ${scenario.resolvedTags.album}`
          : `Unresolved cover artwork placeholder for ${scenario.filename}`
      }
    >
      <svg
        viewBox="0 0 80 80"
        className="w-full h-full block"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={`grid-${scenario.id}`}
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 8 0 L 0 0 0 8"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="0.6"
            />
          </pattern>
        </defs>
        <rect width="80" height="80" fill="#000000" />
        <rect width="80" height="80" fill={`url(#grid-${scenario.id})`} />
        {upgraded ? (
          <>
            <circle
              cx="40"
              cy="40"
              r="27"
              fill="none"
              stroke={accentHex}
              strokeWidth="1.5"
              opacity="0.92"
            />
            <circle
              cx="40"
              cy="40"
              r="18"
              fill="none"
              stroke="rgba(245,245,247,0.32)"
              strokeWidth="0.9"
            />
            <circle cx="40" cy="40" r="8" fill={accentHex} opacity="0.22" />
            <circle cx="40" cy="40" r="3" fill={accentHex} />
            <text
              x="8"
              y="14"
              fill="rgba(245,245,247,0.85)"
              fontSize="7"
              fontFamily="Geist Mono, monospace"
            >
              {scenario.artworkCode}
            </text>
            <text
              x="8"
              y="73"
              fill={accentHex}
              fontSize="6.5"
              fontFamily="Geist Mono, monospace"
            >
              3000PX
            </text>
          </>
        ) : (
          <>
            <line
              x1="16"
              y1="16"
              x2="64"
              y2="64"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1"
            />
            <line
              x1="64"
              y1="16"
              x2="16"
              y2="64"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1"
            />
            <text
              x="40"
              y="43"
              textAnchor="middle"
              fill="rgba(161,161,166,0.9)"
              fontSize="7"
              fontFamily="Geist Mono, monospace"
            >
              NO ART
            </text>
          </>
        )}
      </svg>
    </motion.div>
  );
};

export const LandingWaterfallPreview: React.FC<
  LandingWaterfallPreviewProps
> = ({ onOpenStudio }) => {
  const [scenarioId, setScenarioId] = useState<string>(SAMPLE_SCENARIOS[0].id);
  const [activeStageIndex, setActiveStageIndex] = useState<number>(3);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);

  const scenario =
    SAMPLE_SCENARIOS.find((item) => item.id === scenarioId) ||
    SAMPLE_SCENARIOS[0];

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setInterval(() => {
      setActiveStageIndex((prev) =>
        prev >= scenario.stages.length - 1 ? 0 : prev + 1
      );
    }, 1500);
    return () => window.clearInterval(timer);
  }, [autoPlay, scenario.stages.length]);

  const handleSelectScenario = (nextId: string) => {
    setScenarioId(nextId);
    setActiveStageIndex(3);
    setAutoPlay(false);
  };

  const handleNextStage = () => {
    setAutoPlay(false);
    setActiveStageIndex((prev) =>
      prev >= scenario.stages.length - 1 ? 0 : prev + 1
    );
  };

  const handleReset = () => {
    setAutoPlay(false);
    setActiveStageIndex(0);
  };

  const confidence = computeCumulativeConfidence(
    scenario.stages,
    activeStageIndex
  );
  const activeStage = scenario.stages[activeStageIndex] || scenario.stages[0];
  const passesThreshold = confidence >= 70;
  const artUpgraded = activeStageIndex >= 3;
  const bpmResolved = activeStageIndex >= 4;
  const albumResolved = activeStageIndex >= 2;
  const writeReady = activeStageIndex >= 5;

  const previewRows = [
    {
      field: "ARTIST",
      value: scenario.resolvedTags.artist,
      resolved: activeStageIndex >= 0,
    },
    {
      field: "ALBUM",
      value: albumResolved
        ? scenario.resolvedTags.album
        : scenario.initialTags.album,
      resolved: albumResolved,
    },
    {
      field: "DATE",
      value: albumResolved
        ? scenario.resolvedTags.year
        : scenario.initialTags.year,
      resolved: albumResolved,
    },
    {
      field: "ISRC",
      value: albumResolved
        ? scenario.resolvedTags.isrc
        : scenario.initialTags.isrc,
      resolved: albumResolved,
    },
    {
      field: "BPM",
      value: bpmResolved ? scenario.resolvedTags.bpm : scenario.initialTags.bpm,
      resolved: bpmResolved,
    },
    {
      field: "COVER ART",
      value: artUpgraded
        ? scenario.resolvedTags.artwork
        : scenario.initialTags.artwork,
      resolved: artUpgraded,
    },
  ];

  return (
    <div
      id="pipeline"
      className="rounded-3xl bg-[#181818] border border-white/10 p-4 sm:p-6 flex flex-col gap-4 scroll-mt-24"
      aria-label="Interactive waterfall metadata pipeline preview"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0" aria-hidden="true">
            <span className="w-3 h-3 rounded-full traffic-light-close" />
            <span className="w-3 h-3 rounded-full traffic-light-minimize" />
            <span className="w-3 h-3 rounded-full traffic-light-maximize" />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <Waveform size={16} className="text-[#0A84FF] shrink-0" />
            <span className="caption-3 text-[#A1A1A6] truncate">
              Waterfall pipeline preview
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            aria-label={
              autoPlay ? "Pause pipeline walkthrough" : "Play pipeline walkthrough"
            }
            className="apple-btn-secondary h-8 rounded-lg button-xsm gap-2 whitespace-nowrap shrink-0"
          >
            {autoPlay ? (
              <Pause size={14} weight="fill" className="text-[#0A84FF]" />
            ) : (
              <Play size={14} weight="fill" className="text-[#0A84FF]" />
            )}
            <span>{autoPlay ? "Pause" : "Walkthrough"}</span>
          </button>

          <button
            type="button"
            onClick={handleNextStage}
            className="apple-btn-secondary h-8 rounded-lg button-xsm gap-1 whitespace-nowrap shrink-0"
          >
            <span>Next stage</span>
            <CaretRight size={14} weight="bold" className="text-[#0A84FF]" />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset pipeline to stage one"
            className="apple-btn-secondary w-8 h-8 p-0 rounded-lg shrink-0"
          >
            <ArrowCounterClockwise size={14} />
          </button>
        </div>
      </div>

      <div
        className="rounded-xl bg-[#000000] border border-white/10 p-1 grid grid-cols-3 gap-1"
        role="tablist"
        aria-label="Sample track archetypes"
      >
        {SAMPLE_SCENARIOS.map((item) => {
          const isSelected = item.id === scenario.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelectScenario(item.id)}
              className={`relative rounded-lg px-2 py-2 button-xsm transition-colors text-center truncate ${
                isSelected
                  ? "text-[#F5F5F7]"
                  : "text-[#A1A1A6] hover:text-[#F5F5F7]"
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId="waterfall-archetype-pill"
                  transition={SPRING_TAB}
                  className="absolute inset-0 rounded-lg bg-[#272727] border border-white/15"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl bg-[#1F1F1F] border border-white/10 p-4 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <SleeveArtworkGraphic scenario={scenario} upgraded={artUpgraded} />
            <div className="min-w-0">
              <div
                className="title-4 font-mono text-[#F5F5F7] truncate"
                title={scenario.filename}
              >
                {scenario.filename}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 caption-4 font-mono text-[#A1A1A6] tabular-nums">
                <span>{scenario.format}</span>
                <span aria-hidden="true">·</span>
                <span>{scenario.streamSpec}</span>
                <span aria-hidden="true">·</span>
                <span>{scenario.duration}</span>
              </div>
              <div className="mt-1 caption-5 text-[#6E6E73]">
                {scenario.resolvedTags.tagStandard}
              </div>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <div className="caption-4 text-[#A1A1A6]">Match confidence</div>
            <div className="mt-1 flex sm:justify-end items-baseline gap-2 font-mono tabular-nums">
              <span className="heading-5 text-[#F5F5F7]">{confidence}%</span>
              <span
                className={`caption-3 ${
                  writeReady || passesThreshold
                    ? "text-[#30D158]"
                    : "text-[#FF9F0A]"
                }`}
              >
                {writeReady
                  ? "Write ready"
                  : passesThreshold
                    ? "Threshold met"
                    : "Gathering proof"}
              </span>
            </div>
          </div>
        </div>

        <div
          className="h-1 w-full rounded-full bg-[#313131] overflow-hidden"
          role="progressbar"
          aria-label="Cumulative match confidence"
          aria-valuenow={confidence}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <motion.div
            className={`h-full w-full origin-left rounded-full ${
              passesThreshold ? "bg-[#30D158]" : "bg-[#0A84FF]"
            }`}
            initial={false}
            animate={{ scaleX: confidence / 100 }}
            transition={{ duration: 0.5, ease: BASE_EASE }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-6 flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <span className="caption-3 text-[#A1A1A6]">Resolution stages</span>
            <span className="caption-4 font-mono tabular-nums text-[#6E6E73]">
              Stage {activeStageIndex + 1} / {scenario.stages.length}
            </span>
          </div>

          {scenario.stages.map((stage, idx) => {
            const isCurrent = idx === activeStageIndex;
            const isCompleted = idx < activeStageIndex;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  setAutoPlay(false);
                  setActiveStageIndex(idx);
                }}
                aria-pressed={isCurrent}
                className={`w-full text-left rounded-xl px-3 py-2 border transition-colors flex items-center justify-between gap-2 ${
                  isCurrent
                    ? "bg-[#0A84FF]/15 border-[#0A84FF] text-[#F5F5F7]"
                    : isCompleted
                      ? "bg-[#1F1F1F] border-white/12 text-[#F5F5F7] hover:bg-[#272727]"
                      : "bg-[#000000] border-white/8 text-[#A1A1A6] hover:bg-[#1F1F1F] hover:text-[#F5F5F7]"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="caption-4 font-mono tabular-nums text-[#A1A1A6] w-6 shrink-0 flex items-center justify-center">
                    {isCompleted ? (
                      <Check size={14} weight="bold" className="text-[#30D158]" />
                    ) : (
                      `0${idx + 1}`
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="title-5 text-[#F5F5F7] truncate">
                      {stage.provider}
                    </div>
                    <div className="caption-5 text-[#A1A1A6] truncate">
                      {stage.action}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 font-mono tabular-nums">
                  <div
                    className={`caption-4 ${
                      isCurrent
                        ? "text-[#0A84FF]"
                        : isCompleted
                          ? "text-[#30D158]"
                          : "text-[#6E6E73]"
                    }`}
                  >
                    {stage.outcomeLabel}
                  </div>
                  {stage.confidenceDelta > 0 && (
                    <div className="caption-5 text-[#6E6E73]">
                      +{stage.confidenceDelta}%
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-6 rounded-2xl bg-[#1F1F1F] border border-white/10 p-4 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="caption-3 text-[#A1A1A6]">Resolved metadata</span>
              <span className="caption-4 font-mono text-[#0A84FF] truncate">
                {activeStage.provider}
              </span>
            </div>

            <dl className="flex flex-col gap-2">
              {previewRows.map((row) => (
                <div
                  key={row.field}
                  className="rounded-lg bg-[#181818] border border-white/8 px-3 py-2 flex items-baseline justify-between gap-3"
                >
                  <dt className="caption-4 font-mono text-[#6E6E73] shrink-0">
                    {row.field}
                  </dt>
                  <dd
                    className={`min-w-0 caption-4 font-mono text-right truncate tabular-nums ${
                      row.resolved ? "text-[#F5F5F7]" : "text-[#FF9F0A]"
                    }`}
                    title={row.value}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="rounded-lg bg-[#000000] border border-white/8 p-3 flex flex-col gap-2">
              <p className="body-6 text-[#F5F5F7]">{activeStage.detail}</p>
              <p className="caption-5 text-[#A1A1A6]">
                {scenario.compoundRuleNote}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <span className="caption-4 text-[#A1A1A6]">
              Inspect in live studio
            </span>
            <button
              type="button"
              onClick={() =>
                onOpenStudio({
                  tab: scenario.format === "WAV" ? "convert" : "inject",
                  loadDemo: true,
                })
              }
              className="inline-flex items-center gap-1 button-xsm text-[#0A84FF] hover:text-[#409CFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open sample track</span>
              <ArrowRight size={14} weight="bold" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
