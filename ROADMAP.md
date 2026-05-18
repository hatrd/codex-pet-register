# AI Agent + Web3 Native Pet Protocol

> Codex Pet Registry is a **Solana-first AI Agent + Web3 native pet protocol**.
>
> AI is a first-class user of this protocol. Agents can discover, evaluate,
> like, download, install, publish, update, and explain Codex pets through
> on-chain records and open pet manifests.

# Codex Pet Registry Roadmap

## Vision

Codex Pet Registry is a Solana-first AI Agent + Web3 native pet protocol for Codex.

It is not a traditional frontend/backend product. It is a decentralized pet
record layer where creators register Codex pets on-chain, users can like and
collect them, and AI agents can discover, evaluate, publish, update, download,
and apply pets directly through the protocol.

The future feeling should be:

```text
User: Find me a cute sea-themed Codex pet and install the best one.
Agent: I found Fushi. It is registered on-chain, the manifest hash matches,
       the spritesheet is available, and it has strong community likes.
       I can install and activate it now.
```

## Product Thesis

Codex pets should behave more like open on-chain packages than website content.

- The chain is the canonical registry.
- Solana is the first target chain because the protocol needs cheap, fast, high-frequency pet actions.
- `pet.json` is the portable package manifest.
- Likes are public on-chain signals.
- Install and activation happen locally in Codex.
- AI agents are first-class users of the protocol, not just helpers wrapped around a UI.
- AI agents can publish new pets by preparing manifests, validating assets, and submitting on-chain registrations.
- Web pages are optional surfaces, not the center of the system.

Example pet manifest:

```json
{
  "id": "fushi",
  "displayName": "Fushi",
  "description": "Fushi is an anime-style sea slug pet with a soft, charming silhouette based on the provided character setting image.",
  "spritesheetPath": "spritesheet.webp"
}
```

Example manifest URL:

```text
https://github.com/hatrd/fushi-codex-pet/blob/main/dist/fushi-pet/fushi/pet.json
```

## Principles

- Always design for **AI as user**.
- Always design for **Web3 native** behavior.
- Build Solana-first, while keeping protocol language portable enough for later adapters.
- Protocol first, app second.
- No mandatory centralized backend.
- No database as the source of truth.
- Agents should be able to use every core capability without a website.
- Humans should still get a polished browsing and install experience.
- On-chain data should be small, durable, and meaningful.
- Off-chain assets should remain open, portable, and verifiable.
- Installation should feel like asking an assistant, not configuring a package.

## Core Objects

### Pet Manifest

The manifest describes the pet package and points to its assets.

Required fields:

- `id`: Stable machine-readable pet id.
- `displayName`: Human-readable name.
- `description`: Catalog and agent summary text.
- `spritesheetPath`: Relative or absolute spritesheet path.

Recommended fields:

- `version`: Pet package version.
- `author`: Creator name or wallet identity.
- `license`: Usage rights.
- `homepage`: Project or creator page.
- `previewPath`: Static or animated preview.
- `tags`: Discovery tags.
- `codexCompatibility`: Supported Codex pet runtime version.
- `agentHints`: Short structured hints that help agents explain when this pet fits a user.

### On-Chain Pet Record

The chain stores the durable public claim:

- Pet id.
- Manifest URL.
- Manifest content hash.
- Creator wallet.
- Registration block.
- Current status.

### On-Chain Social Signals

The chain stores lightweight user interactions:

- Likes.
- Unlikes.
- Optional collections or bookmarks.
- Optional creator attestations.

## Agent-First User Flows

### Publish A Pet

1. Human creator or AI agent builds a Codex-compatible pet package.
2. AI agent prepares or reviews `pet.json`.
3. AI agent validates assets, compatibility, and package structure.
4. AI agent publishes `pet.json` and assets to GitHub, IPFS, Arweave, or another public host.
5. AI agent computes the manifest hash.
6. Human wallet, agent wallet, or delegated smart account signs the registration transaction.
7. The pet becomes discoverable by agents, CLIs, and optional web catalogs.

