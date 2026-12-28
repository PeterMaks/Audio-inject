import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import zlib from "node:zlib";
import {
  PLACEHOLDER_TAG_VALUES,
  toId3Dict,
  toVorbisComments,
  TrackMetadataCandidate,
} from "./metadataLogic";
import { detectImageMime, readImageDimensions } from "./providers";

/**
 * Edits FLAC and MP3 tags directly. Only the tag blocks are rebuilt, so tags this app does not
 * know (lyrics, ReplayGain, custom fields) and the audio data are carried over byte for byte.
 */

export interface CoverArt {
  bytes: Buffer;
}

const FRONT_COVER = 3;

function isRealValue(value: string): boolean {
  const clean = value.trim().toLowerCase();
  return Boolean(clean) && !PLACEHOLDER_TAG_VALUES.has(clean);
}

function readRange(fd: number, position: number, length: number): Buffer {
  const buffer = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const count = fs.readSync(fd, buffer, done, length - done, position + done);
    if (count === 0) throw new Error("Audio file ends inside its tag header");
    done += count;
  }
  return buffer;
}

function syncsafeToInt(buf: Buffer, offset: number): number {
  return (
    ((buf[offset] & 0x7f) << 21) |
    ((buf[offset + 1] & 0x7f) << 14) |
    ((buf[offset + 2] & 0x7f) << 7) |
    (buf[offset + 3] & 0x7f)
  );
}

function intToSyncsafe(value: number): Buffer {
  if (value > 0x0fffffff) throw new Error("ID3 tag is too large");
  return Buffer.from([
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f,
  ]);
}

/** Returns the byte length of an ID3v2 tag at `position`, or 0 if there is none. */
function id3TagLength(fd: number, position: number, fileSize: number): number {
  if (fileSize < position + 10) return 0;
  const header = readRange(fd, position, 10);
  if (header.toString("latin1", 0, 3) !== "ID3") return 0;
  const footer = header[5] & 0x10 ? 10 : 0;
  return 10 + syncsafeToInt(header, 6) + footer;
}

// ---------------------------------------------------------------------------
// FLAC
// ---------------------------------------------------------------------------

const BLOCK_PADDING = 1;
const BLOCK_VORBIS_COMMENT = 4;
const BLOCK_PICTURE = 6;
const MAX_BLOCK_LENGTH = 0xffffff;
const PADDING_LENGTH = 4096;

const VORBIS_ALIASES: Record<string, string[]> = {
  ALBUMARTIST: ["ALBUM ARTIST", "ALBUM_ARTIST", "BAND"],
  TRACKNUMBER: ["TRACK"],
  TRACKTOTAL: ["TOTALTRACKS"],
  DISCNUMBER: ["DISC"],
  DISCTOTAL: ["TOTALDISCS"],
};

interface FlacBlock {
  type: number;
  data: Buffer;
}

function parseVorbisBlock(data: Buffer): { vendor: Buffer; comments: Buffer[] } {
  let offset = 0;
  const readChunk = (): Buffer => {
    const length = data.readUInt32LE(offset);
    const end = offset + 4 + length;
    if (end > data.length) throw new Error("FLAC comment block is damaged");
    const chunk = data.subarray(offset + 4, end);
    offset = end;
    return chunk;
  };
  const vendor = readChunk();
  const count = data.readUInt32LE(offset);
  offset += 4;
  const comments: Buffer[] = [];
  for (let i = 0; i < count; i++) comments.push(readChunk());
  return { vendor, comments };
}

function buildVorbisBlock(vendor: Buffer, comments: Buffer[]): Buffer {
  const withLength = (chunk: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32LE(chunk.length);
    return [length, chunk];
  };
  const count = Buffer.alloc(4);
  count.writeUInt32LE(comments.length);
  return Buffer.concat([...withLength(vendor), count, ...comments.flatMap(withLength)]);
}

function mergeVorbisComments(
  existing: Buffer[],
  proposed: Record<string, string[]>,
  overwrite: boolean
): Buffer[] {
  const keyOf = (comment: Buffer) => {
    const text = comment.toString("utf8");
    return text.slice(0, Math.max(0, text.indexOf("="))).toUpperCase();
  };
  const valueOf = (comment: Buffer) => {
    const text = comment.toString("utf8");
    return text.slice(text.indexOf("=") + 1);
  };

  let result = existing;
  for (const [key, values] of Object.entries(proposed)) {
    const names = [key, ...(VORBIS_ALIASES[key] || [])];
    const matches = (comment: Buffer) => names.includes(keyOf(comment));
    if (!overwrite && result.some((c) => matches(c) && isRealValue(valueOf(c)))) continue;
    result = [
      ...result.filter((c) => !matches(c)),
      ...values.map((value) => Buffer.from(`${key}=${value}`, "utf8")),
    ];
  }
  return result;
}

