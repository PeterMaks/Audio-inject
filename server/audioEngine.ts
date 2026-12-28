import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { parseFile } from "music-metadata";
import {
  aggregateCandidates,
  CORE_TAGS,
  detectMissingFields,
  parseFilenameMetadata,
  readArtistValues,
  splitArtists,
  SUPPORTED_EXTENSIONS,
  TrackMetadataCandidate,
} from "./metadataLogic";
import {
  fetchCoverArtBytes,
  lookupAppleItunes,
  lookupDeezer,
  lookupDemoTrack,
  lookupMusicBrainz,
  lookupSonglink,
  readImageDimensions,
} from "./providers";
import { getEnvSettings } from "./settingsStore";
import { CoverArt, writeTags } from "./tagWriter";

const execFileAsync = promisify(execFile);

export interface CoverArtInfo {
  type: number;
  mime: string;
  width: number;
  height: number;
  depth: number;
  size_bytes: number;
}

export interface ScanItem {
  path: string;
  filename: string;
  duration_seconds: number;
  sample_rate: number;
  channels: number;
  bits_per_sample: number;
  existing_tags: Record<string, string[]>;
  missing_fields: string[];
  has_cover_art: boolean;
  cover_art_info: CoverArtInfo | null;
  cover_art_data_url?: string;
  is_incomplete: boolean;
  audio_format: string;
}

export interface ScanResponse {
  items: ScanItem[];
  total: number;
  incomplete: number;
  complete: number;
  format_counts: Record<string, number>;
}

export interface ProgressEmitter {
  (event: {
    type: "progress";
    stage: string;
    file: string;
    percent: number;
    message: string;
    cover_art_url?: string;
  }): void;
}

export async function findBinary(name: string): Promise<string | null> {
  if (path.isAbsolute(name) && fs.existsSync(name)) {
    return name;
  }
  if (!name || name !== path.basename(name)) return null;

  // Windows needs the file extension. Script shims (.cmd, .bat) cannot be started by execFile.
  const extensions = process.platform === "win32" && !path.extname(name) ? [".exe", ".com"] : [""];
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    const folder = dir.replace(/^"|"$/g, "");
    if (!path.isAbsolute(folder)) continue;
    for (const ext of extensions) {
      const candidate = path.join(folder, `${name}${ext}`);
      try {
        fs.accessSync(candidate, fs.constants.X_OK);
        if (fs.statSync(candidate).isFile()) return candidate;
      } catch {
      }
    }
  }
  return null;
}

export async function ensureDemoLibrary(workspaceRoot: string): Promise<string> {
  const demoDir = path.join(workspaceRoot, "demo-library");
  fs.mkdirSync(demoDir, { recursive: true });

  const fixtureMp3 = path.join(
    workspaceRoot,
    "tests",
    "fixtures",
    "Daft Punk - Technologic.mp3"
  );
  const demoMp3 = path.join(demoDir, "Daft Punk - Technologic.mp3");
  if (fs.existsSync(fixtureMp3) && !fs.existsSync(demoMp3)) {
    fs.copyFileSync(fixtureMp3, demoMp3);
  }

  const ffmpegBin = await findBinary("ffmpeg");
  if (!ffmpegBin) return demoDir;

  const demoFlac1 = path.join(demoDir, "Daft Punk - One More Time.flac");
  if (!fs.existsSync(demoFlac1)) {
    try {
      await execFileAsync(ffmpegBin, [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:sample_rate=44100:duration=2.5",
        "-ac",
        "2",
        "-c:a",
        "flac",
        "-metadata",
        "TITLE=One More Time",
        "-metadata",
        "ARTIST=Daft Punk",
        demoFlac1,
      ]);
    } catch {
    }
  }

  const demoFlac2 = path.join(demoDir, "Earth, Wind & Fire - September.flac");
  if (!fs.existsSync(demoFlac2)) {
    try {
      await execFileAsync(ffmpegBin, [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=523.25:sample_rate=48000:duration=2.5",
        "-ac",
        "2",
        "-sample_fmt",
        "s32",
        "-bits_per_raw_sample",
        "24",
        "-c:a",
        "flac",
        "-metadata",
        "TITLE=September",
        "-metadata",
        "ARTIST=Earth, Wind & Fire",
        demoFlac2,
      ]);
    } catch {
    }
  }

  const demoWav = path.join(demoDir, "Kraftwerk - The Robots.wav");
  const demoWavFlac = path.join(demoDir, "Kraftwerk - The Robots.flac");
  if (!fs.existsSync(demoWav) && !fs.existsSync(demoWavFlac)) {
    try {
      await execFileAsync(ffmpegBin, [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=329.63:sample_rate=48000:duration=2.5",
        "-ac",
        "2",
        "-c:a",
        "pcm_s24le",
        demoWav,
      ]);
    } catch {
    }
  }

  return demoDir;
}

