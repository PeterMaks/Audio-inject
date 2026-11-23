import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Folder,
  FolderOpen,
  FileAudio,
  ArrowUp,
  X,
  Check,
  Sparkles,
} from "lucide-react";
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
  title = "Select Library Folder",
  confirmLabel = "Scan Folder",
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
      setError(err instanceof Error ? err.message : String(err));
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="folder-picker-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
        >
          <motion.div
            key="folder-picker-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: "spring", duration: 0.24, bounce: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[82vh] rounded-2xl glass-panel shadow-2xl flex flex-col p-5 space-y-4 overflow-hidden border border-white/10"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00D2FF]">
                  Workspace Browser
                </span>
                <h2 className="text-base display-heading text-[#FFFFFF] mt-0.5">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close folder picker"
                className="w-7 h-7 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center text-[#8E8E93] hover:text-[#FFFFFF] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Library Presets */}
            {presets.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8E8E93]">
                  Quick Library Presets
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {presets.map((preset) => (
                    <button
                      key={preset.path}
                      type="button"
                      onClick={() => onSelect(preset.path)}
                      className="text-left p-3 rounded-xl surface-elevated hover:border-[#00D2FF]/50 transition-all group cursor-pointer"
                    >
                      <div className="flex items-center space-x-2">
                        <Sparkles className="w-3.5 h-3.5 text-[#00D2FF] shrink-0" />
                        <span className="text-xs font-semibold text-[#FFFFFF] truncate">
                          {preset.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8E8E93] mt-1 line-clamp-2">
                        {preset.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Current Path Bar */}
            <div className="flex items-center space-x-2">
              <button
                type="button"
                disabled={!browseData?.parent || loading}
                onClick={() => browseData?.parent && loadDirectory(browseData.parent)}
                aria-label="Up one directory"
                className="apple-btn-secondary px-2.5 py-1.5 rounded-lg text-xs disabled:opacity-35 flex items-center space-x-1"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Up</span>
              </button>
              <div className="flex-1 px-3 py-1.5 rounded-lg bg-black/45 border border-white/[0.08] font-mono text-xs text-[#F5F5F7] truncate">
                {browseData ? formatDisplayPath(browseData.current) : "/"}
              </div>
            </div>

            {error && (
              <div className="text-xs text-[#FF453A] bg-[#FF453A]/10 border border-[#FF453A]/30 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            {/* Directory Listing */}
            <div className="flex-1 min-h-[180px] max-h-[280px] overflow-y-auto rounded-xl surface-elevated divide-y divide-white/[0.05]">
              {loading && !browseData ? (
                <div className="py-10 text-center text-xs text-[#8E8E93]">
                  Loading workspace directories…
                </div>
              ) : browseData &&
                browseData.directories.length === 0 &&
                browseData.files.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#8E8E93]">
                  No subfolders or audio files in this directory.
                </div>
              ) : (
                <>
                  {browseData?.directories.map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => loadDirectory(dir)}
                      className="w-full flex items-center justify-between px-3.5 py-2 text-xs hover:bg-white/[0.05] text-left transition-colors"
                    >
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <Folder className="w-4 h-4 text-[#00D2FF] shrink-0" />
                        <span className="text-[#F5F5F7] font-medium truncate">
                          {getBaseName(dir)}
                        </span>
                      </div>
                      <span className="text-[10px] text-[#8E8E93] uppercase">Open</span>
                    </button>
                  ))}
                  {browseData?.files.map((file) => (
                    <div
                      key={file}
                      className="flex items-center space-x-2.5 px-3.5 py-2 text-xs text-[#A1A1A6]"
                    >
                      <FileAudio className="w-3.5 h-3.5 text-[#34C759] shrink-0" />
                      <span className="truncate font-mono text-[11px]">
                        {getBaseName(file)}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-white/[0.08] pt-3">
              <div className="flex items-center space-x-2 text-xs text-[#8E8E93]">
                <FolderOpen className="w-3.5 h-3.5 text-[#00D2FF]" />
                <span className="tabular-nums">
                  {browseData?.files.length || 0} audio file(s) here
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="apple-btn-secondary px-3.5 py-1.5 rounded-lg text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!browseData?.current}
                  onClick={() => browseData?.current && onSelect(browseData.current)}
                  className="apple-btn-primary flex items-center space-x-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-40"
                >
                  <Check className="w-3.5 h-3.5" />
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
