import React from "react";
import { motion } from "framer-motion";
import type { Icon } from "@phosphor-icons/react";
import {
  Disc,
  FolderSimple,
  GearSix,
  Pulse,
  Sparkle,
  Waveform,
} from "@phosphor-icons/react";

export type ActiveTab = "scan" | "inject" | "inspect" | "convert" | "settings";

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  scannedCount: number;
  incompleteCount: number;
  wavCount: number;
}

interface SidebarNavItem {
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  icon: Icon;
  badge?: string;
  badgeTone: "neutral" | "red" | "amber";
}

interface SidebarSection {
  heading: string;
  items: SidebarNavItem[];
}

export const Sidebar: React.FC<SidebarProps> = React.memo(function Sidebar({
  activeTab,
  onTabChange,
  scannedCount,
  incompleteCount,
  wavCount,
}) {
  const sections: SidebarSection[] = [
    {
      heading: "Library",
      items: [
        {
          id: "scan" as ActiveTab,
          label: "All tracks",
          mobileLabel: "Tracks",
          icon: FolderSimple,
          badge: scannedCount > 0 ? `${scannedCount}` : undefined,
          badgeTone: "neutral" as const,
        },
        {
          id: "inspect" as ActiveTab,
          label: "Track inspector",
          mobileLabel: "Inspect",
          icon: Waveform,
          badge: undefined,
          badgeTone: "neutral" as const,
        },
      ],
    },
    {
      heading: "Mastering",
      items: [
        {
          id: "inject" as ActiveTab,
          label: "Waterfall injector",
          mobileLabel: "Inject",
          icon: Sparkle,
          badge: incompleteCount > 0 ? `${incompleteCount}` : undefined,
          badgeTone: "red" as const,
        },
        {
          id: "convert" as ActiveTab,
          label: "WAV to FLAC",
          mobileLabel: "Convert",
          icon: Disc,
          badge: wavCount > 0 ? `${wavCount}` : undefined,
          badgeTone: "amber" as const,
        },
      ],
    },
    {
      heading: "System",
      items: [
        {
          id: "settings" as ActiveTab,
          label: "Settings",
          mobileLabel: "Settings",
          icon: GearSix,
          badge: undefined,
          badgeTone: "neutral" as const,
        },
      ],
    },
  ];

  const mobileTabs = sections.flatMap((section) => section.items);

  return (
    <>
      <aside
        aria-label="Workspace navigation"
        className="hidden md:flex w-60 flex-col justify-between border-r border-white/10 bg-[#181818]/90 backdrop-blur-2xl p-3 select-none shrink-0 z-40"
      >
        <nav className="space-y-6">
          {sections.map((section) => (
            <div key={section.heading} className="space-y-1">
              <div className="px-2 pb-1 caption-3 text-[#6E6E73] uppercase">
                {section.heading}
              </div>
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative w-full flex items-center justify-between px-2 py-2 rounded-lg title-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] ${
                      isActive
                        ? "text-[#F5F5F7]"
                        : "text-[#A1A1A6] hover:text-[#F5F5F7]"
                    }`}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="sidebar-active-pill"
                        transition={{
                          type: "spring",
                          duration: 0.28,
                          bounce: 0,
                        }}
                        className="absolute inset-0 rounded-lg bg-[#272727] border border-white/10"
                      />
                    )}

                    <div className="relative z-10 flex items-center gap-2 min-w-0">
                      <Icon
                        size={18}
                        weight={isActive ? "fill" : "regular"}
                        className={`shrink-0 transition-colors ${
                          isActive ? "text-[#0A84FF]" : "text-[#A1A1A6]"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge && (
                      <span
                        className={`relative z-10 px-2 py-0.5 rounded-full caption-3 tabular-nums shrink-0 ml-2 border ${
                          item.badgeTone === "red"
                            ? "bg-[#FF453A]/15 text-[#FF453A] border-[#FF453A]/30"
                            : item.badgeTone === "amber"
                              ? "bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/30"
                              : "bg-[#313131] text-[#F5F5F7] border-white/10"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="rounded-2xl bg-[#1F1F1F] border border-white/10 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <Pulse size={14} weight="bold" className="text-[#30D158] shrink-0" />
            <span className="caption-3 text-[#F5F5F7]">Audio engine</span>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="caption-5 text-[#A1A1A6] shrink-0">Pipeline</span>
              <span className="caption-4 text-[#F5F5F7] truncate">
                Bit exact PCM
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="caption-5 text-[#A1A1A6] shrink-0">Artwork</span>
              <span className="caption-4 text-[#F5F5F7] tabular-nums truncate">
                3000 × 3000 px
              </span>
            </div>
          </div>
        </div>
      </aside>

      <nav
        aria-label="Mobile workspace navigation"
        className="md:hidden fixed bottom-3 left-3 right-3 z-40 apple-chrome rounded-2xl p-1 grid grid-cols-5 gap-1 select-none"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative min-w-0 flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] ${
                isActive ? "text-[#F5F5F7]" : "text-[#A1A1A6]"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="mobile-tab-active-pill"
                  transition={{
                    type: "spring",
                    duration: 0.28,
                    bounce: 0,
                  }}
                  className="absolute inset-0 rounded-xl bg-[#272727] border border-white/10"
                />
              )}
              <div className="relative z-10 flex items-center justify-center">
                <Icon
                  size={18}
                  weight={isActive ? "fill" : "regular"}
                  className={isActive ? "text-[#0A84FF]" : "text-[#A1A1A6]"}
                />
                {item.badge && (
                  <span
                    className={`absolute -top-1 -right-2 w-2 h-2 rounded-full ${
                      item.badgeTone === "red"
                        ? "bg-[#FF453A]"
                        : item.badgeTone === "amber"
                          ? "bg-[#FF9F0A]"
                          : "bg-[#0A84FF]"
                    }`}
                  />
                )}
              </div>
              <span className="relative z-10 caption-4 mt-1 truncate max-w-full">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
});
