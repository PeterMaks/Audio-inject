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
  artworkTheme: "blue" | "amber" | "green";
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

export interface ProblemSolutionPair {
  id: string;
  problemTitle: string;
  problemDetail: string;
  solutionTitle: string;
  solutionDetail: string;
  metricBadge: string;
}

export interface HowItWorksStep {
  step: string;
  title: string;
  summary: string;
  detail: string;
}

export interface EngineeringProofItem {
  label: string;
  value: string;
  detail: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const TAGLINE_REVEAL_LINES: string[] = [
  "Every track identified by waveform.",
  "Every audio sample left untouched.",
];

export const PROBLEM_SOLUTIONS: ProblemSolutionPair[] = [
  {
    id: "missing-tags",
    problemTitle: "Blank tags and cryptic filenames",
    problemDetail:
      "Ripped albums and downloaded masters often arrive without album, year, ISRC, or tempo tags.",
    solutionTitle: "Waveform fingerprinting via Chromaprint",
    solutionDetail:
      "Identifies recordings directly from acoustic audio and verifies matches with duration guards.",
    metricBadge: "6 databases",
  },
  {
    id: "blurry-covers",
    problemTitle: "Blurry 300px embedded thumbnails",
    problemDetail:
      "Legacy rippers embed tiny covers that look pixelated on modern displays and audio players.",
    solutionTitle: "3000px square master artwork",
    solutionDetail:
      "Rewrites Apple CDN artwork dimensions to embed crisp 3000 by 3000 pixel cover blocks.",
    metricBadge: "10x resolution",
  },
  {
    id: "compound-bands",
    problemTitle: "Split band names in artist lists",
    problemDetail:
      "Naive taggers split Earth, Wind & Fire or Simon & Garfunkel into broken separate artists.",
    solutionTitle: "Protected 36 band exception table",
    solutionDetail:
      "Separates true guest collaborators cleanly while keeping canonical compound band credits intact.",
    metricBadge: "36 bands protected",
  },
  {
    id: "raw-wav",
    problemTitle: "Untaggable raw WAV studio masters",
    problemDetail:
      "RIFF WAV containers lack standardized cover art blocks and multi artist metadata support.",
    solutionTitle: "Bit exact FLAC encoding with auto tagging",
    solutionDetail:
      "Encodes WAV and AIFF files through FFmpeg FLAC levels 0 to 12 while keeping source masters safe.",
    metricBadge: "Levels 0 to 12",
  },
];

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    step: "01",
    title: "Scan your local audio folders",
    summary:
      "Drop FLAC, MP3, WAV, or AIFF directories into the Library workspace.",
    detail:
      "Every file is audited for missing core tags, placeholder strings, and cover artwork below your pixel floor.",
  },
  {
    step: "02",
    title: "Inspect matches in dry run mode",
    summary:
      "Run the six provider waterfall without changing a single byte on disk.",
    detail:
      "Review RapidFuzz confidence scores, resolved ISRC codes, BPM values, and 3000px cover previews before writing.",
  },
  {
    step: "03",
    title: "Commit verified headers bit exact",
    summary:
      "Embed Vorbis comments, ID3v2.4 frames, and master artwork in one pass.",
    detail:
      "Audio streams pass through untouched via Mutagen and FFmpeg stream copy, followed by immediate readback verification.",
  },
];