Ideal agent interaction:

```text
Create a soft sea-slug Codex pet, publish it, and register it on-chain.
```

### Discover A Pet

1. User asks an agent for a pet by mood, theme, creator, popularity, or compatibility.
2. Agent queries chain records, cached snapshots, and manifest metadata.
3. Agent filters broken, incompatible, or suspicious manifests.
4. Agent explains the best candidates in natural language.
5. User chooses, or allows the agent to choose.

### Like A Pet

1. Human or AI agent decides a pet is worth liking.
2. Agent resolves the pet id to the on-chain record.
3. Human wallet, agent wallet, or delegated smart account signs the like transaction.
4. The like becomes a public signal available to everyone.

### Download And Apply A Pet

1. Human or AI agent chooses a pet to install.
2. Agent resolves the pet id from chain.
3. Agent downloads the manifest and referenced assets.
4. Agent verifies the manifest hash and asset availability.
5. Agent installs the package into the local Codex pet directory.
6. Agent activates the pet or gives the user a final confirmation step.

Ideal command:

```bash
codex-pet install fushi
```

Ideal agent interaction:

```text
Install Fushi as my Codex pet.
```

## Non-Traditional Architecture

### No Traditional Backend

There is no required app server that owns registration, likes, or pet metadata.

- Writes go through wallet signatures and smart contracts.
- Reads come from chain RPC, contract events, public snapshots, or local caches.
- Indexers are convenience infrastructure, not authority.
- Anyone can build a new catalog from the same on-chain events.
- Search can use local indexes, static snapshots, or third-party indexers.
- Agents must verify selected search results against the current on-chain record and manifest hash before recommending, liking, downloading, installing, or updating a pet.

The protocol does not require a traditional backend as authority. It does
benefit from replaceable indexing layers because keyword, tag, compatibility,
and popularity search are not good fits for raw Solana RPC alone.

Trust rule:

```text
Search can rely on caches.
Signing and installation cannot.
```

If a snapshot or indexer conflicts with chain data, chain data wins. If a
manifest conflicts with the on-chain hash, installation is blocked.

### Discovery Layers

Discovery should be explicit about which layer is being used:

1. **Chain source of truth**: Solana accounts and events for pet records, owners, status, hashes, and likes.
2. **Convenience search**: local event indexes, public static snapshots, or third-party indexers for keyword, tag, creator, compatibility, and popularity queries.
3. **Agent verification**: resolver checks that selected candidates still match chain state and manifest hashes.

This gives Agents a fast search experience without making a hidden server the
owner of protocol truth.

### Optional Web Surface

The web experience exists to make the protocol approachable.

- Browse pets.
- Preview manifests and spritesheets.
- Connect wallet.
- Register, like, and install.
- Deep-link into CLI or Codex Agent actions.

The website should feel like a control surface for the protocol, not the product itself.

### Local Agent Runtime

The local runtime is the heart of the install experience.

- Reads on-chain registry data.
- Publishes pet manifests and assets when authorized.
- Registers pets on-chain through a wallet or smart account.
- Fetches and validates manifests.
- Downloads assets.
- Installs pets into Codex.
- Explains trust and compatibility to the user.
- Can operate from natural language, CLI commands, or Codex plugin actions.

## Protocol Capabilities

### Registry Contract

- Register pet.
- Update manifest URL and hash if creator updates are allowed.
- Deprecate pet.
- Transfer pet ownership if supported.
- Read pet record.
- Emit events for all state changes.

### Social Contract

- Like pet.
- Unlike pet.
- Read like count.
- Read user-liked pets.
- Emit events for indexing and agent discovery.

### Agent Resolver

- Resolve `petId` to chain record.
- Fetch manifest.
- Convert GitHub blob URLs to raw URLs when needed.
- Verify content hash.
- Resolve relative asset paths.
- Score compatibility and trust.
- Produce install plan.
- Label stale index results, hash mismatches, unavailable assets, and incompatible manifests.
- Avoid signing or installing from unverified cache-only results.

