import React, { useEffect, useMemo, useState } from "react";
import {
  FloppyDisk,
  Key,
  Sliders,
  Eye,
  EyeSlash,
  CheckCircle,
  WarningCircle,
  ShieldCheck,
} from "@phosphor-icons/react";
import { getSettings, isTauriEnvironment, saveSettings } from "../lib/tauriClient";
import { EnvSettings } from "../types/injector";

interface SettingsModalProps {
  onSaved?: () => void;
}

interface NumericDrafts {
  COVER_ART_MIN_RESOLUTION: string;
  CONFIDENCE_THRESHOLD: string;
  RATE_LIMIT_DELAY: string;
  REQUEST_TIMEOUT: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onSaved }) => {
  const [settings, setSettings] = useState<EnvSettings>({
    ACOUSTID_API_KEY: "",
    SPOTIFY_CLIENT_ID: "",
    SPOTIFY_CLIENT_SECRET: "",
    DISCOGS_TOKEN: "",
    SONGLINK_API_KEY: "",
    MUSICBRAINZ_USER_AGENT: "flac-meta-injector/0.1.0",
    RATE_LIMIT_DELAY: 1.0,
    COVER_ART_MIN_RESOLUTION: 600,
    CONFIDENCE_THRESHOLD: 0.7,
    REQUEST_TIMEOUT: 15.0,
    FPCALC_PATH: "fpcalc",
  });

  const [numericDrafts, setNumericDrafts] = useState<NumericDrafts>({
    COVER_ART_MIN_RESOLUTION: "600",
    CONFIDENCE_THRESHOLD: "0.7",
    RATE_LIMIT_DELAY: "1",
    REQUEST_TIMEOUT: "15",
  });

  const [showSecrets, setShowSecrets] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saved" | "error">(
    "idle"
  );
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    getSettings()
      .then((data) => {
        setSettings((prev) => {
          const merged = { ...prev, ...data };
          setNumericDrafts({
            COVER_ART_MIN_RESOLUTION: String(merged.COVER_ART_MIN_RESOLUTION),
            CONFIDENCE_THRESHOLD: String(merged.CONFIDENCE_THRESHOLD),
            RATE_LIMIT_DELAY: String(merged.RATE_LIMIT_DELAY),
            REQUEST_TIMEOUT: String(merged.REQUEST_TIMEOUT),
          });
          return merged;
        });
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load settings:", err);
        setLoading(false);
      });
  }, []);

  const validationErrors = useMemo(() => {
    const errors: Record<string, string> = {};

    if (!settings.MUSICBRAINZ_USER_AGENT.trim()) {
      errors.MUSICBRAINZ_USER_AGENT =
        "Provide a non empty MusicBrainz user agent identifier.";
    }

    const artRes = Number(numericDrafts.COVER_ART_MIN_RESOLUTION);
    if (
      numericDrafts.COVER_ART_MIN_RESOLUTION.trim() === "" ||
      !Number.isFinite(artRes) ||
      !Number.isInteger(artRes) ||
      artRes < 200 ||
      artRes > 6000
    ) {
      errors.COVER_ART_MIN_RESOLUTION =
        "Enter a whole pixel resolution between 200 and 6000.";
    }

    const confidence = Number(numericDrafts.CONFIDENCE_THRESHOLD);
    if (
      numericDrafts.CONFIDENCE_THRESHOLD.trim() === "" ||
      !Number.isFinite(confidence) ||
      confidence < 0.4 ||
      confidence > 0.95
    ) {
      errors.CONFIDENCE_THRESHOLD =
        "Enter a match confidence value between 0.40 and 0.95.";
    }

    const rateLimit = Number(numericDrafts.RATE_LIMIT_DELAY);
    if (
      numericDrafts.RATE_LIMIT_DELAY.trim() === "" ||
      !Number.isFinite(rateLimit) ||
      rateLimit < 0 ||
      rateLimit > 30
    ) {
      errors.RATE_LIMIT_DELAY = "Enter a delay between 0 and 30 seconds.";
    }

    const timeout = Number(numericDrafts.REQUEST_TIMEOUT);
    if (
      numericDrafts.REQUEST_TIMEOUT.trim() === "" ||
      !Number.isFinite(timeout) ||
      timeout < 5 ||
      timeout > 120
    ) {
      errors.REQUEST_TIMEOUT = "Enter a timeout between 5 and 120 seconds.";
    }

    return errors;
  }, [settings.MUSICBRAINZ_USER_AGENT, numericDrafts]);

  const hasValidationErrors = Object.keys(validationErrors).length > 0;

  const updateTextField = <K extends keyof EnvSettings>(
    key: K,
    value: EnvSettings[K]
  ) => {
    setSaveStatus("idle");
    setSaveError(null);
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  // The server sends stored keys as dots. Drop them once the user starts typing a new key.
  const updateSecretField = (
    key: "ACOUSTID_API_KEY" | "SPOTIFY_CLIENT_SECRET" | "DISCOGS_TOKEN" | "SONGLINK_API_KEY",
    value: string
  ) => updateTextField(key, value.replace(/\u2022/g, ""));

  const updateNumericDraft = (key: keyof NumericDrafts, value: string) => {
    setSaveStatus("idle");
    setSaveError(null);
    setNumericDrafts((prev) => ({ ...prev, [key]: value }));
    const parsed = Number(value);
    if (value.trim() !== "" && Number.isFinite(parsed)) {
      setSettings((prev) => ({ ...prev, [key]: parsed }));
    }
  };

  const handleSave = async () => {
    if (hasValidationErrors || saving) return;
    setSaving(true);
    setSaveStatus("idle");
    setSaveError(null);
    const payload: EnvSettings = {
      ...settings,
      MUSICBRAINZ_USER_AGENT: settings.MUSICBRAINZ_USER_AGENT.trim(),
      COVER_ART_MIN_RESOLUTION: parseInt(
        numericDrafts.COVER_ART_MIN_RESOLUTION,
        10
      ),
      CONFIDENCE_THRESHOLD: parseFloat(numericDrafts.CONFIDENCE_THRESHOLD),
      RATE_LIMIT_DELAY: parseFloat(numericDrafts.RATE_LIMIT_DELAY),
      REQUEST_TIMEOUT: parseFloat(numericDrafts.REQUEST_TIMEOUT),
    };
    try {
      const updated = await saveSettings(payload);
      setSettings((prev) => ({ ...prev, ...updated }));
      setNumericDrafts({
        COVER_ART_MIN_RESOLUTION: String(updated.COVER_ART_MIN_RESOLUTION),
        CONFIDENCE_THRESHOLD: String(updated.CONFIDENCE_THRESHOLD),
        RATE_LIMIT_DELAY: String(updated.RATE_LIMIT_DELAY),
        REQUEST_TIMEOUT: String(updated.REQUEST_TIMEOUT),
      });
      setSaveStatus("saved");
      onSaved?.();
    } catch (e) {
      console.error("Failed to save settings:", e);
      setSaveStatus("error");
      setSaveError(
        e instanceof Error ? e.message : "Could not write settings to disk."
      );
    } finally {
      setSaving(false);
    }
  };

  const inputBaseClass =
    "w-full px-3 py-2 rounded-xl bg-[#181818] border caption-4 text-[#F5F5F7] placeholder:text-[#6E6E73] focus:outline-none focus:ring-2 transition-colors";

  const getInputClass = (hasError: boolean, mono: boolean = true) =>
    `${inputBaseClass} ${mono ? "font-mono" : "tabular-nums"} ${
      hasError
        ? "border-[#FF453A] focus:border-[#FF453A] focus:ring-[#FF453A]/30"
        : "border-white/[0.12] focus:border-[#0A84FF] focus:ring-[#0A84FF]/30"
    }`;

  if (loading) {
    return (
      <div
        className="flex flex-col h-full gap-4 overflow-y-auto pr-1 max-w-2xl"
        aria-busy="true"
        aria-label="Loading settings"
      >
        <div className="rounded-2xl apple-surface p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="h-6 w-56 rounded-lg skeleton-block" />
            <div className="h-6 w-20 rounded-lg skeleton-block" />
          </div>
          <div className="h-px bg-white/[0.08]" />
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="grid grid-cols-1 sm:grid-cols-3 items-center gap-2 sm:gap-3"
              >
                <div className="h-4 w-32 rounded-lg skeleton-block" />
                <div className="sm:col-span-2 h-10 w-full rounded-xl skeleton-block" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl apple-surface p-4 space-y-4">
          <div className="h-6 w-48 rounded-lg skeleton-block" />
          <div className="h-px bg-white/[0.08]" />
          <div className="space-y-3">
            {[0, 1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="grid grid-cols-1 sm:grid-cols-3 items-center gap-2 sm:gap-3"
              >
                <div className="h-4 w-36 rounded-lg skeleton-block" />
                <div className="sm:col-span-2 h-10 w-full rounded-xl skeleton-block" />
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl apple-surface p-4 flex items-center justify-between">
          <div className="h-4 w-48 rounded-lg skeleton-block" />
          <div className="h-10 w-32 rounded-xl skeleton-block" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full gap-4 overflow-y-auto pr-1 max-w-2xl">
      <section className="rounded-2xl apple-surface p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Key size={18} className="text-[#0A84FF] shrink-0" />
            <h2 className="title-4 text-[#F5F5F7]">
              Streaming and acoustic credentials
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowSecrets(!showSecrets)}
            className="apple-btn-ghost rounded-lg button-xsm gap-1 shrink-0"
          >
            {showSecrets ? (
              <>
                <EyeSlash size={14} />
                <span>Hide keys</span>
              </>
            ) : (
              <>
                <Eye size={14} />
                <span>Show keys</span>
              </>
            )}
          </button>
        </div>

        <div className="h-px bg-white/[0.08]" />

        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 items-start sm:items-center gap-2 sm:gap-3">
            <label
              htmlFor="settings-acoustid"
              className="caption-4 text-[#A1A1A6]"
            >
              AcoustID API key
            </label>
            <input
              id="settings-acoustid"
              type={showSecrets ? "text" : "password"}
              placeholder="Required for Chromaprint waveform lookup"
              value={settings.ACOUSTID_API_KEY}
              onChange={(e) =>
                updateSecretField("ACOUSTID_API_KEY", e.target.value)
              }
              className={`sm:col-span-2 ${getInputClass(false, true)}`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start sm:items-center gap-2 sm:gap-3">
            <label
              htmlFor="settings-spotify-id"
              className="caption-4 text-[#A1A1A6]"
            >
              Spotify client ID
            </label>
            <input
              id="settings-spotify-id"
              type="text"
              placeholder="Optional fallback to Apple Music and Deezer"
              value={settings.SPOTIFY_CLIENT_ID}
              onChange={(e) =>
                updateTextField("SPOTIFY_CLIENT_ID", e.target.value)
              }
              className={`sm:col-span-2 ${getInputClass(false, true)}`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start sm:items-center gap-2 sm:gap-3">
            <label
              htmlFor="settings-spotify-secret"
              className="caption-4 text-[#A1A1A6]"
            >
              Spotify client secret
            </label>
            <input
              id="settings-spotify-secret"
              type={showSecrets ? "text" : "password"}
              placeholder="Optional Spotify secret"
              value={settings.SPOTIFY_CLIENT_SECRET}
              onChange={(e) =>
                updateSecretField("SPOTIFY_CLIENT_SECRET", e.target.value)
              }
              className={`sm:col-span-2 ${getInputClass(false, true)}`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start sm:items-center gap-2 sm:gap-3">
            <label
              htmlFor="settings-discogs"
              className="caption-4 text-[#A1A1A6]"
            >
              Discogs token
            </label>
            <input
              id="settings-discogs"
              type={showSecrets ? "text" : "password"}
              placeholder="Optional Discogs personal token"
              value={settings.DISCOGS_TOKEN || ""}
              onChange={(e) => updateSecretField("DISCOGS_TOKEN", e.target.value)}
              className={`sm:col-span-2 ${getInputClass(false, true)}`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start sm:items-center gap-2 sm:gap-3">
            <label
              htmlFor="settings-songlink"
              className="caption-4 text-[#A1A1A6]"
            >
              Songlink API key
            </label>
            <input
              id="settings-songlink"
              type={showSecrets ? "text" : "password"}
              placeholder="Optional Songlink or Odesli API key"
              value={settings.SONGLINK_API_KEY || ""}
              onChange={(e) =>
                updateSecretField("SONGLINK_API_KEY", e.target.value)
              }
              className={`sm:col-span-2 ${getInputClass(false, true)}`}
            />
          </div>
        </div>
      </section>

      <section className="rounded-2xl apple-surface p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders size={18} className="text-[#0A84FF] shrink-0" />
          <h2 className="title-4 text-[#F5F5F7]">
            Engine and network parameters
          </h2>
        </div>

        <div className="h-px bg-white/[0.08]" />

        <div className="space-y-3 tabular-nums">
          <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2 sm:gap-3">
            <label
              htmlFor="settings-user-agent"
              className="caption-4 text-[#A1A1A6] sm:pt-2"
            >
              MusicBrainz user agent
            </label>
            <div className="sm:col-span-2 space-y-1">
              <input
                id="settings-user-agent"
                type="text"
                value={settings.MUSICBRAINZ_USER_AGENT}
                aria-invalid={Boolean(validationErrors.MUSICBRAINZ_USER_AGENT)}
                onChange={(e) =>
                  updateTextField("MUSICBRAINZ_USER_AGENT", e.target.value)
                }
                className={getInputClass(
                  Boolean(validationErrors.MUSICBRAINZ_USER_AGENT),
                  true
                )}
              />
              {validationErrors.MUSICBRAINZ_USER_AGENT && (
                <p className="caption-5 text-[#FF453A]">
                  {validationErrors.MUSICBRAINZ_USER_AGENT}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start sm:items-center gap-2 sm:gap-3">
            <label
              htmlFor="settings-fpcalc"
              className="caption-4 text-[#A1A1A6]"
            >
              Chromaprint binary (fpcalc)
            </label>
            <input
              id="settings-fpcalc"
              type="text"
              value={settings.FPCALC_PATH}
              readOnly={!isTauriEnvironment()}
              title={
                isTauriEnvironment()
                  ? undefined
                  : "Set FPCALC_PATH in the .env file and restart the server"
              }
              onChange={(e) => updateTextField("FPCALC_PATH", e.target.value)}
              className={`sm:col-span-2 ${getInputClass(false, true)} read-only:opacity-60`}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2 sm:gap-3">
            <label
              htmlFor="settings-art-res"
              className="caption-4 text-[#A1A1A6] sm:pt-2"
            >
              Minimum artwork size (px)
            </label>
            <div className="sm:col-span-2 space-y-1">
              <input
                id="settings-art-res"
                type="number"
                step="100"
                min="200"
                max="6000"
                value={numericDrafts.COVER_ART_MIN_RESOLUTION}
                aria-invalid={Boolean(
                  validationErrors.COVER_ART_MIN_RESOLUTION
                )}
                onChange={(e) =>
                  updateNumericDraft("COVER_ART_MIN_RESOLUTION", e.target.value)
                }
                className={getInputClass(
                  Boolean(validationErrors.COVER_ART_MIN_RESOLUTION),
                  false
                )}
              />
              {validationErrors.COVER_ART_MIN_RESOLUTION && (
                <p className="caption-5 text-[#FF453A]">
                  {validationErrors.COVER_ART_MIN_RESOLUTION}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2 sm:gap-3">
            <label
              htmlFor="settings-confidence"
              className="caption-4 text-[#A1A1A6] sm:pt-2"
            >
              Default confidence (0.40 to 0.95)
            </label>
            <div className="sm:col-span-2 space-y-1">
              <input
                id="settings-confidence"
                type="number"
                step="0.05"
                min="0.4"
                max="0.95"
                value={numericDrafts.CONFIDENCE_THRESHOLD}
                aria-invalid={Boolean(validationErrors.CONFIDENCE_THRESHOLD)}
                onChange={(e) =>
                  updateNumericDraft("CONFIDENCE_THRESHOLD", e.target.value)
                }
                className={getInputClass(
                  Boolean(validationErrors.CONFIDENCE_THRESHOLD),
                  false
                )}
              />
              {validationErrors.CONFIDENCE_THRESHOLD && (
                <p className="caption-5 text-[#FF453A]">
                  {validationErrors.CONFIDENCE_THRESHOLD}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2 sm:gap-3">
            <label
              htmlFor="settings-rate-limit"
              className="caption-4 text-[#A1A1A6] sm:pt-2"
            >
              Rate limit delay (0 to 30 sec)
            </label>
            <div className="sm:col-span-2 space-y-1">
              <input
                id="settings-rate-limit"
                type="number"
                step="0.2"
                min="0"
                max="30"
                value={numericDrafts.RATE_LIMIT_DELAY}
                aria-invalid={Boolean(validationErrors.RATE_LIMIT_DELAY)}
                onChange={(e) =>
                  updateNumericDraft("RATE_LIMIT_DELAY", e.target.value)
                }
                className={getInputClass(
                  Boolean(validationErrors.RATE_LIMIT_DELAY),
                  false
                )}
              />
              {validationErrors.RATE_LIMIT_DELAY && (
                <p className="caption-5 text-[#FF453A]">
                  {validationErrors.RATE_LIMIT_DELAY}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2 sm:gap-3">
            <label
              htmlFor="settings-timeout"
              className="caption-4 text-[#A1A1A6] sm:pt-2"
            >
              Request timeout (5 to 120 sec)
            </label>
            <div className="sm:col-span-2 space-y-1">
              <input
                id="settings-timeout"
                type="number"
                step="1"
                min="5"
                max="120"
                value={numericDrafts.REQUEST_TIMEOUT}
                aria-invalid={Boolean(validationErrors.REQUEST_TIMEOUT)}
                onChange={(e) =>
                  updateNumericDraft("REQUEST_TIMEOUT", e.target.value)
                }
                className={getInputClass(
                  Boolean(validationErrors.REQUEST_TIMEOUT),
                  false
                )}
              />
              {validationErrors.REQUEST_TIMEOUT && (
                <p className="caption-5 text-[#FF453A]">
                  {validationErrors.REQUEST_TIMEOUT}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl apple-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {hasValidationErrors ? (
            <>
              <WarningCircle
                size={16}
                weight="fill"
                className="text-[#FF453A] shrink-0"
              />
              <span className="caption-4 text-[#FF453A]">
                Resolve highlighted fields before saving.
              </span>
            </>
          ) : saveStatus === "error" ? (
            <>
              <WarningCircle
                size={16}
                weight="fill"
                className="text-[#FF453A] shrink-0"
              />
              <span className="caption-4 text-[#FF453A] truncate">
                {saveError || "Unable to save settings."}
              </span>
            </>
          ) : saveStatus === "saved" ? (
            <>
              <CheckCircle
                size={16}
                weight="fill"
                className="text-[#30D158] shrink-0"
              />
              <span className="caption-4 text-[#30D158]">
                Settings saved to disk.
              </span>
            </>
          ) : (
            <>
              <ShieldCheck size={16} className="text-[#A1A1A6] shrink-0" />
              <span className="caption-4 text-[#A1A1A6]">
                Credentials are stored locally on this machine.
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={loading || saving || hasValidationErrors}
          className="apple-btn-primary rounded-xl button-sm gap-2 px-4 py-2 shrink-0"
        >
          <FloppyDisk size={16} weight="bold" />
          <span>{saving ? "Saving…" : "Save settings"}</span>
        </button>
      </section>
    </div>
  );
};
