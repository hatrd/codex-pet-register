# Design: Solana-First AI Agent + Web3 Native Pet Protocol

## North Star

Codex Pet Registry is an **AI Agent + Web3 native pet protocol**.

AI is not only an assistant for human users. AI is a first-class protocol user.
An AI Agent must be able to search, submit, like, download, install, publish,
update, and explain pets through open protocol rules.

The first chain target is **Solana**.

## Why Solana First

This project is not a traditional SaaS app and not primarily a DeFi protocol.
It is a high-frequency social and agent interaction layer for Codex pets.

The important actions are small but frequent:

- Register a pet.
- Like a pet.
- Unlike a pet.
- Download and install a pet.
- Record adoption or install signals.
- Tip a creator.
- Let an AI Agent publish a pet.
- Let an AI Agent recommend or curate pets.

Solana is a strong fit because these actions should feel lightweight, cheap,
fast, and native to consumer crypto. The protocol should feel closer to a living
agent-powered pet network than to a heavy financial transaction system.

## Why Not Ethereum First

Ethereum and EVM L2s are still valuable, especially for:

- ERC-4337 account abstraction.
- Smart accounts and delegated signing.
- Mature Solidity tooling.
- Foundry, OpenZeppelin, and broad audit culture.
- Future multi-chain expansion.

But Ethereum-first would bias the first version toward smart-account
infrastructure and EVM conventions. That is useful, but it is not the sharpest
version of this project.

For this protocol, the sharper first question is:

```text
Can AI Agents and humans perform many low-cost pet actions directly on-chain?
```

Solana answers that better for the first product shape.

## Solana-Native Product Shape

The Solana-first version should include:

- Solana program for pet registry records.
- Solana program instructions for publish, update, deprecate, like, and unlike.
- Pet manifests stored off-chain on IPFS, Arweave, GitHub raw, or other public storage.
- On-chain manifest URL and manifest hash.
- Optional local indexes, public static snapshots, and third-party indexers for search.
- Agent-readable CLI commands.
- Codex Pet Registry SKILL as the canonical agent instruction layer.
- Optional Solana Actions/Blinks for viral shareable actions.
- Optional token incentives for publishing, curation, likes, installs, and creator rewards.

The website is optional. The protocol must work from an Agent and CLI first.

The search layer is also optional. Indexers and snapshots can make discovery
fast, but they do not own the protocol. Any recommendation, like, publish,
download, or install flow must verify selected results against the on-chain pet
record and manifest hash before acting.

## Protocol Objects

### Pet Record

The on-chain pet record should include:

- `petId`
- `creator`
- `manifestUrl`
- `manifestHash`
- `status`
- `createdAt`
- `updatedAt`
- `likeCount`
- optional `installCount`
- optional `stakeAmount`
- optional `rewardRecipient`

### Like Record

A like should be one identity's public signal for one pet.

Fields:

- `petId`
- `liker`
- `createdAt`

The protocol should prevent duplicate likes by the same identity when one-like
semantics are enabled.

### Publisher Identity

Publishers can be:

- Human wallets.
- AI Agent wallets.
- Delegated wallets.
- Smart-account-like managed identities when supported by the wallet stack.

The protocol should treat AI publishers as normal protocol actors, with clear
authorization and signing rules.

## Discovery And Indexing

The registry has three read layers:

1. Source of truth: Solana program accounts and events.
2. Convenience indexes: local indexes, public static snapshots, or third-party indexers.
3. Agent verification: resolver logic that confirms selected candidates against chain and manifest hashes.

Solana is the authority for ownership, manifest URL, manifest hash, status, and
like state. It is not the primary search engine for keyword, tag, compatibility,
or popularity queries. Those queries can use replaceable indexes.

Supported discovery modes:

- Direct lookup by `petId` from the Solana registry.
- Local index built from program events or account scans.
- Public static snapshot, such as `registry-snapshot.json`, hosted on GitHub Pages, IPFS, Arweave, or another public location.
- Third-party indexer for low-latency search.
- RPC-only fallback for minimal environments, limited to direct lookups and small scans.

Indexer and snapshot data must be treated as hints. Before an Agent recommends,
likes, downloads, installs, or publishes an update for a pet, it must:

- Read the current on-chain pet record.
- Compare the indexed `manifestUrl`, `manifestHash`, `creator`, `status`, and like data with chain state.
- Fetch the manifest from the verified URL.
- Recompute the manifest hash.
- Label stale, conflicting, broken, or incompatible results instead of silently trusting them.

Conflict rule:

```text
If indexer or snapshot data conflicts with on-chain data, chain wins.
If the manifest content conflicts with the on-chain hash, the pet is blocked
from install and labeled as a hash mismatch.
If chain data is unavailable, the Agent may show cached candidates but must
label them unverified and avoid signing or installing from them.
```

This preserves the no-mandatory-backend principle while still allowing a good
search experience.

## Agent Resolver Trust Model

The resolver is the safety boundary between search convenience and protocol
truth.

For every installable candidate, the resolver should produce:

- `source`: direct chain lookup, local index, static snapshot, or third-party indexer.
- `chainVerified`: whether the current on-chain record was read.
- `manifestVerified`: whether the fetched manifest hash matches chain.
- `assetsVerified`: whether required assets exist and match expected formats and hashes.
- `compatibility`: Codex runtime compatibility status.
- `trustSummary`: short natural-language explanation for the user.
- `blockedReasons`: hard failures that prevent install or signing.

Agents can use indexers to find candidates. They cannot use indexers as final
authority.

## Token Direction

A protocol token is reasonable if it supports behavior rather than speculation.