function buildFlacPicture(cover: CoverArt, mime: string): Buffer {
  const { width, height } = readImageDimensions(cover.bytes, mime);
  const uint32 = (value: number) => {
    const buf = Buffer.alloc(4);
    buf.writeUInt32BE(value);
    return buf;
  };
  const mimeBytes = Buffer.from(mime, "latin1");
  const description = Buffer.from("Front Cover", "utf8");
  return Buffer.concat([
    uint32(FRONT_COVER),
    uint32(mimeBytes.length),
    mimeBytes,
    uint32(description.length),
    description,
    uint32(width),
    uint32(height),
    uint32(24),
    uint32(0),
    uint32(cover.bytes.length),
    cover.bytes,
  ]);
}

function buildFlacHeader(
  fd: number,
  fileSize: number,
  meta: TrackMetadataCandidate,
  cover: CoverArt | null,
  overwrite: boolean
): { header: Buffer; audioStart: number } {
  const prefixLength = id3TagLength(fd, 0, fileSize);
  if (readRange(fd, prefixLength, 4).toString("latin1") !== "fLaC") {
    throw new Error("Not a valid FLAC file");
  }

  let position = prefixLength + 4;
  let blocks: FlacBlock[] = [];
  for (let isLast = false; !isLast; ) {
    const head = readRange(fd, position, 4);
    isLast = Boolean(head[0] & 0x80);
    const length = head.readUIntBE(1, 3);
    blocks.push({ type: head[0] & 0x7f, data: readRange(fd, position + 4, length) });
    position += 4 + length;
  }

  const current = blocks.find((block) => block.type === BLOCK_VORBIS_COMMENT);
  const { vendor, comments } = current
    ? parseVorbisBlock(current.data)
    : { vendor: Buffer.from("flac-meta-injector", "utf8"), comments: [] };
  const commentBlock: FlacBlock = {
    type: BLOCK_VORBIS_COMMENT,
    data: buildVorbisBlock(vendor, mergeVorbisComments(comments, toVorbisComments(meta), overwrite)),
  };

  blocks = blocks.filter((block) => block.type !== BLOCK_PADDING);
  if (current) {
    blocks = blocks.map((block) => (block === current ? commentBlock : block));
  } else {
    blocks.splice(1, 0, commentBlock);
  }

  const mime = cover ? detectImageMime(cover.bytes) : null;
  if (cover && mime) {
    blocks = blocks.filter(
      (block) => block.type !== BLOCK_PICTURE || block.data.readUInt32BE(0) !== FRONT_COVER
    );
    blocks.push({ type: BLOCK_PICTURE, data: buildFlacPicture(cover, mime) });
  }
  blocks.push({ type: BLOCK_PADDING, data: Buffer.alloc(PADDING_LENGTH) });

  const parts: Buffer[] = [readRange(fd, 0, prefixLength), Buffer.from("fLaC", "latin1")];
  blocks.forEach((block, index) => {
    if (block.data.length > MAX_BLOCK_LENGTH) {
      throw new Error("Cover art is too large for a FLAC file");
    }
    const head = Buffer.alloc(4);
    head[0] = block.type | (index === blocks.length - 1 ? 0x80 : 0);
    head.writeUIntBE(block.data.length, 1, 3);
    parts.push(head, block.data);
  });
  return { header: Buffer.concat(parts), audioStart: position };
}

// ---------------------------------------------------------------------------
// ID3v2
// ---------------------------------------------------------------------------

interface Id3Frame {
  id: string;
  /** Second flag byte in ID3v2.4 layout. */
  format: number;
  data: Buffer;
}

const FLAG_UNSYNC = 0x02;
const FLAG_COMPRESSED = 0x08;
const FLAG_ENCRYPTED = 0x04;
const FLAG_GROUPED = 0x40;
const FLAG_DATA_LENGTH = 0x01;

const ID3_PADDING_LENGTH = 1024;

