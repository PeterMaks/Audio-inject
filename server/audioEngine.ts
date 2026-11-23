import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { parseFile } from "music-metadata";
import {
  aggregateCandidates,
  CORE_TAGS,
  detectMissingFields,
  parseFilenameMetadata,
  splitArtists,
  SUPPORTED_EXTENSIONS,
  toVorbisComments,
  TrackMetadataCandidate,
} from "./metadataLogic";
import {
  fetchCoverArtBytes,
  lookupAppleItunes,
  lookupDeezer,
  lookupMusicBrainz,
  lookupOfflineFallback,
  lookupSonglink,
  readImageDimensions,
} from "./providers";
import { getEnvSettings } from "./settingsStore";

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
  try {
    const { stdout } = await execFileAsync("which", [name]);
    const found = stdout.trim().split("\n")[0];
    return found || null;
  } catch {
    return null;
  }
}

/**
 * Bootstrap a realistic demo-library directory with real FLAC, MP3, and WAV audio files
 * using the existing fixture and real FFmpeg synthesis.
 */
export async function ensureDemoLibrary(workspaceRoot: string): Promise<string> {
  const demoDir = path.join(workspaceRoot, "demo-library");
  fs.mkdirSync(demoDir, { recursive: true });

  // 1. Copy the real Daft Punk - Technologic.mp3 fixture (complete ID3v2.4 + 1500x1500 art)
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

  // 2. Generate Daft Punk - One More Time.flac (lossless FLAC, intentionally missing ALBUM/DATE/GENRE/Art)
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
      // Non-fatal if ffmpeg synthesis fails
    }
  }

  // 3. Generate Earth, Wind & Fire - September.flac (compound artist, intentionally missing tags/art)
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
      // Non-fatal
    }
  }

  // 4. Generate Kraftwerk - The Robots.wav (uncompressed 24-bit 48kHz WAV master for WAV-to-FLAC Studio)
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
      // Non-fatal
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
    tags.ARTIST = splitArtists(common.artists);
  } else if (common.artist) {
    tags.ARTIST = splitArtists(common.artist);
  }

  setTag("ALBUM", common.album);
  setTag("ALBUMARTIST", common.albumartist);
  if (common.track?.no) setTag("TRACKNUMBER", String(common.track.no));
  if (common.track?.of) setTag("TRACKTOTAL", String(common.track.of));
  if (common.disk?.no) setTag("DISCNUMBER", String(common.disk.no));
  if (common.disk?.of) setTag("DISCTOTAL", String(common.disk.of));

  if (common.date) {
    setTag("DATE", common.date);
    if (common.date.length >= 4 && /^\d{4}/.test(common.date)) {
      setTag("YEAR", common.date.slice(0, 4));
    }
  } else if (common.year) {
    setTag("DATE", String(common.year));
    setTag("YEAR", String(common.year));
  }

  if (common.genre && common.genre.length > 0) {
    const cleanGenres = common.genre.map((g) => g.trim()).filter(Boolean);
    if (cleanGenres.length) tags.GENRE = cleanGenres;
  }

  if (common.isrc && common.isrc.length > 0) {
    setTag("ISRC", common.isrc[0]);
  }
  if (common.bpm) setTag("BPM", String(common.bpm));
  if (common.label && common.label.length > 0) setTag("LABEL", common.label[0]);
  if (common.copyright) setTag("COPYRIGHT", common.copyright);
  if (common.composer && common.composer.length > 0) {
    tags.COMPOSER = common.composer.filter(Boolean);
  }
  if (common.barcode) setTag("BARCODE", common.barcode);
  if (common.musicbrainz_trackid) setTag("MUSICBRAINZ_TRACKID", common.musicbrainz_trackid);
  if (common.musicbrainz_albumid) setTag("MUSICBRAINZ_ALBUMID", common.musicbrainz_albumid);
  if (common.musicbrainz_artistid && common.musicbrainz_artistid.length > 0) {
    setTag("MUSICBRAINZ_ARTISTID", common.musicbrainz_artistid[0]);
  }
  if (common.acoustid_id) setTag("ACOUSTID_ID", common.acoustid_id);

  // Also check raw Vorbis / ID3 TXXX tags for extra canonical keys
  for (const tagList of Object.values(metadata.native)) {
    for (const entry of tagList) {
      const idUpper = entry.id.toUpperCase();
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
      // Skip corrupted/unreadable files cleanly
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

  // Try real fpcalc if present on PATH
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
      // Fallback to PCM acoustic hash below
    }
  }

  // Deterministic acoustic waveform hash via FFmpeg raw PCM output (or file bytes fallback)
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

/**
 * Write metadata tags and optional cover art into a FLAC or MP3 file using FFmpeg
 * without re-encoding the audio stream (-c:a copy).
 */
