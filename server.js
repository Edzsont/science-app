const express = require("express");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const app = express();
const PORT = 3000;
const HOST = "0.0.0.0";
const ROOT_DIR = path.resolve(__dirname);

const COMPRESSIBLE_MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};
const MIN_COMPRESS_BYTES = 1024;
const compressedAssetCache = new Map();

function getPreferredEncoding(acceptEncoding) {
  if (!acceptEncoding || typeof acceptEncoding !== "string") return null;
  if (/\bbr\b/i.test(acceptEncoding)) return "br";
  if (/\bgzip\b/i.test(acceptEncoding)) return "gzip";
  return null;
}

function getCompressedBuffer(absPath, ext, encoding, stat) {
  const key = `${absPath}|${encoding}|${stat.mtimeMs}`;
  const cached = compressedAssetCache.get(key);
  if (cached) return Promise.resolve(cached);

  return fs.promises.readFile(absPath).then(raw => new Promise((resolve, reject) => {
    const done = (err, compressed) => {
      if (err) {
        reject(err);
        return;
      }
      if (compressedAssetCache.size >= 128) {
        const oldestKey = compressedAssetCache.keys().next().value;
        compressedAssetCache.delete(oldestKey);
      }
      compressedAssetCache.set(key, compressed);
      resolve(compressed);
    };
    if (encoding === "br") {
      zlib.brotliCompress(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }, done);
    } else {
      zlib.gzip(raw, { level: 6 }, done);
    }
  }));
}

app.use(async (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const encoding = getPreferredEncoding(req.headers["accept-encoding"]);
  if (!encoding) return next();

  const urlPath = req.path === "/" ? "/index.html" : req.path;
  const relPath = urlPath.replace(/^\/+/, "");
  const absPath = path.resolve(ROOT_DIR, relPath);
  if (!absPath.startsWith(ROOT_DIR + path.sep)) return next();

  const ext = path.extname(absPath).toLowerCase();
  const contentType = COMPRESSIBLE_MIME[ext];
  if (!contentType) return next();

  try {
    const stat = await fs.promises.stat(absPath);
    if (!stat.isFile() || stat.size < MIN_COMPRESS_BYTES) return next();

    const compressed = await getCompressedBuffer(absPath, ext, encoding, stat);
    const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}-${encoding}"`;

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Encoding", encoding);
    res.setHeader("Vary", "Accept-Encoding");
    res.setHeader("ETag", etag);
    res.setHeader(
      "Cache-Control",
      ext === ".html" ? "no-cache" : "public, max-age=3600"
    );

    if (req.headers["if-none-match"] === etag) {
      res.status(304).end();
      return;
    }

    res.setHeader("Content-Length", compressed.length);
    if (req.method === "HEAD") {
      res.status(200).end();
      return;
    }
    res.status(200).send(compressed);
  } catch (_) {
    next();
  }
});

const AVATARS_DIR = path.join(ROOT_DIR, "assets", "avatars");
const AVATAR_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif"]);
const SAFE_AVATAR_NAME = /^[A-Za-z0-9._-]+$/;

function formatAvatarLabel(filename) {
  const base = filename.replace(/\.[^.]+$/, "").replace(/^\d+[-_.\s]*/, "");
  const words = base.replace(/[-_]+/g, " ").trim();
  if (!words) return filename;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

app.get("/api/avatars", async (_req, res) => {
  try {
    const entries = await fs.promises.readdir(AVATARS_DIR, { withFileTypes: true });
    const avatars = entries
      .filter(entry => entry.isFile())
      .map(entry => entry.name)
      .filter(name => !name.startsWith(".") && SAFE_AVATAR_NAME.test(name))
      .filter(name => AVATAR_EXTS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
      .slice(0, 60)
      .map(filename => ({
        id: filename.replace(/\.[^.]+$/, ""),
        filename,
        label: formatAvatarLabel(filename),
        url: `/assets/avatars/${filename}`
      }));
    res.setHeader("Cache-Control", "no-cache");
    res.json({ avatars });
  } catch (err) {
    if (err && err.code === "ENOENT") {
      res.setHeader("Cache-Control", "no-cache");
      res.json({ avatars: [] });
      return;
    }
    res.status(500).json({ avatars: [] });
  }
});

app.use(express.static(ROOT_DIR, {
  maxAge: "1h",
  setHeaders(res, filePath) {
    if (filePath.endsWith(".html")) {
      res.setHeader("Cache-Control", "no-cache");
    }
  }
}));

app.use((_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(ROOT_DIR, "index.html"));
});

app.listen(PORT, HOST, () => {
  console.log(`Math & Physics Interactive Lab running at http://${HOST}:${PORT}`);
});