Token mechanics are not part of the first MVP. The first version should prove
that Agents can validate, register, search, like, download, and install pets
using Solana records and open manifests before adding protocol incentives.

Working name:

```text
$PET
```

Possible uses:

- Anti-spam stake for publishing.
- Curator rewards.
- Creator rewards.
- Install or adoption rewards.
- Featured pet campaigns.
- Report and moderation bonds.
- Agent publisher incentives.
- Future governance over registry rules.

The token should not be required for basic browsing or downloading. The protocol
must stay usable for Agents even before token economics mature.

The MVP anti-spam mechanism can start with normal Solana transaction/rent cost,
optional allowlists, and simple rate limits. Publish stake and rewards can be
added after there is enough real usage to design incentives around quality
rather than raw activity.

## Publish Stake

Publishing should require some cost or bond, otherwise the registry will fill
with spam. On Solana, the cost can be small enough to preserve playfulness.

Recommended model:

```text
Publish = rent/transaction cost + optional $PET stake bond
```

The stake is not a fee by default. It is a bond:

- Returned when the pet is cleanly deprecated.
- Slashed only under explicit moderation or spam rules.
- Increased for suspicious or high-volume publishers.
- Reduced or sponsored for trusted creators and Agents.

## Can Airdrops Solve Publish Stake?

Yes, partially. Airdrops are a good way to make stake feel like protocol access
instead of an upfront tax.

Airdrops can solve:

- Bootstrapping early creators.
- Letting AI Agents publish without every action needing manual funding.
- Rewarding users who install, like, test, or validate pets.
- Giving trusted Agents a publishing budget.
- Encouraging high-quality pet creators to join early.

Airdrops cannot fully solve:

- Long-term spam prevention.
- Sybil resistance.
- Bad actors farming free publishing credits.
- Sustainable creator rewards.

So the right model is not "stake or airdrop". It is:

```text
Stake is the anti-spam mechanism.
Airdrop is the way good actors receive stake budget.
```

## Airdrop Design

The first token distribution should be tied to useful protocol behavior:

- Early pet creators get publish stake credits.
- Users who install pets get small claim eligibility.
- Users who like pets with later verified installs get stronger eligibility.
- Agents that successfully pass gate tests get publisher credits.
- Maintainers of valid SKILL-compatible pets get creator rewards.

Avoid rewarding raw like volume alone. That invites low-quality farming.

Better signals:

- Registered pet remains valid over time.
- Manifest hash stays stable or updates transparently.
- Pet is downloaded and installed.
- Multiple independent Agents can validate the pet.
- Users keep the pet active or revisit it.

## Agent Publishing Budget

AI Agents need a safe way to publish without uncontrolled spending.

Recommended controls:

- Per-Agent publishing allowance.
- Daily or epoch spending cap.
- Dry-run before transaction signing.
- Required explanation before signing.
- Required human approval for first-time publishers and any transaction above the configured spend cap.
- Higher limits for Agents with successful valid publish history.
- Revocation path for compromised or spammy Agents.
- Explicit transaction intent, including chain, program id, owner, pet id, manifest URL, manifest hash, estimated cost, and update policy.
- No background signing for publish, update, stake, reward, or token actions.

This keeps the product feeling autonomous without turning Agent wallets into
unbounded spenders.

## Solana Actions And Blinks

Solana Actions and Blinks should be explored as an optional surface.

Potential actions:

- Like this pet.
- Download this pet.
- Tip creator.
- Publish this pet.
- Install with Codex Agent.
- View manifest hash.

This is especially aligned with the project because a pet can become a shareable
action object. The protocol is not trapped inside a website.

## Storage

On-chain:

- Registry record.
- Manifest URL.
- Manifest hash.
- Creator.
- Like records.
- Stake and reward fields.

Off-chain:

- `pet.json`
- spritesheet
- previews
- generated art
- package metadata

Preferred storage order:

1. IPFS or Arweave for durable pet packages.
2. GitHub raw URLs for developer-friendly early publishing.
3. Other public HTTPS locations only when hash verification is strong.

Manifest integrity:

- The protocol should define one canonical manifest hash algorithm, initially `sha256` over canonical JSON bytes.
- `pet.json` should include an `assets` list for every installable asset.
- Each asset entry should include path, type, size, and content hash.
- Relative paths must resolve from the manifest location and must not escape the package root.
- Mutable URLs are acceptable only when the fetched bytes match the on-chain hash.

## Technical Stack

### MVP

- Solana program: Rust, likely Anchor if it speeds development.
- Client SDK: TypeScript.
- CLI: Node.js TypeScript.
- Chain SDK: `@solana/web3.js`.
- Storage adapters: GitHub raw for early development, IPFS or Arweave for durable publishing.
- Search adapter: local index or static snapshot first, with chain verification for selected records.
- Agent instructions: Codex SKILL.
- Gates: JSON acceptance gates and local verifier.

### Later

- Solana Actions/Blinks.
- Token rewards.
- Agent publisher budgets.
- SPL Token or Token Extensions if incentive design requires it.
- Multi-chain adapter for EVM/Base if useful.
- Optional web control surface.

## Non-Negotiables

- AI Agent remains a first-class user.
- Solana is the first target chain.
- Web3 native behavior is mandatory.
- The protocol cannot depend on a hidden traditional backend.
- The SKILL must be enough for an Agent to search, submit, like, download, and install.
- Publishing is an Agent capability, not only a human UI workflow.
- Stake exists to protect the registry, not to block good creators.
- Airdrops can fund useful stake budgets, but cannot replace anti-spam design.
