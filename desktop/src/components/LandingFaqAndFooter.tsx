import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  CaretDown,
  FileText,
  LockSimple,
  ShieldCheck,
  X,
} from "@phosphor-icons/react";
import { FAQ_ITEMS } from "../data/landingData";
import { ActiveTab } from "./Sidebar";

interface LandingFaqAndFooterProps {
  onLaunchStudio: (options?: { tab?: ActiveTab; loadDemo?: boolean }) => void;
  hasActiveSession: boolean;
  scannedCount: number;
  onScrollToSection: (sectionId: string) => void;
  onScrollToTop: () => void;
}

type LegalModalView = "privacy" | "terms" | null;

const SPRING_INTERACTION = {
  type: "spring" as const,
  duration: 0.4,
  bounce: 0,
};

const BASE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const LandingFaqAndFooter: React.FC<LandingFaqAndFooterProps> = ({
  onLaunchStudio,
  hasActiveSession,
  scannedCount,
  onScrollToSection,
  onScrollToTop,
}) => {
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
  const [activeModal, setActiveModal] = useState<LegalModalView>(null);

  useEffect(() => {
    if (!activeModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveModal(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeModal]);

  const toggleFaq = (id: string) => {
    setOpenFaqId((prev) => (prev === id ? null : id));
  };

  const primaryCtaLabel = hasActiveSession
    ? `Return to studio (${scannedCount})`
    : "Launch studio";

  return (
    <>
      <section
        id="faq"
        className="py-16 sm:py-24 scroll-mt-24"
        aria-labelledby="faq-heading"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.7, ease: BASE_EASE }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
          >
            <div className="lg:col-span-5 flex flex-col gap-3">
              <p className="caption-3 text-[#0A84FF]">Frequently asked</p>
              <h2 id="faq-heading" className="heading-3 text-[#F5F5F7]">
                Questions about metadata safety and local workflows
              </h2>
              <p className="body-3 text-[#A1A1A6]">
                Direct technical answers on stream preservation, provider
                credentials, and file system writes.
              </p>
            </div>

            <div className="lg:col-span-7 flex flex-col gap-3">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                const buttonId = `faq-trigger-${item.id}`;
                const panelId = `faq-panel-${item.id}`;

                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#181818] border border-white/10 overflow-hidden"
                  >
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleFaq(item.id)}
                      className="w-full text-left p-4 sm:p-6 flex items-center justify-between gap-4 hover:bg-[#1F1F1F] transition-colors cursor-pointer"
                    >
                      <span className="title-3 text-[#F5F5F7]">
                        {item.question}
                      </span>
                      <motion.span
                        animate={{ rotate: isOpen ? 180 : 0 }}
                        transition={SPRING_INTERACTION}
                        className="shrink-0 text-[#A1A1A6]"
                        aria-hidden="true"
                      >
                        <CaretDown size={18} weight="bold" />
                      </motion.span>
                    </button>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          id={panelId}
                          role="region"
                          aria-labelledby={buttonId}
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={SPRING_INTERACTION}
                          className="px-4 pb-4 sm:px-6 sm:pb-6"
                        >
                          <p className="body-6 text-[#A1A1A6]">{item.answer}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      <section
        className="py-16 sm:py-24"
        aria-labelledby="final-cta-heading"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.7, ease: BASE_EASE }}
            className="rounded-3xl bg-[#181818] border border-white/10 p-6 sm:p-12 flex flex-col gap-6"
          >
            <div className="flex items-center gap-2 caption-3 text-[#30D158]">
              <ShieldCheck size={16} weight="bold" className="shrink-0" />
              <span>Zero write dry run enabled by default</span>
            </div>

            <div className="max-w-[680px] flex flex-col gap-3">
              <h2 id="final-cta-heading" className="heading-2 text-[#F5F5F7]">
                Inspect every tag diff before writing a single byte
              </h2>
              <p className="body-3 text-[#A1A1A6]">
                Launch the studio locally to audit FLAC, MP3, WAV, and AIFF
                folders with full read only previews, or test the complete
                waterfall immediately with built in sample tracks.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onLaunchStudio({ tab: "scan" })}
                className="apple-btn-primary rounded-xl button-md gap-2 whitespace-nowrap shrink-0 self-start"
              >
                <span>{primaryCtaLabel}</span>
                <ArrowRight size={16} weight="bold" />
              </button>

              <button
                type="button"
                onClick={() => onLaunchStudio({ tab: "scan", loadDemo: true })}
                className="inline-flex items-center gap-2 caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                <span>Explore with sample tracks</span>
                <ArrowRight size={14} weight="bold" className="text-[#0A84FF]" />
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      <footer className="py-12 border-t border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex flex-col gap-1">
              <span className="title-3 text-[#F5F5F7]">FLAC Meta Injector</span>
              <span className="caption-2 text-[#6E6E73]">
                Vorbis comments, ID3v2.4 frames, and lossless FFmpeg studio
              </span>
            </div>

            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-x-6 gap-y-3"
            >
              {[
                { id: "pipeline", label: "Pipeline" },
                { id: "workflows", label: "Workflows" },
                { id: "formats", label: "Formats" },
                { id: "safety", label: "Safety" },
                { id: "faq", label: "FAQ" },
              ].map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onScrollToSection(link.id)}
                  className="caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors whitespace-nowrap cursor-pointer"
                >
                  {link.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                onClick={() => setActiveModal("privacy")}
                className="inline-flex items-center gap-2 caption-2 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <LockSimple size={14} />
                <span>Privacy</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal("terms")}
                className="inline-flex items-center gap-2 caption-2 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <FileText size={14} />
                <span>Terms</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onScrollToTop}
                className="inline-flex items-center gap-2 caption-2 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <ArrowUp size={14} />
                <span>Back to top</span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchStudio({ tab: "scan" })}
                className="inline-flex items-center gap-1 caption-1 text-[#0A84FF] hover:text-[#409CFF] transition-colors cursor-pointer"
              >
                <span>Open studio</span>
                <ArrowRight size={14} weight="bold" />
              </button>
            </div>
          </div>
        </div>
      </footer>

      <AnimatePresence>
        {activeModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25, ease: BASE_EASE }}
            onClick={() => setActiveModal(null)}
            className="fixed inset-0 z-50 bg-[#000000]/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-sheet-title"
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16 }}
              transition={SPRING_INTERACTION}
              onClick={(event) => event.stopPropagation()}
              className="apple-sheet rounded-3xl max-w-lg w-full p-6 flex flex-col gap-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  {activeModal === "privacy" && (
                    <>
                      <span className="caption-3 text-[#0A84FF]">
                        Local first architecture
                      </span>
                      <h3
                        id="modal-sheet-title"
                        className="heading-5 text-[#F5F5F7]"
                      >
                        Privacy notice
                      </h3>
                    </>
                  )}
                  {activeModal === "terms" && (
                    <>
                      <span className="caption-3 text-[#0A84FF]">
                        Open source software
                      </span>
                      <h3
                        id="modal-sheet-title"
                        className="heading-5 text-[#F5F5F7]"
                      >
                        License and terms
                      </h3>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Close modal"
                  className="apple-btn-secondary w-8 h-8 p-0 rounded-lg shrink-0"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              {activeModal === "privacy" && (
                <div className="flex flex-col gap-3 body-6 text-[#A1A1A6]">
                  <p>
                    FLAC Meta Injector runs directly on your machine. Your audio
                    files are never uploaded to external servers or cloud
                    buckets.
                  </p>
                  <p>
                    When resolving missing tags, only compact Chromaprint
                    acoustic hashes and text queries are transmitted to public
                    music catalogs such as AcoustID, MusicBrainz, Apple iTunes,
                    Deezer, Spotify, Discogs, and Songlink.
                  </p>
                  <p>
                    Optional provider keys entered in Settings stay inside your
                    local configuration and are never collected or shared.
                  </p>
                </div>
              )}

              {activeModal === "terms" && (
                <div className="flex flex-col gap-3 body-6 text-[#A1A1A6]">
                  <p>
                    FLAC Meta Injector is released under the MIT license with
                    full source visibility and zero user account requirements.
                  </p>
                  <p>
                    Always verify proposed metadata changes in dry run mode
                    before committing live writes to archival audio folders, and
                    keep regular backups of irreplaceable studio masters.
                  </p>
                  <p>
                    External metadata catalogs remain subject to their
                    respective public API usage policies and rate limits.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="apple-btn-primary rounded-xl button-sm px-4 py-2"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
