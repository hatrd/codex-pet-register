const fs = require("fs");
const path = require("path");
const { filePathFromLocation } = require("./manifest");
const { resolvePet } = require("./resolver");

function ensureSafeInstallPath(root, target) {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(target);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error(`Unsafe install path ${target}`);
  }
  return resolvedTarget;
}

async function installPet(registry, petId, options = {}) {
  const installRoot = path.resolve(options.installRoot || path.join(process.cwd(), ".codex-pets"));
  const petDir = ensureSafeInstallPath(installRoot, path.join(installRoot, petId));
  const resolution = await resolvePet(registry, petId, { source: "chain" });

  if (resolution.blockedReasons.length > 0) {
    return {
      status: "blocked",
      petId,
      installPath: petDir,
      activationStatus: "inactive",
      resolution
    };
  }

  if (!options.dryRun) {
    fs.mkdirSync(petDir, { recursive: true });
    const manifestPath = path.join(petDir, "pet.json");
    fs.writeFileSync(manifestPath, JSON.stringify(resolution.manifest, null, 2));

    const sourcePath = filePathFromLocation(resolution.spritesheetUrl);
    const targetPath = ensureSafeInstallPath(petDir, path.join(petDir, path.basename(sourcePath)));
    fs.copyFileSync(sourcePath, targetPath);
  }

  return {
    status: "pass",
    petId,
    installPath: petDir,
    activationStatus: options.activate ? "active" : "staged",
    resolution
  };
}

module.exports = {
  ensureSafeInstallPath,
  installPet
};