export const ENGINEERING_PROOF: EngineeringProofItem[] = [
  {
    label: "Audio stream integrity",
    value: "Zero reencoding",
    detail:
      "FLAC and MP3 headers update in place without decoding or altering PCM or MPEG audio frames.",
  },
  {
    label: "Provider waterfall",
    value: "6 sources",
    detail:
      "AcoustID, MusicBrainz, Apple iTunes, Deezer, Spotify, Discogs, and Songlink cross check every track.",
  },
  {
    label: "Compound artist guard",
    value: "36 bands",
    detail:
      "Canonical exceptions preserve Earth, Wind & Fire, AC/DC, Tyler, The Creator, and Simon & Garfunkel.",
  },
  {
    label: "Open source license",
    value: "MIT licensed",
    detail:
      "Runs locally on your machine with full source visibility, test fixtures, and zero account lock in.",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "audio-integrity",
    question: "Does FLAC Meta Injector reencode my existing FLAC or MP3 files?",
    answer:
      "Never. For FLAC and MP3 files, metadata headers and cover artwork blocks are written directly using Mutagen and FFmpeg stream copy. Your underlying PCM samples and MPEG audio frames remain bit exact.",
  },
  {
    id: "api-keys",
    question: "Do I need paid API keys before scanning and tagging tracks?",
    answer:
      "No. Apple iTunes, Deezer, MusicBrainz, and Songlink operate without requiring personal credentials. You can optionally add Spotify, Discogs, or AcoustID keys in Settings for deeper catalog coverage.",
  },
  {
    id: "dry-run-safety",
    question: "How does dry run mode protect an archival collection?",
    answer:
      "Enabling dry run executes the complete acoustic lookup, confidence scoring, and tag diff preview while keeping file writes disabled. Zero bytes change on disk until you turn dry run off and confirm.",
  },
  {
    id: "compound-artists",
    question: "How does multi artist splitting handle compound band names?",
    answer:
      "Before separating collaborations on commas, slashes, or ampersands, the parser checks a built in 36 band exception table. Names like Earth, Wind & Fire, AC/DC, and Simon & Garfunkel stay intact.",
  },
  {
    id: "wav-conversion",
    question: "What happens to my original WAV or AIFF files during FLAC conversion?",
    answer:
      "By default, source WAV and AIFF masters are preserved untouched alongside the new lossless FLAC files. Source deletion is disabled unless you explicitly enable post verification cleanup.",
  },
  {
    id: "artwork-resolution",
    question: "Why does the studio fetch 3000px artwork and can I control the floor?",
    answer:
      "High density displays expose artifacts in 300px thumbnails, so Apple CDN URLs are upgraded to 3000 by 3000 pixel masters. You can adjust the minimum acceptable pixel threshold inside Settings at any time.",
  },
  {
    id: "confidence-gate",
    question: "What prevents wrong album matches on live edits or remixes?",
    answer:
      "Every candidate passes through RapidFuzz token sorting paired with a strict duration discrepancy penalty. Tracks with duration deltas over three seconds are penalized, and matches below your threshold are skipped.",
  },
  {
    id: "privacy-local",
    question: "Are my audio files uploaded to external servers?",
    answer:
      "Your audio files remain local. Only compact Chromaprint acoustic hashes and text search queries are sent to public metadata databases when resolving missing tags.",
  },
];

