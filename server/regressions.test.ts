import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import {
  convertAudioToFlac,
  DestinationExistsError,
  findBinary,
  inspectAudioFile,
  planFlacDestinations,
  writeTagsAndArtwork,
} from "./audioEngine";
import {
  aggregateCandidates,
  calculateConfidence,
  parseFilenameMetadata,
  resolveAlbumName,
  TrackMetadataCandidate,
} from "./metadataLogic";
import { lookupDemoTrack } from "./providers";
import { isTrustedRequest } from "./security";
import {
  getEnvSettings,
  getPublicSettings,
  initSettingsStore,
  saveEnvSettings,
  SECRET_MASK,
} from "./settingsStore";
import { createUploadFolderName, safeUploadName } from "./uploads";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "injector-test-"));
after(() => fs.rmSync(root, { recursive: true, force: true }));

const ffmpeg = await findBinary("ffmpeg");
const needsFfmpeg = { skip: ffmpeg ? false : "ffmpeg is not installed" };

function makeAudio(name: string, seconds: number, ...args: string[]): string {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const source = ["-f", "lavfi", "-i", `sine=frequency=440:duration=${seconds}`];
  execFileSync(ffmpeg!, ["-y", "-v", "error", ...source, ...args, file]);
  return file;
}

function decodedHash(file: string): string {
  return execFileSync(ffmpeg!, ["-v", "error", "-i", file, "-map", "0:a", "-f", "md5", "-"], {
    encoding: "utf8",
  });
}

function candidate(overrides: Partial<TrackMetadataCandidate> = {}): TrackMetadataCandidate {
  return {
    title: "Around the World",
    artist: "Daft Punk",
    album: "Homework",
    genre: [],
    confidence_score: 0.85,
    source_provider: "deezer",
    ...overrides,
  };
}

const HINTS = { title: "Around the World", artist: "Daft Punk" };

// Tag writer

const EXISTING_TAGS = [
  ["title", "Existing"],
  ["lyrics", "la la"],
  ["comment", "by hand"],
  ["REPLAYGAIN_TRACK_GAIN", "-3 dB"],
].flatMap(([key, value]) => ["-metadata", `${key}=${value}`]);

for (const [name, codec] of [
  ["tags.flac", ["-c:a", "flac"]],
  ["tags-v23.mp3", ["-c:a", "libmp3lame", "-id3v2_version", "3"]],
  ["tags-v24.mp3", ["-c:a", "libmp3lame", "-id3v2_version", "4"]],
] as const) {
  test(`tagging ${name} keeps other tags and the audio`, needsFfmpeg, async () => {
    const file = makeAudio(name, 1, ...codec, ...EXISTING_TAGS);
    const audioBefore = decodedHash(file);

    await writeTagsAndArtwork(
      file,
      candidate({ track_number: "3", track_total: "9", disc_number: "1", label: "Virgin" }),
      null
    );

    const { existing_tags: tags } = await inspectAudioFile(file, false);
    assert.deepEqual(tags.TITLE, ["Existing"]);
    assert.deepEqual(tags.ALBUM, ["Homework"]);
    assert.deepEqual(tags.TRACKNUMBER, ["3"]);
    const raw = fs.readFileSync(file).toString("latin1");
    for (const kept of ["la la", "by hand", "REPLAYGAIN_TRACK_GAIN", "-3 dB"]) {
      assert.ok(raw.replace(/\0/g, "").includes(kept), `${kept} was lost`);
    }
    if (name.endsWith(".mp3")) {
      for (const frame of ["TRCK", "TPOS", "TPE2", "TPUB"]) assert.ok(raw.includes(frame), frame);
      assert.ok(!raw.includes("TRACKNUMBER"));
    }
    assert.equal(decodedHash(file), audioBefore);
  });
}

test("a file that cannot be tagged is left as it was", async () => {
  const file = path.join(root, "broken", "broken.flac");
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, "not audio");
  await assert.rejects(writeTagsAndArtwork(file, candidate(), null));
  assert.equal(fs.readFileSync(file, "utf8"), "not audio");
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ["broken.flac"]);
});

// Conversion

test("sources that share a name get separate destinations", () => {
  const sources = [path.join(root, "a", "01.wav"), path.join(root, "b", "01.WAV")];
  const names = [...planFlacDestinations(sources, root).values()].map((p) => path.basename(p));
  assert.deepEqual(names, ["01.flac", "01 (2).flac"]);
});

test("converting never overwrites a FLAC or deletes a float source", needsFfmpeg, async () => {
  const wav = makeAudio("convert/float.wav", 1, "-c:a", "pcm_f32le");
  const { path: flac, warning } = await convertAudioToFlac(wav, { deleteOriginal: true });
  assert.match(warning || "", /not bit exact/);
  assert.ok(fs.existsSync(wav));

  const before = fs.readFileSync(flac);
  await assert.rejects(convertAudioToFlac(wav, { deleteOriginal: true }), DestinationExistsError);
  assert.deepEqual(fs.readFileSync(flac), before);
  assert.deepEqual(fs.readdirSync(path.dirname(wav)).sort(), ["float.flac", "float.wav"]);
});

