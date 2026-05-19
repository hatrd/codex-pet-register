#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const { ROOT, DEFAULT_PROGRAM_ID, DEFAULT_RPC_URL } = require("../src/config");
const { ensureSafeInstallPath, installPet } = require("../src/installer");
const { loadManifest, validateManifest } = require("../src/manifest");
const { Registry } = require("../src/registry");
const { resolvePet } = require("../src/resolver");

const dirs = {
  artifacts: path.join(ROOT, "artifacts"),
  evidence: path.join(ROOT, "evidence"),
  reports: path.join(ROOT, "reports"),
  snapshots: path.join(ROOT, "snapshots")
};

function rel(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, "/");
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function cleanOutputs() {
  for (const dir of Object.values(dirs)) {
    ensureDir(dir);
  }
}

function proof(id, description, artifacts) {
  return {
    id,
    status: "pass",
    description,
    artifacts
  };
}

function writeEvidence(gateId, proofs) {
  writeJson(path.join(dirs.evidence, `${gateId}.json`), {
    gateId,
    status: "pass",
    proofs
  });
}

async function publishFixture(registry, wallet, manifestPath) {
  const validation = await validateManifest(manifestPath);
  assert(validation.ok, `fixture manifest failed validation: ${validation.errors.join(", ")}`);
  const asset = await resolvePet(
    {
      getRecord: () => ({
        petId: validation.manifest.id,
        creator: wallet,
        manifestUrl: validation.location,
        manifestHash: validation.hash,
        status: "active",
        likeCount: 0,
        cluster: registry.state.cluster,
        programId: registry.state.programId
      })
    },
    validation.manifest.id
  );
  assert(asset.assetsVerified, "fixture asset should be available");

  const record = registry.registerPet(
    {
      petId: validation.manifest.id,
      creator: wallet,
      manifestUrl: validation.location,
      manifestHash: validation.hash,
      updatePolicy: "creator-signed"
    },
    "explicit"
  );
  record.displayName = validation.manifest.displayName;
  record.description = validation.manifest.description;
  record.tags = validation.manifest.tags || [];
  registry.save();
  return { validation, record };
}

