import path from "node:path";
import { UPLOAD_FOLDER_PREFIX } from "./uploads";

export const PLACEHOLDER_TAG_VALUES = new Set<string>([
  "unknown",
  "unknown album",
  "unknown artist",
  "unknown title",
  "untitled",
  "none",
  "null",
  "no album",
  "no artist",
  "placeholder",
]);

export const CORE_TAGS = ["TITLE", "ARTIST", "ALBUM"] as const;
export const RECOMMENDED_TAGS = ["TRACKNUMBER", "DATE", "GENRE"] as const;
export const SUPPORTED_EXTENSIONS = new Set<string>([
  ".flac",
  ".mp3",
  ".wav",
  ".wave",
  ".aiff",
  ".aif",
]);

export const COMPOUND_ARTISTS: string[] = [
  "crosby, stills, nash & young",
  "crosby, stills & nash",
  "earth, wind & fire",
  "tyler, the creator",
  "blood, sweat & tears",
  "emerson, lake & palmer",
  "huey lewis and the news",
  "huey lewis & the news",
  "tom petty and the heartbreakers",
  "tom petty & the heartbreakers",
  "bob marley & the wailers",
  "bob marley and the wailers",
  "florence + the machine",
  "florence and the machine",
  "marina and the diamonds",
  "kc and the sunshine band",
  "kc & the sunshine band",
  "joan jett & the blackhearts",
  "joan jett and the blackhearts",
  "sly & the family stone",
  "sly and the family stone",
  "gladys knight & the pips",
  "gladys knight and the pips",
  "echo & the bunnymen",
  "echo and the bunnymen",
  "siouxsie and the banshees",
  "siouxsie & the banshees",
  "captain & tennille",
  "peaches & herb",
  "brooks & dunn",
  "dan + shay",
  "king gizzard & the lizard wizard",
  "king gizzard and the lizard wizard",
  "above & beyond",
  "simon & garfunkel",
  "hall & oates",
  "kool & the gang",
  "ac/dc",
].sort((a, b) => b.length - a.length);

const SPLIT_ARTISTS_RE =
  /;\s*|\s+\/\s+|\s*,\s*|\s+(?:feat\.|ft\.|featuring|with|&(?!\s+(?:sons|co|company|friends|his|her)\b)|\+|vs\.?|[xX])\s+/i;

const GENERIC_DIRS = new Set<string>([
  "fixtures",
  "tests",
  "test",
  "music",
  "flac",
  "audio",
  "downloads",
  "desktop",
  "documents",
  "temp",
  "tmp",
  "source",
  "src",
  "bin",
  "demo-library",
  "uploads",
  "applet",
]);

export interface FilenameHints {
  title: string | null;
  artist: string | null;
  album: string | null;
  track_number: string | null;
  candidate_duration?: number | null;
  duration?: number | null;
}