test("a lossless source is deleted when asked", needsFfmpeg, async () => {
  const wav = makeAudio("convert/plain.wav", 1, "-c:a", "pcm_s16le");
  const { warning } = await convertAudioToFlac(wav, { deleteOriginal: true });
  assert.equal(warning, null);
  assert.ok(!fs.existsSync(wav));
});

// Matching

test("an ISRC or MusicBrainz ID on a search result does not raise confidence", () => {
  const wrongSong = candidate({ title: "Baby Shark", artist: "Pinkfong", isrc: "KRA381700001" });
  const wrongTitle = candidate({ title: "Technologic", musicbrainz_trackid: "mbid" });
  assert.ok(calculateConfidence(wrongSong, 0, HINTS) < 0.7);
  assert.ok(calculateConfidence(wrongTitle, 0, HINTS) < 0.7);
});

test("unrelated candidates do not fill in tags", () => {
  const other = candidate({ title: "Other", artist: "Foo & Bar", label: "Wrong", genre: ["Wrong"] });
  const merged = aggregateCandidates([candidate(), other], 0, HINTS, 0.7);
  assert.deepEqual(merged?.artists, ["Daft Punk"]);
  assert.equal(merged?.label, undefined);
  assert.deepEqual(merged?.genre, []);
});

test("artist lists from a provider are not split", () => {
  const meta = candidate({ artist: "Mumford & Sons", artists: ["Mumford & Sons", "Nick & Co"] });
  const merged = aggregateCandidates([meta], 0, { title: meta.title, artist: meta.artist }, 0.7);
  assert.deepEqual(merged?.artists, ["Mumford & Sons", "Nick & Co"]);
});

test("a single with several tracks keeps one album name", () => {
  assert.equal(resolveAlbumName("My EP - Single", "Song A", true, 3), "My EP - Single");
});

test("the demo catalogue needs the exact title and artist", () => {
  assert.equal(lookupDemoTrack("Around the World", "Daft Punk").length, 0);
});

// Server

test("only this server's own pages may connect", () => {
  const host = "127.0.0.1:3000";
  assert.ok(isTrustedRequest({ host }));
  assert.ok(isTrustedRequest({ host, origin: "http://127.0.0.1:3000" }));
  assert.ok(isTrustedRequest({ host: "nas.lan:3000" }, ["nas.lan"]));
  for (const origin of ["https://evil.example", "http://127.0.0.1:5000", "null"]) {
    assert.ok(!isTrustedRequest({ host, origin }), origin);
  }
  assert.ok(!isTrustedRequest({ host: "evil.example:3000", origin: "http://evil.example:3000" }));
  assert.ok(!isTrustedRequest({}));
});

test("uploads keep Unicode names and get their own folder", () => {
  const sentByMulter = Buffer.from("夜に駆ける.flac", "utf8").toString("latin1");
  assert.equal(safeUploadName(sentByMulter), "夜に駆ける.flac");
  assert.equal(safeUploadName("..\\..\\a:b?.mp3"), "a_b_.mp3");
  assert.equal(safeUploadName("CON.wav"), "track_CON.wav");

  const folder = createUploadFolderName();
  assert.notEqual(folder, createUploadFolderName());
  const hints = parseFilenameMetadata(path.join(root, folder, "01 - Artist - Song.flac"));
  assert.ok(!hints.album);
});

test("saving settings keeps the rest of the .env file", () => {
  const workspace = path.join(root, "settings");
  const envPath = path.join(workspace, ".env");
  fs.mkdirSync(workspace);
  fs.writeFileSync(envPath, "# note\nFFMPEG_PATH=/opt/ffmpeg\nDISCOGS_TOKEN=dummy\nFPCALC_PATH=fpcalc\n");
  initSettingsStore(workspace);
  assert.equal(getPublicSettings().DISCOGS_TOKEN, SECRET_MASK);

  saveEnvSettings(
    {
      ...getPublicSettings(),
      FPCALC_PATH: "evil.exe",
      SPOTIFY_CLIENT_ID: "id\nFPCALC_PATH=evil.exe",
      REQUEST_TIMEOUT: 20,
    },
    workspace
  );

  const lines = fs.readFileSync(envPath, "utf8").split("\n");
  for (const line of ["# note", "FFMPEG_PATH=/opt/ffmpeg", "DISCOGS_TOKEN=dummy", "FPCALC_PATH=fpcalc", "REQUEST_TIMEOUT=20"]) {
    assert.ok(lines.includes(line), line);
  }
  assert.equal(getEnvSettings().FPCALC_PATH, "fpcalc");
});

test("a failed settings save is reported and not applied", () => {
  const workspace = path.join(root, "locked");
  fs.mkdirSync(workspace);
  initSettingsStore(workspace);
  const before = getEnvSettings();
  assert.throws(
    () => saveEnvSettings({ SPOTIFY_CLIENT_ID: "new" }, path.join(workspace, "missing")),
    /Could not save settings/
  );
  assert.deepEqual(getEnvSettings(), before);
});
