import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateCandidates,
  calculateConfidence,
  detectMissingFields,
  parseFilenameMetadata,
  resolveAlbumName,
  splitArtists,
  TrackMetadataCandidate,
} from "./metadataLogic";

test("splitArtists preserves compound band names while splitting collaborators", () => {
  assert.deepEqual(splitArtists("Earth, Wind & Fire"), ["Earth, Wind & Fire"]);
  assert.deepEqual(splitArtists("Tyler, The Creator feat. Kali Uchis"), [
    "Tyler, The Creator",
    "Kali Uchis",
  ]);
  assert.deepEqual(splitArtists("Daft Punk, Pharrell Williams & Nile Rodgers"), [
    "Daft Punk",
    "Pharrell Williams",
    "Nile Rodgers",
  ]);
  assert.deepEqual(splitArtists("Simon & Garfunkel / AC/DC"), [
    "Simon & Garfunkel",
    "AC/DC",
  ]);
});

test("parseFilenameMetadata extracts track number, artist, title, and non-generic parent album", () => {
  const track1 = parseFilenameMetadata("/music/Discovery/01 - Daft Punk - One More Time.flac");
  assert.equal(track1.track_number, "1");
  assert.equal(track1.artist, "Daft Punk");
  assert.equal(track1.title, "One More Time");
  assert.equal(track1.album, "Discovery");

  const track2 = parseFilenameMetadata("/app/applet/tests/fixtures/Daft Punk - Technologic.mp3");
  assert.equal(track2.artist, "Daft Punk");
  assert.equal(track2.title, "Technologic");
  assert.equal(track2.album, null);
});

test("resolveAlbumName handles real albums, singles, and placeholders", () => {
  assert.equal(resolveAlbumName("Discovery", "One More Time"), "Discovery");
  assert.equal(resolveAlbumName("Unknown Album", "Midnight City"), "Midnight City - Single");
  assert.equal(resolveAlbumName("Single", "Get Lucky"), "Get Lucky - Single");
  assert.equal(resolveAlbumName("", ""), "Unknown Album");
});

test("detectMissingFields identifies missing and placeholder tags", () => {
  const missing = detectMissingFields({
    TITLE: ["One More Time"],
    ARTIST: ["Daft Punk"],
    ALBUM: ["Unknown Album"],
  });
  assert.deepEqual(missing, ["ALBUM", "DATE", "GENRE", "TRACKNUMBER"]);

  const complete = detectMissingFields({
    TITLE: ["Technologic"],
    ARTIST: ["Daft Punk"],
    ALBUM: ["Human After All"],
    TRACKNUMBER: ["9"],
    DATE: ["2005-03-09"],
    GENRE: ["House"],
  });
  assert.deepEqual(complete, []);
});

test("calculateConfidence applies duration penalty when track delta exceeds 3s", () => {
  const cand: TrackMetadataCandidate = {
    title: "One More Time",
    artist: "Daft Punk",
    album: "Discovery",
    genre: ["Electronic"],
    confidence_score: 0.85,
    source_provider: "apple_itunes",
    duration_seconds: 320,
  };

  const matchedDur = calculateConfidence(cand, 321, {
    title: "One More Time",
    artist: "Daft Punk",
    album: "Discovery",
  });
  const mismatchedDur = calculateConfidence(cand, 250, {
    title: "One More Time",
    artist: "Daft Punk",
    album: "Discovery",
  });

  assert.ok(matchedDur > 0.9, `Expected high confidence, got ${matchedDur}`);
  assert.ok(
    mismatchedDur < matchedDur - 0.25,
    `Expected duration penalty, got ${mismatchedDur} vs ${matchedDur}`
  );
});

test("aggregateCandidates merges waterfall fields and picks highest resolution verified art", () => {
  const appleCand: TrackMetadataCandidate = {
    title: "One More Time",
    artist: "Daft Punk",
    album: "Discovery",
    date: "2001-03-12",
    genre: ["Electronic"],
    cover_art_url: "https://example.com/3000x3000bb.jpg",
    cover_art_width: 3000,
    cover_art_height: 3000,
    confidence_score: 0.85,
    source_provider: "apple_itunes",
  };
  const deezerCand: TrackMetadataCandidate = {
    title: "One More Time",
    artist: "Daft Punk",
    album: "Discovery",
    genre: [],
    isrc: "GBDUW0000053",
    bpm: 123,
    explicit: false,
    cover_art_url: "https://example.com/1000x1000.jpg",
    cover_art_width: 1000,
    cover_art_height: 1000,
    confidence_score: 0.85,
    source_provider: "deezer",
  };

  const merged = aggregateCandidates(
    [appleCand, deezerCand],
    320,
    { title: "One More Time", artist: "Daft Punk" },
    0.7
  );

  assert.ok(merged, "Expected merged candidate");
  assert.equal(merged.isrc, "GBDUW0000053");
  assert.equal(merged.bpm, 123);
  assert.equal(merged.cover_art_url, "https://example.com/3000x3000bb.jpg");
  assert.deepEqual(merged.genre, ["Electronic"]);
  assert.ok(merged.vorbis_comments?.ISRC?.[0] === "GBDUW0000053");
});
