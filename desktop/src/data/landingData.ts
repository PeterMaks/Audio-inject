import { ActiveTab } from "../components/Sidebar";

export type FormatCategory = "all" | "lossless" | "lossy" | "uncompressed";
export type SafetyMode = "dry-run" | "live-write";

export interface WaterfallStageTrace {
  id: string;
  provider: string;
  action: string;
  outcome: "matched" | "enriched" | "preserved" | "skipped" | "ready";
  outcomeLabel: string;
  confidenceDelta: number;
  fieldsPopulated: string[];
  detail: string;
}

export interface SampleTrackScenario {
  id: string;
  shortLabel: string;
  filename: string;
  format: "FLAC" | "MP3" | "WAV";
  streamSpec: string;
  duration: string;
  artworkTheme: "cyan" | "amber" | "emerald";
  artworkCode: string;
  initialTags: {
    title: string;
    artist: string;
    album: string;
    year: string;
    isrc: string;
    bpm: string;
    artwork: string;
  };
  missingFields: string[];
  resolvedTags: {
    title: string;
    artist: string;
    albumArtist: string;
    album: string;
    year: string;
    isrc: string;
    bpm: string;
    mbid: string;
    artwork: string;
    tagStandard: string;
  };
  compoundRuleNote: string;
  stages: WaterfallStageTrace[];
}

export interface FormatSpecRow {
  format: string;
  extensions: string;
  category: Exclude<FormatCategory, "all">;
  tagStandard: string;
  artworkSupport: string;
  streamWriteMode: string;
  writtenFields: string;
}

export interface CapabilityItem {
  number: string;
  title: string;
  summary: string;
  specLine: string;
  actionLabel: string;
  targetTab: ActiveTab;
  loadDemo?: boolean;
  featured?: boolean;
}