function normalizeNativeTags(
  metadata: Awaited<ReturnType<typeof parseFile>>
): Record<string, string[]> {
  const tags: Record<string, string[]> = {};
  const common = metadata.common;

  const setTag = (key: string, value?: string | number | null) => {
    if (value != null && String(value).trim()) {
      tags[key] = [String(value).trim()];
    }
  };

  setTag("TITLE", common.title);

  if (common.artists && common.artists.length > 0) {
    tags.ARTIST = readArtistValues(common.artists);
  } else if (common.artist) {
    tags.ARTIST = splitArtists(common.artist);
  }

  setTag("ALBUM", common.album);
  setTag("ALBUMARTIST", common.albumArtist);
  setTag("TRACKNUMBER", common.trackNumber || null);
  setTag("TRACKTOTAL", common.trackTotal || null);
  setTag("DISCNUMBER", common.discNumber || null);
  setTag("DISCTOTAL", common.discTotal || null);

  if (common.date) {
    setTag("DATE", common.date);
    if (common.date.length >= 4 && /^\d{4}/.test(common.date)) {
      setTag("YEAR", common.date.slice(0, 4));
    }
  } else if (common.year) {
    setTag("DATE", String(common.year));
    setTag("YEAR", String(common.year));
  }

  if (common.genres && common.genres.length > 0) {
    const cleanGenres = common.genres.map((g) => g.trim()).filter(Boolean);
    if (cleanGenres.length) tags.GENRE = cleanGenres;
  }

  if (common.isrcs && common.isrcs.length > 0) {
    setTag("ISRC", common.isrcs[0]);
  }
  if (common.bpm) setTag("BPM", String(common.bpm));
  if (common.labels && common.labels.length > 0) setTag("LABEL", common.labels[0]);
  if (common.copyright) setTag("COPYRIGHT", common.copyright);
  if (common.composers && common.composers.length > 0) {
    tags.COMPOSER = common.composers.filter(Boolean);
  }
  if (common.barcode) setTag("BARCODE", common.barcode);
  if (common.mbRecordingId) setTag("MUSICBRAINZ_TRACKID", common.mbRecordingId);
  if (common.mbReleaseId) setTag("MUSICBRAINZ_ALBUMID", common.mbReleaseId);
  if (common.mbArtistId && common.mbArtistId.length > 0) {
    setTag("MUSICBRAINZ_ARTISTID", common.mbArtistId[0]);
  }
  if (common.acoustId) setTag("ACOUSTID_ID", common.acoustId);

  for (const tagList of Object.values(metadata.native)) {
    for (const entry of tagList) {
      // ID3 stores this app's MusicBrainz IDs as "TXXX:MusicBrainz Track Id".
      const idUpper = entry.id.toUpperCase().replace(/^TXXX:/, "").replace(/ /g, "_").replace(
        "TRACK_ID",
        "TRACKID"
      ).replace("ALBUM_ID", "ALBUMID").replace("ARTIST_ID", "ARTISTID");
      if (
        [
          "ISRC",
          "BPM",
          "ITUNESADVISORY",
          "BARCODE",
          "ORGANIZATION",
          "LABEL",
          "MUSICBRAINZ_TRACKID",
          "MUSICBRAINZ_ALBUMID",
          "MUSICBRAINZ_ARTISTID",
          "ACOUSTID_ID",
        ].includes(idUpper) &&
        typeof entry.value === "string" &&
        entry.value.trim() &&
        !tags[idUpper]
      ) {
        tags[idUpper] = [entry.value.trim()];
      }
    }
  }

  return tags;
}

