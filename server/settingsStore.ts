import fs from "node:fs";
import path from "node:path";

export interface EnvSettings {
  ACOUSTID_API_KEY: string;
  SPOTIFY_CLIENT_ID: string;
  SPOTIFY_CLIENT_SECRET: string;
  DISCOGS_TOKEN: string;
  SONGLINK_API_KEY: string;
  MUSICBRAINZ_USER_AGENT: string;
  RATE_LIMIT_DELAY: number;
  COVER_ART_MIN_RESOLUTION: number;
  CONFIDENCE_THRESHOLD: number;
  REQUEST_TIMEOUT: number;
  FPCALC_PATH: string;
}

const DEFAULT_SETTINGS: EnvSettings = {
  ACOUSTID_API_KEY: process.env.ACOUSTID_API_KEY || "",
  SPOTIFY_CLIENT_ID: process.env.SPOTIFY_CLIENT_ID || "",
  SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET || "",
  DISCOGS_TOKEN: process.env.DISCOGS_TOKEN || "",
  SONGLINK_API_KEY: process.env.SONGLINK_API_KEY || "",
  MUSICBRAINZ_USER_AGENT:
    process.env.MUSICBRAINZ_USER_AGENT || "flac-meta-injector/0.1.0",
  RATE_LIMIT_DELAY: Number(process.env.RATE_LIMIT_DELAY) || 1.0,
  COVER_ART_MIN_RESOLUTION: Number(process.env.COVER_ART_MIN_RESOLUTION) || 600,
  CONFIDENCE_THRESHOLD: Number(process.env.CONFIDENCE_THRESHOLD) || 0.7,
  REQUEST_TIMEOUT: Number(process.env.REQUEST_TIMEOUT) || 15.0,
  FPCALC_PATH: process.env.FPCALC_PATH || "fpcalc",
};

const SECRET_KEYS = [
  "ACOUSTID_API_KEY",
  "SPOTIFY_CLIENT_SECRET",
  "DISCOGS_TOKEN",
  "SONGLINK_API_KEY",
] as const;

const TEXT_KEYS = [...SECRET_KEYS, "SPOTIFY_CLIENT_ID", "MUSICBRAINZ_USER_AGENT"] as const;

const NUMBER_KEYS = [
  "RATE_LIMIT_DELAY",
  "COVER_ART_MIN_RESOLUTION",
  "CONFIDENCE_THRESHOLD",
  "REQUEST_TIMEOUT",
] as const;

/** Stands in for a stored secret, so clients can see that it is set but not what it is. */
export const SECRET_MASK = "\u2022".repeat(8);

let currentSettings: EnvSettings = { ...DEFAULT_SETTINGS };
let musicFolders: string[] = [];

function parseEnvFile(envPath: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return result;
  try {
    const content = fs.readFileSync(envPath, "utf-8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#") || !line.includes("=")) continue;
      const idx = line.indexOf("=");
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
      if (key) result[key] = val;
    }
  } catch {
  }
  return result;
}