export const SAMPLE_SCENARIOS: SampleTrackScenario[] = [
  {
    id: "compound-flac",
    shortLabel: "Compound FLAC",
    filename: "Earth, Wind & Fire - September.flac",
    format: "FLAC",
    streamSpec: "24-bit · 48.0 kHz · Stereo",
    duration: "3:35",
    artworkTheme: "amber",
    artworkCode: "EWF-78",
    initialTags: {
      title: "September",
      artist: "Earth, Wind & Fire",
      album: "Missing",
      year: "Missing",
      isrc: "Missing",
      bpm: "Missing",
      artwork: "Missing",
    },
    missingFields: ["Album", "Date", "ISRC", "BPM", "Cover Art"],
    resolvedTags: {
      title: "September",
      artist: "Earth, Wind & Fire",
      albumArtist: "Earth, Wind & Fire",
      album: "The Best of Earth, Wind & Fire, Vol. 1",
      year: "1978",
      isrc: "USSM17800845",
      bpm: "126",
      mbid: "f26c620d-61b0-42b0-9f5c",
      artwork: "3000 × 3000 px JPEG",
      tagStandard: "Vorbis Comments + METADATA_BLOCK_PICTURE",
    },
    compoundRuleNote:
      "Protected compound band name: kept 'Earth, Wind & Fire' intact instead of splitting on '&' or ','.",
    stages: [
      {
        id: "scan",
        provider: "Library Auditor",
        action: "Audit Vorbis & filename",
        outcome: "matched",
        outcomeLabel: "5 missing",
        confidenceDelta: 22,
        fieldsPopulated: ["TITLE", "ARTIST"],
        detail:
          "Detected incomplete Vorbis header and preserved compound artist credit against the 36-band exception table.",
      },
      {
        id: "acoustid",
        provider: "Chromaprint",
        action: "Acoustic fingerprint",
        outcome: "matched",
        outcomeLabel: "ID matched",
        confidenceDelta: 34,
        fieldsPopulated: ["MUSICBRAINZ_TRACKID"],
        detail:
          "PCM fingerprint matched canonical recording within ±0.4s duration tolerance.",
      },
      {
        id: "musicbrainz",
        provider: "MusicBrainz",
        action: "Release & ISRC lookup",
        outcome: "enriched",
        outcomeLabel: "ISRC + Album",
        confidenceDelta: 24,
        fieldsPopulated: ["ALBUM", "DATE", "ISRC", "ALBUMARTIST"],
        detail:
          "Resolved original 1978 compilation release, catalog date, and official ISRC.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Master artwork fetch",
        outcome: "enriched",
        outcomeLabel: "3000×3000 px",
        confidenceDelta: 12,
        fieldsPopulated: ["PICTURE (3000px)"],
        detail:
          "Upgraded store thumbnail URL to uncompressed 3000×3000 px master cover artwork.",
      },
      {
        id: "deezer",
        provider: "Deezer & Songlink",
        action: "Tempo & cross-check",
        outcome: "enriched",
        outcomeLabel: "126 BPM",
        confidenceDelta: 6,
        fieldsPopulated: ["BPM", "EXPLICIT"],
        detail:
          "Appended verified 126 BPM tempo tag and corroborated release identity across catalogs.",
      },
      {
        id: "write",
        provider: "FFmpeg Copy",
        action: "Lossless tag write",
        outcome: "preserved",
        outcomeLabel: "Bit-exact",
        confidenceDelta: 0,
        fieldsPopulated: ["Audio stream untouched (-c:a copy)"],
        detail:
          "Embedded Vorbis comments and cover block via stream copy without re-encoding PCM samples.",
      },
    ],
  },
  {
    id: "minimal-mp3",
    shortLabel: "Minimal MP3",
    filename: "Daft Punk - Technologic.mp3",
    format: "MP3",
    streamSpec: "320 kbps · 44.1 kHz · Stereo",
    duration: "4:44",
    artworkTheme: "cyan",
    artworkCode: "DP-05",
    initialTags: {
      title: "Missing (parsed from filename)",
      artist: "Missing (parsed from filename)",
      album: "Missing",
      year: "Missing",
      isrc: "Missing",
      bpm: "Missing",
      artwork: "300 × 300 px (below 1000 px min)",
    },
    missingFields: ["Title", "Artist", "Album", "Date", "ISRC", "High-Res Art"],
    resolvedTags: {
      title: "Technologic",
      artist: "Daft Punk",
      albumArtist: "Daft Punk",
      album: "Human After All",
      year: "2005",
      isrc: "GBDUW0500008",
      bpm: "128",
      mbid: "9b1e7b42-4b02-4a62-8c9a",
      artwork: "3000 × 3000 px JPEG",
      tagStandard: "ID3v2.4 + APIC Cover Frame",
    },
    compoundRuleNote:
      "Filename parser extracted 'Daft Punk' and 'Technologic' cleanly before fuzzy token-set verification.",
    stages: [
      {
        id: "scan",
        provider: "Library Auditor",
        action: "Audit ID3v2 & cover size",
        outcome: "matched",
        outcomeLabel: "Low-res art",
        confidenceDelta: 20,
        fieldsPopulated: ["Parsed filename query"],
        detail:
          "Flagged embedded 300×300 px cover as below the 1000 px minimum threshold and parsed artist/title.",
      },
      {
        id: "acoustid",
        provider: "Chromaprint",
        action: "Acoustic fingerprint",
        outcome: "matched",
        outcomeLabel: "4:44 match",
        confidenceDelta: 36,
        fieldsPopulated: ["MUSICBRAINZ_TRACKID"],
        detail:
          "Acoustic hash confirmed album version (4:44) over radio edit (2:46) using duration-delta guard.",
      },
      {
        id: "musicbrainz",
        provider: "MusicBrainz",
        action: "Release & ISRC lookup",
        outcome: "enriched",
        outcomeLabel: "ISRC + Album",
        confidenceDelta: 24,
        fieldsPopulated: ["TITLE", "ARTIST", "ALBUM", "DATE", "ISRC"],
        detail:
          "Matched Virgin Records 2005 studio album release with verified ISRC GBDUW0500008.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Master artwork fetch",
        outcome: "enriched",
        outcomeLabel: "10× upgrade",
        confidenceDelta: 11,
        fieldsPopulated: ["APIC (3000×3000 px)"],
        detail:
          "Replaced 300 px thumbnail with 3000×3000 px master artwork in ID3v2.4 APIC frame.",
      },
      {
        id: "deezer",
        provider: "Deezer & Songlink",
        action: "Tempo & genre check",
        outcome: "enriched",
        outcomeLabel: "128 BPM",
        confidenceDelta: 6,
        fieldsPopulated: ["TBPM (128)", "GENRE (Electronic)"],
        detail:
          "Added 128 BPM frame and confirmed electronic genre taxonomy.",
      },
      {
        id: "write",
        provider: "FFmpeg Copy",
        action: "Write ID3v2.4 header",
        outcome: "preserved",
        outcomeLabel: "Zero loss",
        confidenceDelta: 0,
        fieldsPopulated: ["MPEG frames untouched (-c:a copy)"],
        detail:
          "Copied compressed MP3 audio frames bit-for-bit while updating only the ID3v2.4 header.",
      },
    ],
  },
  {
    id: "raw-wav",
    shortLabel: "24-bit WAV",
    filename: "Kraftwerk - The Robots.wav",
    format: "WAV",
    streamSpec: "24-bit · 96.0 kHz · PCM",
    duration: "6:11",
    artworkTheme: "emerald",
    artworkCode: "KW-78",
    initialTags: {
      title: "Missing (RIFF PCM)",
      artist: "Missing (RIFF PCM)",
      album: "Missing",
      year: "Missing",
      isrc: "Missing",
      bpm: "Missing",
      artwork: "Unsupported in raw WAV",
    },
    missingFields: ["All Vorbis Tags", "Embedded Cover Art", "Lossless FLAC Container"],
    resolvedTags: {
      title: "The Robots",
      artist: "Kraftwerk",
      albumArtist: "Kraftwerk",
      album: "The Man-Machine",
      year: "1978",
      isrc: "DEK127800010",
      bpm: "114",
      mbid: "c78f4d91-3e84-49b6-910e",
      artwork: "3000 × 3000 px JPEG",
      tagStandard: "FLAC Level 8 + Vorbis Comments",
    },
    compoundRuleNote:
      "Uncompressed RIFF WAV is transcoded to bit-perfect FLAC (Level 8) before embedding Vorbis tags and 3000 px art.",
    stages: [
      {
        id: "scan",
        provider: "Library Auditor",
        action: "Detect RIFF WAV master",
        outcome: "matched",
        outcomeLabel: "WAV -> FLAC",
        confidenceDelta: 24,
        fieldsPopulated: ["PCM 24-bit / 96 kHz verified"],
        detail:
          "Identified uncompressed RIFF WAV stream lacking standard cover art and multi-value Vorbis support.",
      },
      {
        id: "acoustid",
        provider: "Chromaprint",
        action: "Acoustic fingerprint",
        outcome: "matched",
        outcomeLabel: "Master hit",
        confidenceDelta: 33,
        fieldsPopulated: ["MUSICBRAINZ_TRACKID"],
        detail:
          "Verified 6:11 studio recording against AcoustID reference database.",
      },
      {
        id: "musicbrainz",
        provider: "MusicBrainz",
        action: "Release & ISRC lookup",
        outcome: "enriched",
        outcomeLabel: "ISRC + Album",
        confidenceDelta: 25,
        fieldsPopulated: ["TITLE", "ARTIST", "ALBUM", "DATE", "ISRC"],
        detail:
          "Matched 1978 Kling Klang / Capitol release metadata and official ISRC.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Master artwork fetch",
        outcome: "enriched",
        outcomeLabel: "3000×3000 px",
        confidenceDelta: 11,
        fieldsPopulated: ["PICTURE (3000px)"],
        detail:
          "Fetched square 3000×3000 px master sleeve for FLAC METADATA_BLOCK_PICTURE embedding.",
      },
      {
        id: "deezer",
        provider: "Deezer & Songlink",
        action: "Tempo & cross-check",
        outcome: "enriched",
        outcomeLabel: "114 BPM",
        confidenceDelta: 5,
        fieldsPopulated: ["BPM (114)", "GENRE (Electronic)"],
        detail:
          "Populated verified tempo and cross-referenced Discogs/Songlink catalog entries.",
      },
      {
        id: "write",
        provider: "FFmpeg FLAC",
        action: "Encode Level 8 + tag",
        outcome: "preserved",
        outcomeLabel: "24/96 FLAC",
        confidenceDelta: 0,
        fieldsPopulated: ["Lossless FLAC (~42% smaller)", "Source WAV kept safe"],
        detail:
          "Encoded bit-exact 24-bit/96 kHz FLAC with Vorbis metadata and cover art while retaining the original WAV.",
      },
    ],
  },
];

