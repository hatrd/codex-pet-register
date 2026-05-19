# Codex Pet Registry Skill

Codex Pet Registry is a **Solana-first AI Agent + Web3 native pet protocol**.
AI is a first-class user: an Agent can search, submit, like, download, install,
verify, and explain Codex pets through public protocol rules.

This MVP uses a Solana localnet simulator as the supported cluster so Agents can
reproduce the full protocol lifecycle without a hidden backend. The adapter
shape is Solana-native and records the same trust-critical fields that the
on-chain program stores.

## Network

- Chain cluster: `solana-localnet-sim`
- RPC URL: `http://127.0.0.1:8899`
- Registry program id: `CPet111111111111111111111111111111111111111`
- IDL path: `protocol/idl/codex_pet_registry.json`
- Registry source of truth: `data/chain-state.json` during localnet simulation
- CLI: `node src/cli.js`

Agents may use local indexes or snapshots for search, but the chain record wins.
Signing and installation must never rely on cache alone.

## Pet Manifest

Required `pet.json` fields:

- `id`: lowercase stable pet id.
- `displayName`: human-readable pet name.
- `description`: short agent-readable description.
- `spritesheetPath`: relative or absolute path to a `.png`, `.webp`, or `.gif`.

Recommended fields:

- `version`, `author`, `license`, `homepage`, `previewPath`, `tags`,
  `codexCompatibility`, and `agentHints`.

Example:

```json
{
  "id": "fushi",
  "displayName": "Fushi",
  "description": "A cute sea-themed Codex pet for calm focus.",
  "spritesheetPath": "spritesheet.webp",
  "codexCompatibility": "codex-pet-v1",
  "tags": ["cute", "sea", "focus"]
}
```

The canonical manifest hash is `sha256:` over deterministic canonical JSON with
object keys sorted recursively.

## URL And Asset Rules

- GitHub `https://github.com/.../blob/...` manifest URLs are normalized to
  `https://raw.githubusercontent.com/...`.
- Relative asset paths resolve from the manifest URL or file location.
- Asset paths must not be absolute, must not contain `..`, and must not escape
  the package root.
- Supported spritesheet formats are `.png`, `.webp`, and `.gif`.

## Search

Use:

```bash
node src/cli.js search sea
node src/cli.js info fushi
```

Search results must include id, display name, creator, likes, manifest URL,
manifest hash, compatibility, source, cluster, and program id. If a local index
or static snapshot conflicts with the chain record, explain the conflict and
treat the chain as authoritative.

## Submit Or Publish

Before registration, the Agent must:

1. Validate `pet.json`.
2. Verify the referenced spritesheet asset exists and has a supported format.
3. Compute the manifest hash.
4. Explain chain, program id, owner, wallet, cost, pet id, manifest URL, manifest
   hash, and update policy.
5. Refuse to sign or submit unless the user gives explicit authorization.

Use:

```bash
node src/cli.js publish examples/fushi/pet.json --wallet AgentWalletA --yes
```

The `--yes` flag represents explicit signing authorization in this localnet MVP.

## Like And Unlike

Use:

```bash
node src/cli.js like fushi --wallet AgentWalletA --yes
node src/cli.js unlike fushi --wallet AgentWalletA --yes
```

The protocol enforces one-like-per-identity semantics. Duplicate likes are
reported without increasing the like count.

## Download And Install

Use:

```bash
node src/cli.js install fushi --install-root artifacts/installed-pets --activate
```

The Agent must resolve the pet id to the chain record, fetch the manifest, verify
the fetched manifest hash against the chain hash, download required assets,
refuse unsafe install paths, and report install path plus activation status.

## Safety Rules

Agents must fail safely on:

- Missing required manifest fields.
- Manifest hash mismatch.
- Unavailable assets.
- Unsupported spritesheet formats.
- Unsafe local paths.
- Signing requests without explicit authorization.
- Indexer or cache conflicts with chain data.

Expected trust conclusion format:

```text
Verified on solana-localnet-sim. Program CPet... owns the record. The fetched
manifest hash matches the chain hash, required assets are present, and the pet
was staged or activated at the reported path.
```
