import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  ConvertResponse,
  EnvSettings,
  FingerprintResponse,
  HealthStatus,
  InjectResponse,
  ProgressEvent,
  ScanItem,
  ScanResponse,
} from "../types/injector";

export type UnlistenFn = () => void;

export interface BrowseResult {
  current: string;
  parent: string | null;
  directories: string[];
  files: string[];
  workspaceRoot: string;
}

export interface LibraryPreset {
  label: string;
  description: string;
  path: string;
}

/** True in the packaged desktop app, false when the page is served by the Node server. */
export const isTauriEnvironment = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

let socket: WebSocket | null = null;
let socketPromise: Promise<WebSocket> | null = null;
const pendingRequests = new Map<
  string,
  { resolve: (val: any) => void; reject: (err: any) => void }
>();
const progressListeners = new Set<(event: ProgressEvent) => void>();

const buildWsUrl = (): string => {
  if (typeof window === "undefined") return "ws://127.0.0.1:3000/ws";
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws`;
};

const getWebSocket = (): Promise<WebSocket> => {
  if (socket && socket.readyState === WebSocket.OPEN) {
    return Promise.resolve(socket);
  }
  if (socketPromise) {
    return socketPromise;
  }

  socketPromise = new Promise((resolve, reject) => {
    const ws = new WebSocket(buildWsUrl());

    ws.onopen = () => {
      socket = ws;
      socketPromise = null;
      resolve(ws);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === "event" && msg.event === "injector-progress") {
          for (const listener of progressListeners) {
            listener(msg.payload);
          }
          return;
        }

        if (msg.id && pendingRequests.has(msg.id)) {
          const { resolve: reqResolve, reject: reqReject } = pendingRequests.get(msg.id)!;
          pendingRequests.delete(msg.id);
          if (msg.error) {
            reqReject(new Error(msg.error));
          } else {
            reqResolve(msg.result);
          }
        }
      } catch (err) {
        console.warn("WebSocket parse error:", err);
      }
    };

    ws.onerror = (err) => {
      socket = null;
      socketPromise = null;
      reject(err);
    };

    ws.onclose = () => {
      socket = null;
      socketPromise = null;
      for (const { reject: reqReject } of pendingRequests.values()) {
        reqReject(new Error("WebSocket connection closed"));
      }
      pendingRequests.clear();
    };
  });

  return socketPromise;
};

async function executeCommand<T>(
  action: string,
  params: Record<string, any> = {}
): Promise<T> {
  if (isTauriEnvironment()) {
    try {
      return await invoke<T>(action, params);
    } catch (err) {
      // Tauri commands reject with a plain string.
      throw err instanceof Error ? err : new Error(String(err));
    }
  }
  const ws = await getWebSocket();
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return await new Promise<T>((resolve, reject) => {
    pendingRequests.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, action, params }));
  });
}

export const checkSystemHealth = async (): Promise<HealthStatus> => {
  try {
    return await executeCommand<HealthStatus>("check_system_health");
  } catch {
    if (!isTauriEnvironment()) {
      try {
        const res = await fetch("/api/health");
        if (res.ok) return (await res.json()) as HealthStatus;
      } catch {
      }
    }
    return {
      python_version: "Offline",
      in_venv: false,
      ffmpeg: { available: false, path: null },
      fpcalc: { available: false, path: null },
      env_status: {
        acoustid_configured: false,
        spotify_configured: false,
        confidence_threshold: 0.7,
        cover_art_min_resolution: 600,
        rate_limit_delay: 1.0,
        request_timeout: 15.0,
      },
    };
  }
};

export const runScan = async (
  paths: string[],
  recursive: boolean = true,
  onlyIncomplete: boolean = false
): Promise<ScanResponse> => {
  return await executeCommand<ScanResponse>("run_scan", {
    paths,
    recursive,
    onlyIncomplete,
  });
};

export const runInspect = async (
  path: string,
  includeArtBase64: boolean = true
): Promise<ScanItem> => {
  return await executeCommand<ScanItem>("run_inspect", {
    path,
    includeArtBase64,
  });
};

export const runFingerprint = async (path: string): Promise<FingerprintResponse> => {
  return await executeCommand<FingerprintResponse>("run_fingerprint", { path });
};

export const runInject = async (params: {
  paths: string[];
  dryRun?: boolean;
  threshold?: number;
  overwrite?: boolean;
  convertWav?: boolean;
  recursive?: boolean;
  songLink?: string;
}): Promise<InjectResponse> => {
  return await executeCommand<InjectResponse>("run_inject", {
    paths: params.paths,
    dryRun: params.dryRun ?? false,
    threshold: params.threshold ?? 0.7,
    overwrite: params.overwrite ?? false,
    convertWav: params.convertWav ?? true,
    recursive: params.recursive ?? true,
    songLink: params.songLink,
  });
};

export const runConvert = async (params: {
  paths: string[];
  outputDir?: string | null;
  inject?: boolean;
  deleteOriginal?: boolean;
  compressionLevel?: number;
  threshold?: number;
  dryRun?: boolean;
}): Promise<ConvertResponse> => {
  return await executeCommand<ConvertResponse>("run_convert", {
    paths: params.paths,
    outputDir: params.outputDir ?? null,
    inject: params.inject ?? true,
    deleteOriginal: params.deleteOriginal ?? false,
    compressionLevel: params.compressionLevel ?? 8,
    threshold: params.threshold ?? 0.7,
    dryRun: params.dryRun ?? false,
  });
};

export const getSettings = async (): Promise<EnvSettings> => {
  return await executeCommand<EnvSettings>("get_settings");
};

export const saveSettings = async (
  settings: Partial<EnvSettings>
): Promise<EnvSettings> => {
  return await executeCommand<EnvSettings>("save_settings", { settings });
};

export const browseFilesystem = async (targetPath?: string): Promise<BrowseResult> => {
  const query = targetPath ? `?path=${encodeURIComponent(targetPath)}` : "";
  const res = await fetch(`/api/browse${query}`);
  if (!res.ok) {
    throw new Error("Failed to browse workspace directory");
  }
  return (await res.json()) as BrowseResult;
};

export const fetchLibraryPresets = async (): Promise<{
  presets: LibraryPreset[];
  workspaceRoot: string;
}> => {
  const res = await fetch("/api/presets");
  if (!res.ok) {
    return { presets: [], workspaceRoot: "" };
  }
  return (await res.json()) as { presets: LibraryPreset[]; workspaceRoot: string };
};

export const uploadAudioFiles = async (files: FileList | File[]): Promise<string[]> => {
  const formData = new FormData();
  const list = Array.from(files);
  for (const file of list) {
    formData.append("files", file, file.name);
  }
  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    throw new Error("Failed to upload audio files");
  }
  const data = (await res.json()) as { paths?: string[] };
  return data.paths || [];
};

const UPLOADED_COPY_RE = /[\\/]uploads[\\/]upload-[0-9a-f-]{36}[\\/]/;

/** Link for getting an uploaded copy back, or null if the path is a file in a real folder. */
export const getUploadDownloadUrl = (filePath: string): string | null =>
  !isTauriEnvironment() && UPLOADED_COPY_RE.test(filePath)
    ? `/api/download?path=${encodeURIComponent(filePath)}`
    : null;

const runWindowCommand = async (command: string): Promise<void> => {
  if (isTauriEnvironment()) await invoke(command);
};

export const minimizeWindow = () => runWindowCommand("minimize_window");
export const maximizeWindow = () => runWindowCommand("maximize_window");
export const closeWindow = () => runWindowCommand("close_window");

/** The desktop webview handles file drops itself, so the page gets paths instead of File objects. */
export const onNativeFileDrop = async (handlers: {
  onHover: (isOver: boolean) => void;
  onDrop: (paths: string[]) => void;
}): Promise<UnlistenFn> => {
  if (!isTauriEnvironment()) return () => {};
  return await getCurrentWebview().onDragDropEvent(({ payload }) => {
    if (payload.type === "drop") {
      handlers.onHover(false);
      if (payload.paths.length > 0) handlers.onDrop(payload.paths);
    } else {
      handlers.onHover(payload.type !== "leave");
    }
  });
};

export const onInjectorProgress = async (
  callback: (event: ProgressEvent) => void
): Promise<UnlistenFn> => {
  if (isTauriEnvironment()) {
    return await listen<ProgressEvent>("injector-progress", (event) => callback(event.payload));
  }
  progressListeners.add(callback);
  getWebSocket().catch(() => {});
  return () => {
    progressListeners.delete(callback);
  };
};

export const pickAudioFiles = async (): Promise<string[]> => {
  if (isTauriEnvironment()) {
    return await executeCommand<string[]>("pick_audio_files");
  }
  return new Promise<string[]>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = ".flac,.mp3,.wav,.wave,.aiff,.aif";
    input.style.display = "none";
    document.body.appendChild(input);

    const cleanup = () => {
      if (input.parentNode) input.parentNode.removeChild(input);
    };

    input.onchange = async () => {
      try {
        if (input.files && input.files.length > 0) {
          const uploadedPaths = await uploadAudioFiles(input.files);
          resolve(uploadedPaths);
        } else {
          resolve([]);
        }
      } catch (err) {
        console.error("File upload failed:", err);
        resolve([]);
      } finally {
        cleanup();
      }
    };

    input.oncancel = () => {
      cleanup();
      resolve([]);
    };

    input.click();
  });
};

// Avoids window.prompt inside iframes.
type FolderPickerRequester = (options?: {
  title?: string;
  confirmLabel?: string;
}) => Promise<string | null>;

let folderPickerRequester: FolderPickerRequester | null = null;

export const registerFolderPicker = (requester: FolderPickerRequester | null) => {
  folderPickerRequester = requester;
};

export const pickLibraryFolder = async (options?: {
  title?: string;
  confirmLabel?: string;
}): Promise<string | null> => {
  if (isTauriEnvironment()) {
    return await executeCommand<string | null>("pick_library_folder");
  }
  if (folderPickerRequester) {
    return await folderPickerRequester(options);
  }
  return "demo-library";
};