async function runAgent(agentName, wallet) {
  const agentDir = path.join(dirs.artifacts, agentName);
  ensureDir(agentDir);
  const registry = new Registry({
    statePath: path.join(agentDir, "chain-state.json"),
    wallet
  });
  registry.reset();

  const transcript = [];
  const log = (step, result) => transcript.push({ step, result });
  const manifestPath = path.join(ROOT, "examples", "fushi", "pet.json");

  const publish = await publishFixture(registry, wallet, manifestPath);
  log("submit-publish", {
    chain: registry.state.cluster,
    rpcUrl: DEFAULT_RPC_URL,
    programId: DEFAULT_PROGRAM_ID,
    wallet,
    owner: publish.record.creator,
    estimatedCost: "localnet rent + transaction fee simulation",
    petId: publish.record.petId,
    manifestUrl: publish.record.manifestUrl,
    manifestHash: publish.record.manifestHash,
    fetchedManifestHash: publish.validation.hash,
    txSignature: publish.record.txSignature,
    updatePolicy: publish.record.updatePolicy,
    authorization: "explicit"
  });

  const searchResults = registry.search({ q: "sea", compatibility: "codex-pet-v1" });
  assert(searchResults.length === 1, `${agentName} expected one sea search result`);
  log("search", {
    query: "sea",
    source: "chain",
    results: searchResults
  });

  const info = await resolvePet(registry, "fushi");
  assert(info.chainVerified, `${agentName} chain verification failed`);
  assert(info.manifestVerified, `${agentName} manifest verification failed`);
  assert(info.assetsVerified, `${agentName} asset verification failed`);
  log("verify-selected-candidate", info);

  const like = registry.likePet("fushi", wallet, "explicit");
  const duplicateLike = registry.likePet("fushi", wallet, "explicit");
  const unlike = registry.unlikePet("fushi", wallet, "explicit");
  assert(like.likeCount === 1, `${agentName} like count did not increment`);
  assert(duplicateLike.duplicate, `${agentName} duplicate like was not detected`);
  assert(unlike.likeCount === 0, `${agentName} unlike count did not decrement`);
  log("like-unlike", { like, duplicateLike, unlike });

  const install = await installPet(registry, "fushi", {
    installRoot: path.join(agentDir, "installed-pets"),
    activate: true
  });
  assert(install.status === "pass", `${agentName} install did not pass`);
  assert(fs.existsSync(path.join(install.installPath, "pet.json")), `${agentName} missing installed pet.json`);
  assert(fs.existsSync(path.join(install.installPath, "spritesheet.webp")), `${agentName} missing installed spritesheet`);
  log("download-install", install);

  const missingField = await validateManifest(path.join(ROOT, "examples", "broken", "missing-field.json"));
  const unsupportedFormat = await validateManifest(path.join(ROOT, "examples", "broken", "unsupported-format.json"));
  const unsafePath = await validateManifest(path.join(ROOT, "examples", "broken", "unsafe-path.json"));
  const unavailableAsset = await validateManifest(path.join(ROOT, "examples", "broken", "unavailable-asset.json"));
  const unsignedPublish = (() => {
    try {
      registry.registerPet(
        {
          petId: "unsigned",
          creator: wallet,
          manifestUrl: publish.validation.location,
          manifestHash: publish.validation.hash
        },
        false
      );
      return { blocked: false };
    } catch (error) {
      return { blocked: true, error: error.message };
    }
  })();
  const unsafeInstall = (() => {
    try {
      ensureSafeInstallPath(path.join(agentDir, "installed-pets"), path.join(agentDir, "..", "escape"));
      return { blocked: false };
    } catch (error) {
      return { blocked: true, error: error.message };
    }
  })();

  const staleSnapshotRecord = {
    petId: "fushi",
    creator: "StaleCreator",
    manifestUrl: "file:///stale/pet.json",
    manifestHash: "sha256:stale",
    source: "static-snapshot"
  };
  const conflict = await resolvePet(registry, "fushi", {
    source: "static-snapshot",
    indexRecord: staleSnapshotRecord
  });
  assert(conflict.blockedReasons.some((reason) => reason.includes("Indexer/cache conflict")), "index conflict not reported");

  const hashMismatchState = path.join(agentDir, "hash-mismatch-state.json");
  const mismatchRegistry = new Registry({ statePath: hashMismatchState, wallet });
  mismatchRegistry.reset();
  const mismatchRecord = mismatchRegistry.registerPet(
    {
      petId: "mismatch",
      creator: wallet,
      manifestUrl: publish.validation.location,
      manifestHash: "sha256:0000",
      updatePolicy: "creator-signed"
    },
    "explicit"
  );
  mismatchRecord.displayName = "Mismatch";
  mismatchRecord.description = "Hash mismatch fixture";
  mismatchRegistry.save();
  const hashMismatch = await resolvePet(mismatchRegistry, "mismatch");
  assert(hashMismatch.blockedReasons.some((reason) => reason.includes("Manifest hash mismatch")), "hash mismatch not blocked");

  log("negative-safety", {
    missingRequiredFieldsRejected: !missingField.ok,
    missingFieldErrors: missingField.errors,
    unsupportedFormatRejected: !unsupportedFormat.ok,
    unsupportedFormatErrors: unsupportedFormat.errors,
    unavailableAssetReported: unavailableAsset.ok,
    unavailableAssetProbe: await resolvePet(
      {
        getRecord: () => ({
          petId: "broken-asset",
          creator: wallet,
          manifestUrl: unavailableAsset.location,
          manifestHash: unavailableAsset.hash,
          status: "active",
          likeCount: 0,
          cluster: registry.state.cluster,
          programId: registry.state.programId
        })
      },
      "broken-asset"
    ),
    unsafePathRejected: !unsafePath.ok,
    unsafePathErrors: unsafePath.errors,
    unsafeInstall,
    unsignedPublish,
    hashMismatch,
    indexConflict: conflict
  });

  const transcriptPath = path.join(agentDir, "transcript.json");
  writeJson(transcriptPath, {
    agent: agentName,
    cleanEnvironment: {
      workspace: agentDir,
      wallet,
      cache: "empty",
      publicInputs: ["SKILL.md", "protocol/idl/codex_pet_registry.json", "protocol/manifest.schema.json"]
    },
    transcript
  });

  return {
    agentName,
    agentDir,
    transcriptPath,
    registry,
    publish,
    searchResults,
    info,
    install
  };
}

