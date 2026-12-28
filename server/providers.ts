import { EnvSettings } from "./settingsStore";
import { TrackMetadataCandidate } from "./metadataLogic";

const FETCH_TIMEOUT_MS = 8000;

function upgradeItunesArtUrl(rawUrl: string | undefined, resolution: number = 3000): string | null {
  if (!rawUrl) return null;
  return rawUrl.replace(/\/\d+x\d+bb\./, `/${resolution}x${resolution}bb.`);
}

async function fetchJson<T>(url: string, headers: Record<string, string> = {}): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        ...headers,
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function lookupAppleItunes(
  title: string,
  artist?: string | null,
  album?: string | null
): Promise<TrackMetadataCandidate[]> {
  const terms = [title, artist, album].filter(Boolean).join(" ");
  if (!terms.trim()) return [];
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    terms
  )}&media=music&entity=song&limit=5`;

  const data = await fetchJson<{ results?: Record<string, unknown>[] }>(url);
  if (!data?.results?.length) return [];

  const results: TrackMetadataCandidate[] = [];
  for (const item of data.results) {
    const trackName = typeof item.trackName === "string" ? item.trackName : "";
    const artistName = typeof item.artistName === "string" ? item.artistName : "";
    if (!trackName || !artistName) continue;

    const releaseDate =
      typeof item.releaseDate === "string" && item.releaseDate.length >= 10
        ? item.releaseDate.slice(0, 10)
        : null;
    const rawArt = typeof item.artworkUrl100 === "string" ? item.artworkUrl100 : undefined;
    const highResArt = upgradeItunesArtUrl(rawArt, 3000);
    const trackTimeMs = typeof item.trackTimeMillis === "number" ? item.trackTimeMillis : null;

    results.push({
      title: trackName,
      artist: artistName,
      album: typeof item.collectionName === "string" ? item.collectionName : "Unknown Album",
      track_number: item.trackNumber != null ? String(item.trackNumber) : null,
      track_total: item.trackCount != null ? String(item.trackCount) : null,
      disc_number: item.discNumber != null ? String(item.discNumber) : null,
      disc_total: item.discCount != null ? String(item.discCount) : null,
      date: releaseDate,
      genre: typeof item.primaryGenreName === "string" ? [item.primaryGenreName] : [],
      explicit: item.trackExplicitness === "explicit",
      cover_art_url: highResArt,
      cover_art_width: highResArt ? 3000 : null,
      cover_art_height: highResArt ? 3000 : null,
      duration_seconds: trackTimeMs ? trackTimeMs / 1000 : null,
      source_provider: "apple_itunes",
      confidence_score: 0.85,
    });
  }
  return results;
}

export async function lookupDeezer(
  title: string,
  artist?: string | null,
  album?: string | null
): Promise<TrackMetadataCandidate[]> {
  const parts = [`track:"${title}"`];
  if (artist) parts.push(`artist:"${artist}"`);
  if (album) parts.push(`album:"${album}"`);
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(parts.join(" "))}&limit=4`;

  const data = await fetchJson<{ data?: Record<string, unknown>[] }>(url);
  if (!data?.data?.length) return [];

  const results: TrackMetadataCandidate[] = [];
  for (const item of data.data.slice(0, 3)) {
    let trackData = item;
    if (item.id) {
      const detail = await fetchJson<Record<string, unknown>>(
        `https://api.deezer.com/track/${item.id}`
      );
      if (detail && !detail.error) {
        trackData = detail;
      }
    }

    const trackTitle = typeof trackData.title === "string" ? trackData.title : "";
    const artistObj = trackData.artist as Record<string, unknown> | undefined;
    const artistName = typeof artistObj?.name === "string" ? artistObj.name : "";
    if (!trackTitle || !artistName) continue;

    const contributors = Array.isArray(trackData.contributors)
      ? (trackData.contributors as Record<string, unknown>[])
      : [];
    const artistNames = [artistName, ...contributors.map((c) => c.name)].filter(
      (name): name is string => typeof name === "string" && Boolean(name)
    );

    const albumObj = trackData.album as Record<string, unknown> | undefined;
    const albumTitle =
      typeof albumObj?.title === "string" ? albumObj.title : "Unknown Album";
    const coverUrl =
      typeof albumObj?.cover_xl === "string"
        ? albumObj.cover_xl
        : typeof albumObj?.cover_big === "string"
          ? albumObj.cover_big
          : null;

    results.push({
      title: trackTitle,
      artist: artistName,
      artists: artistNames,
      album: albumTitle,
      track_number:
        trackData.track_position != null ? String(trackData.track_position) : null,
      date: typeof trackData.release_date === "string" ? trackData.release_date : null,
      isrc: typeof trackData.isrc === "string" ? trackData.isrc : null,
      bpm: typeof trackData.bpm === "number" && trackData.bpm > 0 ? trackData.bpm : null,
      explicit: Boolean(trackData.explicit_lyrics),
      genre: [],
      cover_art_url: coverUrl,
      cover_art_width: coverUrl ? 1000 : null,
      cover_art_height: coverUrl ? 1000 : null,
      duration_seconds:
        typeof trackData.duration === "number" ? trackData.duration : null,
      source_provider: "deezer",
      confidence_score: 0.85,
    });
  }
  return results;
}