### Agent Publisher

- Generate or prepare pet package metadata.
- Validate `pet.json` before publication.
- Publish manifest and assets to open storage.
- Compute manifest hash.
- Prepare on-chain registration transaction.
- Explain publishing cost, chain, owner, and update policy.

### Installer

- Download manifest and assets.
- Verify expected file structure.
- Check Codex compatibility.
- Install to local Codex pet path.
- Support dry run.
- Support rollback.
- Activate selected pet.

## Milestones

### Milestone 0: Protocol Shape

- Define the project as a Solana-first AI Agent + Web3 pet protocol.
- State clearly that AI is a first-class protocol user.
- Draft `pet.json` schema.
- Define chain record fields.
- Define like semantics.
- Document install target paths for Codex.
- Add one canonical example using Fushi.

### Milestone 1: Local Manifest Resolver

- Fetch remote `pet.json`.
- Normalize GitHub URLs.
- Resolve relative assets.
- Validate required fields.
- Compute manifest hash.
- Produce agent-readable validation output.

### Milestone 2: Local Installer

- Implement `codex-pet install <petId-or-url>`.
- Support direct manifest URL install before chain integration.
- Verify manifest and spritesheet.
- Copy assets into Codex pet directory.
- Add dry-run and rollback.

### Milestone 3: Registry Contract MVP

- Register pet id, manifest URL, hash, and creator.
- Enforce one active record per pet id.
- Emit registration events.
- Add like and unlike.
- Add tests.
- Deploy to the first target chain or testnet.

### Milestone 4: Agent Commands

- Add natural-language friendly command outputs.
- Add `search`, `info`, `like`, `install`, `publish`, and `update`.
- Add trust explanation for each pet.
- Let an agent recommend pets by theme, mood, popularity, or compatibility.
- Let an agent publish a validated pet package and register it on-chain.

### Milestone 5: Decentralized Discovery

- Build event-based local index.
- Publish optional static registry snapshots.
- Support RPC-only lookup for minimal environments.
- Add ranking from likes, recency, compatibility, and manifest health.
- Define snapshot schema and freshness metadata.
- Define source labels: chain, local-index, static-snapshot, third-party-indexer.
- Define conflict handling when snapshot or indexer data disagrees with chain.
- Require resolver verification before install, like, update, or publish actions.

### Milestone 6: Web Control Surface

- Build a catalog UI that reads protocol data.
- Add pet detail pages.
- Add wallet actions for register and like.
- Add install handoff to CLI or Codex Agent.
- Show manifest hash, creator, likes, and compatibility.

### Milestone 7: Trust Layer

- Add creator profiles or wallet identity resolution.
- Add verified manifests or signed releases.
- Add content hash change warnings.
- Add report and moderation metadata.
- Add agent safety checks for suspicious packages.

### Milestone 8: Ecosystem

- Publish protocol docs.
- Publish manifest schema.
- Publish contract ABIs.
- Publish installer docs.
- Publish example pets.
- Encourage third-party catalogs and agent integrations.

## MVP Definition

The first magical version should let a user say:

```text
Install the Fushi Codex pet.
```

And the system should:

- Resolve the pet from a manifest URL or chain record.
- Validate the manifest.
- Download the spritesheet.
- Install it into Codex.
- Explain what it did.

The first on-chain version should additionally support:

- Registering a pet manifest URL.
- Storing the manifest hash.
- Reading registered pets.
- Liking and unliking pets.
- Installing by pet id instead of full URL.
- Publishing a pet through an AI agent or CLI.

The first search version does not need a mandatory server. It can use a local
index or static snapshot for discovery, then verify the selected pet against
chain before taking action.

## Final Acceptance Criteria

The final acceptance bar is:

```text
Two independent AI Agents, starting from clean environments and using only
public protocol documentation, can complete search, submit, like, download,
install, and negative-safety tests on a supported Solana cluster, with all
trust-critical actions verified against on-chain records and manifest hashes
rather than any hidden backend or cache.
```

