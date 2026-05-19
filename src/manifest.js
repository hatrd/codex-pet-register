const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { CODEX_COMPATIBILITY } = require("./config");
const { manifestHash, sha256Hex } = require("./hash");

const REQUIRED_FIELDS = ["id", "displayName", "description", "spritesheetPath"];
const SUPPORTED_SPRITESHEET_EXTENSIONS = new Set([".png", ".webp", ".gif"]);

function normalizeGithubBlobUrl(input) {
  if (typeof input !== "string") {
    return input;
  }

  const match = input.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
  if (!match) {
    return input;
  }

  const [, owner, repo, ref, filePath] = match;
  return `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${filePath}`;
}

function toLocation(input) {
  const normalized = normalizeGithubBlobUrl(input);
  if (/^https?:\/\//.test(normalized) || normalized.startsWith("file://")) {
    return normalized;
  }

  return pathToFileURL(path.resolve(normalized)).toString();
}

function isHttp(location) {
  return /^https?:\/\//.test(location);
}

function isFileUrl(location) {
  return location.startsWith("file://");
}

function filePathFromLocation(location) {
  if (isFileUrl(location)) {
    return decodeURIComponent(new URL(location).pathname).replace(/^\/([A-Za-z]:\/)/, "$1");
  }

  return path.resolve(location);
}

async function readLocation(location) {
  if (isHttp(location)) {
    const response = await fetch(location);
    if (!response.ok) {
      throw new Error(`Fetch failed for ${location}: HTTP ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  return fs.readFileSync(filePathFromLocation(location));
}

async function loadManifest(input) {
  const location = toLocation(input);
  const bytes = await readLocation(location);
  let manifest;
  try {
    manifest = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new Error(`Manifest is not valid JSON: ${error.message}`);
  }

  return {
    manifest,
    location,
    hash: manifestHash(manifest),
    byteHash: `sha256:${sha256Hex(bytes)}`
  };
}

function resolveFromManifest(manifestLocation, relativePath) {
  const normalizedPath = normalizeGithubBlobUrl(relativePath);
  if (/^https?:\/\//.test(normalizedPath) || normalizedPath.startsWith("file://")) {
    return normalizedPath;
  }

  const clean = path.posix.normalize(normalizedPath.replace(/\\/g, "/"));
  if (clean === ".." || clean.startsWith("../") || path.posix.isAbsolute(clean)) {
    throw new Error(`Unsafe asset path ${relativePath}`);
  }

  if (isHttp(manifestLocation)) {
    return new URL(clean, manifestLocation).toString();
  }

  const manifestPath = filePathFromLocation(manifestLocation);
  return pathToFileURL(path.resolve(path.dirname(manifestPath), clean)).toString();
}

function validateManifestObject(manifest, options = {}) {
  const errors = [];

  for (const field of REQUIRED_FIELDS) {
    if (typeof manifest[field] !== "string" || manifest[field].trim() === "") {
      errors.push(`Missing required field ${field}`);
    }
  }

  if (manifest.id && !/^[a-z0-9][a-z0-9-_]{1,63}$/.test(manifest.id)) {
    errors.push("id must be lowercase kebab/snake friendly text");
  }

  const spritesheetPath = manifest.spritesheetPath || "";
  const ext = path.extname(spritesheetPath.split("?")[0]).toLowerCase();
  if (spritesheetPath && !SUPPORTED_SPRITESHEET_EXTENSIONS.has(ext)) {
    errors.push(`Unsupported spritesheet format ${ext || "(none)"}`);
  }

  const compatibility = manifest.codexCompatibility || CODEX_COMPATIBILITY;
  if (compatibility !== CODEX_COMPATIBILITY) {
    errors.push(`Unsupported Codex compatibility ${compatibility}`);
  }

  if (manifest.assets && !Array.isArray(manifest.assets)) {
    errors.push("assets must be an array when present");
  }

  if (options.manifestLocation && spritesheetPath) {
    try {
      resolveFromManifest(options.manifestLocation, spritesheetPath);
    } catch (error) {
      errors.push(error.message);
    }
  }

  return {
    ok: errors.length === 0,
    errors
  };
}

async function validateManifest(input) {
  const loaded = await loadManifest(input);
  const validation = validateManifestObject(loaded.manifest, { manifestLocation: loaded.location });
  let spritesheetUrl = null;
  if (loaded.manifest.spritesheetPath) {
    try {
      spritesheetUrl = resolveFromManifest(loaded.location, loaded.manifest.spritesheetPath);
    } catch (_error) {
      spritesheetUrl = null;
    }
  }

  return {
    ...loaded,
    ...validation,
    normalizedUrl: normalizeGithubBlobUrl(input),
    requiredFields: REQUIRED_FIELDS,
    spritesheetUrl
  };
}

async function verifyAsset(assetUrl) {
  const bytes = await readLocation(assetUrl);
  return {
    url: assetUrl,
    size: bytes.length,
    hash: `sha256:${sha256Hex(bytes)}`
  };
}

module.exports = {
  REQUIRED_FIELDS,
  SUPPORTED_SPRITESHEET_EXTENSIONS,
  filePathFromLocation,
  loadManifest,
  normalizeGithubBlobUrl,
  readLocation,
  resolveFromManifest,
  toLocation,
  validateManifest,
  validateManifestObject,
  verifyAsset
};