export async function lookupMusicBrainz(
  title: string,
  artist: string | null | undefined,
  settings: EnvSettings
): Promise<TrackMetadataCandidate[]> {
  const queryParts = [`recording:"${title}"`];
  if (artist) queryParts.push(`artist:"${artist}"`);
  const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(
    queryParts.join(" AND ")
  )}&fmt=json&limit=4`;

  const data = await fetchJson<{ recordings?: Record<string, unknown>[] }>(url, {
    "User-Agent": settings.MUSICBRAINZ_USER_AGENT || "flac-meta-injector/0.1.0",
  });
  if (!data?.recordings?.length) return [];

  const results: TrackMetadataCandidate[] = [];
  for (const rec of data.recordings) {
    const recTitle = typeof rec.title === "string" ? rec.title : "";
    const credits = Array.isArray(rec["artist-credit"])
      ? (rec["artist-credit"] as Record<string, unknown>[])
      : [];
    const artistNames = credits
      .map((c) => {
        const a = c.artist as Record<string, unknown> | undefined;
        return typeof c.name === "string" ? c.name : typeof a?.name === "string" ? a.name : "";
      })
      .filter(Boolean);

    if (!recTitle || artistNames.length === 0) continue;

    const releases = Array.isArray(rec.releases)
      ? (rec.releases as Record<string, unknown>[])
      : [];
    const primaryRelease = releases[0];
    const albumTitle =
      typeof primaryRelease?.title === "string" ? primaryRelease.title : "Unknown Album";
    const releaseDate =
      typeof primaryRelease?.date === "string"
        ? primaryRelease.date
        : typeof rec["first-release-date"] === "string"
          ? (rec["first-release-date"] as string)
          : null;
    const isrcs = Array.isArray(rec.isrcs) ? (rec.isrcs as string[]) : [];
    const lengthMs = typeof rec.length === "number" ? rec.length : null;
    const firstArtistObj = credits[0]?.artist as Record<string, unknown> | undefined;

    results.push({
      title: recTitle,
      artist: artistNames.join(", "),
      artists: artistNames,
      album: albumTitle,
      date: releaseDate,
      isrc: isrcs[0] || null,
      genre: [],
      musicbrainz_trackid: typeof rec.id === "string" ? rec.id : null,
      musicbrainz_albumid:
        typeof primaryRelease?.id === "string" ? primaryRelease.id : null,
      musicbrainz_artistid:
        typeof firstArtistObj?.id === "string" ? firstArtistObj.id : null,
      duration_seconds: lengthMs ? lengthMs / 1000 : null,
      source_provider: "musicbrainz",
      confidence_score: 0.88,
    });
  }
  return results;
}

export async function lookupSonglink(
  songUrl: string,
  settings: EnvSettings
): Promise<TrackMetadataCandidate[]> {
  if (!songUrl) return [];
  let url = `https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(songUrl)}`;
  if (settings.SONGLINK_API_KEY) {
    url += `&key=${encodeURIComponent(settings.SONGLINK_API_KEY)}`;
  }

  const data = await fetchJson<{
    entityUniqueId?: string;
    entitiesByUniqueId?: Record<string, Record<string, unknown>>;
  }>(url);
  if (!data?.entitiesByUniqueId) return [];

  const entity =
    (data.entityUniqueId && data.entitiesByUniqueId[data.entityUniqueId]) ||
    Object.values(data.entitiesByUniqueId)[0];
  if (!entity) return [];

  const title = typeof entity.title === "string" ? entity.title : "";
  const artist = typeof entity.artistName === "string" ? entity.artistName : "";
  if (!title || !artist) return [];

  const thumb = typeof entity.thumbnailUrl === "string" ? entity.thumbnailUrl : null;
  return [
    {
      title,
      artist,
      album: "Unknown Album",
      genre: [],
      cover_art_url: thumb,
      cover_art_width:
        typeof entity.thumbnailWidth === "number" ? entity.thumbnailWidth : null,
      cover_art_height:
        typeof entity.thumbnailHeight === "number" ? entity.thumbnailHeight : null,
      source_provider: "songlink",
      matched_by: "link",
      confidence_score: 0.9,
    },
  ];
}

// Lets the demo library work without a network connection.
const DEMO_CATALOG: TrackMetadataCandidate[] = [
  {
    title: "One More Time",
    artist: "Daft Punk",
    artists: ["Daft Punk"],
    album: "Discovery",
    album_artist: "Daft Punk",
    track_number: "1",
    track_total: "14",
    disc_number: "1",
    disc_total: "1",
    date: "2001-03-12",
    year: "2001",
    genre: ["Electronic", "French House"],
    isrc: "GBDUW0000053",
    label: "Daft Life Ltd. / Virgin",
    bpm: 123,
    explicit: false,
    musicbrainz_trackid: "fad84787-8a1e-4b11-94aa-3f81b8e9a9b1",
    musicbrainz_albumid: "aca0f087-1d24-4f63-91bb-7c65a1a94d8c",
    source_provider: "demo_catalog",
    confidence_score: 0.94,
  },
  {
    title: "Technologic",
    artist: "Daft Punk",
    artists: ["Daft Punk"],
    album: "Human After All",
    album_artist: "Daft Punk",
    track_number: "9",
    track_total: "10",
    disc_number: "1",
    disc_total: "1",
    date: "2005-03-09",
    year: "2005",
    genre: ["House", "Electronic"],
    isrc: "GBDUW0400109",
    label: "Daft Life Ltd. / Virgin",
    bpm: 128,
    explicit: false,
    source_provider: "demo_catalog",
    confidence_score: 0.95,
  },
  {
    title: "September",
    artist: "Earth, Wind & Fire",
    artists: ["Earth, Wind & Fire"],
    album: "The Best of Earth, Wind & Fire, Vol. 1",
    album_artist: "Earth, Wind & Fire",
    track_number: "1",
    track_total: "10",
    disc_number: "1",
    disc_total: "1",
    date: "1978-11-18",
    year: "1978",
    genre: ["Funk", "Disco", "R&B/Soul"],
    isrc: "USSM17800845",
    label: "Columbia / Legacy",
    bpm: 126,
    explicit: false,
    source_provider: "demo_catalog",
    confidence_score: 0.94,
  },
  {
    title: "The Robots",
    artist: "Kraftwerk",
    artists: ["Kraftwerk"],
    album: "The Man-Machine",
    album_artist: "Kraftwerk",
    track_number: "1",
    track_total: "6",
    disc_number: "1",
    disc_total: "1",
    date: "1978-05-19",
    year: "1978",
    genre: ["Electronic", "Synth-Pop"],
    isrc: "GBAYE0900371",
    label: "Kling Klang / Parlophone",
    bpm: 114,
    explicit: false,
    source_provider: "demo_catalog",
    confidence_score: 0.93,
  },
];

/** Only for the bundled demo files. Real files must never be tagged from this list. */
export function lookupDemoTrack(
  title: string,
  artist?: string | null
): TrackMetadataCandidate[] {
  const wantedTitle = title.trim().toLowerCase();
  const wantedArtist = (artist || "").trim().toLowerCase();
  return DEMO_CATALOG.filter(
    (entry) =>
      entry.title.toLowerCase() === wantedTitle && entry.artist.toLowerCase() === wantedArtist
  ).map((e) => ({ ...e, artists: [...(e.artists || [])], genre: [...e.genre] }));
}

export async function fetchCoverArtBytes(
  coverArtUrl: string
): Promise<{ bytes: Buffer } | null> {
  const urlsToTry = [coverArtUrl];
  if (coverArtUrl.includes("/3000x3000bb.")) {
    urlsToTry.push(coverArtUrl.replace("/3000x3000bb.", "/1200x1200bb."));
  }

  for (const url of urlsToTry) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const bytes = Buffer.from(await res.arrayBuffer());
      // Some servers answer with an HTML page and status 200, so check the data itself.
      if (bytes.length < 512 || !detectImageMime(bytes)) continue;
      return { bytes };
    } catch {
    }
  }
  return null;
}

export function detectImageMime(buf: Buffer): string | null {
  if (buf.length >= 3 && buf.readUIntBE(0, 3) === 0xffd8ff) return "image/jpeg";
  if (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47) return "image/png";
  return null;
}

export function readImageDimensions(
  buf: Buffer,
  mime: string
): { width: number; height: number } {
  if (buf.length < 24) return { width: 0, height: 0 };

  // PNG IHDR width at byte 16, height at byte 20.
  if (
    mime.includes("png") ||
    (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
  ) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  // JPEG SOF markers hold image dimensions.
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9) continue;
      if (offset + 2 > buf.length) break;
      const segLength = buf.readUInt16BE(offset);
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 < buf.length) {
        const height = buf.readUInt16BE(offset + 3);
        const width = buf.readUInt16BE(offset + 5);
        return { width, height };
      }
      if (segLength < 2) break;
      offset += segLength;
    }
  }

  return { width: 0, height: 0 };
}