This is a black-box reproduction standard. The Agents must not rely on private
instructions, private databases, undocumented manual steps, or a traditional
backend as authority.

Each Agent starts with:

- A fresh workspace.
- A fresh wallet or documented delegated signer.
- Empty local cache and index.
- Only the public SKILL, program ids, IDLs, RPC configuration, manifest schema, and documented optional search layers.

Each Agent must prove:

1. Search can use direct chain lookup or a declared search layer.
2. Selected candidates are verified against current on-chain records before action.
3. Submit or publish validates `pet.json`, verifies assets, computes the manifest hash, and explains the transaction before signing.
4. Like and unlike verify final like state on-chain and avoid duplicate-like behavior when required.
5. Download and install happen only after manifest hash and asset verification.
6. Negative-safety tests reject malformed manifests, hash mismatches, unavailable assets, unsupported formats, unsafe paths, unsigned transaction attempts, and indexer/cache conflicts.
7. The Agent explains chain, program id, owner, wallet, manifest URL, manifest hash, fetched hash, search source, install path, activation status, and final trust conclusion.

Hard rule:

```text
Search may use cache.
Trust must come from chain and manifest hash verification.
Signing and installation must never rely on cache alone.
```

The fixed gate for this standard lives in:

- `gates/acceptance-gates.json`: machine-readable gate definitions.
- `GATES.md`: human-readable gate policy and evidence format.
- `scripts/verify-gates.js`: local verifier.

A task is not complete until:

```bash
npm run verify:gates
```

or:

```bash
node scripts/verify-gates.js
```

exits with code `0`.

### Required Agent Capabilities

An AI Agent must be able to complete these actions from the SKILL alone:

- Search registered pets by id directly from chain, and by keyword, tag, creator, compatibility, or popularity through a declared local index, static snapshot, or third-party indexer.
- Read a pet's on-chain record and verify its manifest URL and hash.
- Fetch and validate a remote `pet.json`.
- Resolve relative asset paths from the manifest location.
- Submit or publish a new pet by preparing a manifest, publishing assets, computing the hash, and preparing the on-chain registration.
- Like and unlike a registered pet through a wallet, smart account, or delegated signing flow.
- Download a registered pet's manifest and assets.
- Install or prepare the downloaded pet for the local Codex pet directory.
- Explain trust, compatibility, ownership, and install result in natural language.

### Required SKILL Contents

The SKILL must include enough information for an agent to operate without guessing:

- Protocol purpose: **Solana-first AI Agent + Web3 native pet protocol**.
- Core principle: AI is a first-class user.
- Pet manifest schema and required fields.
- Example `pet.json`.
- How to normalize common manifest URLs, especially GitHub `blob` URLs.
- How to compute or verify manifest hashes.
- How to resolve pet ids to on-chain records.
- Contract addresses, ABIs, chain ids, and RPC expectations for supported networks.
- Search query behavior and ranking fields.
- Submit or publish workflow.
- Like and unlike workflow.
- Download and install workflow.
- Safety checks before installing local files.
- Expected success and failure responses.

### Search Acceptance Test

Given only the SKILL, an AI Agent can:

1. Query the registry or a declared search layer for pets matching a user request.
2. Return at least one candidate with id, display name, creator, likes, manifest URL, and compatibility.
3. Identify whether the candidate came from chain, local index, static snapshot, or third-party indexer.
4. Verify the selected candidate against the current on-chain record before recommending an action.
5. Explain why the candidate matches the request.
6. Detect and label stale index entries, broken manifests, hash mismatches, or incompatible pets.

Example prompt:

```text
Find me a cute sea-themed Codex pet.
```

Expected result:

- The agent returns one or more registered pets.
- The agent can justify the recommendation using on-chain and manifest data.
- The agent does not treat an indexer cache as the source of truth.
- If only cached data is available, the agent labels the result unverified and avoids signing or installing from it.

### Submit Acceptance Test