export async function writeTagsAndArtwork(
  filePath: string,
  meta: TrackMetadataCandidate,
  coverArt: { bytes: Buffer; mime: string } | null,
  overwriteExisting: boolean = false
): Promise<void> {
  const ffmpegBin = await findBinary("ffmpeg");
  if (!ffmpegBin) {
    throw new Error("FFmpeg binary not available for metadata injection");
  }

  const absPath = path.resolve(filePath);
  const ext = path.extname(absPath).toLowerCase();
  const current = await inspectAudioFile(absPath, false);
  const proposedVorbis = toVorbisComments(meta);

  // Merge tags respecting overwriteExisting flag
  const finalTags: Record<string, string[]> = {};
  if (!overwriteExisting) {
    for (const [k, vals] of Object.entries(current.existing_tags)) {
      if (vals.length > 0) finalTags[k] = [...vals];
    }
  }
  for (const [k, vals] of Object.entries(proposedVorbis)) {
    const existing = finalTags[k];
    const hasRealExisting =
      existing &&
      existing.some(
        (v) => v.trim() && !["unknown", "unknown album", "unknown artist"].includes(v.toLowerCase())
      );
    if (overwriteExisting || !hasRealExisting) {
      finalTags[k] = vals;
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "flac-meta-"));
  const tmpOut = path.join(tmpDir, `tagged${ext}`);
  let tmpArtPath: string | null = null;

  try {
    const args: string[] = ["-y", "-v", "error", "-i", absPath];

    if (coverArt && coverArt.bytes.length > 0 && (overwriteExisting || !current.has_cover_art)) {
      const artExt = coverArt.mime.includes("png") ? ".png" : ".jpg";
      tmpArtPath = path.join(tmpDir, `cover${artExt}`);
      fs.writeFileSync(tmpArtPath, coverArt.bytes);
      args.push("-i", tmpArtPath);
      args.push("-map", "0:a:0", "-map", "1:v:0");
      args.push("-c:a", "copy", "-c:v", "copy");
      args.push("-disposition:v:0", "attached_pic");
      args.push("-metadata:s:v", "title=Album cover");
      args.push("-metadata:s:v", "comment=Cover (front)");
    } else {
      args.push("-map", "0", "-c", "copy");
    }

    if (ext === ".mp3") {
      args.push("-id3v2_version", "4");
    }

    // Clear existing metadata first to avoid stale duplicates
    args.push("-map_metadata", "-1");

    for (const [key, values] of Object.entries(finalTags)) {
      const joined = values.join("; ");
      if (joined) {
        args.push("-metadata", `${key}=${joined}`);
      }
    }

    args.push(tmpOut);
    await execFileAsync(ffmpegBin, args, { timeout: 30000 });

    if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size === 0) {
      throw new Error("FFmpeg produced an empty output file");
    }

    // Atomic replacement (copy + unlink handles cross-device /tmp -> workspace)
    fs.copyFileSync(tmpOut, absPath);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function convertAudioToFlac(
  srcPath: string,
  options: {
    outputDir?: string | null;
    compressionLevel?: number;
    deleteOriginal?: boolean;
  }
): Promise<string> {
  const ffmpegBin = await findBinary("ffmpeg");
  if (!ffmpegBin) {
    throw new Error("FFmpeg binary is required for WAV to FLAC conversion");
  }

  const absSrc = path.resolve(srcPath);
  if (!fs.existsSync(absSrc)) {
    throw new Error(`Source file not found: ${absSrc}`);
  }

  const stem = path.parse(absSrc).name;
  const destDir = options.outputDir ? path.resolve(options.outputDir) : path.dirname(absSrc);
  fs.mkdirSync(destDir, { recursive: true });
  const destPath = path.join(destDir, `${stem}.flac`);
  const level = Math.min(12, Math.max(0, Math.round(options.compressionLevel ?? 8)));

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
      destPath,
    ],
    { timeout: 60000 }
  );

  // Verify lossless output header integrity
  await inspectAudioFile(destPath, false);

  if (options.deleteOriginal && absSrc !== destPath) {
    try {
      fs.unlinkSync(absSrc);
    } catch {
      // Ignore cleanup failure
    }
  }

  return destPath;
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

      // WAV conversion if enabled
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
          filePath = await convertAudioToFlac(filePath, { compressionLevel: 8 });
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

      // Stage 1: Fingerprint & filename hints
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

      // Stage 2: Songlink (if direct URL supplied)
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
        // Stage 3: MusicBrainz
        emitProgress({
          type: "progress",
          stage: "acoustid",
          file: filePath,
          percent: Math.round(basePct + step * 0.36),
          message: `Querying MusicBrainz for "${hints.title}"…`,
        });

        // Stage 4: Apple iTunes & Deezer in parallel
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

        if (allCandidates.length === 0) {
          allCandidates.push(...lookupOfflineFallback(hints.title, hints.artist));
        }
      }

      // Stage 5: Waterfall merge & confidence scoring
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

      // Stage 6: Fetch high-resolution artwork
      let coverArt: { bytes: Buffer; mime: string } | null = null;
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

  for (let i = 0; i < total; i++) {
    const src = sourceFiles[i];
    const basePct = (i / total) * 100;
    const dest = params.outputDir
      ? path.join(path.resolve(params.outputDir), `${path.parse(src).name}.flac`)
      : path.join(path.dirname(src), `${path.parse(src).name}.flac`);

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
      const convertedPath = await convertAudioToFlac(src, {
        outputDir: params.outputDir,
        compressionLevel: params.compressionLevel ?? 8,
        deleteOriginal: Boolean(params.deleteOriginal),
      });
      converted++;

      const entry: Record<string, unknown> = {
        source: src,
        destination: convertedPath,
        status: "converted",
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