export const SAMPLE_SCENARIOS: SampleTrackScenario[] = [
  {
    id: "compound-flac",
    shortLabel: "Compound FLAC",
    filename: "Earth, Wind & Fire - September.flac",
    format: "FLAC",
    streamSpec: "24 bit · 48.0 kHz · Stereo",
    duration: "3:35",
    artworkTheme: "amber",
    artworkCode: "EWF78",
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
      tagStandard: "Vorbis Comments + Picture Block",
    },
    compoundRuleNote:
      "Protected compound band name: kept Earth, Wind & Fire intact instead of splitting on commas or ampersands.",
    stages: [
      {
        id: "scan",
        provider: "Library Auditor",
        action: "Audit Vorbis header and filename",
        outcome: "matched",
        outcomeLabel: "5 missing",
        confidenceDelta: 22,
        fieldsPopulated: ["TITLE", "ARTIST"],
        detail:
          "Detected incomplete Vorbis header and preserved the compound artist credit against the 36 band exception table.",
      },
      {
        id: "acoustid",
        provider: "Chromaprint",
        action: "Acoustic fingerprint lookup",
        outcome: "matched",
        outcomeLabel: "ID matched",
        confidenceDelta: 34,
        fieldsPopulated: ["MUSICBRAINZ_TRACKID"],
        detail:
          "PCM waveform fingerprint matched the canonical studio recording within 0.4 second duration tolerance.",
      },
      {
        id: "musicbrainz",
        provider: "MusicBrainz",
        action: "Release and ISRC lookup",
        outcome: "enriched",
        outcomeLabel: "ISRC + Album",
        confidenceDelta: 24,
        fieldsPopulated: ["ALBUM", "DATE", "ISRC", "ALBUMARTIST"],
        detail:
          "Resolved original 1978 compilation release, catalog date, and verified ISRC identifier.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Master artwork fetch",
        outcome: "enriched",
        outcomeLabel: "3000px art",
        confidenceDelta: 12,
        fieldsPopulated: ["PICTURE (3000px)"],
        detail:
          "Upgraded store thumbnail dimensions to crisp 3000 by 3000 pixel master cover artwork.",
      },
      {
        id: "deezer",
        provider: "Deezer & Songlink",
        action: "Tempo and catalog check",
        outcome: "enriched",
        outcomeLabel: "126 BPM",
        confidenceDelta: 6,
        fieldsPopulated: ["BPM", "EXPLICIT"],
        detail:
          "Appended verified 126 BPM tempo tag and corroborated release identity across streaming catalogs.",
      },
      {
        id: "write",
        provider: "FFmpeg Copy",
        action: "Lossless header write",
        outcome: "preserved",
        outcomeLabel: "Bit exact",
        confidenceDelta: 0,
        fieldsPopulated: ["Audio stream untouched"],
        detail:
          "Embedded Vorbis comments and cover block via stream copy without reencoding PCM samples.",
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
    artworkTheme: "blue",
    artworkCode: "DP05",
    initialTags: {
      title: "Missing (parsed from filename)",
      artist: "Missing (parsed from filename)",
      album: "Missing",
      year: "Missing",
      isrc: "Missing",
      bpm: "Missing",
      artwork: "300 × 300 px (below 1000 px floor)",
    },
    missingFields: ["Title", "Artist", "Album", "Date", "ISRC", "Master Art"],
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
      "Filename parser extracted Daft Punk and Technologic cleanly before fuzzy token verification.",
    stages: [
      {
        id: "scan",
        provider: "Library Auditor",
        action: "Audit ID3v2 tags and cover",
        outcome: "matched",
        outcomeLabel: "Small cover",
        confidenceDelta: 20,
        fieldsPopulated: ["Parsed filename query"],
        detail:
          "Flagged embedded 300px cover as below the 1000px minimum threshold and extracted artist and title.",
      },
      {
        id: "acoustid",
        provider: "Chromaprint",
        action: "Acoustic fingerprint lookup",
        outcome: "matched",
        outcomeLabel: "4:44 match",
        confidenceDelta: 36,
        fieldsPopulated: ["MUSICBRAINZ_TRACKID"],
        detail:
          "Acoustic hash confirmed the 4:44 album version over the 2:46 radio edit using the duration guard.",
      },
      {
        id: "musicbrainz",
        provider: "MusicBrainz",
        action: "Release and ISRC lookup",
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
        outcomeLabel: "10x upgrade",
        confidenceDelta: 11,
        fieldsPopulated: ["APIC (3000px)"],
        detail:
          "Replaced 300px thumbnail with 3000 by 3000 pixel master artwork in the ID3v2.4 APIC frame.",
      },
      {
        id: "deezer",
        provider: "Deezer & Songlink",
        action: "Tempo and genre check",
        outcome: "enriched",
        outcomeLabel: "128 BPM",
        confidenceDelta: 6,
        fieldsPopulated: ["TBPM (128)", "GENRE (Electronic)"],
        detail:
          "Added 128 BPM tempo frame and verified electronic genre taxonomy.",
      },
      {
        id: "write",
        provider: "FFmpeg Copy",
        action: "Write ID3v2.4 header",
        outcome: "preserved",
        outcomeLabel: "Zero loss",
        confidenceDelta: 0,
        fieldsPopulated: ["MPEG frames untouched"],
        detail:
          "Copied compressed MP3 audio frames bit exact while updating only the ID3v2.4 header.",
      },
    ],
  },
  {
    id: "raw-wav",
    shortLabel: "24 bit WAV",
    filename: "Kraftwerk - The Robots.wav",
    format: "WAV",
    streamSpec: "24 bit · 96.0 kHz · PCM",
    duration: "6:11",
    artworkTheme: "green",
    artworkCode: "KW78",
    initialTags: {
      title: "Missing (RIFF PCM)",
      artist: "Missing (RIFF PCM)",
      album: "Missing",
      year: "Missing",
      isrc: "Missing",
      bpm: "Missing",
      artwork: "Unsupported in raw WAV",
    },
    missingFields: ["All Vorbis Tags", "Cover Art", "Lossless FLAC Container"],
    resolvedTags: {
      title: "The Robots",
      artist: "Kraftwerk",
      albumArtist: "Kraftwerk",
      album: "The Man Machine",
      year: "1978",
      isrc: "DEK127800010",
      bpm: "114",
      mbid: "c78f4d91-3e84-49b6-910e",
      artwork: "3000 × 3000 px JPEG",
      tagStandard: "FLAC Level 8 + Vorbis Comments",
    },
    compoundRuleNote:
      "Uncompressed RIFF WAV encodes to bit exact FLAC Level 8 before embedding Vorbis tags and 3000px artwork.",
    stages: [
      {
        id: "scan",
        provider: "Library Auditor",
        action: "Detect RIFF WAV master",
        outcome: "matched",
        outcomeLabel: "WAV to FLAC",
        confidenceDelta: 24,
        fieldsPopulated: ["PCM 24 bit / 96 kHz verified"],
        detail:
          "Identified uncompressed RIFF WAV stream lacking cover art blocks and multi value Vorbis support.",
      },
      {
        id: "acoustid",
        provider: "Chromaprint",
        action: "Acoustic fingerprint lookup",
        outcome: "matched",
        outcomeLabel: "Master hit",
        confidenceDelta: 33,
        fieldsPopulated: ["MUSICBRAINZ_TRACKID"],
        detail:
          "Verified 6:11 studio master against the AcoustID reference fingerprint database.",
      },
      {
        id: "musicbrainz",
        provider: "MusicBrainz",
        action: "Release and ISRC lookup",
        outcome: "enriched",
        outcomeLabel: "ISRC + Album",
        confidenceDelta: 25,
        fieldsPopulated: ["TITLE", "ARTIST", "ALBUM", "DATE", "ISRC"],
        detail:
          "Matched 1978 Kling Klang and Capitol release metadata with verified ISRC code.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Master artwork fetch",
        outcome: "enriched",
        outcomeLabel: "3000px art",
        confidenceDelta: 11,
        fieldsPopulated: ["PICTURE (3000px)"],
        detail:
          "Fetched square 3000 by 3000 pixel master sleeve for FLAC picture block embedding.",
      },
      {
        id: "deezer",
        provider: "Deezer & Songlink",
        action: "Tempo and catalog check",
        outcome: "enriched",
        outcomeLabel: "114 BPM",
        confidenceDelta: 5,
        fieldsPopulated: ["BPM (114)", "GENRE (Electronic)"],
        detail:
          "Populated verified tempo and cross checked Discogs and Songlink catalog entries.",
      },
      {
        id: "write",
        provider: "FFmpeg FLAC",
        action: "Encode Level 8 and tag",
        outcome: "preserved",
        outcomeLabel: "24/96 FLAC",
        confidenceDelta: 0,
        fieldsPopulated: ["Lossless FLAC (~42% smaller)", "Source WAV kept safe"],
        detail:
          "Encoded bit exact 24 bit 96 kHz FLAC with Vorbis metadata and cover art while retaining the original WAV.",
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
    artworkSupport: "Picture Block up to 3000 px",
    streamWriteMode: "FFmpeg stream copy (zero reencode)",
    writtenFields: "TITLE, ARTIST, ALBUMARTIST, ALBUM, DATE, ISRC, BPM, MBID, GENRE",
  },
  {
    format: "MP3",
    extensions: ".mp3",
    category: "lossy",
    tagStandard: "ID3v2.4 UTF8",
    artworkSupport: "APIC Front Cover (JPEG or PNG)",
    streamWriteMode: "FFmpeg stream copy (zero frame loss)",
    writtenFields: "TIT2, TPE1, TPE2, TALB, TDRC, TSRC, TBPM, TCON, TXXX:MBID",
  },
  {
    format: "WAV",
    extensions: ".wav · .wave",
    category: "uncompressed",
    tagStandard: "RIFF INFO to FLAC Vorbis",
    artworkSupport: "Embedded after FLAC conversion",
    streamWriteMode: "Bit exact FFmpeg FLAC (Levels 0 to 12)",
    writtenFields: "Full Vorbis Comment set plus optional source WAV retention",
  },
  {
    format: "AIFF",
    extensions: ".aiff · .aif",
    category: "uncompressed",
    tagStandard: "ID3 Chunk to FLAC Vorbis",
    artworkSupport: "Embedded after FLAC conversion",
    streamWriteMode: "Bit exact FFmpeg FLAC (Levels 0 to 12)",
    writtenFields: "Full Vorbis Comment set plus PCM bit depth preservation",
  },
];

export const CORE_CAPABILITIES: CapabilityItem[] = [
  {
    number: "01",
    title: "Library scanner and completeness auditor",
    summary:
      "Index local directories across FLAC, MP3, WAV, and AIFF in seconds. Surface missing core tags, placeholder strings, and blurry covers below your pixel threshold.",
    specLine: "Recursive folder scan · Placeholder detection · Cover pixel audit",
    actionLabel: "Open library scanner",
    targetTab: "scan",
    loadDemo: true,
    featured: true,
  },
  {
    number: "02",
    title: "Six provider waterfall metadata injector",
    summary:
      "Resolve tracks across Chromaprint, MusicBrainz, Apple iTunes, Deezer, Spotify, Discogs, and Songlink. Score every candidate with fuzzy token matching and duration guards.",
    specLine: "Confidence gate · 3000px iTunes master art · Zero write dry run",
    actionLabel: "Open waterfall injector",
    targetTab: "inject",
    loadDemo: true,
    featured: true,
  },
  {
    number: "03",
    title: "Compound artist preservation",
    summary:
      "Separate collaborating artists into clean multi value tags while protecting 36 canonical band names including Earth, Wind & Fire, AC/DC, and Simon & Garfunkel.",
    specLine: "Multi value Vorbis credits · 36 band exception table · Filename fallback",
    actionLabel: "Test in studio",
    targetTab: "scan",
    loadDemo: true,
  },
  {
    number: "04",
    title: "Track inspector and acoustic fingerprinting",
    summary:
      "Examine exact bit depth, sample rate, channel count, complete Vorbis and ID3v2.4 header tables, Chromaprint waveform hashes, and full screen cover artwork.",
    specLine: "Header inspection · Artwork lightbox · On demand Chromaprint hash",
    actionLabel: "Open track inspector",
    targetTab: "inspect",
    loadDemo: true,
  },
  {
    number: "05",
    title: "WAV to FLAC lossless studio",
    summary:
      "Convert uncompressed WAV and AIFF masters to bit exact FLAC using FFmpeg compression levels 0 to 12 with source file retention and automatic metadata tagging.",
    specLine: "FFmpeg FLAC levels 0 to 12 · Bit depth preserved · Auto tag pipeline",
    actionLabel: "Open WAV converter",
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
      modeLabel: "Dry run preview",
      diskImpact: "0 bytes modified on disk",
      audioStreamPolicy: "Read only inspection and provider diff simulation",
      commandPreview:
        "injector --dry-run --threshold 0.70 --art-min-px 1000 ./demo-library",
      safeguards: [
        { label: "File writes", value: "Disabled (diff report only)" },
        { label: "Confidence gate", value: "Skips matches below 70%" },
        { label: "Duration guard", value: "Rejects candidates over 10s delta" },
        { label: "Existing tags", value: "Protected unless overwrite is enabled" },
      ],
    };
  }

  return {
    modeLabel: "Live stream copy",
    diskImpact: "Metadata header updated · PCM audio untouched",
    audioStreamPolicy: "FFmpeg -c:a copy guarantees bit exact audio preservation",
    commandPreview:
      "ffmpeg -i track.flac -i cover_3000.jpg -map 0:a -map 1:v -c:a copy -c:v mjpeg out.flac",
    safeguards: [
      { label: "Audio reencoding", value: "Never (stream pass through)" },
      { label: "Atomic swap", value: "Writes verified temp file before replace" },
      { label: "WAV source safety", value: "Original master kept by default" },
      { label: "Artwork floor", value: "Only upgrades covers at least 1000px" },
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
