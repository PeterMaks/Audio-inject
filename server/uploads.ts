import crypto from "node:crypto";
import path from "node:path";

export const UPLOAD_FOLDER_PREFIX = "upload-";

const MAX_STEM_LENGTH = 150;
const RESERVED_WINDOWS_NAMES = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

/** Every upload gets its own folder, so equal file names never overwrite each other. */
export function createUploadFolderName(): string {
  return `${UPLOAD_FOLDER_PREFIX}${crypto.randomUUID()}`;
}

/** Turns the name sent by the browser into a safe file name and keeps its Unicode letters. */
export function safeUploadName(rawName: string): string {
  // Multer reads the UTF-8 bytes of the name as Latin-1.
  const decoded = Buffer.from(rawName, "latin1").toString("utf8");
  const name = decoded.includes("\uFFFD") ? rawName : decoded;

  const base = name.split(/[\\/]/).pop() || "";
  const cleaned = base.replace(/[<>:"|?*\u0000-\u001F\u007F]/g, "_").trim();
  const { name: rawStem, ext } = path.parse(cleaned);
  let stem = Array.from(rawStem).slice(0, MAX_STEM_LENGTH).join("").replace(/^[. ]+|[. ]+$/g, "");
  if (!stem || RESERVED_WINDOWS_NAMES.test(stem)) stem = `track_${stem}`;
  return `${stem}${ext}`;
}