// ID3v2.2 used three-letter frame names.
const V22_FRAMES: Record<string, string> = {
  BUF: "RBUF", CNT: "PCNT", COM: "COMM", ETC: "ETCO", GEO: "GEOB", IPL: "TIPL", MCI: "MCDI",
  MLL: "MLLT", PIC: "APIC", POP: "POPM", REV: "RVRB", SLT: "SYLT", STC: "SYTC", TAL: "TALB",
  TBP: "TBPM", TCM: "TCOM", TCO: "TCON", TCP: "TCMP", TCR: "TCOP", TDA: "TDAT", TDY: "TDLY",
  TEN: "TENC", TFT: "TFLT", TIM: "TIME", TKE: "TKEY", TLA: "TLAN", TLE: "TLEN", TMT: "TMED",
  TOA: "TOPE", TOF: "TOFN", TOL: "TOLY", TOR: "TORY", TOT: "TOAL", TP1: "TPE1", TP2: "TPE2",
  TP3: "TPE3", TP4: "TPE4", TPA: "TPOS", TPB: "TPUB", TRC: "TSRC", TRD: "TRDA", TRK: "TRCK",
  TS2: "TSO2", TSA: "TSOA", TSC: "TSOC", TSI: "TSIZ", TSP: "TSOP", TSS: "TSSE", TST: "TSOT",
  TT1: "TIT1", TT2: "TIT2", TT3: "TIT3", TXT: "TEXT", TXX: "TXXX", TYE: "TYER", UFI: "UFID",
  ULT: "USLT", WAF: "WOAF", WAR: "WOAR", WAS: "WOAS", WCM: "WCOM", WCP: "WCOP", WPB: "WPUB",
  WXX: "WXXX",
};

// These ID3v2.3 frames do not exist in v2.4. The date frames are merged into TDRC and TDOR.
const V23_DATE_FRAMES = new Set(["TYER", "TDAT", "TIME", "TORY", "TRDA"]);

function removeUnsync(data: Buffer): Buffer {
  const out = Buffer.alloc(data.length);
  let length = 0;
  for (let i = 0; i < data.length; i++) {
    out[length++] = data[i];
    if (data[i] === 0xff && data[i + 1] === 0x00) i++;
  }
  return out.subarray(0, length);
}

function convertV22Picture(data: Buffer): Buffer {
  const format = data.toString("latin1", 1, 4).toUpperCase();
  const mime = format === "PNG" ? "image/png" : format === "-->" ? "-->" : "image/jpeg";
  return Buffer.concat([data.subarray(0, 1), Buffer.from(`${mime}\0`, "latin1"), data.subarray(4)]);
}

/** Some old programs wrote plain sizes in ID3v2.4, so check which reading lands on a frame. */
function readV24Size(body: Buffer, offset: number): number {
  const syncsafe = syncsafeToInt(body, offset + 4);
  const plain = body.readUInt32BE(offset + 4);
  if (syncsafe === plain) return plain;
  const landsOnFrame = (size: number) => {
    const next = offset + 10 + size;
    if (next === body.length) return true;
    if (next > body.length) return false;
    return body[next] === 0 || /^[A-Z0-9]{4}$/.test(body.toString("latin1", next, next + 4));
  };
  return !landsOnFrame(syncsafe) && landsOnFrame(plain) ? plain : syncsafe;
}

function parseId3Frames(tag: Buffer): Id3Frame[] {
  const major = tag[3];
  const tagFlags = tag[5];
  if (major < 2 || major > 4) throw new Error(`ID3v2.${major} tags are not supported`);
  if (major === 2 && tagFlags & 0x40) throw new Error("Compressed ID3v2.2 tags are not supported");

  let body = tag.subarray(10, 10 + syncsafeToInt(tag, 6));
  const unsyncTag = Boolean(tagFlags & 0x80);
  if (unsyncTag && major < 4) body = removeUnsync(body);

  let offset = 0;
  if (major > 2 && tagFlags & 0x40) {
    offset = major === 4 ? syncsafeToInt(body, 0) : body.readUInt32BE(0) + 4;
  }

  const idLength = major === 2 ? 3 : 4;
  const headLength = major === 2 ? 6 : 10;
  const frames: Id3Frame[] = [];
  while (offset + headLength <= body.length && body[offset] !== 0) {
    const rawId = body.toString("latin1", offset, offset + idLength);
    if (!/^[A-Z0-9 ]+$/.test(rawId)) throw new Error("ID3 tag is damaged");
    const size =
      major === 2
        ? body.readUIntBE(offset + 3, 3)
        : major === 3
          ? body.readUInt32BE(offset + 4)
          : readV24Size(body, offset);
    const start = offset + headLength;
    if (start + size > body.length) throw new Error("ID3 tag is damaged");
    let data = body.subarray(start, start + size);
    let format = 0;
    let id = rawId;

    if (major === 2) {
      id = V22_FRAMES[rawId];
      if (!id) throw new Error(`ID3v2.2 frame ${rawId} cannot be converted`);
      if (id === "APIC") data = convertV22Picture(data);
    } else if (major === 3) {
      const flags = body[offset + 9];
      if (flags & 0x60) throw new Error(`Encrypted or grouped ID3 frame ${rawId} is not supported`);
      if (flags & 0x80) data = zlib.inflateSync(data.subarray(4));
    } else {
      format = body[offset + 9] | (unsyncTag ? FLAG_UNSYNC : 0);
    }
    frames.push({ id, format, data });
    offset = start + size;
  }
  return major === 4 ? frames : mergeDateFrames(frames);
}

