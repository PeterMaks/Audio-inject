import express from "express";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import multer from "multer";
import { WebSocket, WebSocketServer } from "ws";
import {
  ensureDemoLibrary,
  findBinary,
  inspectAudioFile,
  ProgressEmitter,
  runConvertPipeline,
  runFingerprintFile,
  runInjectPipeline,
  runScanPaths,
} from "./server/audioEngine";
import { SUPPORTED_EXTENSIONS } from "./server/metadataLogic";
import {
  getEnvSettings,
  initSettingsStore,
  saveEnvSettings,
} from "./server/settingsStore";

const WORKSPACE_ROOT = process.cwd();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const UPLOADS_DIR = path.join(WORKSPACE_ROOT, "uploads");

initSettingsStore(WORKSPACE_ROOT);
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function resolveSafePath(inputPath?: string | null): string {
  if (!inputPath || !inputPath.trim()) {
    return WORKSPACE_ROOT;
  }
  const candidate = path.isAbsolute(inputPath)
    ? path.resolve(inputPath)
    : path.resolve(WORKSPACE_ROOT, inputPath);
  const rel = path.relative(WORKSPACE_ROOT, candidate);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Access denied: path must remain inside workspace");
  }
  return candidate;
}

function browseWorkspace(targetPath?: string | null) {
  const curr = resolveSafePath(targetPath);
  const resolved =
    fs.existsSync(curr) && fs.statSync(curr).isDirectory() ? curr : WORKSPACE_ROOT;

  const directories: string[] = [];
  const files: string[] = [];

  try {
    const entries = fs.readdirSync(resolved, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (
        entry.name.startsWith(".") ||
        entry.name === "node_modules" ||
        entry.name === "dist"
      ) {
        continue;
      }
      const full = path.join(resolved, entry.name);
      if (entry.isDirectory()) {
        directories.push(full);
      } else if (
        entry.isFile() &&
        SUPPORTED_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
      ) {
        files.push(full);
      }
    }
  } catch {
    // Ignore unreadable directories
  }

  const parentDir = path.dirname(resolved);
  const parent =
    resolved !== WORKSPACE_ROOT && !path.relative(WORKSPACE_ROOT, parentDir).startsWith("..")
      ? parentDir
      : null;

  return {
    current: resolved,
    parent,
    directories,
    files,
    workspaceRoot: WORKSPACE_ROOT,
  };
}

async function getSystemHealth() {
  const settings = getEnvSettings();
  const [ffmpegPath, fpcalcPath] = await Promise.all([
    findBinary("ffmpeg"),
    findBinary(settings.FPCALC_PATH || "fpcalc"),
  ]);

  return {
    python_version: `Node ${process.versions.node}`,
    in_venv: true,
    ffmpeg: {
      available: Boolean(ffmpegPath),
      path: ffmpegPath,
    },
    fpcalc: {
      available: Boolean(fpcalcPath || ffmpegPath),
      path: fpcalcPath || (ffmpegPath ? `${ffmpegPath} (PCM acoustic hash)` : null),
    },
    env_status: {
      acoustid_configured: Boolean(settings.ACOUSTID_API_KEY?.trim()),
      spotify_configured: Boolean(
        settings.SPOTIFY_CLIENT_ID?.trim() && settings.SPOTIFY_CLIENT_SECRET?.trim()
      ),
      discogs_configured: Boolean(settings.DISCOGS_TOKEN?.trim()),
      songlink_configured: Boolean(settings.SONGLINK_API_KEY?.trim()),
      confidence_threshold: settings.CONFIDENCE_THRESHOLD,
      cover_art_min_resolution: settings.COVER_ART_MIN_RESOLUTION,
      rate_limit_delay: settings.RATE_LIMIT_DELAY,
      request_timeout: settings.REQUEST_TIMEOUT,
    },
  };
}

