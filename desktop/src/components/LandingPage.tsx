import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  GithubLogo,
  Waveform,
} from "@phosphor-icons/react";
import {
  CORE_CAPABILITIES,
  ENGINEERING_PROOF,
  HOW_IT_WORKS_STEPS,
  PROBLEM_SOLUTIONS,
} from "../data/landingData";
import { REPO_URL } from "../lib/repo";
import { ActiveTab } from "./Sidebar";
import { LandingWaterfallPreview } from "./LandingWaterfallPreview";
import { LandingFormatSafetySection } from "./LandingFormatSafetySection";
import { LandingFaqAndFooter } from "./LandingFaqAndFooter";

interface LandingPageProps {
  onLaunchStudio: (options?: { tab?: ActiveTab; loadDemo?: boolean }) => void;
  hasActiveSession: boolean;
  scannedCount: number;
}

const NAV_ITEMS = [
  { id: "pipeline", label: "Pipeline" },
  { id: "workflows", label: "Workflows" },
  { id: "formats", label: "Formats" },
  { id: "safety", label: "Safety" },
  { id: "faq", label: "FAQ" },
] as const;

const BASE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const TAB_TRANSITION = {
  duration: 0.2,
  ease: [0.23, 1, 0.32, 1] as [number, number, number, number],
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchStudio,
  hasActiveSession,
  scannedCount,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [activeNavId, setActiveNavId] = useState<string>("pipeline");
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveNavId(sectionId);
    }
  };

  const scrollToTop = () => {
    setMobileMenuOpen(false);
    scrollContainerRef.current?.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  useEffect(() => {
    const rootEl = scrollContainerRef.current;
    if (!rootEl) return;

    const observedElements = NAV_ITEMS.map((item) =>
      document.getElementById(item.id)
    ).filter((el): el is HTMLElement => el !== null);

    if (observedElements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);

        if (visibleEntries.length > 0 && visibleEntries[0].target.id) {
          setActiveNavId(visibleEntries[0].target.id);
        }
      },
      {
        root: rootEl,
        rootMargin: "-20% 0px -55% 0px",
        threshold: [0.1, 0.25, 0.5],
      }
    );

    observedElements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const primaryCtaLabel = hasActiveSession
    ? `Return to studio (${scannedCount})`
    : "Launch studio";

  const navCtaLabel = hasActiveSession ? "Return to studio" : "Launch studio";

  return (
    <div
      ref={scrollContainerRef}
      id="top"
      className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-[#000000] text-[#F5F5F7] antialiased"
    >
      <a href="#main-content" className="skip-link button-sm">
        Skip to content
      </a>

      <header className="sticky top-4 z-40 px-4 sm:px-6 pointer-events-none">
        <div className="w-full md:w-fit mx-auto pointer-events-auto apple-chrome rounded-2xl md:rounded-full p-2 pl-3 md:pl-4 flex items-center justify-between md:justify-start gap-2 md:gap-4 lg:gap-6">
          <a
            href="#top"
            onClick={(event) => {
              event.preventDefault();
              scrollToTop();
            }}
            className="inline-flex items-center gap-2 button-sm text-[#F5F5F7] whitespace-nowrap shrink-0 min-w-0"
          >
            <Waveform size={18} weight="bold" className="text-[#0A84FF] shrink-0" />
            <span className="truncate">FLAC Meta Injector</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeNavId === item.id;
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(event) => {
                    event.preventDefault();
                    scrollToSection(item.id);
                  }}
                  aria-current={isActive ? "location" : undefined}
                  className={`relative rounded-full px-3 py-2 caption-1 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? "text-[#F5F5F7]"
                      : "text-[#A1A1A6] hover:text-[#F5F5F7]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={TAB_TRANSITION}
                      className="absolute inset-0 rounded-full bg-[#272727] border border-white/12"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full px-3 py-2 caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
              aria-label="Source code on GitHub"
            >
              <GithubLogo size={18} className="shrink-0" />
              <span className="hidden lg:inline">GitHub</span>
            </a>
            <button
              type="button"
              onClick={() => onLaunchStudio({ tab: "scan" })}
              className="apple-btn-primary rounded-xl md:rounded-full button-xsm whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Studio</span>
              <span className="hidden sm:inline">{navCtaLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((open) => !open)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-10 h-10 rounded-xl bg-[#272727] border border-white/10 flex flex-col items-center justify-center shrink-0 cursor-pointer"
            >
              <span className="relative w-4 h-3 block" aria-hidden="true">
                <motion.span
                  animate={{
                    y: mobileMenuOpen ? 5 : 1,
                    rotate: mobileMenuOpen ? 45 : 0,
                  }}
                  transition={{ duration: 0.2, ease: BASE_EASE }}
                  className="absolute left-0 top-0 w-4 h-0.5 rounded-full bg-[#F5F5F7] origin-center"
                />
                <motion.span
                  animate={{
                    y: mobileMenuOpen ? 5 : 9,
                    rotate: mobileMenuOpen ? -45 : 0,
                  }}
                  transition={{ duration: 0.2, ease: BASE_EASE }}
                  className="absolute left-0 top-0 w-4 h-0.5 rounded-full bg-[#F5F5F7] origin-center"
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: BASE_EASE }}
            className="fixed inset-0 z-50 bg-[#000000]/95 backdrop-blur-2xl flex flex-col justify-between p-6 md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 button-sm text-[#F5F5F7]">
                <Waveform size={18} weight="bold" className="text-[#0A84FF]" />
                <span>FLAC Meta Injector</span>
              </div>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-10 h-10 rounded-xl bg-[#272727] border border-white/10 flex items-center justify-center cursor-pointer"
              >
                <span className="relative w-4 h-3 block" aria-hidden="true">
                  <motion.span
                    initial={{ y: 1, rotate: 0 }}
                    animate={{ y: 5, rotate: 45 }}
                    transition={{ duration: 0.2, ease: BASE_EASE }}
                    className="absolute left-0 top-0 w-4 h-0.5 rounded-full bg-[#F5F5F7] origin-center"
                  />
                  <motion.span
                    initial={{ y: 9, rotate: 0 }}
                    animate={{ y: 5, rotate: -45 }}
                    transition={{ duration: 0.2, ease: BASE_EASE }}
                    className="absolute left-0 top-0 w-4 h-0.5 rounded-full bg-[#F5F5F7] origin-center"
                  />
                </span>
              </button>
            </div>

            <nav
              aria-label="Mobile sections"
              className="flex flex-col gap-4 my-8"
            >
              {NAV_ITEMS.map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.16,
                    delay: idx * 0.03,
                    ease: BASE_EASE,
                  }}
                  onClick={() => scrollToSection(item.id)}
                  className={`text-left heading-4 transition-colors cursor-pointer ${
                    activeNavId === item.id
                      ? "text-[#0A84FF]"
                      : "text-[#F5F5F7] hover:text-[#0A84FF]"
                  }`}
                >
                  {item.label}
                </motion.button>
              ))}
            </nav>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: 0.15, ease: BASE_EASE }}
              className="flex flex-col gap-3"
            >
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLaunchStudio({ tab: "scan" });
                }}
                className="apple-btn-primary rounded-xl button-md gap-2 w-full"
              >
                <span>{primaryCtaLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLaunchStudio({ tab: "scan", loadDemo: true });
                }}
                className="caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] py-2 text-center cursor-pointer"
              >
                Open sample tracks
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main id="main-content">
        <section className="pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col items-center gap-12">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: BASE_EASE }}
              className="flex flex-col items-center text-center max-w-[680px]"
            >

              <h1 className="heading-1 text-[#F5F5F7] max-w-[680px]">
                Archival metadata for
                <br />
                lossless audio libraries
              </h1>

              <p className="body-3 text-[#A1A1A6] max-w-[680px] mt-4">
                Find FLAC, MP3, WAV and AIFF files with missing tags, look them up
                in music databases, and add tags and cover art. WAV and AIFF
                files can also be converted to FLAC.
              </p>

              <div className="mt-8 flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={() => onLaunchStudio({ tab: "scan" })}
                  className="apple-btn-primary rounded-xl button-md gap-2 px-4 py-2 whitespace-nowrap shrink-0"
                >
                  <span>{primaryCtaLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onLaunchStudio({ tab: "scan", loadDemo: true })
                  }
                  className="inline-flex items-center gap-2 caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
                >
                  <span>Open sample tracks</span>
                </button>
              </div>

            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05, ease: BASE_EASE }}
              className="w-full max-w-5xl min-w-0"
            >
              <LandingWaterfallPreview onOpenStudio={onLaunchStudio} />
            </motion.div>
          </div>
        </section>

        <section
          className="py-16 sm:py-24"
          aria-labelledby="problems-heading"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-10">
            <div className="max-w-[680px]">
              <h2 id="problems-heading" className="heading-3 text-[#F5F5F7]">
                What it fixes
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              {PROBLEM_SOLUTIONS.map((item) => (
                <article
                  key={item.id}
                  className="rounded-3xl bg-[#181818] border border-white/10 p-4 flex flex-col gap-3"
                >
                  <div className="rounded-lg bg-[#1F1F1F] border border-white/8 p-4">
                    <h3 className="title-3 text-[#F5F5F7]">
                      {item.problemTitle}
                    </h3>
                    <p className="mt-1 body-6 text-[#A1A1A6]">
                      {item.problemDetail}
                    </p>
                  </div>

                  <div className="rounded-lg bg-[#000000] border border-[#0A84FF]/30 p-4 flex-1">
                    <h4 className="title-3 text-[#F5F5F7]">
                      {item.solutionTitle}
                    </h4>
                    <p className="mt-1 body-6 text-[#A1A1A6]">
                      {item.solutionDetail}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          id="workflows"
          className="py-16 sm:py-24 scroll-mt-24"
          aria-labelledby="workflows-heading"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-10">
            <div className="max-w-[680px]">
              <h2 id="workflows-heading" className="heading-3 text-[#F5F5F7]">
                Scan, tag, inspect and convert
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-6">
              {CORE_CAPABILITIES.map((capability) => (
                <article
                  key={capability.title}
                  className={`rounded-3xl bg-[#181818] border border-white/10 p-6 flex flex-col justify-between gap-6 ${
                    capability.featured ? "md:col-span-6" : "md:col-span-4"
                  }`}
                >
                  <div className="flex flex-col gap-3">
                    <h3 className="heading-6 text-[#F5F5F7]">
                      {capability.title}
                    </h3>

                    <p className="body-6 text-[#A1A1A6]">
                      {capability.summary}
                    </p>
                  </div>

                    <button
                      type="button"
                      onClick={() =>
                        onLaunchStudio({
                          tab: capability.targetTab,
                          loadDemo: capability.loadDemo,
                        })
                      }
                      className="self-start button-sm text-[#0A84FF] hover:text-[#409CFF] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>{capability.actionLabel}</span>
                    </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          className="py-16 sm:py-24"
          aria-labelledby="how-it-works-heading"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-10">
            <div className="max-w-[680px]">
              <h2 id="how-it-works-heading" className="heading-3 text-[#F5F5F7]">
                How it works
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <article
                  key={step.step}
                  className="rounded-3xl bg-[#181818] border border-white/10 p-6 flex flex-col gap-4"
                >
                  <span className="caption-3 font-mono tabular-nums text-[#0A84FF] rounded-lg bg-[#0A84FF]/15 border border-[#0A84FF]/30 px-2 py-1 self-start">
                    Step {step.step}
                  </span>
                  <h3 className="heading-6 text-[#F5F5F7]">{step.title}</h3>
                  <p className="body-5 text-[#F5F5F7]">{step.summary}</p>
                  <p className="body-6 text-[#A1A1A6]">{step.detail}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <LandingFormatSafetySection />

        <section
          className="py-16 sm:py-24"
          aria-labelledby="engineering-proof-heading"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-10">
            <div className="max-w-[680px]">
              <h2 id="engineering-proof-heading" className="heading-3 text-[#F5F5F7]">
                How it treats your files
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {ENGINEERING_PROOF.map((proof) => (
                <article
                  key={proof.label}
                  className="rounded-2xl bg-[#181818] border border-white/10 p-6 flex flex-col gap-2"
                >
                  <span className="caption-4 text-[#A1A1A6]">{proof.label}</span>
                  <div className="heading-5 text-[#F5F5F7] tabular-nums">
                    {proof.value}
                  </div>
                  <p className="body-6 text-[#A1A1A6] mt-1">{proof.detail}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <LandingFaqAndFooter
          onLaunchStudio={onLaunchStudio}
          hasActiveSession={hasActiveSession}
          scannedCount={scannedCount}
          onScrollToSection={scrollToSection}
          onScrollToTop={scrollToTop}
        />
      </main>
    </div>
  );
};
