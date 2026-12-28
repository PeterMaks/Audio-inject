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
  title: string;
  summary: string;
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

export const PROBLEM_SOLUTIONS: ProblemSolutionPair[] = [
  {
    id: "missing-tags",
    problemTitle: "Blank tags and cryptic filenames",
    problemDetail:
      "Ripped and downloaded albums often have no album, year, ISRC or BPM.",
    solutionTitle: "Identified by sound",
    solutionDetail:
      "Chromaprint fingerprints the audio to find the recording. A match with the wrong length scores lower.",
  },
  {
    id: "blurry-covers",
    problemTitle: "Small, blurry covers",
    problemDetail:
      "Older rippers embed 300px covers that look pixelated on current screens.",
    solutionTitle: "Covers up to 3000px",
    solutionDetail:
      "Requests the 3000 by 3000 pixel version from Apple and embeds it.",
  },
  {
    id: "compound-bands",
    problemTitle: "Split band names in artist lists",
    problemDetail:
      "Some taggers split Earth, Wind & Fire or Simon & Garfunkel into separate artists.",
    solutionTitle: "Band names stay whole",
    solutionDetail:
      "Guest artists are split out. Known band names are not.",
  },
  {
    id: "raw-wav",
    problemTitle: "WAV files that players cannot tag",
    problemDetail:
      "WAV has no standard way to store cover art or several artists.",
    solutionTitle: "Converted to FLAC, then tagged",
    solutionDetail:
      "FFmpeg converts WAV and AIFF to FLAC. The source file is kept unless you choose to delete it.",
  },
];

export const HOW_IT_WORKS_STEPS: HowItWorksStep[] = [
  {
    step: "01",
    title: "Scan your folders",
    summary:
      "Add FLAC, MP3, WAV or AIFF files in Library.",
    detail:
      "Each file is checked for missing tags, placeholder text and covers below your minimum size.",
  },
  {
    step: "02",
    title: "Preview with a dry run",
    summary:
      "Look up every track without changing any file.",
    detail:
      "Check the match score, ISRC, BPM and label for each track before you write.",
  },
  {
    step: "03",
    title: "Write the tags",
    summary:
      "Add tags and cover art to the files.",
    detail:
      "The audio data is not changed. Each file is read back afterwards to check the tags.",
  },
];

export const ENGINEERING_PROOF: EngineeringProofItem[] = [
  {
    label: "Audio",
    value: "Not re-encoded",
    detail:
      "Only tags and cover art are written to FLAC and MP3 files.",
  },
  {
    label: "Metadata sources",
    value: "7 sources",
    detail:
      "AcoustID, MusicBrainz, Apple iTunes, Deezer, Spotify, Discogs and Songlink.",
  },
  {
    label: "Band names kept whole",
    value: "38 bands",
    detail:
      "Including Earth, Wind & Fire, AC/DC, Tyler, The Creator and Simon & Garfunkel.",
  },
  {
    label: "License",
    value: "MIT",
    detail:
      "Runs on your computer. No account needed.",
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "audio-integrity",
    question: "Does it re-encode my FLAC or MP3 files?",
    answer:
      "No. For FLAC and MP3 files it only writes tags and cover art. The audio data stays the same.",
  },
  {
    id: "api-keys",
    question: "Do I need API keys?",
    answer:
      "No. Apple iTunes, Deezer and MusicBrainz work without a key. Add Spotify, Discogs, AcoustID or Songlink keys in Settings to search those too.",
  },
  {
    id: "dry-run-safety",
    question: "What does a dry run do?",
    answer:
      "It looks up and scores every track and shows the tags it found, but writes nothing. Dry run is off by default, so turn it on before you start.",
  },
  {
    id: "compound-artists",
    question: "Will it split band names like AC/DC?",
    answer:
      "Not the ones it knows. Before it splits artists on commas, slashes or ampersands, it checks a list of 38 names such as Earth, Wind & Fire, AC/DC and Simon & Garfunkel.",
  },
  {
    id: "wav-conversion",
    question: "What happens to my WAV or AIFF files after conversion?",
    answer:
      "They stay where they are, next to the new FLAC files. They are only deleted if you turn on that option.",
  },
  {
    id: "artwork-resolution",
    question: "Can I set a minimum cover size?",
    answer:
      "Yes, in Settings. The default is 600px. Covers smaller than the minimum are replaced when a larger one is found.",
  },
  {
    id: "confidence-gate",
    question: "How does it avoid wrong matches?",
    answer:
      "Each candidate is scored on title, artist, album and length. A length difference over three seconds lowers the score, and anything below your minimum is skipped.",
  },
  {
    id: "privacy-local",
    question: "Are my audio files uploaded?",
    answer:
      "No. Only audio fingerprints and text searches are sent to the music databases.",
  },
];