export const FORMAT_MATRIX: FormatSpecRow[] = [
  {
    format: "FLAC",
    extensions: ".flac",
    category: "lossless",
    tagStandard: "Vorbis Comments",
    artworkSupport: "METADATA_BLOCK_PICTURE (up to 3000 px)",
    streamWriteMode: "FFmpeg -c:a copy (no re-encode)",
    writtenFields: "TITLE, ARTIST, ALBUMARTIST, ALBUM, DATE, ISRC, BPM, MBID, GENRE",
  },
  {
    format: "MP3",
    extensions: ".mp3",
    category: "lossy",
    tagStandard: "ID3v2.4 UTF-8",
    artworkSupport: "APIC Front Cover (JPEG / PNG)",
    streamWriteMode: "FFmpeg -c:a copy (zero frame loss)",
    writtenFields: "TIT2, TPE1, TPE2, TALB, TDRC, TSRC, TBPM, TCON, TXXX:MBID",
  },
  {
    format: "WAV",
    extensions: ".wav · .wave",
    category: "uncompressed",
    tagStandard: "RIFF INFO -> Convert to FLAC",
    artworkSupport: "Embedded after FLAC conversion",
    streamWriteMode: "Bit-perfect FFmpeg FLAC (Level 0–12)",
    writtenFields: "Full Vorbis Comment set post-encode + optional source retention",
  },
  {
    format: "AIFF",
    extensions: ".aiff · .aif",
    category: "uncompressed",
    tagStandard: "ID3 Chunk -> Convert to FLAC",
    artworkSupport: "Embedded after FLAC conversion",
    streamWriteMode: "Bit-perfect FFmpeg FLAC (Level 0–12)",
    writtenFields: "Full Vorbis Comment set post-encode + PCM bit-depth preservation",
  },
];