export function initSettingsStore(workspaceRoot: string): void {
  const envPath = path.join(workspaceRoot, ".env");
  const fileVars = parseEnvFile(envPath);

  currentSettings = {
    ACOUSTID_API_KEY: fileVars.ACOUSTID_API_KEY ?? DEFAULT_SETTINGS.ACOUSTID_API_KEY,
    SPOTIFY_CLIENT_ID: fileVars.SPOTIFY_CLIENT_ID ?? DEFAULT_SETTINGS.SPOTIFY_CLIENT_ID,
    SPOTIFY_CLIENT_SECRET:
      fileVars.SPOTIFY_CLIENT_SECRET ?? DEFAULT_SETTINGS.SPOTIFY_CLIENT_SECRET,
    DISCOGS_TOKEN: fileVars.DISCOGS_TOKEN ?? DEFAULT_SETTINGS.DISCOGS_TOKEN,
    SONGLINK_API_KEY: fileVars.SONGLINK_API_KEY ?? DEFAULT_SETTINGS.SONGLINK_API_KEY,
    MUSICBRAINZ_USER_AGENT:
      fileVars.MUSICBRAINZ_USER_AGENT || DEFAULT_SETTINGS.MUSICBRAINZ_USER_AGENT,
    RATE_LIMIT_DELAY: Number(fileVars.RATE_LIMIT_DELAY) || DEFAULT_SETTINGS.RATE_LIMIT_DELAY,
    COVER_ART_MIN_RESOLUTION:
      Number(fileVars.COVER_ART_MIN_RESOLUTION) || DEFAULT_SETTINGS.COVER_ART_MIN_RESOLUTION,
    CONFIDENCE_THRESHOLD:
      Number(fileVars.CONFIDENCE_THRESHOLD) || DEFAULT_SETTINGS.CONFIDENCE_THRESHOLD,
    REQUEST_TIMEOUT: Number(fileVars.REQUEST_TIMEOUT) || DEFAULT_SETTINGS.REQUEST_TIMEOUT,
    FPCALC_PATH: fileVars.FPCALC_PATH || DEFAULT_SETTINGS.FPCALC_PATH,
  };

  musicFolders = (fileVars.MUSIC_FOLDERS || process.env.MUSIC_FOLDERS || "")
    .split(";")
    .map((entry) => entry.trim())
    .filter((entry) => path.isAbsolute(entry))
    .map((entry) => path.resolve(entry));
}

export function getEnvSettings(): EnvSettings {
  return { ...currentSettings };
}

/** Folders outside the workspace that the user opened up in .env. Clients cannot change them. */
export function getMusicFolders(): string[] {
  return [...musicFolders];
}

export function getPublicSettings(): EnvSettings {
  const visible = getEnvSettings();
  for (const key of SECRET_KEYS) {
    if (visible[key]) visible[key] = SECRET_MASK;
  }
  return visible;
}

/** Keeps the settings a client may change. FPCALC_PATH is left out because it is executed. */
function pickUpdates(incoming: Record<string, unknown>): Partial<EnvSettings> {
  const updates: Partial<EnvSettings> = {};
  for (const key of TEXT_KEYS) {
    const value = incoming[key];
    if (typeof value !== "string" || value === SECRET_MASK) continue;
    // A line break would add a separate setting to the file.
    updates[key] = value.replace(/[\r\n]+/g, " ").trim();
  }
  for (const key of NUMBER_KEYS) {
    const value = incoming[key];
    if (value == null || value === "" || !Number.isFinite(Number(value))) continue;
    updates[key] = Number(value);
  }
  if (updates.CONFIDENCE_THRESHOLD != null) {
    updates.CONFIDENCE_THRESHOLD = Math.min(0.95, Math.max(0.4, updates.CONFIDENCE_THRESHOLD));
  }
  return updates;
}

function updateEnvText(content: string, updates: Partial<EnvSettings>): string {
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const remaining = new Map(Object.entries(updates).map(([k, v]) => [k, String(v ?? "")]));
  const written = new Set<string>();
  const lines = content ? content.replace(/\r?\n$/, "").split(/\r?\n/) : [];

  const updated = lines.map((line) => {
    const key = line.trimStart().startsWith("#") ? "" : line.split("=", 1)[0].trim();
    if (!line.includes("=") || !remaining.has(key)) return line;
    written.add(key);
    return `${key}=${remaining.get(key)}`;
  });
  for (const [key, value] of remaining) {
    if (!written.has(key)) updated.push(`${key}=${value}`);
  }
  return `${updated.join(eol)}${eol}`;
}

export function saveEnvSettings(
  incoming: Record<string, unknown>,
  workspaceRoot: string
): EnvSettings {
  const updates = pickUpdates(incoming);
  const envPath = path.join(workspaceRoot, ".env");
  const content = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf-8") : "";

  try {
    fs.writeFileSync(envPath, updateEnvText(content, updates), "utf-8");
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Could not save settings to ${envPath}: ${reason}`);
  }

  currentSettings = { ...currentSettings, ...updates };
  return getEnvSettings();
}
