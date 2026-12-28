import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CaretDown,
  X,
} from "@phosphor-icons/react";
import { FAQ_ITEMS } from "../data/landingData";
import { REPO_URL } from "../lib/repo";
import { ActiveTab } from "./Sidebar";

interface LandingFaqAndFooterProps {
  onLaunchStudio: (options?: { tab?: ActiveTab; loadDemo?: boolean }) => void;
  hasActiveSession: boolean;
  scannedCount: number;
  onScrollToSection: (sectionId: string) => void;
  onScrollToTop: () => void;
}

type LegalModalView = "privacy" | "terms" | null;

const INTERACTION = {
  duration: 0.2,
  ease: [0.23, 1, 0.32, 1] as [number, number, number, number],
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 flex flex-col gap-3">
              <h2 id="faq-heading" className="heading-3 text-[#F5F5F7]">
                Questions
              </h2>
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
                        transition={INTERACTION}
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
                          transition={INTERACTION}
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
          </div>
        </div>
      </section>

      <section
        className="py-16 sm:py-24"
        aria-labelledby="final-cta-heading"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="rounded-3xl bg-[#181818] border border-white/10 p-6 sm:p-12 flex flex-col gap-6">
            <div className="max-w-[680px] flex flex-col gap-3">
              <h2 id="final-cta-heading" className="heading-2 text-[#F5F5F7]">
                Check your library&apos;s tags
              </h2>
              <p className="body-3 text-[#A1A1A6]">
                Scan a folder to see which tracks are missing tags or cover art.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onLaunchStudio({ tab: "scan" })}
                className="apple-btn-primary rounded-xl button-md gap-2 whitespace-nowrap shrink-0 self-start"
              >
                <span>{primaryCtaLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchStudio({ tab: "scan", loadDemo: true })}
                className="inline-flex items-center gap-2 caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
              >
                <span>Open sample tracks</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="py-12 border-t border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col gap-8">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <span className="title-3 text-[#F5F5F7]">FLAC Meta Injector</span>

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
              <a
                href={REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors whitespace-nowrap"
              >
                GitHub
              </a>
            </nav>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                onClick={() => setActiveModal("privacy")}
                className="inline-flex items-center gap-2 caption-2 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <span>Privacy</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal("terms")}
                className="inline-flex items-center gap-2 caption-2 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <span>Terms</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onScrollToTop}
                className="inline-flex items-center gap-2 caption-2 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <span>Back to top</span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchStudio({ tab: "scan" })}
                className="inline-flex items-center gap-1 caption-1 text-[#0A84FF] hover:text-[#409CFF] transition-colors cursor-pointer"
              >
                <span>Open studio</span>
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
              transition={INTERACTION}
              onClick={(event) => event.stopPropagation()}
              className="apple-sheet rounded-3xl max-w-lg w-full p-6 flex flex-col gap-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  {activeModal === "privacy" && (
                    <>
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
                    FLAC Meta Injector is released under the MIT license. The source
                    code is on{" "}
                    <a
                      href={REPO_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0A84FF] hover:text-[#409CFF] transition-colors"
                    >
                      GitHub
                    </a>
                    .
                  </p>
                  <p>
                    Try a dry run first, and keep a backup of files you cannot
                    replace.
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