export const CORE_CAPABILITIES: CapabilityItem[] = [
  {
    number: "01.",
    title: "Library Scanner & Completeness Auditor",
    summary:
      "Recursively indexes local directories or uploaded tracks across FLAC, MP3, WAV, and AIFF. Flags missing core tags, placeholder strings, and low-resolution cover art below your pixel threshold.",
    specLine: "Recursive traversal · Placeholder filtering · Artwork pixel audit",
    actionLabel: "Open Library Scanner",
    targetTab: "scan",
    loadDemo: true,
    featured: true,
  },
  {
    number: "02.",
    title: "6-Provider Waterfall Metadata Injector",
    summary:
      "Resolves tracks through Chromaprint/AcoustID, MusicBrainz, Apple iTunes, Deezer, Spotify, Discogs, and Songlink. Scores candidates with fuzzy token-set matching and duration-delta guards before writing.",
    specLine: "Confidence threshold control · 3000×3000 px iTunes master art · Dry-run mode",
    actionLabel: "Open Waterfall Injector",
    targetTab: "inject",
    loadDemo: true,
    featured: true,
  },
  {
    number: "03.",
    title: "Compound-Artist Preservation",
    summary:
      "Splits multi-artist collaborations cleanly while protecting 36 canonical compound band names—keeping Earth, Wind & Fire, Tyler, The Creator, AC/DC, and Simon & Garfunkel intact.",
    specLine: "Multi-value Vorbis credits · 36-band exception table · Filename fallback",
    actionLabel: "Test in Studio",
    targetTab: "scan",
    loadDemo: true,
  },
  {
    number: "04.",
    title: "Track Inspector & Acoustic Fingerprinting",
    summary:
      "Inspect exact stream properties (bit depth, sample rate, channels, bitrate), full Vorbis and ID3v2.4 frame tables, Chromaprint acoustic hashes, and full-screen embedded artwork.",
    specLine: "Header-level inspection · Cover-art lightbox · Acoustic hash",
    actionLabel: "Open Track Inspector",
    targetTab: "inspect",
    loadDemo: true,
  },
  {
    number: "05.",
    title: "WAV-to-FLAC Lossless Studio",
    summary:
      "Transcodes uncompressed WAV and AIFF masters to bit-perfect FLAC using FFmpeg with configurable compression levels (0–12), optional source retention, and automatic post-encode tagging.",
    specLine: "FFmpeg FLAC levels 0–12 · Bit-depth preserved · Auto metadata inject",
    actionLabel: "Open WAV Converter",
    targetTab: "convert",
    loadDemo: true,
  },
];

