import React, { useEffect, useMemo, useRef } from "react";
import { TAGLINE_REVEAL_LINES } from "../data/landingData";

interface TaglineRevealSectionProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

const BASE_WORD_OPACITY = 0.28;

export const TaglineRevealSection: React.FC<TaglineRevealSectionProps> = ({
  scrollContainerRef,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const tokenizedLines = useMemo(() => {
    let runningIndex = 0;
    return TAGLINE_REVEAL_LINES.map((line) => {
      const words = line.split(" ").map((word) => {
        const index = runningIndex;
        runningIndex += 1;
        return { word, index };
      });
      return { line, words };
    });
  }, []);

  const totalWords = useMemo(
    () => tokenizedLines.reduce((sum, item) => sum + item.words.length, 0),
    [tokenizedLines]
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const setAllFullOpacity = () => {
      for (let i = 0; i < totalWords; i++) {
        const el = wordRefs.current[i];
        if (el) {
          el.style.opacity = "1";
        }
      }
    };

    if (mediaQuery.matches) {
      setAllFullOpacity();
      return;
    }

    const scrollTarget = scrollContainerRef.current;
    let rafId: number | null = null;

    const updateWordOpacities = () => {
      rafId = null;
      const sectionEl = sectionRef.current;
      if (!sectionEl) return;

      const sectionRect = sectionEl.getBoundingClientRect();
      const containerRect = scrollTarget?.getBoundingClientRect();
      const viewportTop = containerRect ? containerRect.top : 0;
      const viewportHeight = containerRect
        ? containerRect.height
        : window.innerHeight;

      const relativeTop = sectionRect.top - viewportTop;
      const triggerStart = viewportHeight * 0.86;
      const triggerEnd = viewportHeight * 0.28;
      const rawProgress =
        (triggerStart - relativeTop) / Math.max(1, triggerStart - triggerEnd);
      const progress = Math.max(0, Math.min(1, rawProgress));

      const spread = 0.78;
      const windowSpan = 1 - spread;

      for (let i = 0; i < totalWords; i++) {
        const el = wordRefs.current[i];
        if (!el) continue;
        const wordStart = totalWords > 1 ? (i / (totalWords - 1)) * spread : 0;
        const wordProgress = Math.max(
          0,
          Math.min(1, (progress - wordStart) / windowSpan)
        );
        const opacity = BASE_WORD_OPACITY + wordProgress * (1 - BASE_WORD_OPACITY);
        el.style.opacity = opacity.toFixed(3);
      }
    };

    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateWordOpacities);
      }
    };

    const handleMotionPreferenceChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
        setAllFullOpacity();
      } else {
        scheduleUpdate();
      }
    };

    scheduleUpdate();

    if (scrollTarget) {
      scrollTarget.addEventListener("scroll", scheduleUpdate, { passive: true });
    } else {
      window.addEventListener("scroll", scheduleUpdate, { passive: true });
    }
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    mediaQuery.addEventListener("change", handleMotionPreferenceChange);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (scrollTarget) {
        scrollTarget.removeEventListener("scroll", scheduleUpdate);
      } else {
        window.removeEventListener("scroll", scheduleUpdate);
      }
      window.removeEventListener("resize", scheduleUpdate);
      mediaQuery.removeEventListener("change", handleMotionPreferenceChange);
    };
  }, [scrollContainerRef, totalWords]);

  return (
    <section
      ref={sectionRef}
      aria-label="Archival integrity statement"
      className="py-16 sm:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="rounded-3xl bg-[#131209] border border-white/10 p-8 sm:p-12 lg:p-16">
          <p className="caption-3 text-[#0A84FF]">Core principle</p>
          <div className="mt-4 max-w-[680px] flex flex-col gap-3">
            {tokenizedLines.map(({ line, words }) => (
              <p
                key={line}
                className="heading-2 text-[#F5F5F7] flex flex-wrap gap-x-3 gap-y-1"
              >
                {words.map(({ word, index }) => (
                  <span
                    key={`${line}-${index}`}
                    ref={(node) => {
                      wordRefs.current[index] = node;
                    }}
                    style={{ opacity: BASE_WORD_OPACITY }}
                    className="inline-block will-change-[opacity]"
                  >
                    {word}
                  </span>
                ))}
              </p>
            ))}
          </div>
          <p className="mt-6 body-3 text-[#A1A1A6] max-w-[680px]">
            Acoustic identification verifies the recording first, then writes
            only header frames and square master artwork while keeping PCM and
            MPEG streams untouched.
          </p>
        </div>
      </div>
    </section>
  );
};