export interface TrackMetadataCandidate {
  title: string;
  artist: string;
  artists?: string[];
  album: string;
  album_artist?: string | null;
  track_number?: string | null;
  track_total?: string | null;
  disc_number?: string | null;
  disc_total?: string | null;
  date?: string | null;
  year?: string | null;
  genre: string[];
  isrc?: string | null;
  barcode?: string | null;
  label?: string | null;
  copyright?: string | null;
  composer?: string | null;
  bpm?: number | null;
  explicit?: boolean | null;
  acoustid_id?: string | null;
  musicbrainz_trackid?: string | null;
  musicbrainz_albumid?: string | null;
  musicbrainz_artistid?: string | null;
  cover_art_url?: string | null;
  cover_art_width?: number | null;
  cover_art_height?: number | null;
  confidence_score: number;
  source_provider: string;
  /** "link" when the user pointed at this exact track, otherwise a text search result. */
  matched_by?: "search" | "link";
  /** True when the provider listed the artists separately instead of as one credit. */
  artists_from_source?: boolean;
  duration_seconds?: number | null;
  extra_tags?: Record<string, string>;
  vorbis_comments?: Record<string, string[]>;
  id3_frames?: Record<string, unknown>;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function dedupeNames(names: string[]): string[] {
  const seen = new Set<string>();
  return names
    .map((name) => String(name).trim())
    .filter((name) => {
      const lower = name.toLowerCase();
      if (!name || seen.has(lower)) return false;
      seen.add(lower);
      return true;
    });
}

/** Several stored values are already separated, so only a single credit needs splitting. */
export function readArtistValues(values: string[]): string[] {
  return values.length > 1 ? dedupeNames(values) : splitArtists(values);
}

export function splitArtists(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    const collected: string[] = [];
    for (const item of raw) {
      collected.push(...splitArtists(item));
    }
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const r of collected) {
      const lower = r.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        deduped.push(r);
      }
    }
    return deduped;
  }

  let text = String(raw).trim();
  if (!text) return [];

  const placeholders = new Map<string, string>();
  COMPOUND_ARTISTS.forEach((compound, i) => {
    const pattern = new RegExp(escapeRegExp(compound), "gi");
    text = text.replace(pattern, (matched) => {
      const token = `__COMPOUND_${i}_${placeholders.size}__`;
      placeholders.set(token, matched);
      return token;
    });
  });

  const parts = text
    .split(SPLIT_ARTISTS_RE)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return [String(raw).trim()];
  }

  const restored = parts
    .map((part) => {
      let current = part;
      for (const [token, original] of placeholders.entries()) {
        current = current.replaceAll(token, original);
      }
      return current.trim();
    })
    .filter(Boolean);

  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const item of restored) {
    const lower = item.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      deduped.push(item);
    }
  }
  return deduped;
}

