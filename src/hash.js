const crypto = require("crypto");

function stable(value) {
  if (Array.isArray(value)) {
    return value.map(stable);
  }

  if (value && typeof value === "object" && value.constructor === Object) {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = stable(value[key]);
        return acc;
      }, {});
  }

  return value;
}

function canonicalJson(value) {
  return JSON.stringify(stable(value));
}

function sha256Hex(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function manifestHash(manifest) {
  return `sha256:${sha256Hex(Buffer.from(canonicalJson(manifest), "utf8"))}`;
}

function deterministicSignature(parts) {
  return sha256Hex(Buffer.from(parts.join("|"), "utf8")).slice(0, 64);
}

module.exports = {
  canonicalJson,
  deterministicSignature,
  manifestHash,
  sha256Hex
};