async function handleRpcAction(
  action: string,
  params: Record<string, unknown>,
  emitProgress: ProgressEmitter
): Promise<unknown> {
  if (action === "check_system_health") {
    return getSystemHealth();
  }

  if (action === "run_scan") {
    const rawPaths = Array.isArray(params.paths) ? (params.paths as string[]) : [];
    const safePaths = rawPaths.map((p) => resolveSafePath(p));
    return runScanPaths(
      safePaths,
      params.recursive !== false,
      Boolean(params.onlyIncomplete)
    );
  }

  if (action === "run_inspect") {
    const safePath = resolveSafePath(String(params.path || ""));
    return inspectAudioFile(safePath, params.includeArtBase64 !== false);
  }

  if (action === "run_fingerprint") {
    const safePath = resolveSafePath(String(params.path || ""));
    return runFingerprintFile(safePath);
  }

  if (action === "run_inject") {
    const rawPaths = Array.isArray(params.paths) ? (params.paths as string[]) : [];
    const safePaths = rawPaths.map((p) => resolveSafePath(p));
    return runInjectPipeline(
      {
        paths: safePaths,
        threshold: params.threshold != null ? Number(params.threshold) : undefined,
        dryRun: Boolean(params.dryRun),
        overwrite: Boolean(params.overwrite),
        convertWav: params.convertWav !== false,
        recursive: params.recursive !== false,
        songLink: typeof params.songLink === "string" ? params.songLink : undefined,
      },
      emitProgress
    );
  }

  if (action === "run_convert") {
    const rawPaths = Array.isArray(params.paths) ? (params.paths as string[]) : [];
    const safePaths = rawPaths.map((p) => resolveSafePath(p));
    const outputDir =
      typeof params.outputDir === "string" && params.outputDir.trim()
        ? resolveSafePath(params.outputDir)
        : null;
    return runConvertPipeline(
      {
        paths: safePaths,
        outputDir,
        inject: params.inject !== false,
        deleteOriginal: Boolean(params.deleteOriginal),
        compressionLevel:
          params.compressionLevel != null ? Number(params.compressionLevel) : 8,
        threshold: params.threshold != null ? Number(params.threshold) : 0.7,
        dryRun: Boolean(params.dryRun),
      },
      emitProgress
    );
  }

  if (action === "get_settings" || action === "get_env") {
    return getEnvSettings();
  }

  if (action === "save_settings" || action === "set_env") {
    const incoming = (params.settings || {}) as Record<string, unknown>;
    return saveEnvSettings(incoming, WORKSPACE_ROOT);
  }

  if (action === "browse_filesystem") {
    return browseWorkspace(typeof params.path === "string" ? params.path : null);
  }

  throw new Error(`Unknown RPC action: ${action}`);
}

async function startServer() {
  const demoDir = await ensureDemoLibrary(WORKSPACE_ROOT);

  const app = express();
  app.use(express.json({ limit: "10mb" }));

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const safeName = path.basename(file.originalname).replace(/[^\w.\-\s,&()]/g, "_");
      cb(null, safeName);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 150 * 1024 * 1024, files: 50 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, SUPPORTED_EXTENSIONS.has(ext));
    },
  });

  app.get("/api/health", async (_req, res) => {
    try {
      res.json(await getSystemHealth());
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.get("/api/browse", (req, res) => {
    try {
      const target = typeof req.query.path === "string" ? req.query.path : null;
      res.json(browseWorkspace(target));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get("/api/presets", (_req, res) => {
    const presets = [
      {
        label: "Demo Audio Library",
        description: "FLAC, MP3, and 24-bit WAV masters ready to scan, tag & convert",
        path: demoDir,
      },
      {
        label: "Test Fixtures",
        description: "Included MP3 fixture with embedded 1500×1500 cover art",
        path: path.join(WORKSPACE_ROOT, "tests", "fixtures"),
      },
      {
        label: "Uploaded Files",
        description: "Audio files uploaded during this browser session",
        path: UPLOADS_DIR,
      },
    ].filter((p) => fs.existsSync(p.path));
    res.json({ presets, workspaceRoot: WORKSPACE_ROOT });
  });

  app.post("/api/upload", upload.array("files", 50), (req, res) => {
    const files = (req.files as Express.Multer.File[]) || [];
    res.json({ paths: files.map((f) => f.path) });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  const clients = new Set<WebSocket>();

  const broadcastProgress: ProgressEmitter = (payload) => {
    const frame = JSON.stringify({
      type: "event",
      event: "injector-progress",
      payload,
    });
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(frame);
      }
    }
  };

  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.on("message", async (raw) => {
      let msg: { id?: string; action?: string; params?: Record<string, unknown> };
      try {
        msg = JSON.parse(raw.toString("utf-8"));
      } catch (parseErr) {
        ws.send(JSON.stringify({ error: `Invalid JSON: ${String(parseErr)}` }));
        return;
      }

      if (!msg.action) {
        ws.send(
          JSON.stringify({
            id: msg.id,
            result: null,
            error: "Missing 'action' field in request",
          })
        );
        return;
      }

      try {
        const result = await handleRpcAction(
          msg.action,
          msg.params || {},
          broadcastProgress
        );
        ws.send(JSON.stringify({ id: msg.id, result, error: null }));
      } catch (err) {
        ws.send(
          JSON.stringify({
            id: msg.id,
            result: null,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      }
    });

    ws.on("close", () => {
      clients.delete(ws);
    });
  });

  const distDir = path.join(WORKSPACE_ROOT, "desktop", "dist");
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.join(WORKSPACE_ROOT, "desktop", "vite.config.ts"),
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`FLAC Meta Injector server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