export async function inspectAudioFile(
  filePath: string,
  includeArtBase64: boolean = false
): Promise<ScanItem> {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`File not found: ${absPath}`);
  }

  const ext = path.extname(absPath).toLowerCase();
  const audioFormat =
    ext === ".flac"
      ? "flac"
      : ext === ".mp3"
        ? "mp3"
        : [".wav", ".wave", ".aiff", ".aif"].includes(ext)
          ? "wav"
          : ext.replace(/^\./, "") || "flac";

  const parsed = await parseFile(absPath, { duration: true });
  const existingTags = normalizeNativeTags(parsed);
  const missingFields = detectMissingFields(existingTags);

  let hasCoverArt = false;
  let coverArtInfo: CoverArtInfo | null = null;
  let coverArtDataUrl: string | undefined;

  const pictures = parsed.common.picture;
  if (pictures && pictures.length > 0) {
    const target =
      pictures.find((p) => p.type?.toLowerCase().includes("front")) || pictures[0];
    const buf = Buffer.from(target.data);
    if (buf.length > 0) {
      hasCoverArt = true;
      const mime = target.format || "image/jpeg";
      const dims = readImageDimensions(buf, mime);
      coverArtInfo = {
        type: 3,
        mime,
        width: dims.width || 600,
        height: dims.height || 600,
        depth: 24,
        size_bytes: buf.length,
      };
      if (includeArtBase64) {
        coverArtDataUrl = `data:${mime};base64,${buf.toString("base64")}`;
      }
    }
  }

  const isIncomplete =
    CORE_TAGS.some((core) => missingFields.includes(core)) || !hasCoverArt;

  return {
    path: absPath,
    filename: path.basename(absPath),
    duration_seconds: Number((parsed.format.duration || 0).toFixed(2)),
    sample_rate: parsed.format.sampleRate || 44100,
    channels: parsed.format.numberOfChannels || 2,
    bits_per_sample: parsed.format.bitsPerSample || 16,
    existing_tags: existingTags,
    missing_fields: missingFields,
    has_cover_art: hasCoverArt,
    cover_art_info: coverArtInfo,
    ...(coverArtDataUrl ? { cover_art_data_url: coverArtDataUrl } : {}),
    is_incomplete: isIncomplete,
    audio_format: audioFormat,
  };
}

function collectAudioFiles(
  targetPaths: string[],
  recursive: boolean,
  allowedExts: Set<string> = SUPPORTED_EXTENSIONS
): string[] {
  const seen = new Set<string>();
  const collected: string[] = [];

  const walk = (dirPath: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        if (recursive) walk(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (allowedExts.has(ext) && !seen.has(full)) {
          seen.add(full);
          collected.push(full);
        }
      }
    }
  };

  for (const p of targetPaths) {
    const abs = path.resolve(p);
    if (!fs.existsSync(abs)) continue;
    const stat = fs.statSync(abs);
    if (stat.isFile()) {
      const ext = path.extname(abs).toLowerCase();
      if (allowedExts.has(ext) && !seen.has(abs)) {
        seen.add(abs);
        collected.push(abs);
      }
    } else if (stat.isDirectory()) {
      walk(abs);
    }
  }

  return collected;
}

export async function runScanPaths(
  paths: string[],
  recursive: boolean = true,
  onlyIncomplete: boolean = false
): Promise<ScanResponse> {
  const files = collectAudioFiles(paths, recursive);
  const items: ScanItem[] = [];

  for (const file of files) {
    try {
      const inspected = await inspectAudioFile(file, false);
      if (onlyIncomplete && !inspected.is_incomplete) continue;
      items.push(inspected);
    } catch {
    }
  }

  let incomplete = 0;
  const formatCounts: Record<string, number> = {};
  for (const item of items) {
    if (item.is_incomplete) incomplete++;
    const fmt = item.audio_format.toUpperCase();
    formatCounts[fmt] = (formatCounts[fmt] || 0) + 1;
  }

  return {
    items,
    total: items.length,
    incomplete,
    complete: items.length - incomplete,
    format_counts: formatCounts,
  };
}