export function computeCumulativeConfidence(
  stages: WaterfallStageTrace[],
  activeStageIndex: number
): number {
  if (stages.length === 0 || activeStageIndex < 0) {
    return 0;
  }
  const boundedIndex = Math.min(activeStageIndex, stages.length - 1);
  let total = 0;
  for (let i = 0; i <= boundedIndex; i++) {
    total += stages[i].confidenceDelta;
  }
  return Math.min(100, total);
}

export function filterFormatRows(
  rows: FormatSpecRow[],
  category: FormatCategory
): FormatSpecRow[] {
  if (category === "all") {
    return rows;
  }
  return rows.filter((row) => row.category === category);
}

export interface SafetyWritePlan {
  modeLabel: string;
  diskImpact: string;
  audioStreamPolicy: string;
  commandPreview: string;
  safeguards: Array<{ label: string; value: string }>;
}

export function getSafetyWritePlan(mode: SafetyMode): SafetyWritePlan {
  if (mode === "dry-run") {
    return {
      modeLabel: "Dry-Run Preview",
      diskImpact: "0 bytes modified on disk",
      audioStreamPolicy: "Read-only inspection and provider diff simulation",
      commandPreview:
        "injector --dry-run --threshold 0.70 --art-min-px 1000 ./demo-library",
      safeguards: [
        { label: "File Writes", value: "Disabled (diff report only)" },
        { label: "Confidence Gate", value: "Skips matches below 70%" },
        { label: "Duration Guard", value: "Rejects candidates > 10s delta" },
        { label: "Existing Tags", value: "Protected unless Overwrite is enabled" },
      ],
    };
  }

  return {
    modeLabel: "Live Stream Copy",
    diskImpact: "Metadata header updated · PCM audio untouched",
    audioStreamPolicy: "FFmpeg -c:a copy guarantees bit-exact audio preservation",
    commandPreview:
      "ffmpeg -i track.flac -i cover_3000.jpg -map 0:a -map 1:v -c:a copy -c:v mjpeg out.flac",
    safeguards: [
      { label: "Audio Re-Encoding", value: "Never (-c:a copy stream pass-through)" },
      { label: "Atomic Swap", value: "Writes verified temp file before replace" },
      { label: "WAV Source Safety", value: "Original master kept by default" },
      { label: "Artwork Floor", value: "Only upgrades covers >= 1000×1000 px" },
    ],
  };
}

export function shouldAutostartStudio(search: string, hash: string): boolean {
  const params = new URLSearchParams(search);
  if (params.get("autostart") === "1" || params.get("view") === "studio") {
    return true;
  }
  return hash.toLowerCase() === "#studio";
}