export const SAMPLE_SCENARIOS: SampleTrackScenario[] = [
  {
    id: "compound-flac",
    shortLabel: "Band name FLAC",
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
    stages: [
      {
        id: "scan",
        provider: "Library scan",
        action: "Audit Vorbis header and filename",
        outcome: "matched",
        outcomeLabel: "5 missing",
        confidenceDelta: 22,
        fieldsPopulated: ["TITLE", "ARTIST"],
        detail:
          "Only title and artist are filled in. Earth, Wind & Fire is read as one name.",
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
          "The fingerprint matches the studio recording, and the length is within 0.4 seconds.",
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
          "Adds the album, the 1978 release date and the ISRC.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Cover art",
        outcome: "enriched",
        outcomeLabel: "3000px art",
        confidenceDelta: 12,
        fieldsPopulated: ["PICTURE (3000px)"],
        detail:
          "Adds the 3000 by 3000 pixel cover.",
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
          "Adds 126 BPM and the explicit flag.",
      },
      {
        id: "write",
        provider: "Tag writer",
        action: "Write tags and cover",
        outcome: "preserved",
        outcomeLabel: "Audio unchanged",
        confidenceDelta: 0,
        fieldsPopulated: ["Audio stream untouched"],
        detail:
          "Writes the Vorbis comments and the cover. The audio is not re-encoded.",
      },
    ],
  },
  {
    id: "minimal-mp3",
    shortLabel: "Bare MP3",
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
      artwork: "300 × 300 px (below 600 px minimum)",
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
    stages: [
      {
        id: "scan",
        provider: "Library scan",
        action: "Audit ID3v2 tags and cover",
        outcome: "matched",
        outcomeLabel: "Small cover",
        confidenceDelta: 20,
        fieldsPopulated: ["Parsed filename query"],
        detail:
          "Reads artist and title from the filename. The 300px cover is below the 600px minimum.",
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
          "The length matches the 4:44 album version, not the 2:46 radio edit.",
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
          "Adds the title, artist, album, 2005 release date and ISRC.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Cover art",
        outcome: "enriched",
        outcomeLabel: "10x upgrade",
        confidenceDelta: 11,
        fieldsPopulated: ["APIC (3000px)"],
        detail:
          "Replaces the 300px cover with a 3000 by 3000 pixel one.",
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
          "Adds 128 BPM and the genre.",
      },
      {
        id: "write",
        provider: "Tag writer",
        action: "Write ID3v2.4 header",
        outcome: "preserved",
        outcomeLabel: "Audio unchanged",
        confidenceDelta: 0,
        fieldsPopulated: ["MPEG frames untouched"],
        detail:
          "Updates only the ID3v2.4 tags. The MP3 audio stays as it was.",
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
    stages: [
      {
        id: "scan",
        provider: "Library scan",
        action: "Detect WAV",
        outcome: "matched",
        outcomeLabel: "WAV to FLAC",
        confidenceDelta: 24,
        fieldsPopulated: ["24 bit, 96 kHz"],
        detail:
          "This WAV has no tags or cover, so it will be converted to FLAC.",
      },
      {
        id: "acoustid",
        provider: "Chromaprint",
        action: "Acoustic fingerprint lookup",
        outcome: "matched",
        outcomeLabel: "ID matched",
        confidenceDelta: 33,
        fieldsPopulated: ["MUSICBRAINZ_TRACKID"],
        detail:
          "The fingerprint matches the 6:11 studio recording.",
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
          "Adds the title, artist, album, 1978 release date and ISRC.",
      },
      {
        id: "itunes",
        provider: "Apple iTunes",
        action: "Cover art",
        outcome: "enriched",
        outcomeLabel: "3000px art",
        confidenceDelta: 11,
        fieldsPopulated: ["PICTURE (3000px)"],
        detail:
          "Fetches the 3000 by 3000 pixel cover.",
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
          "Adds 114 BPM and the genre.",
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
          "Converts to 24 bit, 96 kHz FLAC and adds the tags and cover. The original WAV is kept.",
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
    artworkSupport: "Picture block",
    streamWriteMode: "Tags only, audio unchanged",
    writtenFields: "TITLE, ARTIST, ALBUMARTIST, ALBUM, DATE, ISRC, BPM, MBID, GENRE",
  },
  {
    format: "MP3",
    extensions: ".mp3",
    category: "lossy",
    tagStandard: "ID3v2.4",
    artworkSupport: "APIC front cover",
    streamWriteMode: "Tags only, audio unchanged",
    writtenFields: "TIT2, TPE1, TPE2, TALB, TDRC, TSRC, TBPM, TCON, TXXX:MBID",
  },
  {
    format: "WAV",
    extensions: ".wav, .wave",
    category: "uncompressed",
    tagStandard: "Vorbis comments after conversion",
    artworkSupport: "Added after conversion",
    streamWriteMode: "Converted to FLAC",
    writtenFields: "Same as FLAC",
  },
  {
    format: "AIFF",
    extensions: ".aiff, .aif",
    category: "uncompressed",
    tagStandard: "Vorbis comments after conversion",
    artworkSupport: "Added after conversion",
    streamWriteMode: "Converted to FLAC",
    writtenFields: "Same as FLAC",
  },
];

export const CORE_CAPABILITIES: CapabilityItem[] = [
  {
    title: "Library scan",
    summary:
      "Lists FLAC, MP3, WAV and AIFF files with missing tags, placeholder text or covers below your minimum size.",
    actionLabel: "Open library",
    targetTab: "scan",
    loadDemo: true,
    featured: true,
  },
  {
    title: "Metadata lookup",
    summary:
      "Searches AcoustID, MusicBrainz, Apple iTunes, Deezer, Spotify, Discogs and Songlink, and scores each result against your file.",
    actionLabel: "Inject metadata",
    targetTab: "inject",
    loadDemo: true,
    featured: true,
  },
  {
    title: "Artist splitting",
    summary:
      "Stores each artist as its own tag value, and keeps band names such as Earth, Wind & Fire whole.",
    actionLabel: "Open sample tracks",
    targetTab: "scan",
    loadDemo: true,
  },
  {
    title: "Track inspector",
    summary:
      "Shows bit depth, sample rate, every tag, the cover and the audio fingerprint.",
    actionLabel: "Open track inspector",
    targetTab: "inspect",
    loadDemo: true,
  },
  {
    title: "WAV to FLAC",
    summary:
      "Converts WAV and AIFF to FLAC at compression levels 0 to 12, then tags the new file.",
    actionLabel: "Convert WAV files",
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
      modeLabel: "Dry run",
      diskImpact: "0 bytes modified",
      audioStreamPolicy: "Looks up tags and shows the result",
      commandPreview:
        "flac-meta-injector inject --dry-run --threshold 0.70 ./demo-library",
      safeguards: [
        { label: "File writes", value: "Off" },
        { label: "Match score", value: "Below 70% is skipped" },
        { label: "Track length", value: "Over 3s apart scores lower" },
        { label: "Existing tags", value: "Kept unless overwrite is on" },
      ],
    };
  }

  return {
    modeLabel: "Normal run",
    diskImpact: "Tags and cover written",
    audioStreamPolicy: "Writes tags and cover art, audio unchanged",
    commandPreview:
      "flac-meta-injector inject --threshold 0.70 ./demo-library",
    safeguards: [
      { label: "Audio", value: "Not re-encoded" },
      { label: "After writing", value: "Tags are read back and checked" },
      { label: "WAV source", value: "Kept by default" },
      { label: "Existing cover", value: "Kept if 600px or larger" },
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