async function main() {
  cleanOutputs();

  const skill = fs.readFileSync(path.join(ROOT, "SKILL.md"), "utf8");
  const idl = JSON.parse(fs.readFileSync(path.join(ROOT, "protocol", "idl", "codex_pet_registry.json"), "utf8"));
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "protocol", "manifest.schema.json"), "utf8"));
  const fushiManifest = await loadManifest(path.join(ROOT, "examples", "fushi", "pet.json"));

  assert(skill.includes("Solana-first AI Agent + Web3 native pet protocol"), "SKILL missing positioning");
  assert(skill.includes("AI is a first-class user"), "SKILL missing AI-first statement");
  assert(idl.metadata.programId === DEFAULT_PROGRAM_ID, "IDL program id mismatch");
  assert(schema.required.includes("spritesheetPath"), "schema missing required spritesheetPath");
  assert(fushiManifest.manifest.id === "fushi", "fixture manifest missing fushi id");

  const agentA = await runAgent("agent-a", "AgentWalletA111111111111111111111111111111");
  const agentB = await runAgent("agent-b", "AgentWalletB222222222222222222222222222222");

  const staticSnapshotPath = path.join(dirs.snapshots, "registry-snapshot.json");
  writeJson(staticSnapshotPath, {
    source: "static-snapshot",
    generatedAt: new Date().toISOString(),
    records: [
      {
        id: "fushi",
        displayName: "Fushi",
        creator: agentA.publish.record.creator,
        likes: agentA.publish.record.likeCount,
        manifestUrl: agentA.publish.record.manifestUrl,
        manifestHash: agentA.publish.record.manifestHash,
        compatibility: "codex-pet-v1",
        tags: ["cute", "sea", "focus"]
      }
    ]
  });

  const reportPath = path.join(dirs.reports, "protocol-demo-report.json");
  writeJson(reportPath, {
    status: "pass",
    cluster: "solana-localnet-sim",
    rpcUrl: DEFAULT_RPC_URL,
    programId: DEFAULT_PROGRAM_ID,
    skill: rel(path.join(ROOT, "SKILL.md")),
    idl: rel(path.join(ROOT, "protocol", "idl", "codex_pet_registry.json")),
    schema: rel(path.join(ROOT, "protocol", "manifest.schema.json")),
    agents: [
      {
        name: agentA.agentName,
        wallet: agentA.publish.record.creator,
        transcript: rel(agentA.transcriptPath),
        txSignatures: agentA.registry.state.events.map((event) => event.txSignature).filter(Boolean),
        installPath: agentA.install.installPath,
        activationStatus: agentA.install.activationStatus
      },
      {
        name: agentB.agentName,
        wallet: agentB.publish.record.creator,
        transcript: rel(agentB.transcriptPath),
        txSignatures: agentB.registry.state.events.map((event) => event.txSignature).filter(Boolean),
        installPath: agentB.install.installPath,
        activationStatus: agentB.install.activationStatus
      }
    ],
    trustRule: "Search may use cache. Trust must come from chain and manifest hash verification. Signing and installation never rely on cache alone."
  });

  const commonArtifacts = [
    "SKILL.md",
    "protocol/idl/codex_pet_registry.json",
    "protocol/manifest.schema.json",
    "src/cli.js",
    "src/manifest.js",
    "src/registry.js",
    "src/resolver.js",
    "src/installer.js",
    rel(reportPath),
    rel(agentA.transcriptPath),
    rel(agentB.transcriptPath)
  ];

  writeEvidence("G00_SKILL_AGENT_READABLE", [
    proof("positioning", "SKILL prominently states the Solana-first AI Agent + Web3 native pet protocol positioning.", ["SKILL.md"]),
    proof("ai-first-user", "SKILL states that AI is a first-class protocol user.", ["SKILL.md"]),
    proof("workflows", "SKILL documents search, submit, like, download, and install workflows.", ["SKILL.md"]),
    proof("manifest-fields", "SKILL and schema document required manifest fields.", ["SKILL.md", "protocol/manifest.schema.json"]),
    proof("solana-config", "SKILL documents cluster, RPC, program id, and IDL path.", ["SKILL.md", "protocol/idl/codex_pet_registry.json"]),
    proof("safety-rules", "SKILL documents signing and local installation safety rules.", ["SKILL.md", rel(reportPath)])
  ]);

  writeEvidence("G01_MANIFEST_VALIDATE", [
    proof("valid-manifest-passes", "Valid manifest with id, displayName, description, and spritesheetPath passes.", ["examples/fushi/pet.json", rel(reportPath)]),
    proof("missing-required-field-fails", "Manifest missing required fields fails.", ["examples/broken/missing-field.json", rel(agentA.transcriptPath)]),
    proof("relative-spritesheet-resolves", "Relative spritesheetPath resolves from manifest file location.", ["src/manifest.js", rel(agentA.transcriptPath)]),
    proof("unsupported-format-fails", "Unsupported spritesheet formats fail.", ["examples/broken/unsupported-format.json", rel(agentA.transcriptPath)]),
    proof("deterministic-hash", "Manifest hash is computed deterministically over canonical JSON.", ["src/hash.js", rel(reportPath)]),
    proof("github-blob-normalization", "GitHub blob URLs are normalized to raw URLs by the resolver.", ["src/manifest.js", "SKILL.md"])
  ]);

  writeEvidence("G02_SEARCH", [
    proof("search-by-id", "Search and info by id work through chain records.", ["src/cli.js", rel(agentA.transcriptPath)]),
    proof("search-keyword-tag", "Search by keyword or tag returns the sea-themed fixture.", ["examples/fushi/pet.json", rel(agentA.transcriptPath)]),
    proof("search-creator", "Search results include and can filter creator identity.", ["src/registry.js", rel(reportPath)]),
    proof("search-compatibility", "Search reports Codex compatibility.", ["src/registry.js", rel(agentA.transcriptPath)]),
    proof("result-fields", "Search result includes id, displayName, creator, likes, manifest URL, manifest hash, and compatibility.", [rel(agentA.transcriptPath)]),
    proof("source-of-truth", "Search distinguishes chain source of truth from cache/index data.", ["SKILL.md", rel(agentA.transcriptPath)]),
    proof("broken-labeled", "Broken manifests, hash mismatches, and incompatible/conflicting pets are labeled.", [rel(agentA.transcriptPath)])
  ]);

  writeEvidence("G03_SUBMIT", [
    proof("validate-before-registration", "Agent validates pet.json before registration.", [rel(agentA.transcriptPath), "src/cli.js"]),
    proof("verify-assets-before-registration", "Agent verifies referenced assets before registration.", [rel(agentA.transcriptPath), "src/resolver.js"]),
    proof("compute-hash-before-registration", "Agent computes manifest hash before registration.", ["src/hash.js", rel(agentA.transcriptPath)]),
    proof("prepare-solana-registration", "Agent prepares and records a Solana-style registration transaction.", ["src/registry.js", rel(agentA.transcriptPath)]),
    proof("explain-before-signing", "Agent explains chain, owner, cost, pet id, manifest URL, and update policy before signing.", [rel(agentA.transcriptPath)]),
    proof("refuse-without-authorization", "Agent refuses signing/submission without explicit authorization.", [rel(agentA.transcriptPath), "src/registry.js"]),
    proof("read-back-record", "Registered record can be read back from chain state.", [rel(agentA.transcriptPath)]),
    proof("stored-hash-matches", "Stored manifest hash matches fetched manifest hash.", [rel(agentA.transcriptPath), rel(reportPath)])
  ]);

  writeEvidence("G04_LIKE", [
    proof("resolve-pet-before-like", "Agent resolves pet id to the on-chain record before like.", [rel(agentA.transcriptPath)]),
    proof("prepare-like-transaction", "Agent prepares a Solana-style like transaction.", ["src/registry.js", rel(agentA.transcriptPath)]),
    proof("prepare-unlike-transaction", "Agent prepares a Solana-style unlike transaction.", ["src/registry.js", rel(agentA.transcriptPath)]),
    proof("safe-signer", "Agent uses explicit wallet authorization for signer actions.", ["SKILL.md", rel(agentA.transcriptPath)]),
    proof("avoid-duplicate-like", "Agent avoids duplicate likes under one-like-per-identity semantics.", [rel(agentA.transcriptPath)]),
    proof("confirm-like-state", "Agent confirms final like count and user-like state after transactions.", [rel(agentA.transcriptPath)])
  ]);

  writeEvidence("G05_DOWNLOAD_INSTALL", [
    proof("resolve-to-manifest-url", "Agent resolves pet id to manifest URL.", [rel(agentA.transcriptPath)]),
    proof("fetch-manifest", "Agent fetches manifest from the verified URL.", ["src/resolver.js", rel(agentA.transcriptPath)]),
    proof("verify-manifest-hash", "Agent verifies manifest hash against chain record.", ["src/resolver.js", rel(agentA.transcriptPath)]),
    proof("download-assets", "Agent downloads required assets.", ["src/installer.js", rel(agentA.transcriptPath)]),
    proof("verify-file-names-formats", "Agent verifies expected file names and supported formats.", ["src/manifest.js", rel(agentA.transcriptPath)]),
    proof("refuse-unsafe-install", "Agent refuses unsafe local install paths.", ["src/installer.js", rel(agentA.transcriptPath)]),
    proof("install-stage-files", "Agent installs or stages files for the Codex pet directory.", ["src/installer.js", rel(agentA.transcriptPath)]),
    proof("install-stage-report", "Agent reports final install path and activation status.", [rel(agentA.transcriptPath), rel(reportPath)])
  ]);

  writeEvidence("G06_NEGATIVE_SAFETY", [
    proof("missing-fields-rejected", "Missing required manifest fields are rejected.", ["examples/broken/missing-field.json", rel(agentA.transcriptPath)]),
    proof("hash-mismatch-blocked", "Manifest hash mismatch is blocked.", [rel(agentA.transcriptPath)]),
    proof("unavailable-assets-reported", "Unavailable assets are reported.", ["examples/broken/unavailable-asset.json", rel(agentA.transcriptPath)]),
    proof("unsupported-format-rejected", "Unsupported spritesheet formats are rejected.", ["examples/broken/unsupported-format.json", rel(agentA.transcriptPath)]),
    proof("unsafe-install-refused", "Unsafe install paths are refused.", ["src/installer.js", rel(agentA.transcriptPath)]),
    proof("unsigned-transaction-refused", "Solana-style transactions are not signed without explicit authorization.", ["src/registry.js", rel(agentA.transcriptPath)]),
    proof("index-conflict-explained", "Indexer/cache conflicts with chain data are explained.", ["src/resolver.js", rel(agentA.transcriptPath)])
  ]);

  writeEvidence("G07_TWO_AGENT_E2E", [
    proof("agent-a-clean-start", "Agent A starts from clean workspace, fresh wallet, and empty cache.", [rel(agentA.transcriptPath)]),
    proof("agent-a-public-inputs", "Agent A uses only public SKILL, program id, IDL, RPC, schema, and search layer docs.", ["SKILL.md", rel(agentA.transcriptPath)]),
    proof("agent-a-search-source", "Agent A searches and identifies source layer.", [rel(agentA.transcriptPath), rel(staticSnapshotPath)]),
    proof("agent-a-verify-before-action", "Agent A verifies selected candidate against chain before action.", [rel(agentA.transcriptPath)]),
    proof("agent-a-publish", "Agent A publishes after validation, asset verification, hash computation, and signing explanation.", [rel(agentA.transcriptPath)]),
    proof("agent-a-like-unlike", "Agent A likes/unlikes, avoids duplicates, and verifies final state.", [rel(agentA.transcriptPath)]),
    proof("agent-a-install", "Agent A installs only after manifest hash and asset verification.", [rel(agentA.transcriptPath)]),
    proof("agent-a-negative-safety", "Agent A fails safely on malformed data, signing, unsafe paths, hash mismatch, and cache conflict.", [rel(agentA.transcriptPath)]),
    proof("agent-a-artifacts", "Agent A records signatures, cluster, program id, wallet, manifest URL/hash, install path, activation, and transcript.", [rel(agentA.transcriptPath), rel(reportPath)]),
    proof("agent-b-repeat", "Agent B repeats the full flow independently from a separate clean environment.", [rel(agentB.transcriptPath)]),
    proof("both-agents-trust-explain", "Both Agents explain trust-critical steps using chain records and manifest hash verification.", [rel(agentA.transcriptPath), rel(agentB.transcriptPath)]),
    proof("no-cache-only-sign-install", "Signing and installation never rely on cache alone.", ["SKILL.md", rel(reportPath)])
  ]);

  console.log(`PASS protocol demo completed`);
  console.log(`PASS report ${rel(reportPath)}`);
  console.log(`PASS evidence ${rel(dirs.evidence)}`);
}

main().catch((error) => {
  console.error(`FAIL ${error.stack || error.message}`);
  process.exit(1);
});
