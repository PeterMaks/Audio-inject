import React, { useRef, useState } from "react";
import { motion } from "framer-motion";
import { UploadCloud, FolderOpen, FileAudio } from "lucide-react";
import {
  pickLibraryFolder,
  uploadAudioFiles,
} from "../lib/tauriClient";

interface DropZoneProps {
  onPathsSelected: (paths: string[]) => void;
  isScanning?: boolean;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onPathsSelected,
  isScanning = false,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsUploading(true);
    try {
      const uploadedPaths = await uploadAudioFiles(files);
      if (uploadedPaths.length > 0) {
        onPathsSelected(uploadedPaths);
      }
    } catch (err) {
      console.error("Audio upload error:", err);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectFiles = () => {
    fileInputRef.current?.click();
  };

  const handleSelectDirectory = async () => {
    try {
      const folderPath = await pickLibraryFolder({
        title: "Select Library Folder",
        confirmLabel: "Scan Folder",
      });
      if (folderPath) {
        onPathsSelected([folderPath]);
      }
    } catch (err) {
      console.warn("pickLibraryFolder error:", err);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        borderColor: isDragOver
          ? "rgba(0, 122, 255, 0.7)"
          : "rgba(255, 255, 255, 0.08)",
      }}
      transition={{ type: "spring", duration: 0.25, bounce: 0 }}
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
      className={`relative w-full rounded-2xl p-8 flex flex-col items-center justify-center text-center glass-panel ${
        isDragOver ? "bg-[#007AFF]/10" : ""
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

      {/* Concentric Icon Tile */}
      <div className="w-14 h-14 rounded-xl surface-elevated flex items-center justify-center mb-4 shadow-md">
        <UploadCloud
          className={`w-6 h-6 transition-transform duration-150 ${
            isDragOver ? "text-[#007AFF] scale-105" : "text-[#FFFFFF]"
          }`}
        />
      </div>

      <h3 className="text-base display-heading text-[#FFFFFF]">
        {isUploading
          ? "Uploading audio masters…"
          : isScanning
            ? "Scanning audio masters…"
            : "Drop audio files or folders"}
      </h3>
      <p className="text-xs text-[#8E8E93] mt-1 max-w-[44ch] leading-relaxed">
        Drag FLAC, MP3, or uncompressed WAV masters here or open a workspace
        library to inspect headers, verify fingerprints, and embed artwork.
      </p>

      <div className="flex items-center space-x-3 mt-5">
        <button
          type="button"
          onClick={handleSelectFiles}
          disabled={busy}
          className="apple-btn-secondary flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-medium text-[#FFFFFF] disabled:opacity-50 cursor-pointer"
        >
          <FileAudio className="w-3.5 h-3.5 text-[#007AFF]" />
          <span>Choose files…</span>
        </button>

        <button
          type="button"
          onClick={handleSelectDirectory}
          disabled={busy}
          className="apple-btn-primary flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Select library folder…</span>
        </button>
      </div>
    </motion.div>
  );
};
