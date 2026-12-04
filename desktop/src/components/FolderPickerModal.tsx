import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Folder,
  FolderOpen,
  FileAudio,
  ArrowUp,
  X,
  Check,
  Sparkle,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  browseFilesystem,
  BrowseResult,
  fetchLibraryPresets,
  LibraryPreset,
} from "../lib/tauriClient";

interface FolderPickerModalProps {
  open: boolean;
  title?: string;
  confirmLabel?: string;
  onSelect: (folderPath: string) => void;
  onClose: () => void;
}

export const FolderPickerModal: React.FC<FolderPickerModalProps> = ({
  open,
  title = "Select library folder",
  confirmLabel = "Scan folder",
  onSelect,
  onClose,
}) => {
  const [browseData, setBrowseData] = useState<BrowseResult | null>(null);
  const [presets, setPresets] = useState<LibraryPreset[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDirectory = async (targetPath?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await browseFilesystem(targetPath);
      setBrowseData(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to browse workspace directory."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    fetchLibraryPresets()
      .then((res) => setPresets(res.presets))
      .catch(() => setPresets([]));
    loadDirectory();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const formatDisplayPath = (fullPath: string) => {
    if (!browseData?.workspaceRoot) return fullPath;
    if (fullPath === browseData.workspaceRoot) return "/";
    return fullPath.startsWith(browseData.workspaceRoot)
      ? fullPath.slice(browseData.workspaceRoot.length) || "/"
      : fullPath;
  };

  const getBaseName = (fullPath: string) => {
    const parts = fullPath.split(/[\\/]/).filter(Boolean);
    return parts[parts.length - 1] || fullPath;
  };

  const audioFileCount = browseData?.files.length || 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="folder-picker-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
        >
          <motion.div
            key="folder-picker-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", duration: 0.32, bounce: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[82vh] apple-sheet rounded-3xl p-6 flex flex-col gap-4 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <span className="caption-3 uppercase text-[#0A84FF]">
                  Workspace browser
                </span>
                <h2 className="title-2 text-[#F5F5F7] mt-0.5 truncate">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close folder picker"
                className="apple-btn-secondary w-8 h-8 p-0 rounded-lg shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            <div className="h-px bg-white/[0.08] shrink-0" />

            {presets.length > 0 && (
              <div className="space-y-2 shrink-0">
                <div className="caption-4 uppercase text-[#A1A1A6]">
                  Quick library presets
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {presets.map((preset) => (
                    <button
                      key={preset.path}
                      type="button"
                      onClick={() => onSelect(preset.path)}
                      className="text-left p-3 rounded-xl bg-[#181818] border border-white/10 hover:bg-[#272727] hover:border-white/20 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <Sparkle
                          size={14}
                          weight="fill"
                          className="text-[#0A84FF] shrink-0"
                        />
                        <span className="caption-3 text-[#F5F5F7] truncate">
                          {preset.label}
                        </span>
                      </div>
                      <p className="caption-5 text-[#A1A1A6] line-clamp-2">
                        {preset.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!browseData?.parent || loading}
                onClick={() =>
                  browseData?.parent && loadDirectory(browseData.parent)
                }
                aria-label="Up one directory"
                className="apple-btn-secondary rounded-xl button-xsm gap-1 shrink-0"
              >
                <ArrowUp size={14} />
                <span>Up</span>
              </button>
              <div
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#181818] border border-white/[0.08] font-mono caption-4 text-[#F5F5F7] truncate"
                title={browseData ? formatDisplayPath(browseData.current) : "/"}
              >
                {browseData ? formatDisplayPath(browseData.current) : "/"}
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#FF453A]/10 border border-[#FF453A]/30 px-3 py-2 flex items-center gap-2 caption-4 text-[#FF453A] shrink-0">
                <WarningCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex-1 min-h-48 max-h-72 overflow-y-auto rounded-xl bg-[#181818] border border-white/[0.08]">
              {loading ? (
                <div
                  className="p-3 space-y-2"
                  aria-busy="true"
                  aria-label="Loading workspace directories"
                >
                  {[0, 1, 2, 3, 4].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between gap-3 px-2 py-2"
                    >
                      <div className="flex items-center gap-3 flex-1">
                        <div className="w-4 h-4 rounded-md skeleton-block shrink-0" />
                        <div className="h-4 w-48 rounded-lg skeleton-block" />
                      </div>
                      <div className="h-3 w-10 rounded-lg skeleton-block shrink-0" />
                    </div>
                  ))}
                </div>
              ) : browseData &&
                browseData.directories.length === 0 &&
                browseData.files.length === 0 ? (
                <div className="p-8 flex flex-col items-center justify-center text-center gap-2">
                  <FolderOpen size={24} className="text-[#6E6E73]" />
                  <div className="body-5 text-[#A1A1A6]">
                    No subfolders or audio files in this directory
                  </div>
                  <div className="caption-5 text-[#6E6E73]">
                    Move up a level or select a quick library preset above.
                  </div>
                </div>
              ) : (
                <div>
                  {browseData?.directories.map((dir, idx) => (
                    <React.Fragment key={dir}>
                      {idx > 0 && <div className="h-px bg-white/[0.06]" />}
                      <button
                        type="button"
                        onClick={() => loadDirectory(dir)}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#272727] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Folder
                            size={16}
                            weight="fill"
                            className="text-[#0A84FF] shrink-0"
                          />
                          <span className="body-5 text-[#F5F5F7] truncate">
                            {getBaseName(dir)}
                          </span>
                        </div>
                        <span className="caption-5 text-[#A1A1A6] uppercase shrink-0">
                          Open
                        </span>
                      </button>
                    </React.Fragment>
                  ))}

                  {browseData &&
                    browseData.directories.length > 0 &&
                    browseData.files.length > 0 && (
                      <div className="h-px bg-white/[0.06]" />
                    )}

                  {browseData?.files.map((file, idx) => (
                    <React.Fragment key={file}>
                      {idx > 0 && <div className="h-px bg-white/[0.06]" />}
                      <div className="flex items-center gap-3 px-3 py-2 text-[#A1A1A6]">
                        <FileAudio
                          size={16}
                          className="text-[#30D158] shrink-0"
                        />
                        <span className="truncate font-mono caption-4">
                          {getBaseName(file)}
                        </span>
                      </div>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>

            <div className="h-px bg-white/[0.08] shrink-0" />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 caption-4 text-[#A1A1A6]">
                <FolderOpen size={16} className="text-[#0A84FF] shrink-0" />
                <span className="tabular-nums">
                  {audioFileCount} audio{" "}
                  {audioFileCount === 1 ? "file" : "files"} here
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="apple-btn-secondary rounded-xl button-sm px-4 py-2"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!browseData?.current}
                  onClick={() =>
                    browseData?.current && onSelect(browseData.current)
                  }
                  className="apple-btn-primary rounded-xl button-sm gap-2 px-4 py-2"
                >
                  <Check size={16} weight="bold" />
                  <span>{confirmLabel}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