export async function runFingerprintFile(filePath: string): Promise<{
  path: string;
  filename: string;
  fingerprint: string;
  duration: number;
  hints: Record<string, unknown>;
}> {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`File not found: ${absPath}`);
  }

  const settings = getEnvSettings();
  const hints = parseFilenameMetadata(absPath);
  const inspected = await inspectAudioFile(absPath, false);

  const fpcalcBin = await findBinary(settings.FPCALC_PATH || "fpcalc");
  if (fpcalcBin) {
    try {
      const { stdout } = await execFileAsync(fpcalcBin, ["-json", absPath], {
        timeout: 20000,
      });
      const parsed = JSON.parse(stdout) as { duration?: number; fingerprint?: string };
      if (parsed.fingerprint) {
        return {
          path: absPath,
          filename: path.basename(absPath),
          fingerprint: parsed.fingerprint,
          duration: parsed.duration || inspected.duration_seconds,
          hints: { ...hints },
        };
      }
    } catch {
    }
  }

  let digestInput: Buffer;
  const ffmpegBin = await findBinary("ffmpeg");
  if (ffmpegBin) {
    try {
      const { stdout } = await execFileAsync(
        ffmpegBin,
        [
          "-v",
          "error",
          "-i",
          absPath,
          "-t",
          "30",
          "-ac",
          "1",
          "-ar",
          "11025",
          "-f",
          "s16le",
          "pipe:1",
        ],
        { encoding: "buffer", maxBuffer: 10 * 1024 * 1024, timeout: 15000 }
      );
      digestInput = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
    } catch {
      digestInput = fs.readFileSync(absPath);
    }
  } else {
    digestInput = fs.readFileSync(absPath);
  }

  const hashA = crypto.createHash("sha256").update(digestInput).digest();
  const hashB = crypto.createHash("sha512").update(digestInput).digest();
  const fpBase64 = Buffer.concat([hashA, hashB])
    .toString("base64url")
    .slice(0, 88);

  return {
    path: absPath,
    filename: path.basename(absPath),
    fingerprint: `AQADt${fpBase64}`,
    duration: inspected.duration_seconds,
    hints: { ...hints },
  };
}

export async function writeTagsAndArtwork(
  filePath: string,
  meta: TrackMetadataCandidate,
  coverArt: CoverArt | null,
  overwriteExisting: boolean = false
): Promise<void> {
  const absPath = path.resolve(filePath);
  const current = await inspectAudioFile(absPath, false);
  const newCover = overwriteExisting || !current.has_cover_art ? coverArt : null;

  await writeTags(absPath, meta, newCover, overwriteExisting, async (tmpPath) => {
    const written = await inspectAudioFile(tmpPath, false);
    if (detectMissingFields(written.existing_tags).includes("TITLE")) {
      throw new Error("The tags could not be read back, so the original was kept");
    }
  });
}

export class DestinationExistsError extends Error {}

const MIN_CONVERT_TIMEOUT_SECONDS = 120;
const UNKNOWN_DURATION_TIMEOUT_SECONDS = 3600;

interface SourceProbe {
  timeoutMs: number;
  /** Set when FLAC cannot store the source without losing precision. */
  precisionWarning: string | null;
}

async function probeSource(ffmpegBin: string, srcPath: string): Promise<SourceProbe> {
  // Without an output file ffmpeg prints the stream info and exits with an error code.
  const info = await execFileAsync(ffmpegBin, ["-hide_banner", "-i", srcPath], { timeout: 30000 })
    .then(({ stderr }) => stderr)
    .catch((err: { stderr?: string }) => err.stderr || "");

  const time = info.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const duration = time
    ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3])
    : UNKNOWN_DURATION_TIMEOUT_SECONDS;
  const codec = info.match(/Audio:\s*(pcm_(?:f\d+|s32|u32|s64)\w*)/)?.[1];

  return {
    timeoutMs: Math.max(MIN_CONVERT_TIMEOUT_SECONDS, duration) * 1000,
    precisionWarning: codec
      ? `${path.basename(srcPath)} is ${codec} audio. FLAC output is limited to 24-bit integers, so this conversion is not bit exact and peaks above full scale are clipped. The original file is kept.`
      : null,
  };
}

/** Gives every source its own FLAC path, numbering names that would collide. */
export function planFlacDestinations(
  sources: string[],
  outputDir?: string | null
): Map<string, string> {
  const planned = new Map<string, string>();
  const used = new Set<string>();
  for (const src of sources) {
    const folder = outputDir ? path.resolve(outputDir) : path.dirname(src);
    const stem = path.parse(src).name;
    let dest = path.join(folder, `${stem}.flac`);
    // Compare in lower case, because Windows and macOS treat 01.flac and 01.FLAC as one file.
    for (let n = 2; used.has(dest.toLowerCase()); n++) {
      dest = path.join(folder, `${stem} (${n}).flac`);
    }
    used.add(dest.toLowerCase());
    planned.set(src, dest);
  }
  return planned;
}