function frameContent(frame: Id3Frame): Buffer | null {
  if (frame.format & (FLAG_ENCRYPTED | FLAG_GROUPED)) return null;
  let data = frame.data;
  if (frame.format & FLAG_DATA_LENGTH) data = data.subarray(4);
  if (frame.format & FLAG_UNSYNC) data = removeUnsync(data);
  if (frame.format & FLAG_COMPRESSED) data = zlib.inflateSync(data);
  return data;
}

function decodeText(encoding: number, data: Buffer): string {
  if (encoding === 0) return data.toString("latin1");
  if (encoding === 3) return data.toString("utf8");
  const bigEndian = encoding === 2 || (data[0] === 0xfe && data[1] === 0xff);
  const label = bigEndian ? "utf-16be" : "utf-16le";
  // Each value of a list can start with its own byte order mark.
  return new TextDecoder(label).decode(data).replace(/\uFEFF/g, "");
}

function textValues(frame: Id3Frame): string[] {
  const content = frameContent(frame);
  if (!content || content.length < 1) return [];
  return decodeText(content[0], content.subarray(1)).split("\0").filter(Boolean);
}

function textFrame(id: string, values: string[]): Id3Frame {
  return {
    id,
    format: 0,
    data: Buffer.concat([Buffer.from([3]), Buffer.from(values.join("\0"), "utf8")]),
  };
}

function mergeDateFrames(frames: Id3Frame[]): Id3Frame[] {
  const first = (id: string) => {
    const frame = frames.find((f) => f.id === id);
    return frame ? (textValues(frame)[0] || "").trim() : "";
  };
  const merged = frames.filter((frame) => !V23_DATE_FRAMES.has(frame.id));

  const year = first("TYER");
  if (/^\d{4}$/.test(year) && !merged.some((f) => f.id === "TDRC")) {
    // TDAT is DDMM and TIME is HHMM.
    const date = /^\d{4}$/.test(first("TDAT")) ? first("TDAT") : "";
    const time = date && /^\d{4}$/.test(first("TIME")) ? first("TIME") : "";
    const day = date ? `-${date.slice(2)}-${date.slice(0, 2)}` : "";
    const clock = time ? `T${time.slice(0, 2)}:${time.slice(2)}` : "";
    merged.push(textFrame("TDRC", [`${year}${day}${clock}`]));
  } else if (year) {
    merged.push(textFrame("TDRC", [year]));
  }
  const originalYear = first("TORY");
  if (originalYear && !merged.some((f) => f.id === "TDOR")) {
    merged.push(textFrame("TDOR", [originalYear]));
  }
  return merged;
}

function buildApicFrame(cover: CoverArt, mime: string): Id3Frame {
  return {
    id: "APIC",
    format: 0,
    data: Buffer.concat([
      Buffer.from([3]),
      Buffer.from(`${mime}\0`, "latin1"),
      Buffer.from([FRONT_COVER]),
      Buffer.from("Front Cover\0", "utf8"),
      cover.bytes,
    ]),
  };
}

function isFrontCoverFrame(frame: Id3Frame): boolean {
  if (frame.id !== "APIC") return false;
  const content = frameContent(frame);
  if (!content) return false;
  const mimeEnd = content.indexOf(0, 1);
  return mimeEnd > 0 && content[mimeEnd + 1] === FRONT_COVER;
}

