import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CloudArrowUp,
  FolderOpen,
  MusicNotes,
  Sparkle,
} from "@phosphor-icons/react";
import {
  isTauriEnvironment,
  onNativeFileDrop,
  pickAudioFiles,
  pickLibraryFolder,
  uploadAudioFiles,
} from "../lib/tauriClient";

interface DropZoneProps {
  onPathsSelected: (paths: string[]) => void;
  isScanning?: boolean;
  onLoadDemo?: () => void;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onPathsSelected,
  isScanning = false,
  onLoadDemo,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isDesktopApp = isTauriEnvironment();

  const onPathsSelectedRef = useRef(onPathsSelected);
  onPathsSelectedRef.current = onPathsSelected;

  useEffect(() => {
    const listening = onNativeFileDrop({
      onHover: setIsDragOver,
      onDrop: (paths) => onPathsSelectedRef.current(paths),
    });
    return () => {
      void listening.then((unlisten) => unlisten());
    };
  }, []);

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    setUploadError(null);
    try {
      const uploadedPaths = await uploadAudioFiles(files);
      if (uploadedPaths.length > 0) {
        onPathsSelected(uploadedPaths);
      }
    } catch (err) {
      console.error("Audio upload error:", err);
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectFiles = async () => {
    if (!isDesktopApp) {
      fileInputRef.current?.click();
      return;
    }
    const paths = await pickAudioFiles();
    if (paths.length > 0) onPathsSelected(paths);
  };

  const handleSelectDirectory = async () => {
    try {
      const folderPath = await pickLibraryFolder({
        title: "Select library folder",
        confirmLabel: "Scan folder",
      });
      if (folderPath) {
        onPathsSelected([folderPath]);
      }
    } catch (err) {
      console.warn("pickLibraryFolder error:", err);
    }
  };

  const handleFileInputChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (e.target.files && e.target.files.length > 0) {
      await handleUploadFiles(e.target.files);
      e.target.value = "";
    }
  };

  const busy = isScanning || isUploading;

  return (
    <motion.div
      animate={{
        scale: isDragOver ? 1.01 : 1,
        borderColor: isDragOver ? "#0A84FF" : "rgba(255, 255, 255, 0.1)",
      }}
      transition={{ type: "spring", duration: 0.28, bounce: 0 }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          await handleUploadFiles(e.dataTransfer.files);
        }
      }}
      className={`relative w-full rounded-3xl border p-8 flex flex-col items-center justify-center text-center transition-colors ${
        isDragOver ? "bg-[#0A84FF]/10" : "bg-[#1F1F1F]"
      }`}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInputChange}
        multiple
        accept=".flac,.mp3,.wav,.wave,.aiff,.aif"
        className="hidden"
      />

      <div className="rounded-2xl bg-[#272727] border border-white/10 p-4 mb-6 flex items-center justify-center">
        <CloudArrowUp
          size={28}
          weight={isDragOver ? "fill" : "regular"}
          className={`transition-colors ${
            isDragOver ? "text-[#0A84FF]" : "text-[#F5F5F7]"
          }`}
        />
      </div>

      <h2 className="heading-5 text-[#F5F5F7]">
        {isUploading
          ? "Uploading audio masters"
          : isScanning
            ? "Scanning audio library"
            : isDesktopApp
              ? "Drop audio files or folders"
              : "Drop audio files"}
      </h2>
      <p className="body-6 text-[#A1A1A6] mt-2 max-w-md">
        {isDesktopApp
          ? "Drag FLAC, MP3, or uncompressed WAV masters here, or open a local folder to audit tags, verify fingerprints, and embed master artwork."
          : "Dropped files are uploaded as copies, and your originals stay unchanged. Download the tagged copies when you are done, or select a library folder to edit files in place."}
      </p>

      {uploadError && (
        <p role="alert" className="caption-4 text-[#FF453A] mt-2">
          {uploadError}
        </p>
      )}

      {busy ? (
        <div
          aria-live="polite"
          className="w-full max-w-sm mt-6 rounded-2xl bg-[#181818] border border-white/10 p-4 space-y-3 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="caption-3 text-[#F5F5F7]">
              {isUploading ? "Preparing uploaded tracks" : "Reading audio headers"}
            </span>
            <span className="caption-4 text-[#0A84FF]">Active</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#272727] overflow-hidden">
            <div className="h-full w-2/3 rounded-full skeleton-block bg-[#0A84FF]" />
          </div>
          <div className="space-y-2 pt-1">
            <div className="h-3 w-full rounded-md skeleton-block" />
            <div className="h-3 w-4/5 rounded-md skeleton-block" />
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            <button
              type="button"
              onClick={handleSelectFiles}
              className="apple-btn-secondary rounded-xl button-sm gap-2 px-4 py-2"
            >
              <MusicNotes size={16} weight="regular" className="text-[#0A84FF]" />
              <span>Choose files</span>
            </button>

            <button
              type="button"
              onClick={handleSelectDirectory}
              className="apple-btn-primary rounded-xl button-sm gap-2 px-4 py-2"
            >
              <FolderOpen size={16} weight="fill" />
              <span>Select library folder</span>
            </button>
          </div>

          {onLoadDemo && (
            <button
              type="button"
              onClick={onLoadDemo}
              className="apple-btn-ghost rounded-lg caption-1 text-[#A1A1A6] hover:text-[#F5F5F7] gap-2 mt-4"
            >
              <Sparkle size={14} weight="fill" className="text-[#0A84FF]" />
              <span>Or load included sample library</span>
            </button>
          )}
        </>
      )}
    </motion.div>
  );
};
