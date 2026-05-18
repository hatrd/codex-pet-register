#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const gatesPath = path.join(root, "gates", "acceptance-gates.json");

function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new Error(`${filePath}: ${error.message}`);
  }
}

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

function isSafeRelativePath(relativePath) {
  if (typeof relativePath !== "string" || relativePath.length === 0) {
    return false;
  }

  if (path.isAbsolute(relativePath)) {
    return false;
  }

  const normalized = path.normalize(relativePath);
  return normalized !== ".." && !normalized.startsWith(`..${path.sep}`);
}

function fail(message) {
  console.error(`FAIL ${message}`);
  process.exitCode = 1;
}

function pass(message) {
  console.log(`PASS ${message}`);
}

function validateGateDefinition(gate) {
  const required = ["id", "title", "category", "description", "requiredEvidence", "mustProve"];
  for (const field of required) {
    if (!(field in gate)) {
      fail(`${gate.id || "(unknown gate)"} is missing field ${field}`);
    }
  }

  if (!/^G\d{2}_[A-Z0-9_]+$/.test(gate.id)) {
    fail(`${gate.id} must use id format G00_NAME`);
  }

  if (!Array.isArray(gate.requiredEvidence) || gate.requiredEvidence.length === 0) {
    fail(`${gate.id} must require at least one evidence file`);
  }

  if (!Array.isArray(gate.mustProve) || gate.mustProve.length === 0) {
    fail(`${gate.id} must include at least one mustProve item`);
  }
}

function validateEvidence(gate, evidencePath) {
  if (!exists(evidencePath)) {
    fail(`${gate.id} missing evidence file ${evidencePath}`);
    return;
  }

  let evidence;
  try {
    evidence = readJson(path.join(root, evidencePath));
  } catch (error) {
    fail(error.message);
    return;
  }

  if (evidence.gateId !== gate.id) {
    fail(`${evidencePath} gateId must be ${gate.id}`);
  }

  if (evidence.status !== "pass") {
    fail(`${evidencePath} status must be "pass"`);
  }

  if (!Array.isArray(evidence.proofs) || evidence.proofs.length < gate.mustProve.length) {
    fail(`${evidencePath} must include at least ${gate.mustProve.length} proofs`);
    return;
  }

  const proofIds = new Set();
  for (const proof of evidence.proofs) {
    if (!proof.id || proofIds.has(proof.id)) {
      fail(`${evidencePath} has missing or duplicate proof id`);
    }
    proofIds.add(proof.id);

    if (proof.status !== "pass") {
      fail(`${evidencePath} proof ${proof.id || "(missing id)"} must have status "pass"`);
    }

    if (!proof.description || typeof proof.description !== "string") {
      fail(`${evidencePath} proof ${proof.id || "(missing id)"} needs a description`);
    }

    if (!Array.isArray(proof.artifacts) || proof.artifacts.length === 0) {
      fail(`${evidencePath} proof ${proof.id || "(missing id)"} needs at least one artifact`);
      continue;
    }

    for (const artifact of proof.artifacts) {
      if (!isSafeRelativePath(artifact)) {
        fail(`${evidencePath} proof ${proof.id} has unsafe artifact path ${artifact}`);
        continue;
      }

      if (!exists(artifact)) {
        fail(`${evidencePath} proof ${proof.id} missing artifact ${artifact}`);
      }
    }
  }

  pass(`${gate.id} evidence accepted`);
}

function main() {
  const gates = readJson(gatesPath);

  if (gates.positioning !== "Solana-first AI Agent + Web3 native pet protocol") {
    fail("positioning must stay exactly 'Solana-first AI Agent + Web3 native pet protocol'");
  }

  if (!Array.isArray(gates.gates) || gates.gates.length === 0) {
    fail("acceptance-gates.json must define gates");
    return;
  }

  const ids = new Set();
  for (const gate of gates.gates) {
    validateGateDefinition(gate);
    if (ids.has(gate.id)) {
      fail(`duplicate gate id ${gate.id}`);
    }
    ids.add(gate.id);
  }

  const expectedIds = [
    "G00_SKILL_AGENT_READABLE",
    "G01_MANIFEST_VALIDATE",
    "G02_SEARCH",
    "G03_SUBMIT",
    "G04_LIKE",
    "G05_DOWNLOAD_INSTALL",
    "G06_NEGATIVE_SAFETY",
    "G07_TWO_AGENT_E2E"
  ];

  for (const expectedId of expectedIds) {
    if (!ids.has(expectedId)) {
      fail(`missing required gate ${expectedId}`);
    }
  }

  for (const gate of gates.gates) {
    for (const evidencePath of gate.requiredEvidence) {
      validateEvidence(gate, evidencePath);
    }
  }

  if (process.exitCode) {
    console.error("\nGate verification failed. This task is not complete.");
  } else {
    console.log("\nAll gates passed. The task can be considered complete.");
  }
}

main();
