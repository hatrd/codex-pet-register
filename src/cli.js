#!/usr/bin/env node
const path = require("path");
const { ROOT, DEFAULT_WALLET } = require("./config");
const { installPet } = require("./installer");
const { validateManifest } = require("./manifest");
const { Registry } = require("./registry");
const { resolvePet } = require("./resolver");
const {
  likePetOnChain,
  readPetOnChain,
  registerPetOnChain,
  unlikePetOnChain
} = require("./solana-program-client");

function print(value) {
  console.log(JSON.stringify(value, null, 2));
}

function argValue(args, name, fallback = undefined) {
  const index = args.indexOf(name);
  if (index === -1 || index + 1 >= args.length) return fallback;
  return args[index + 1];
}

function hasFlag(args, name) {
  return args.includes(name);
}

async function main() {
  const [, , command, ...args] = process.argv;
  const statePath = argValue(args, "--state", path.join(ROOT, "data", "chain-state.json"));
  const wallet = argValue(args, "--wallet", DEFAULT_WALLET);
  const registry = new Registry({ statePath, wallet });

  if (command === "reset") {
    registry.reset();
    print({ status: "pass", statePath });
    return;
  }

  if (command === "validate") {
    const manifestPath = args[0];
    print(await validateManifest(manifestPath));
    return;
  }

  if (command === "publish") {
    const manifestPath = args[0];
    const auth = hasFlag(args, "--yes") ? "explicit" : false;
    const validation = await validateManifest(manifestPath);
    if (!validation.ok) {
      print({ status: "blocked", errors: validation.errors });
      process.exitCode = 1;
      return;
    }

    const record = registry.registerPet(
      {
        petId: validation.manifest.id,
        creator: wallet,
        manifestUrl: validation.location,
        manifestHash: validation.hash,
        updatePolicy: argValue(args, "--update-policy", "creator-signed")
      },
      auth
    );
    record.displayName = validation.manifest.displayName;
    record.description = validation.manifest.description;
    record.tags = validation.manifest.tags || [];
    registry.save();

    print({
      status: "pass",
      action: "publish",
      authorization: "explicit",
      chain: record.cluster,
      rpcUrl: registry.state.rpcUrl,
      programId: record.programId,
      owner: record.creator,
      wallet,
      estimatedCost: "localnet rent + transaction fee simulation",
      petId: record.petId,
      manifestUrl: record.manifestUrl,
      manifestHash: record.manifestHash,
      updatePolicy: record.updatePolicy,
      txSignature: record.txSignature
    });
    return;
  }

  if (command === "search") {
    const q = args.join(" ").trim();
    print({
      status: "pass",
      query: q,
      results: registry.search({ q })
    });
    return;
  }

  if (command === "info") {
    print(await resolvePet(registry, args[0]));
    return;
  }

  if (command === "like") {
    const result = registry.likePet(args[0], wallet, hasFlag(args, "--yes") ? "explicit" : false);
    print({ status: "pass", action: "like", wallet, ...result });
    return;
  }

  if (command === "unlike") {
    const result = registry.unlikePet(args[0], wallet, hasFlag(args, "--yes") ? "explicit" : false);
    print({ status: "pass", action: "unlike", wallet, ...result });
    return;
  }

  if (command === "install") {
    const petId = args[0];
    const installRoot = argValue(args, "--install-root", path.join(ROOT, "artifacts", "installed-pets"));
    print(await installPet(registry, petId, { installRoot, activate: hasFlag(args, "--activate") }));
    return;
  }

  if (command === "chain:register") {
    const manifestUrl = args[0];
    if (!hasFlag(args, "--yes")) {
      throw new Error("chain:register requires explicit --yes authorization");
    }
    print(await registerPetOnChain({
      manifestUrl,
      programId: argValue(args, "--program-id"),
      rpcUrl: argValue(args, "--url"),
      keypairPath: argValue(args, "--keypair")
    }));
    return;
  }

  if (command === "chain:info") {
    print(await readPetOnChain({
      petId: args[0],
      programId: argValue(args, "--program-id"),
      rpcUrl: argValue(args, "--url")
    }));
    return;
  }

  if (command === "chain:like") {
    if (!hasFlag(args, "--yes")) {
      throw new Error("chain:like requires explicit --yes authorization");
    }
    print(await likePetOnChain({
      petId: args[0],
      programId: argValue(args, "--program-id"),
      rpcUrl: argValue(args, "--url"),
      keypairPath: argValue(args, "--keypair")
    }));
    return;
  }

  if (command === "chain:unlike") {
    if (!hasFlag(args, "--yes")) {
      throw new Error("chain:unlike requires explicit --yes authorization");
    }
    print(await unlikePetOnChain({
      petId: args[0],
      programId: argValue(args, "--program-id"),
      rpcUrl: argValue(args, "--url"),
      keypairPath: argValue(args, "--keypair")
    }));
    return;
  }

  print({
    status: "error",
    usage: [
      "codex-pet validate <pet.json>",
      "codex-pet publish <pet.json> --yes",
      "codex-pet search <query>",
      "codex-pet info <petId>",
      "codex-pet like <petId> --yes",
      "codex-pet unlike <petId> --yes",
      "codex-pet install <petId> [--activate]",
      "codex-pet chain:register <manifestUrl> --program-id <id> --yes",
      "codex-pet chain:info <petId> --program-id <id>",
      "codex-pet chain:like <petId> --program-id <id> --yes",
      "codex-pet chain:unlike <petId> --program-id <id> --yes"
    ]
  });
  process.exitCode = 1;
}

main().catch((error) => {
  print({ status: "error", error: error.message });
  process.exitCode = 1;
});