export function resolveAlbumName(
  album: string | null | undefined,
  title?: string | null,
  isSingle: boolean = false,
  totalTracks?: number | string | null
): string {
  const cleanAlbum = album != null ? String(album).trim() : "";
  const cleanTitle = title != null ? String(title).trim() : "";

  const albumLower = cleanAlbum.toLowerCase().replace(/^["']+|["']+$/g, "");
  const titleLower = cleanTitle.toLowerCase().replace(/^["']+|["']+$/g, "");

  const isPlaceholder = !albumLower || PLACEHOLDER_TAG_VALUES.has(albumLower);
  const isSingleMarker = ["single", "the single", "(single)", "- single", "[single]"].includes(
    albumLower
  );

  let isSingleByTracks = false;
  if (totalTracks != null) {
    const parsed = Number.parseInt(String(totalTracks).split("/")[0].trim(), 10);
    if (!Number.isNaN(parsed)) {
      isSingleByTracks = parsed === 1;
    }
  }

  const hasValidTitle = Boolean(cleanTitle) && !PLACEHOLDER_TAG_VALUES.has(titleLower);
  const hasValidAlbum = Boolean(cleanAlbum) && !isPlaceholder && !isSingleMarker;

  const isMarkedSingle = (name: string) => name.endsWith(" - single") || name.endsWith(" (single)");

  if (hasValidAlbum) {
    const isTitleTrackSingle = (isSingle || isSingleByTracks) && albumLower === titleLower;
    return isTitleTrackSingle && !isMarkedSingle(albumLower)
      ? `${cleanAlbum} - Single`
      : cleanAlbum;
  }
  if (hasValidTitle) {
    return isMarkedSingle(titleLower) ? cleanTitle : `${cleanTitle} - Single`;
  }
  return "Unknown Album";
}

function inferAlbumFromParent(filePath: string, result: FilenameHints): void {
  const parentPath = path.dirname(filePath);
  const parentName = path.basename(parentPath).trim();
  const grandparentName = path.basename(path.dirname(parentPath)).trim();

  if (parentName.includes(" - ")) {
    const idx = parentName.indexOf(" - ");
    const left = parentName.slice(0, idx).trim();
    const right = parentName.slice(idx + 3).trim();
    if (!result.artist && left) result.artist = left;
    if (!result.album && right) result.album = right;
    return;
  }

  if (
    !parentName ||
    GENERIC_DIRS.has(parentName.toLowerCase()) ||
    parentName.startsWith(UPLOAD_FOLDER_PREFIX)
  ) {
    return;
  }

  if (!result.album) {
    result.album = parentName;
  }
  if (!result.artist && grandparentName && !GENERIC_DIRS.has(grandparentName.toLowerCase())) {
    result.artist = grandparentName;
  }
}

export function parseFilenameMetadata(filePath: string): FilenameHints {
  const parsed = path.parse(filePath);
  const stem = parsed.name.trim();
  const cleanedStem = stem.replace(/_+/g, " ").replace(/\s+/g, " ").trim();

  const result: FilenameHints = {
    title: null,
    artist: null,
    album: null,
    track_number: null,
  };

  let match = cleanedStem.match(/^(\d{1,3})[\s.\-_]+([^-]+)-([^-]+)$/);
  if (match) {
    result.track_number = match[1].replace(/^0+/, "") || "1";
    result.artist = match[2].trim();
    result.title = match[3].trim();
    inferAlbumFromParent(filePath, result);
    return result;
  }

  match = cleanedStem.match(/^([^-]+)-([^-]+)$/);
  if (match) {
    const first = match[1].trim();
    const second = match[2].trim();
    if (/^\d+$/.test(first)) {
      result.track_number = first.replace(/^0+/, "") || "1";
      result.title = second;
    } else {
      result.artist = first;
      result.title = second;
    }
    inferAlbumFromParent(filePath, result);
    return result;
  }

  match = cleanedStem.match(/^(\d{1,3})[\s.\-_]+(.*)$/);
  if (match) {
    result.track_number = match[1].replace(/^0+/, "") || "1";
    result.title = match[2].trim();
    inferAlbumFromParent(filePath, result);
    return result;
  }

  result.title = cleanedStem;
  inferAlbumFromParent(filePath, result);
  return result;
}

function normalizeTokens(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function levenshteinRatio(a: string, b: string): number {
  if (a === b) return 100;
  if (!a.length || !b.length) return 0;

  const m = a.length;
  const n = b.length;
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  const dist = prev[n];
  return ((Math.max(m, n) - dist) / Math.max(m, n)) * 100;
}

export function tokenSortRatio(a: string, b: string): number {
  const sortedA = normalizeTokens(a).sort().join(" ");
  const sortedB = normalizeTokens(b).sort().join(" ");
  return levenshteinRatio(sortedA, sortedB);
}

export function tokenSetRatio(a: string, b: string): number {
  const setA = new Set(normalizeTokens(a));
  const setB = new Set(normalizeTokens(b));
  const intersection: string[] = [];
  const diffA: string[] = [];
  const diffB: string[] = [];

  for (const t of setA) {
    if (setB.has(t)) intersection.push(t);
    else diffA.push(t);
  }
  for (const t of setB) {
    if (!setA.has(t)) diffB.push(t);
  }

  intersection.sort();
  diffA.sort();
  diffB.sort();

  const interStr = intersection.join(" ");
  const combA = [interStr, ...diffA].filter(Boolean).join(" ");
  const combB = [interStr, ...diffB].filter(Boolean).join(" ");

  return Math.max(
    levenshteinRatio(interStr, combA),
    levenshteinRatio(interStr, combB),
    levenshteinRatio(combA, combB)
  );
}

export function detectMissingFields(existingTags: Record<string, string[]>): string[] {
  const missing: string[] = [];
  const allChecked = [...CORE_TAGS, ...RECOMMENDED_TAGS];

  for (const tag of allChecked) {
    const vals = existingTags[tag];
    if (!vals || vals.length === 0) {
      if (tag === "DATE" && existingTags.YEAR && existingTags.YEAR.length > 0) {
        continue;
      }
      missing.push(tag);
      continue;
    }

    const cleanVals = vals
      .map((v) => String(v).trim())
      .filter((v) => v && !PLACEHOLDER_TAG_VALUES.has(v.toLowerCase()));
    if (cleanVals.length === 0) {
      missing.push(tag);
    }
  }

  return missing.sort();
}

// Below this title or artist similarity a text search result is a different recording.
const MIN_FIELD_SIMILARITY = 0.6;
const MISMATCH_SCORE_CAP = 0.5;

// Notes that differ between stores without naming another recording.
const TITLE_NOTE_RE =
  /\s*[([](?:feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]]|\s*[([][^)\]]*\bremaster(?:ed)?\b[^)\]]*[)\]]|\s+-\s+(?:\d{4}\s+)?remaster(?:ed)?\b.*$|\s+(?:feat\.|ft\.|featuring)\s.*$/gi;

function titleSimilarity(left: string, right: string): number {
  const clean = (title: string) => title.replace(TITLE_NOTE_RE, "").trim();
  return tokenSortRatio(clean(left), clean(right)) / 100.0;
}

function artistSimilarity(candidate: TrackMetadataCandidate, artist: string): number {
  const names = [candidate.artist, ...(candidate.artists || [])];
  const credits = [artist, ...splitArtists(artist)];
  return Math.max(
    ...names.flatMap((name) => credits.map((credit) => tokenSortRatio(name, credit) / 100.0))
  );
}

function isSameRecording(left: TrackMetadataCandidate, right: TrackMetadataCandidate): boolean {
  if (left.isrc && right.isrc && left.isrc.toUpperCase() === right.isrc.toUpperCase()) return true;
  if (left.musicbrainz_trackid && left.musicbrainz_trackid === right.musicbrainz_trackid) {
    return true;
  }
  return (
    titleSimilarity(left.title, right.title) >= MIN_FIELD_SIMILARITY &&
    artistSimilarity(left, right.artist) >= MIN_FIELD_SIMILARITY
  );
}

function hasBetterArtists(merged: TrackMetadataCandidate, cand: TrackMetadataCandidate): boolean {
  const current = merged.artists || [];
  const proposed = cand.artists || [];
  if (cand.artists_from_source && !merged.artists_from_source) {
    const credit = merged.artist.trim().toLowerCase();
    // The provider confirms that this credit is one act, such as "Mumford & Sons".
    if (proposed.some((name) => name.toLowerCase() === credit)) return true;
  }
  if (merged.artists_from_source && !cand.artists_from_source) return false;
  return proposed.length > current.length;
}

export function calculateConfidence(
  candidate: TrackMetadataCandidate,
  fileDuration: number,
  hints: Partial<FilenameHints>
): number {
  const candTitleLower = candidate.title.trim().toLowerCase();
  const candArtistLower = candidate.artist.trim().toLowerCase();
  if (["unknown", "unknown title", "untitled", ""].includes(candTitleLower)) return 0.0;
  if (["unknown", "unknown artist", ""].includes(candArtistLower)) return 0.0;

  const hintTitle = String(hints.title || "").trim().toLowerCase();
  const hintArtist = String(hints.artist || "").trim().toLowerCase();
  const hintAlbum = String(hints.album || "").trim().toLowerCase();

  let baseScore: number;

  // An ISRC or MusicBrainz ID on a text search result only describes what that search returned,
  // so it says nothing about whether the result matches this file.
  if (candidate.matched_by === "link") {
    baseScore = Math.max(0.9, candidate.confidence_score || 0);
    if (hintTitle && hintArtist) {
      const titleSim = tokenSortRatio(candidate.title, hintTitle) / 100.0;
      const artistSim = tokenSortRatio(candidate.artist, hintArtist) / 100.0;
      if (titleSim < 0.15 && artistSim < 0.15) {
        baseScore = 0.2;
      }
    }
  } else if (hintTitle && hintArtist) {
    const titleSim = titleSimilarity(candidate.title, hintTitle);
    const artistSim = artistSimilarity(candidate, hintArtist);
    const albumSim = hintAlbum ? tokenSortRatio(candidate.album, hintAlbum) / 100.0 : 0.8;
    baseScore = 0.5 * titleSim + 0.35 * artistSim + 0.15 * albumSim;
    if (Math.min(titleSim, artistSim) < MIN_FIELD_SIMILARITY) {
      baseScore = Math.min(baseScore, MISMATCH_SCORE_CAP);
    }
  } else if (hintTitle) {
    const candCombined = `${candidate.artist} ${candidate.title}`;
    const stemSim = tokenSetRatio(candCombined, hintTitle) / 100.0;
    const titleSim = tokenSortRatio(candidate.title, hintTitle) / 100.0;
    baseScore = Math.max(stemSim, titleSim * 0.9);
  } else if (hintArtist) {
    baseScore = (tokenSortRatio(candidate.artist, hintArtist) / 100.0) * 0.8;
  } else {
    baseScore = candidate.confidence_score > 0 ? Math.max(0.75, candidate.confidence_score) : 0.5;
  }

  const candidateDur = candidate.duration_seconds ?? hints.candidate_duration ?? hints.duration;
  if (candidateDur && fileDuration > 15) {
    // Skip duration penalty on clips under 15s.
    const delta = Math.abs(Number(fileDuration) - Number(candidateDur));
    if (delta <= 3.0) {
      baseScore = Math.min(1.0, baseScore + 0.05);
    } else {
      const penalty = Math.min(0.4, (delta - 3.0) / 20.0);
      baseScore -= penalty;
    }
  }

  return Math.round(Math.min(1.0, Math.max(0.0, baseScore)) * 1000) / 1000;
}

export function verifyArtworkCandidate(
  merged: TrackMetadataCandidate,
  cand: TrackMetadataCandidate
): boolean {
  if (merged.isrc && cand.isrc && merged.isrc.toUpperCase() === cand.isrc.toUpperCase()) {
    return true;
  }
  const artistSim = tokenSortRatio(merged.artist, cand.artist) / 100.0;
  const titleSim = tokenSortRatio(merged.title, cand.title) / 100.0;
  return artistSim >= 0.6 && titleSim >= 0.6;
}

export function aggregateCandidates(
  candidates: TrackMetadataCandidate[],
  fileDuration: number,
  hints: Partial<FilenameHints>,
  confidenceThreshold: number = 0.7
): TrackMetadataCandidate | null {
  if (!candidates.length) return null;

  const scored = candidates
    .map((cand) => {
      const fromSource = Boolean(cand.artists && cand.artists.length > 0);
      const normalizedArtists = fromSource
        ? dedupeNames(cand.artists || [])
        : splitArtists(cand.artist);
      const copy: TrackMetadataCandidate = {
        ...cand,
        artists: normalizedArtists,
        artists_from_source: fromSource,
        genre: [...(cand.genre || [])],
        extra_tags: { ...(cand.extra_tags || {}) },
      };
      const score = calculateConfidence(copy, fileDuration, hints);
      copy.confidence_score = score;
      return { score, cand: copy };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best || best.score < confidenceThreshold) {
    return null;
  }

  const merged: TrackMetadataCandidate = {
    ...best.cand,
    artists: [...(best.cand.artists || splitArtists(best.cand.artist))],
    genre: [...(best.cand.genre || [])],
    extra_tags: { ...(best.cand.extra_tags || {}) },
  };

  const related = scored
    .slice(1)
    .filter(({ score, cand }) => score >= confidenceThreshold && isSameRecording(best.cand, cand));

  for (const { cand } of related) {
    const mergedAlbumLower = merged.album.trim().toLowerCase();
    if (["unknown album", "unknown", "untitled", ""].includes(mergedAlbumLower)) {
      if (
        cand.album &&
        !["unknown album", "unknown", "untitled", ""].includes(cand.album.trim().toLowerCase())
      ) {
        merged.album = cand.album;
        if (
          cand.album_artist &&
          !["unknown", "unknown artist", ""].includes(cand.album_artist.trim().toLowerCase())
        ) {
          merged.album_artist = cand.album_artist;
        }
      }
    }

    const mergedArtistLower = merged.artist.trim().toLowerCase();
    if (["unknown artist", "unknown", ""].includes(mergedArtistLower)) {
      if (cand.artist && !["unknown artist", "unknown", ""].includes(cand.artist.trim().toLowerCase())) {
        merged.artist = cand.artist;
        merged.artists = cand.artists;
        merged.artists_from_source = cand.artists_from_source;
      }
    } else if (hasBetterArtists(merged, cand)) {
      merged.artists = cand.artists;
      merged.artists_from_source = cand.artists_from_source;
    }

    if (!merged.isrc && cand.isrc) merged.isrc = cand.isrc;
    if (merged.bpm == null && cand.bpm != null) merged.bpm = cand.bpm;
    if (merged.explicit == null && cand.explicit != null) merged.explicit = cand.explicit;
    if ((!merged.genre || merged.genre.length === 0) && cand.genre?.length) {
      merged.genre = [...cand.genre];
    }
    if (!merged.track_number && cand.track_number) merged.track_number = cand.track_number;
    if (!merged.track_total && cand.track_total) merged.track_total = cand.track_total;
    if (!merged.disc_number && cand.disc_number) merged.disc_number = cand.disc_number;
    if (!merged.disc_total && cand.disc_total) merged.disc_total = cand.disc_total;
    if (!merged.musicbrainz_trackid && cand.musicbrainz_trackid) {
      merged.musicbrainz_trackid = cand.musicbrainz_trackid;
    }
    if (!merged.musicbrainz_albumid && cand.musicbrainz_albumid) {
      merged.musicbrainz_albumid = cand.musicbrainz_albumid;
    }
    if (!merged.musicbrainz_artistid && cand.musicbrainz_artistid) {
      merged.musicbrainz_artistid = cand.musicbrainz_artistid;
    }
    if (!merged.acoustid_id && cand.acoustid_id) merged.acoustid_id = cand.acoustid_id;
    if (!merged.date && cand.date) merged.date = cand.date;
    if (!merged.label && cand.label) merged.label = cand.label;
    if (!merged.barcode && cand.barcode) merged.barcode = cand.barcode;
    if (!merged.composer && cand.composer) merged.composer = cand.composer;
    if (!merged.copyright && cand.copyright) merged.copyright = cand.copyright;
  }

  let bestArtUrl = merged.cover_art_url || null;
  let bestRes = (merged.cover_art_width || 0) * (merged.cover_art_height || 0);

  for (const { cand } of scored) {
    if (!cand.cover_art_url) continue;
    if (!verifyArtworkCandidate(merged, cand)) continue;
    const res = (cand.cover_art_width || 0) * (cand.cover_art_height || 0);
    if (res > bestRes || !bestArtUrl) {
      bestArtUrl = cand.cover_art_url;
      bestRes = res;
      merged.cover_art_url = cand.cover_art_url;
      merged.cover_art_width = cand.cover_art_width;
      merged.cover_art_height = cand.cover_art_height;
    }
  }

  merged.album = resolveAlbumName(merged.album, merged.title, false, merged.track_total);
  if (merged.date && merged.date.length >= 4 && /^\d{4}/.test(merged.date)) {
    merged.year = merged.date.slice(0, 4);
  }
  merged.confidence_score = best.score;
  merged.vorbis_comments = toVorbisComments(merged);
  merged.id3_frames = toId3Dict(merged);

  return merged;
}

export function toVorbisComments(meta: TrackMetadataCandidate): Record<string, string[]> {
  const comments: Record<string, string[]> = {};
  const addTag = (key: string, val?: string | null) => {
    if (val != null && String(val).trim()) {
      comments[key.toUpperCase()] = [String(val).trim()];
    }
  };
  const addMultiTag = (key: string, vals?: string[]) => {
    if (!vals?.length) return;
    const seen = new Set<string>();
    const clean: string[] = [];
    for (const v of vals) {
      const s = String(v).trim();
      if (s && !seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        clean.push(s);
      }
    }
    if (clean.length) comments[key.toUpperCase()] = clean;
  };

  const artistList = meta.artists?.length ? meta.artists : splitArtists(meta.artist);
  const primaryArtist = artistList[0] || meta.artist;

  addTag("TITLE", meta.title);
  addMultiTag("ARTIST", artistList.length ? artistList : [meta.artist]);
  addTag("ALBUM", meta.album);
  addTag("ALBUMARTIST", meta.album_artist || primaryArtist);
  addTag("TRACKNUMBER", meta.track_number);
  addTag("TRACKTOTAL", meta.track_total);
  addTag("DISCNUMBER", meta.disc_number);
  addTag("DISCTOTAL", meta.disc_total);

  if (meta.date) {
    addTag("DATE", meta.date);
    if (meta.date.length >= 4 && /^\d{4}/.test(meta.date)) {
      addTag("YEAR", meta.date.slice(0, 4));
    }
  } else if (meta.year) {
    addTag("DATE", meta.year);
    addTag("YEAR", meta.year);
  }

  addMultiTag("GENRE", meta.genre);
  addTag("ISRC", meta.isrc);
  addTag("BARCODE", meta.barcode);
  addTag("ORGANIZATION", meta.label);
  addTag("LABEL", meta.label);
  addTag("COPYRIGHT", meta.copyright);
  addTag("COMPOSER", meta.composer);

  if (meta.bpm != null) {
    const formatted = meta.bpm % 1 !== 0 ? meta.bpm.toFixed(1) : String(Math.round(meta.bpm));
    addTag("BPM", formatted);
  }
  if (meta.explicit != null) {
    addTag("ITUNESADVISORY", meta.explicit ? "1" : "2");
  }
  addTag("ACOUSTID_ID", meta.acoustid_id);
  addTag("MUSICBRAINZ_TRACKID", meta.musicbrainz_trackid);
  addTag("MUSICBRAINZ_ALBUMID", meta.musicbrainz_albumid);
  addTag("MUSICBRAINZ_ARTISTID", meta.musicbrainz_artistid);

  return comments;
}

export function toId3Dict(meta: TrackMetadataCandidate): Record<string, unknown> {
  const frames: Record<string, unknown> = {};
  const artistList = meta.artists?.length ? meta.artists : splitArtists(meta.artist);
  const primaryArtist = artistList[0] || meta.artist;

  frames.TIT2 = meta.title;
  frames.TPE1 = artistList.length ? artistList : [meta.artist];
  frames.TALB = meta.album;
  frames.TPE2 = meta.album_artist || primaryArtist;

  if (meta.track_number) {
    frames.TRCK = meta.track_total
      ? `${meta.track_number}/${meta.track_total}`
      : String(meta.track_number);
  }
  if (meta.disc_number) {
    frames.TPOS = meta.disc_total
      ? `${meta.disc_number}/${meta.disc_total}`
      : String(meta.disc_number);
  }
  if (meta.date) frames.TDRC = meta.date;
  else if (meta.year) frames.TDRC = meta.year;
  if (meta.genre?.length) frames.TCON = meta.genre;
  if (meta.isrc) frames.TSRC = meta.isrc;
  if (meta.copyright) frames.TCOP = meta.copyright;
  if (meta.composer) frames.TCOM = meta.composer;
  if (meta.label) frames.TPUB = meta.label;
  if (meta.bpm != null) {
    frames.TBPM = meta.bpm % 1 !== 0 ? meta.bpm.toFixed(1) : String(Math.round(meta.bpm));
  }

  const txxx: Record<string, string> = {};
  if (meta.musicbrainz_trackid) txxx["MusicBrainz Track Id"] = meta.musicbrainz_trackid;
  if (meta.musicbrainz_albumid) txxx["MusicBrainz Album Id"] = meta.musicbrainz_albumid;
  if (meta.musicbrainz_artistid) txxx["MusicBrainz Artist Id"] = meta.musicbrainz_artistid;
  if (meta.acoustid_id) txxx["Acoustid Id"] = meta.acoustid_id;
  if (meta.barcode) txxx.BARCODE = meta.barcode;
  if (meta.explicit != null) txxx.ITUNESADVISORY = meta.explicit ? "1" : "2";
  frames.TXXX = txxx;

  return frames;
}
