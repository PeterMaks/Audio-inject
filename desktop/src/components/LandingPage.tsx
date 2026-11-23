import React, { useRef } from "react";
import { ArrowRight, FolderSearch } from "lucide-react";
import { CORE_CAPABILITIES } from "../data/landingData";
import { ActiveTab } from "./Sidebar";
import { LandingWaterfallPreview } from "./LandingWaterfallPreview";
import { LandingFormatSafetySection } from "./LandingFormatSafetySection";

interface LandingPageProps {
  onLaunchStudio: (options?: { tab?: ActiveTab; loadDemo?: boolean }) => void;
  hasActiveSession: boolean;
  scannedCount: number;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchStudio,
  hasActiveSession,
  scannedCount,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const scrollToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div
      ref={scrollContainerRef}
      id="top"
      className="landing-shell h-screen w-screen overflow-y-auto overflow-x-hidden bg-[#07090b] text-[#f0f6fc] antialiased"
      style={{
        backgroundImage: "var(--pattern-ascii-dither)",
        backgroundSize: "4px 4px",
      }}
    >
      {/* Strict 3-Zone Top Navigation Bar (Brand — 4 Single-Line Links — 1 Primary CTA) */}
      <header className="sticky top-0 z-40 h-14 border-b border-white/12 bg-[#07090b]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-6 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollContainerRef.current?.scrollTo({
                top: 0,
                behavior: "smooth",
              });
            }}
            className="text-base font-bold tracking-tight text-[#f0f6fc] whitespace-nowrap shrink-0"
          >
            FLAC Meta Injector
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#8b949e]"
          >
            <a
              href="#capabilities"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("capabilities");
              }}
              className="landing-nav-link text-[#8b949e] hover:text-[#f0f6fc] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#pipeline"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("pipeline");
              }}
              className="landing-nav-link text-[#8b949e] hover:text-[#f0f6fc] transition-colors whitespace-nowrap shrink-0"
            >
              Pipeline
            </a>
            <a
              href="#formats"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("formats");
              }}
              className="landing-nav-link text-[#8b949e] hover:text-[#f0f6fc] transition-colors whitespace-nowrap shrink-0"
            >
              Formats
            </a>
            <a
              href="#safety"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("safety");
              }}
              className="landing-nav-link text-[#8b949e] hover:text-[#f0f6fc] transition-colors whitespace-nowrap shrink-0"
            >
              Safety
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onLaunchStudio({ tab: "scan" })}
            className="apple-btn-primary px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            {hasActiveSession ? "Return to Studio" : "Launch Studio"}
          </button>
        </div>
      </header>

      <main>
        {/* Hero Section: Proposition + Interactive Waterfall & Studio Preview */}
        <section className="py-12 sm:py-16 lg:py-20">
          <div className="max-w-6xl mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Left 5 Columns: Crisp Editorial Value Proposition */}
              <div className="lg:col-span-5 flex flex-col justify-center">
                <p className="text-xs font-mono text-[#00d2ff] tracking-wide">
                  Lossless Audio Metadata &amp; Conversion Workbench
                </p>

                <h1
                  className="landing-headline mt-3 text-[#f0f6fc]"
                  style={{ fontSize: "clamp(2.25rem, 3.6vw, 3.25rem)" }}
                >
                  Bit-perfect metadata for archival audio libraries.
                </h1>

                <p className="mt-5 text-base text-[#8b949e] leading-relaxed max-w-xl">
                  Audit incomplete FLAC, MP3, WAV, and AIFF folders, resolve
                  canonical tags across six streaming and acoustic databases,
                  embed 3000×3000 px cover art, and encode WAV masters to
                  lossless FLAC without re-encoding a single audio frame.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onLaunchStudio({ tab: "scan" })}
                    className="apple-btn-primary inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <span>
                      {hasActiveSession
                        ? `Return to Studio (${scannedCount})`
                        : "Launch Studio"}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onLaunchStudio({ tab: "scan", loadDemo: true })
                    }
                    className="apple-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm font-medium whitespace-nowrap shrink-0"
                  >
                    <FolderSearch className="w-4 h-4 text-[#00d2ff]" />
                    <span>Open Demo Library</span>
                  </button>
                </div>

                {/* Unboxed Technical Spec Line (Zero-Pill Discipline) */}
                <div className="mt-8 pt-6 border-t border-white/10">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-mono text-[#8b949e] tabular-nums">
                    <span className="text-[#f0f6fc]">FLAC · MP3 · WAV · AIFF</span>
                    <span aria-hidden="true">/</span>
                    <span>6-Provider Waterfall</span>
                    <span aria-hidden="true">/</span>
                    <span>3000×3000 px Master Art</span>
                    <span aria-hidden="true">/</span>
                    <span>FFmpeg -c:a copy</span>
                  </div>
                </div>
              </div>

              {/* Right 7 Columns: Live Interactive Waterfall & Studio Preview */}
              <div className="lg:col-span-7 min-w-0">
                <LandingWaterfallPreview onOpenStudio={onLaunchStudio} />
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities Asymmetric Bento Section */}
        <section
          id="capabilities"
          className="py-16 sm:py-20 border-t border-white/10"
          aria-labelledby="capabilities-heading"
        >
          <div className="max-w-6xl mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <h2
                id="capabilities-heading"
                className="landing-headline text-2xl sm:text-3xl text-[#f0f6fc]"
              >
                Five studio workflows built for real music collections
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#8b949e] leading-relaxed">
                Every capability below runs directly inside the workspace—from
                recursive tag auditing and compound-artist splitting to FFmpeg
                FLAC encoding.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {CORE_CAPABILITIES.map((capability) => (
                <article
                  key={capability.number}
                  className={`landing-surface p-6 flex flex-col justify-between gap-6 ${
                    capability.featured ? "md:col-span-6" : "md:col-span-4"
                  }`}
                >
                  <div>
                    <div className="font-mono text-xs text-[#00d2ff] tabular-nums">
                      {capability.number}
                    </div>
                    <h3 className="mt-2 text-lg font-semibold text-[#f0f6fc] tracking-tight">
                      {capability.title}
                    </h3>
                    <p className="mt-2.5 text-sm text-[#8b949e] leading-relaxed">
                      {capability.summary}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
                    <div className="font-mono text-[11px] text-[#8b949e] leading-relaxed">
                      {capability.specLine}
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchStudio({
                            tab: capability.targetTab,
                            loadDemo: capability.loadDemo,
                          })
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f0f6fc] hover:text-[#00d2ff] transition-colors whitespace-nowrap"
                      >
                        <span>{capability.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#00d2ff]" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Format & Tag Specification Matrix + Dry-Run Safety Explainer */}
        <LandingFormatSafetySection />

        {/* Closing Conversion Band */}
        <section className="py-16 sm:py-20 border-t border-white/10">
          <div className="max-w-6xl mx-auto px-6">
            <div className="glass-panel p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-2xl">
                <h2 className="landing-headline text-2xl sm:text-3xl text-[#f0f6fc]">
                  Audit your tracks before writing a single byte.
                </h2>
                <p className="mt-3 text-sm sm:text-base text-[#8b949e] leading-relaxed">
                  Launch the workspace to upload local FLAC, MP3, or WAV files,
                  or load the included Demo Library to test live scanning, track
                  inspection, dry-run injection, and lossless WAV-to-FLAC
                  encoding immediately.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onLaunchStudio({ tab: "scan" })}
                  className="apple-btn-primary inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                >
                  <span>Launch Studio</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onLaunchStudio({ tab: "scan", loadDemo: true })
                  }
                  className="apple-btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm font-medium whitespace-nowrap shrink-0"
                >
                  <span>Load Demo Library</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#8b949e]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-[#f0f6fc]">
              FLAC Meta Injector
            </span>
            <span aria-hidden="true">·</span>
            <span>Vorbis Comments, ID3v2.4 &amp; Lossless FFmpeg Studio</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <a
              href="#capabilities"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("capabilities");
              }}
              className="hover:text-[#f0f6fc] transition-colors whitespace-nowrap"
            >
              Capabilities
            </a>
            <a
              href="#pipeline"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("pipeline");
              }}
              className="hover:text-[#f0f6fc] transition-colors whitespace-nowrap"
            >
              Pipeline
            </a>
            <a
              href="#formats"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("formats");
              }}
              className="hover:text-[#f0f6fc] transition-colors whitespace-nowrap"
            >
              Formats
            </a>
            <a
              href="#safety"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("safety");
              }}
              className="hover:text-[#f0f6fc] transition-colors whitespace-nowrap"
            >
              Safety
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