function mergeId3Frames(
  existing: Id3Frame[],
  meta: TrackMetadataCandidate,
  cover: CoverArt | null,
  overwrite: boolean
): Id3Frame[] {
  const { TXXX, ...textFrames } = toId3Dict(meta) as Record<string, unknown> & {
    TXXX: Record<string, string>;
  };
  let frames = existing;

  const place = (
    matches: (frame: Id3Frame) => boolean,
    hasValue: (frame: Id3Frame) => boolean,
    replacement: Id3Frame
  ) => {
    if (!overwrite && frames.some((f) => matches(f) && hasValue(f))) return;
    frames = [...frames.filter((f) => !matches(f)), replacement];
  };

  for (const [id, raw] of Object.entries(textFrames)) {
    const values = (Array.isArray(raw) ? raw : [raw]).map((v) => String(v ?? "").trim());
    const clean = values.filter(Boolean);
    if (!clean.length) continue;
    place(
      (frame) => frame.id === id,
      (frame) => textValues(frame).some(isRealValue),
      textFrame(id, clean)
    );
  }
  for (const [description, value] of Object.entries(TXXX)) {
    // A TXXX frame holds the description first and then the value.
    place(
      (frame) =>
        frame.id === "TXXX" &&
        (textValues(frame)[0] || "").toLowerCase() === description.toLowerCase(),
      (frame) => textValues(frame).slice(1).some(isRealValue),
      textFrame("TXXX", [description, value])
    );
  }

  const mime = cover ? detectImageMime(cover.bytes) : null;
  if (cover && mime) {
    frames = [...frames.filter((f) => !isFrontCoverFrame(f)), buildApicFrame(cover, mime)];
  }
  return frames;
}

function buildMp3Header(
  fd: number,
  fileSize: number,
  meta: TrackMetadataCandidate,
  cover: CoverArt | null,
  overwrite: boolean
): { header: Buffer; audioStart: number } {
  const tagLength = id3TagLength(fd, 0, fileSize);
  const existing = tagLength ? parseId3Frames(readRange(fd, 0, tagLength)) : [];
  const frames = mergeId3Frames(existing, meta, cover, overwrite);

  const body = Buffer.concat([
    ...frames.flatMap((frame) => [
      Buffer.from(frame.id, "latin1"),
      intToSyncsafe(frame.data.length),
      Buffer.from([0, frame.format]),
      frame.data,
    ]),
    Buffer.alloc(ID3_PADDING_LENGTH),
  ]);
  const head = Buffer.concat([
    Buffer.from("ID3", "latin1"),
    Buffer.from([4, 0, 0]),
    intToSyncsafe(body.length),
  ]);
  return { header: Buffer.concat([head, body]), audioStart: tagLength };
}

// ---------------------------------------------------------------------------

/**
 * Writes tags to a new file next to the original and swaps it in only when it is complete, so an
 * interrupted save leaves the original untouched.
 */
export async function writeTags(
  filePath: string,
  meta: TrackMetadataCandidate,
  cover: CoverArt | null,
  overwrite: boolean,
  verify: (tmpPath: string) => Promise<void>
): Promise<void> {
  const ext = path.extname(filePath).toLowerCase();
  const build = ext === ".flac" ? buildFlacHeader : ext === ".mp3" ? buildMp3Header : null;
  if (!build) throw new Error(`Cannot write tags to ${ext || "this"} files`);

  // Follow links, because renaming over a link would replace the link itself.
  const target = fs.realpathSync(filePath);
  const { size, mode } = fs.statSync(target);
  const fd = fs.openSync(target, "r");
  let result: { header: Buffer; audioStart: number };
  try {
    result = build(fd, size, meta, cover, overwrite);
  } finally {
    fs.closeSync(fd);
  }
  const { header, audioStart } = result;

  const tmpPath = path.join(path.dirname(target), `.${crypto.randomUUID()}.tmp${ext}`);
  try {
    fs.writeFileSync(tmpPath, header, { mode });
    if (audioStart < size) {
      await pipeline(
        fs.createReadStream(target, { start: audioStart, end: size - 1 }),
        fs.createWriteStream(tmpPath, { flags: "a", flush: true })
      );
    }
    if (fs.statSync(tmpPath).size !== header.length + (size - audioStart)) {
      throw new Error("The tagged copy is incomplete, so the original was kept");
    }
    await verify(tmpPath);
    fs.renameSync(tmpPath, target);
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
}
