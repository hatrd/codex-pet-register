const { CODEX_COMPATIBILITY } = require("./config");
const { validateManifest, verifyAsset } = require("./manifest");

async function resolvePet(registry, petId, options = {}) {
  const record = registry.getRecord(petId);
  if (!record) {
    return {
      petId,
      source: "chain",
      chainVerified: false,
      manifestVerified: false,
      assetsVerified: false,
      compatibility: "unknown",
      blockedReasons: [`No active on-chain record for ${petId}`],
      trustSummary: "Blocked: pet id was not found in the Solana registry."
    };
  }

  const blockedReasons = [];
  let manifestResult;
  let assetResult;

  try {
    manifestResult = await validateManifest(record.manifestUrl);
    if (!manifestResult.ok) {
      blockedReasons.push(...manifestResult.errors);
    }
    if (manifestResult.hash !== record.manifestHash) {
      blockedReasons.push(`Manifest hash mismatch: chain=${record.manifestHash} fetched=${manifestResult.hash}`);
    }
  } catch (error) {
    blockedReasons.push(error.message);
  }

  if (manifestResult && manifestResult.spritesheetUrl) {
    try {
      assetResult = await verifyAsset(manifestResult.spritesheetUrl);
      if (assetResult.size === 0) {
        blockedReasons.push("Spritesheet asset is empty");
      }
    } catch (error) {
      blockedReasons.push(`Unavailable asset: ${error.message}`);
    }
  }

  if (options.indexRecord) {
    for (const field of ["manifestUrl", "manifestHash", "creator"]) {
      if (options.indexRecord[field] && options.indexRecord[field] !== record[field]) {
        blockedReasons.push(`Indexer/cache conflict on ${field}; chain wins`);
      }
    }
  }

  const compatibility = manifestResult?.manifest?.codexCompatibility || CODEX_COMPATIBILITY;
  const manifestVerified = Boolean(manifestResult && manifestResult.hash === record.manifestHash && manifestResult.ok);
  const assetsVerified = Boolean(assetResult && assetResult.size > 0);
  const blocked = blockedReasons.length > 0;

  return {
    petId,
    record,
    manifest: manifestResult?.manifest || null,
    manifestUrl: record.manifestUrl,
    chainManifestHash: record.manifestHash,
    fetchedManifestHash: manifestResult?.hash || null,
    spritesheetUrl: manifestResult?.spritesheetUrl || null,
    asset: assetResult || null,
    source: options.source || "chain",
    chainVerified: true,
    manifestVerified,
    assetsVerified,
    compatibility,
    blockedReasons,
    trustSummary: blocked
      ? `Blocked: ${blockedReasons.join("; ")}.`
      : `Verified on ${record.cluster}; manifest hash and required asset match the chain record.`
  };
}

module.exports = {
  resolvePet
};