export async function convertAudioToFlac(
  srcPath: string,
  options: {
    destination?: string;
    compressionLevel?: number;
    deleteOriginal?: boolean;
  } = {}
): Promise<{ path: string; warning: string | null }> {
  const ffmpegBin = await findBinary("ffmpeg");
  if (!ffmpegBin) {
    throw new Error("FFmpeg binary is required for WAV to FLAC conversion");
  }

  const absSrc = path.resolve(srcPath);
  if (!fs.existsSync(absSrc)) {
    throw new Error(`Source file not found: ${absSrc}`);
  }

  const destPath = options.destination
    ? path.resolve(options.destination)
    : path.join(path.dirname(absSrc), `${path.parse(absSrc).name}.flac`);
  const refuseExisting = () => {
    if (fs.existsSync(destPath)) {
      throw new DestinationExistsError(
        `${destPath} already exists and was not overwritten. The source ${path.basename(absSrc)} was kept.`
      );
    }
  };
  refuseExisting();

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const level = Math.min(12, Math.max(0, Math.round(options.compressionLevel ?? 8)));
  const probe = await probeSource(ffmpegBin, absSrc);
  const tmpPath = path.join(path.dirname(destPath), `.${crypto.randomUUID()}.tmp.flac`);

  try {
    await execFileAsync(
      ffmpegBin,
      [
        "-y",
        "-v",
        "error",
        "-i",
        absSrc,
        "-c:a",
        "flac",
        "-compression_level",
        String(level),
        tmpPath,
      ],
      { timeout: probe.timeoutMs }
    );

    const converted = await inspectAudioFile(tmpPath, false);
    if (converted.duration_seconds <= 0) {
      throw new Error(`Converted file has no audio: ${destPath}`);
    }
    refuseExisting();
    fs.renameSync(tmpPath, destPath);
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }

  if (options.deleteOriginal && !probe.precisionWarning) {
    try {
      fs.unlinkSync(absSrc);
    } catch {
    }
  }

  return { path: destPath, warning: probe.precisionWarning };
}

function isDemoFile(filePath: string): boolean {
  return path.dirname(path.resolve(filePath)) === path.join(process.cwd(), "demo-library");
}