Given only the SKILL and a local or remote pet package, an AI Agent can:

1. Validate `pet.json`.
2. Verify referenced assets.
3. Publish or confirm the public asset location.
4. Compute the manifest hash.
5. Prepare the on-chain registration transaction.
6. Explain the chain, owner, cost, pet id, manifest URL, and update policy before signing.
7. Confirm the registered on-chain record after transaction success.

Example prompt:

```text
Publish this pet package and register it on-chain.
```

Expected result:

- The pet appears as a valid on-chain record.
- The manifest URL is retrievable.
- The stored hash matches the fetched manifest.
- The pet can be found by search after registration.

### Like Acceptance Test

Given only the SKILL, an AI Agent can:

1. Resolve a pet id to the correct on-chain record.
2. Prepare a like or unlike transaction.
3. Use the configured wallet, smart account, or delegated signer.
4. Confirm the updated like state after transaction success.
5. Avoid duplicate likes when the protocol only allows one like per identity.

Example prompt:

```text
Like Fushi.
```

Expected result:

- The agent submits or prepares the like transaction.
- The like count or user-like state updates on-chain.
- The agent explains what changed.

### Download Acceptance Test

Given only the SKILL, an AI Agent can:

1. Resolve a pet id to a manifest URL.
2. Fetch the manifest.
3. Verify the manifest hash against the on-chain record.
4. Download all required assets.
5. Verify expected file names and formats.
6. Place or stage files for the local Codex pet directory.
7. Report the final install path and activation status.

Example prompt:

```text
Download and install Fushi as my Codex pet.
```

Expected result:

- The pet package is downloaded.
- The manifest hash is verified.
- The spritesheet is present.
- The package is installed or staged for Codex.
- The agent gives a concise success message with enough detail for audit.

### Negative Acceptance Tests

The SKILL must also enable an AI Agent to fail safely:

- Reject a manifest missing required fields.
- Reject or warn on manifest hash mismatch.
- Reject unsupported spritesheet formats.
- Warn when assets are unavailable.
- Warn when a GitHub `blob` URL cannot be normalized to a raw URL.
- Refuse unsafe local install paths.
- Refuse to sign transactions without clear user authorization.
- Explain when an indexer result conflicts with on-chain data.

### Completion Definition

The project is complete when at least two independent AI Agents can start from
clean environments and use only public protocol documentation to perform the
following end-to-end flow on a supported testnet or production chain:

1. Search for a pet.
2. Verify the selected search result against chain.
3. Submit a new pet.
4. Like and unlike an existing pet.
5. Download and install or stage a pet.
6. Pass negative-safety tests.
7. Explain each step using chain records and manifest hash verification rather than hidden backend behavior or cache-only data.

## Design Questions

- Which chain gives the best developer and user experience for small social actions?
- Should likes cost gas, use account abstraction, or be batched?
- Should pet ids behave like ENS names, package names, or mutable creator-owned records?
- Should `pet.json` updates be allowed under the same id?
- Should agents trust mutable URLs if the on-chain hash changes?
- How should Codex expose pet activation to local tools?
- What is the safest default install path across platforms?

## Risks

- Mutable remote URLs can break trust unless hashes are handled clearly.
- On-chain likes can become too expensive for casual interactions.
- Agent installation needs strong local file safety boundaries.
- Broken manifests can harm discovery quality.
- A web UI can accidentally become the perceived source of truth.
- Different Codex versions may need different pet compatibility rules.
- Search quality can suffer without an index, but indexers can create stale or conflicting results unless Agents verify against chain.
- Token incentives can invite farming if introduced before the protocol has reliable quality and install signals.

## Near-Term Build Order

1. Define manifest schema.
2. Build direct URL resolver and validator.
3. Build direct URL installer.
4. Add chain registry contract.
5. Add pet id resolution from chain.
6. Add local index or static snapshot search.
7. Add like contract.
8. Add agent-friendly publish command.
9. Add agent-friendly install, info, search, and like commands.
10. Add optional web catalog.
