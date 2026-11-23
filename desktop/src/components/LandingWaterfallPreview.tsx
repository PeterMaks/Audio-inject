import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import {
  SAMPLE_SCENARIOS,
  SampleTrackScenario,
  computeCumulativeConfidence,
} from "../data/landingData";
import { ActiveTab } from "./Sidebar";

interface LandingWaterfallPreviewProps {
  onOpenStudio: (options?: { tab?: ActiveTab; loadDemo?: boolean }) => void;
}

const SleeveArtworkGraphic: React.FC<{
  scenario: SampleTrackScenario;
  upgraded: boolean;
}> = ({ scenario, upgraded }) => {
  const accentHex =
    scenario.artworkTheme === "amber"
      ? "#d29922"
      : scenario.artworkTheme === "emerald"
        ? "#2ea043"
        : "#00d2ff";

  return (
    <div
      className="relative w-20 h-20 shrink-0 border border-white/15 bg-[#0b0e12] overflow-hidden"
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
        <rect width="80" height="80" fill="#0b0e12" />
        <rect width="80" height="80" fill={`url(#grid-${scenario.id})`} />
        {upgraded ? (
          <>
            <circle
              cx="40"
              cy="40"
              r="28"
              fill="none"
              stroke={accentHex}
              strokeWidth="1.25"
              opacity="0.9"
            />
            <circle
              cx="40"
              cy="40"
              r="19"
              fill="none"
              stroke="rgba(240,246,252,0.35)"
              strokeWidth="0.8"
            />
            <circle cx="40" cy="40" r="8" fill={accentHex} opacity="0.24" />
            <circle cx="40" cy="40" r="3" fill={accentHex} />
            <text
              x="8"
              y="14"
              fill="rgba(240,246,252,0.8)"
              fontSize="7"
              fontFamily="JetBrains Mono, monospace"
            >
              {scenario.artworkCode}
            </text>
            <text
              x="8"
              y="73"
              fill={accentHex}
              fontSize="6.5"
              fontFamily="JetBrains Mono, monospace"
            >
              3000PX
            </text>
          </>
        ) : (
          <>
            <line
              x1="14"
              y1="14"
              x2="66"
              y2="66"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1"
            />
            <line
              x1="66"
              y1="14"
              x2="14"
              y2="66"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="1"
            />
            <text
              x="40"
              y="43"
              textAnchor="middle"
              fill="rgba(139,148,158,0.85)"
              fontSize="7.5"
              fontFamily="JetBrains Mono, monospace"
            >
              NO ART
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

export const LandingWaterfallPreview: React.FC<LandingWaterfallPreviewProps> = ({
  onOpenStudio,
}) => {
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
      className="glass-panel p-5 sm:p-6 flex flex-col gap-5"
      aria-label="Interactive waterfall metadata pipeline preview"
    >
      {/* Top Preview Bar: Track Archetype Selector + Stepper Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div
          className="flex flex-wrap items-center gap-1.5"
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
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                  isSelected
                    ? "bg-[#00d2ff]/15 text-[#f0f6fc] border-[#00d2ff]"
                    : "bg-[#0e1217]/80 text-[#8b949e] border-white/10 hover:text-[#f0f6fc] hover:border-white/25"
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            aria-label={autoPlay ? "Pause pipeline walkthrough" : "Play pipeline walkthrough"}
            className="apple-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
          >
            {autoPlay ? (
              <Pause className="w-3.5 h-3.5 text-[#00d2ff]" />
            ) : (
              <Play className="w-3.5 h-3.5 text-[#00d2ff]" />
            )}
            <span>{autoPlay ? "Pause" : "Walkthrough"}</span>
          </button>

          <button
            type="button"
            onClick={handleNextStage}
            className="apple-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
          >
            <span>Next Stage</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#00d2ff]" />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset pipeline to stage 1"
            className="apple-btn-secondary p-1.5 text-[#8b949e] hover:text-[#f0f6fc]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* File Header + Confidence Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <SleeveArtworkGraphic scenario={scenario} upgraded={artUpgraded} />
          <div className="min-w-0">
            <div className="font-mono text-sm font-medium text-[#f0f6fc] truncate">
              {scenario.filename}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-[#8b949e] tabular-nums">
              <span>{scenario.format}</span>
              <span aria-hidden="true">·</span>
              <span>{scenario.streamSpec}</span>
              <span aria-hidden="true">·</span>
              <span>{scenario.duration}</span>
            </div>
            <div className="mt-1.5 text-xs text-[#8b949e]">
              {scenario.resolvedTags.tagStandard}
            </div>
          </div>
        </div>

        <div className="sm:text-right shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-white/10">
          <div className="text-xs text-[#8b949e]">Match Confidence</div>
          <div className="mt-0.5 flex sm:justify-end items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#f0f6fc]">
              {confidence}%
            </span>
            <span
              className={`text-xs font-medium ${
                passesThreshold ? "text-[#3fb950]" : "text-[#d29922]"
              }`}
            >
              {writeReady
                ? "Write Ready"
                : passesThreshold
                  ? "Threshold Met (>= 70%)"
                  : "Gathering Proof"}
            </span>
          </div>
        </div>
      </div>

      {/* Split Pipeline Trace & Resolved Metadata Diff */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-1">
        {/* 6-Stage Provider Waterfall List */}
        <div className="md:col-span-6 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#8b949e] pb-1">
            <span>Waterfall Resolution Stages</span>
            <span className="font-mono tabular-nums">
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
                className={`w-full text-left px-3 py-2 border transition-colors flex items-center justify-between gap-2 ${
                  isCurrent
                    ? "bg-[#00d2ff]/12 border-[#00d2ff] text-[#f0f6fc]"
                    : isCompleted
                      ? "bg-[#161b22]/75 border-white/15 text-[#f0f6fc] hover:border-white/30"
                      : "bg-[#0b0e12]/70 border-white/8 text-[#8b949e] hover:text-[#f0f6fc] hover:border-white/20"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-[11px] tabular-nums text-[#8b949e] w-5 shrink-0">
                    {isCompleted ? (
                      <Check className="w-3.5 h-3.5 text-[#3fb950]" />
                    ) : (
                      `0${idx + 1}`
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">
                      {stage.provider}
                    </div>
                    <div className="text-[11px] text-[#8b949e] truncate">
                      {stage.action}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono text-[11px] tabular-nums">
                  <div
                    className={
                      isCurrent
                        ? "text-[#00d2ff]"
                        : isCompleted
                          ? "text-[#3fb950]"
                          : "text-[#8b949e]"
                    }
                  >
                    {stage.outcomeLabel}
                  </div>
                  {stage.confidenceDelta > 0 && (
                    <div className="text-[10px] text-[#8b949e]">
                      +{stage.confidenceDelta}%
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Live Tag Diff & Stage Explanation */}
        <div className="md:col-span-6 flex flex-col justify-between gap-4 border-t md:border-t-0 md:border-l border-white/10 pt-4 md:pt-0 md:pl-5">
          <div>
            <div className="flex items-center justify-between text-xs text-[#8b949e] pb-2 border-b border-white/10">
              <span>Resolved Metadata Output</span>
              <span className="font-mono text-[11px] text-[#00d2ff]">
                {activeStage.provider}
              </span>
            </div>

            <dl className="mt-2.5 divide-y divide-white/8 text-xs">
              {previewRows.map((row) => (
                <div
                  key={row.field}
                  className="py-1.5 flex items-baseline justify-between gap-3"
                >
                  <dt className="font-mono text-[11px] text-[#8b949e] shrink-0">
                    {row.field}
                  </dt>
                  <dd
                    className={`font-mono text-[11px] text-right truncate tabular-nums ${
                      row.resolved ? "text-[#f0f6fc]" : "text-[#d29922]"
                    }`}
                    title={row.value}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-3.5 pt-3 border-t border-white/10">
              <p className="text-xs text-[#c9d1d9] leading-relaxed">
                {activeStage.detail}
              </p>
              <p className="mt-2 text-[11px] text-[#8b949e] leading-relaxed">
                {scenario.compoundRuleNote}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
            <span className="text-xs text-[#8b949e]">
              Try this track in the live workspace
            </span>
            <button
              type="button"
              onClick={() =>
                onOpenStudio({
                  tab: scenario.format === "WAV" ? "convert" : "inject",
                  loadDemo: true,
                })
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00d2ff] hover:text-[#38e0ff] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Run in Live Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
