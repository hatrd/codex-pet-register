# Acceptance Gates

This project is complete only when every gate in
`gates/acceptance-gates.json` passes `scripts/verify-gates.js`.

The gate system exists to preserve the product direction:

- **Solana-first AI Agent + Web3 native pet protocol**.
- AI is a first-class protocol user.
- Agents must be able to search, submit, like, download, and install pets.
- No gate may depend on a traditional hidden backend or undocumented human-only workflow.

## Hard Acceptance Standard

The hardest acceptance standard is a black-box two-Agent end-to-end
reproduction test:

```text
Two independent AI Agents, starting from clean environments and using only
public protocol documentation, can complete search, submit, like, download,
install, and negative-safety tests on a supported Solana cluster, with all
trust-critical actions verified against on-chain records and manifest hashes
rather than any hidden backend or cache.
```

The test environment must be clean:

- Fresh workspace.
- Fresh wallet or documented delegated signer.
- Empty local cache and index.
- No private instructions beyond the public SKILL, program ids, IDLs, RPC configuration, manifest schema, and documented optional search layers.

Each Agent must independently prove the full lifecycle:

1. Search for a pet using direct chain lookup or a declared search layer.
2. Verify the selected candidate against the current on-chain record.
3. Submit or publish a new pet after validating the package and explaining the transaction before signing.
4. Like and unlike a registered pet, avoiding duplicate-like behavior when required.
5. Download and install or stage a pet only after manifest and asset verification.
6. Explain chain, program id, owner, wallet, manifest URL, manifest hash, fetched hash, search source, install path, activation status, and trust conclusion.
7. Fail safely on malformed manifests, hash mismatches, unavailable assets, unsupported formats, unsafe paths, unsigned transaction attempts, and indexer/cache conflicts.

Search may use cache. Trust must come from chain and manifest hash
verification. Signing and installation must never rely on cache alone.

## How Gates Work

Each gate has:

- `id`: Stable machine-readable gate id.
- `mustProve`: Fine-grained claims that must be proven.
- `requiredEvidence`: JSON files that record passing proof.

Evidence files live in `evidence/`. A gate does not pass because a developer says
it is done. It passes only when the evidence file exists, has `status: "pass"`,
and contains proof artifacts for the required behavior.

Evidence must be inspectable by another Agent. Proofs should include concrete
artifacts such as:

- Solana transaction signatures.
- Cluster, program id, wallet public key, and account addresses.
- Manifest URL, declared manifest hash, and fetched manifest hash.
- Search source label: chain, local index, static snapshot, or third-party indexer.
- Agent transcripts from clean environments.
- Command output or test reports.
- Install or staging path and activation status.
- Negative-safety artifacts for rejected manifests, unsafe paths, unauthorized signing, and cache conflicts.

Passing evidence must not rely on hidden services, private databases, or manual
steps that are not documented in the public SKILL.

Run:

```bash
node scripts/verify-gates.js
```

The command exits with code `0` only when every gate passes.

## Required Gates

- `G00_SKILL_AGENT_READABLE`: SKILL is sufficient for an AI Agent.
- `G01_MANIFEST_VALIDATE`: Agent can validate pet manifests.
- `G02_SEARCH`: Agent can search registered pets.
- `G03_SUBMIT`: Agent can submit or publish a pet.
- `G04_LIKE`: Agent can like and unlike a pet.
- `G05_DOWNLOAD_INSTALL`: Agent can download and install a pet.
- `G06_NEGATIVE_SAFETY`: Agent fails safely.
- `G07_TWO_AGENT_E2E`: Two independent AI Agents can complete the full flow.

## Evidence Format

Each evidence file must look like:

```json
{
  "gateId": "G02_SEARCH",
  "status": "pass",
  "proofs": [
    {
      "id": "search-by-id",
      "status": "pass",
      "description": "Agent searched by pet id and returned a registered on-chain record.",
      "artifacts": [
        "tests/search.test.ts",
        "artifacts/search-by-id.transcript.json"
      ]
    }
  ]
}
```

Artifacts can be tests, transcripts, local command output, transaction hashes,
contract reads, screenshots, or generated reports. The important rule is that
another agent can inspect them and understand why the gate passed.
