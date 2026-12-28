import React from "react";
import { motion } from "framer-motion";
import type { Icon } from "@phosphor-icons/react";
import {
  Disc,
  FolderSimple,
  GearSix,
  GithubLogo,
  Tag,
  Waveform,
} from "@phosphor-icons/react";
import { REPO_URL } from "../lib/repo";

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

export const Sidebar: React.FC<SidebarProps> = React.memo(function Sidebar({
  activeTab,
  onTabChange,
  scannedCount,
  incompleteCount,
  wavCount,
}) {
  const sections: SidebarNavItem[][] = [
    [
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
    [
      {
        id: "inject" as ActiveTab,
        label: "Inject metadata",
        mobileLabel: "Inject",
        icon: Tag,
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
    [
      {
        id: "settings" as ActiveTab,
        label: "Settings",
        mobileLabel: "Settings",
        icon: GearSix,
        badge: undefined,
        badgeTone: "neutral" as const,
      },
    ],
  ];

  const mobileTabs = sections.flat();

  return (
    <>
      <aside
        aria-label="Workspace navigation"
        className="hidden md:flex w-60 flex-col justify-between border-r border-white/10 bg-[#181818]/90 backdrop-blur-2xl p-3 select-none shrink-0 z-40"
      >
        <nav className="space-y-6">
          {sections.map((section) => (
            <div key={section[0].id} className="space-y-1">
              {section.map((item) => {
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
                          duration: 0.15,
                          ease: [0.23, 1, 0.32, 1],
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

        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 px-2 py-2 rounded-lg title-4 text-[#A1A1A6] hover:text-[#F5F5F7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF]"
        >
          <GithubLogo size={18} className="shrink-0" />
          <span>Source on GitHub</span>
        </a>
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
                    duration: 0.15,
                    ease: [0.23, 1, 0.32, 1],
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