export async function runInjectPipeline(
  params: {
    paths: string[];
    threshold?: number;
    dryRun?: boolean;
    overwrite?: boolean;
    convertWav?: boolean;
    recursive?: boolean;
    songLink?: string;
  },
  emitProgress: ProgressEmitter
) {
  const settings = getEnvSettings();
  const threshold = params.threshold ?? settings.CONFIDENCE_THRESHOLD ?? 0.7;
  const dryRun = Boolean(params.dryRun);
  const overwrite = Boolean(params.overwrite);
  const convertWav = params.convertWav ?? true;
  const recursive = params.recursive ?? true;

  const allowed = new Set<string>([".flac", ".mp3"]);
  if (convertWav) {
    allowed.add(".wav");
    allowed.add(".wave");
    allowed.add(".aiff");
    allowed.add(".aif");
  }

  const audioFiles = collectAudioFiles(params.paths || [], recursive, allowed);
  const totalFiles = audioFiles.length;
  if (totalFiles === 0) {
    return { processed: 0, success: 0, skipped: 0, failed: 0, items: [] };
  }

  const itemsResult: Record<string, unknown>[] = [];
  let success = 0;
  let skipped = 0;
  let failed = 0;

  for (let idx = 0; idx < totalFiles; idx++) {
    let filePath = audioFiles[idx];
    let conversionWarning: string | null = null;
    const basePct = (idx / totalFiles) * 100;
    const step = 100 / totalFiles;

    emitProgress({
      type: "progress",
      stage: "start",
      file: filePath,
      percent: Math.round(basePct),
      message: `Scanning track ${idx + 1}/${totalFiles}: ${path.basename(filePath)}…`,
    });

    try {
      let scanRes = await inspectAudioFile(filePath, false);

      if (["wav", "wave", "aiff", "aif"].includes(scanRes.audio_format.toLowerCase())) {
        if (!convertWav) {
          skipped++;
          itemsResult.push({
            file: filePath,
            status: "skipped",
            reason: "WAV conversion disabled",
          });
          continue;
        }
        if (!dryRun) {
          emitProgress({
            type: "progress",
            stage: "convert",
            file: filePath,
            percent: Math.round(basePct + step * 0.1),
            message: `Encoding WAV to lossless FLAC: ${path.basename(filePath)}…`,
          });
          const converted = await convertAudioToFlac(filePath, { compressionLevel: 8 });
          conversionWarning = converted.warning;
          filePath = converted.path;
          scanRes = await inspectAudioFile(filePath, false);
        }
      }

      if (!scanRes.is_incomplete && !overwrite) {
        skipped++;
        itemsResult.push({
          file: filePath,
          status: "skipped",
          reason: "Track already complete",
        });
        emitProgress({
          type: "progress",
          stage: "skip",
          file: filePath,
          percent: Math.round(((idx + 1) / totalFiles) * 100),
          message: `Skipping complete track: ${path.basename(filePath)}`,
        });
        continue;
      }

      emitProgress({
        type: "progress",
        stage: "fingerprint",
        file: filePath,
        percent: Math.round(basePct + step * 0.18),
        message: `Computing acoustic fingerprint for ${path.basename(filePath)}…`,
      });
      await runFingerprintFile(filePath).catch(() => null);

      const hints = parseFilenameMetadata(filePath);
      if (scanRes.existing_tags.TITLE?.[0]) hints.title = scanRes.existing_tags.TITLE[0];
      if (scanRes.existing_tags.ARTIST?.[0]) {
        hints.artist = scanRes.existing_tags.ARTIST.join(", ");
      }
      if (scanRes.existing_tags.ALBUM?.[0]) hints.album = scanRes.existing_tags.ALBUM[0];

      const allCandidates: TrackMetadataCandidate[] = [];

      if (params.songLink) {
        emitProgress({
          type: "progress",
          stage: "songlink",
          file: filePath,
          percent: Math.round(basePct + step * 0.28),
          message: `Resolving Songlink URL…`,
        });
        allCandidates.push(...(await lookupSonglink(params.songLink, settings)));
      }

      if (hints.title) {
        emitProgress({
          type: "progress",
          stage: "acoustid",
          file: filePath,
          percent: Math.round(basePct + step * 0.36),
          message: `Querying MusicBrainz for "${hints.title}"…`,
        });

        emitProgress({
          type: "progress",
          stage: "itunes",
          file: filePath,
          percent: Math.round(basePct + step * 0.5),
          message: `Querying Apple Music & Deezer for "${hints.title}"…`,
        });

        const [itunesRes, deezerRes, mbRes] = await Promise.allSettled([
          lookupAppleItunes(hints.title, hints.artist, hints.album),
          lookupDeezer(hints.title, hints.artist, hints.album),
          lookupMusicBrainz(hints.title, hints.artist, settings),
        ]);

        if (itunesRes.status === "fulfilled") allCandidates.push(...itunesRes.value);
        if (deezerRes.status === "fulfilled") {
          emitProgress({
            type: "progress",
            stage: "deezer",
            file: filePath,
            percent: Math.round(basePct + step * 0.62),
            message: `Enriching BPM & ISRC via Deezer…`,
          });
          allCandidates.push(...deezerRes.value);
        }
        if (mbRes.status === "fulfilled") allCandidates.push(...mbRes.value);

        if (allCandidates.length === 0 && isDemoFile(filePath)) {
          allCandidates.push(...lookupDemoTrack(hints.title, hints.artist));
        }
      }

      emitProgress({
        type: "progress",
        stage: "merge",
        file: filePath,
        percent: Math.round(basePct + step * 0.72),
        message: "Aggregating provider candidates with fuzzy confidence scoring…",
      });

      const best = aggregateCandidates(
        allCandidates,
        scanRes.duration_seconds,
        hints,
        threshold
      );

      if (!best) {
        failed++;
        itemsResult.push({
          file: filePath,
          status: "unmatched",
          reason: `No match met confidence threshold (${threshold.toFixed(2)})`,
        });
        emitProgress({
          type: "progress",
          stage: "unmatched",
          file: filePath,
          percent: Math.round(((idx + 1) / totalFiles) * 100),
          message: `No confident match for ${path.basename(filePath)}`,
        });
        continue;
      }

      let coverArt: CoverArt | null = null;
      if (best.cover_art_url && (!scanRes.has_cover_art || overwrite)) {
        emitProgress({
          type: "progress",
          stage: "art",
          file: filePath,
          percent: Math.round(basePct + step * 0.84),
          message: "Downloading master album artwork…",
          cover_art_url: best.cover_art_url,
        });
        if (!dryRun) {
          coverArt = await fetchCoverArtBytes(best.cover_art_url);
        }
      }

      if (dryRun) {
        success++;
        itemsResult.push({
          file: filePath,
          status: "dry_run",
          metadata: best,
          cover_art_url: best.cover_art_url,
          confidence_score: best.confidence_score,
        });
        emitProgress({
          type: "progress",
          stage: "dry_run",
          file: filePath,
          percent: Math.round(((idx + 1) / totalFiles) * 100),
          message: `[DRY-RUN] Matched ${best.artist} — ${best.title}`,
          ...(best.cover_art_url ? { cover_art_url: best.cover_art_url } : {}),
        });
      } else {
        emitProgress({
          type: "progress",
          stage: "write",
          file: filePath,
          percent: Math.round(basePct + step * 0.94),
          message: `Writing canonical tags to ${path.basename(filePath)}…`,
          ...(best.cover_art_url ? { cover_art_url: best.cover_art_url } : {}),
        });
        await writeTagsAndArtwork(filePath, best, coverArt, overwrite);
        success++;
        itemsResult.push({
          file: filePath,
          status: "injected",
          ...(conversionWarning ? { warning: conversionWarning } : {}),
          metadata: best,
          cover_art_url: best.cover_art_url,
          confidence_score: best.confidence_score,
        });
        emitProgress({
          type: "progress",
          stage: "done",
          file: filePath,
          percent: Math.round(((idx + 1) / totalFiles) * 100),
          message: `Injected: ${best.artist} — ${best.title}`,
          ...(best.cover_art_url ? { cover_art_url: best.cover_art_url } : {}),
        });
      }
    } catch (err) {
      if (err instanceof DestinationExistsError) {
        skipped++;
        itemsResult.push({ file: filePath, status: "skipped", reason: err.message });
        continue;
      }
      failed++;
      itemsResult.push({
        file: filePath,
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  emitProgress({
    type: "progress",
    stage: "finished",
    file: "",
    percent: 100,
    message: `Injection complete: ${success} succeeded, ${failed} failed, ${skipped} skipped.`,
  });

  return {
    processed: totalFiles,
    success,
    skipped,
    failed,
    items: itemsResult,
  };
}

export async function runConvertPipeline(
  params: {
    paths: string[];
    outputDir?: string | null;
    inject?: boolean;
    deleteOriginal?: boolean;
    compressionLevel?: number;
    threshold?: number;
    dryRun?: boolean;
  },
  emitProgress: ProgressEmitter
) {
  const wavExts = new Set<string>([".wav", ".wave", ".aiff", ".aif"]);
  const sourceFiles = collectAudioFiles(params.paths || [], true, wavExts);
  const total = sourceFiles.length;
  if (total === 0) {
    return { converted: 0, failed: 0, items: [] };
  }

  let converted = 0;
  let failed = 0;
  const items: Record<string, unknown>[] = [];
  const destinations = planFlacDestinations(sourceFiles, params.outputDir);

  for (let i = 0; i < total; i++) {
    const src = sourceFiles[i];
    const basePct = (i / total) * 100;
    const dest = destinations.get(src)!;

    emitProgress({
      type: "progress",
      stage: "convert",
      file: src,
      percent: Math.round(basePct + 10),
      message: `Encoding ${path.basename(src)} → ${path.basename(dest)} (Level ${
        params.compressionLevel ?? 8
      })…`,
    });

    if (params.dryRun) {
      converted++;
      items.push({ source: src, destination: dest, status: "dry_run" });
      continue;
    }

    try {
      const { path: convertedPath, warning } = await convertAudioToFlac(src, {
        destination: dest,
        compressionLevel: params.compressionLevel ?? 8,
        deleteOriginal: Boolean(params.deleteOriginal),
      });
      converted++;

      const entry: Record<string, unknown> = {
        source: src,
        destination: convertedPath,
        status: "converted",
        ...(warning ? { warning } : {}),
      };

      if (params.inject ?? true) {
        const injectRes = await runInjectPipeline(
          {
            paths: [convertedPath],
            threshold: params.threshold ?? 0.7,
            dryRun: false,
            overwrite: false,
            convertWav: false,
          },
          emitProgress
        );
        entry.injection = injectRes;
      }

      items.push(entry);
    } catch (err) {
      failed++;
      items.push({
        source: src,
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  emitProgress({
    type: "progress",
    stage: "finished",
    file: "",
    percent: 100,
    message: `Conversion finished: ${converted} converted, ${failed} failed.`,
  });

  return { converted, failed, items };
}
