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

let currentSettings: EnvSettings = { ...DEFAULT_SETTINGS };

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
    // Ignore unreadable .env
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
}

export function getEnvSettings(): EnvSettings {
  return { ...currentSettings };
}

export function saveEnvSettings(
  partial: Partial<EnvSettings>,
  workspaceRoot: string
): EnvSettings {
  currentSettings = {
    ...currentSettings,
    ...partial,
    RATE_LIMIT_DELAY:
      partial.RATE_LIMIT_DELAY != null && !Number.isNaN(Number(partial.RATE_LIMIT_DELAY))
        ? Number(partial.RATE_LIMIT_DELAY)
        : currentSettings.RATE_LIMIT_DELAY,
    COVER_ART_MIN_RESOLUTION:
      partial.COVER_ART_MIN_RESOLUTION != null &&
      !Number.isNaN(Number(partial.COVER_ART_MIN_RESOLUTION))
        ? Number(partial.COVER_ART_MIN_RESOLUTION)
        : currentSettings.COVER_ART_MIN_RESOLUTION,
    CONFIDENCE_THRESHOLD:
      partial.CONFIDENCE_THRESHOLD != null &&
      !Number.isNaN(Number(partial.CONFIDENCE_THRESHOLD))
        ? Math.min(0.95, Math.max(0.4, Number(partial.CONFIDENCE_THRESHOLD)))
        : currentSettings.CONFIDENCE_THRESHOLD,
    REQUEST_TIMEOUT:
      partial.REQUEST_TIMEOUT != null && !Number.isNaN(Number(partial.REQUEST_TIMEOUT))
        ? Number(partial.REQUEST_TIMEOUT)
        : currentSettings.REQUEST_TIMEOUT,
  };

  // Persist non-secret engine settings and configured keys to local .env inside ephemeral container
  try {
    const envPath = path.join(workspaceRoot, ".env");
    const lines = Object.entries(currentSettings).map(([k, v]) => `${k}=${v ?? ""}`);
    fs.writeFileSync(envPath, `${lines.join("\n")}\n`, "utf-8");
  } catch {
    // Keep in-memory settings even if disk write is unavailable
  }

  return getEnvSettings();
}
