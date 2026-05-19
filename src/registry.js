const fs = require("fs");
const path = require("path");
const {
  CODEX_COMPATIBILITY,
  DEFAULT_CLUSTER,
  DEFAULT_PROGRAM_ID,
  DEFAULT_RPC_URL,
  DEFAULT_WALLET,
  ROOT
} = require("./config");
const { deterministicSignature } = require("./hash");

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function defaultState() {
  return {
    cluster: DEFAULT_CLUSTER,
    rpcUrl: DEFAULT_RPC_URL,
    programId: DEFAULT_PROGRAM_ID,
    records: {},
    likes: {},
    events: []
  };
}

class Registry {
  constructor(options = {}) {
    this.statePath = options.statePath || path.join(ROOT, "data", "chain-state.json");
    this.wallet = options.wallet || DEFAULT_WALLET;
    this.load();
  }

  load() {
    if (!fs.existsSync(this.statePath)) {
      this.state = defaultState();
      return;
    }
    this.state = JSON.parse(fs.readFileSync(this.statePath, "utf8"));
  }

  save() {
    ensureDir(path.dirname(this.statePath));
    fs.writeFileSync(this.statePath, JSON.stringify(this.state, null, 2));
  }

  reset() {
    this.state = defaultState();
    this.save();
  }

  signature(action, petId, wallet = this.wallet) {
    return deterministicSignature([
      this.state.cluster,
      this.state.programId,
      action,
      petId,
      wallet,
      this.state.events.length + 1
    ]);
  }

  now() {
    return new Date().toISOString();
  }

  requireAuthorization(authorization, action) {
    if (authorization !== true && authorization !== "explicit") {
      throw new Error(`${action} requires explicit authorization before signing`);
    }
  }

  registerPet({ petId, creator, manifestUrl, manifestHash, updatePolicy = "creator-signed" }, authorization) {
    this.requireAuthorization(authorization, "register");
    if (this.state.records[petId] && this.state.records[petId].status === "active") {
      throw new Error(`Pet ${petId} already has an active record`);
    }

    const now = this.now();
    const tx = this.signature("register", petId, creator || this.wallet);
    const record = {
      petId,
      creator: creator || this.wallet,
      manifestUrl,
      manifestHash,
      status: "active",
      createdAt: now,
      updatedAt: now,
      likeCount: 0,
      installCount: 0,
      stakeAmount: "0",
      rewardRecipient: creator || this.wallet,
      updatePolicy,
      cluster: this.state.cluster,
      programId: this.state.programId,
      txSignature: tx
    };

    this.state.records[petId] = record;
    this.state.likes[petId] = this.state.likes[petId] || {};
    this.state.events.push({ type: "register", petId, signer: creator || this.wallet, txSignature: tx, at: now });
    this.save();
    return record;
  }

  getRecord(petId) {
    return this.state.records[petId] || null;
  }

  likePet(petId, wallet = this.wallet, authorization) {
    this.requireAuthorization(authorization, "like");
    const record = this.getRecord(petId);
    if (!record || record.status !== "active") {
      throw new Error(`Pet ${petId} is not registered as active`);
    }

    this.state.likes[petId] = this.state.likes[petId] || {};
    if (this.state.likes[petId][wallet]) {
      return {
        duplicate: true,
        record,
        txSignature: null,
        liked: true,
        likeCount: record.likeCount
      };
    }

    const now = this.now();
    const tx = this.signature("like", petId, wallet);
    this.state.likes[petId][wallet] = { petId, liker: wallet, createdAt: now, txSignature: tx };
    record.likeCount += 1;
    record.updatedAt = now;
    this.state.events.push({ type: "like", petId, signer: wallet, txSignature: tx, at: now });
    this.save();
    return { duplicate: false, record, txSignature: tx, liked: true, likeCount: record.likeCount };
  }

  unlikePet(petId, wallet = this.wallet, authorization) {
    this.requireAuthorization(authorization, "unlike");
    const record = this.getRecord(petId);
    if (!record || record.status !== "active") {
      throw new Error(`Pet ${petId} is not registered as active`);
    }

    this.state.likes[petId] = this.state.likes[petId] || {};
    if (!this.state.likes[petId][wallet]) {
      return {
        missing: true,
        record,
        txSignature: null,
        liked: false,
        likeCount: record.likeCount
      };
    }

    const now = this.now();
    const tx = this.signature("unlike", petId, wallet);
    delete this.state.likes[petId][wallet];
    record.likeCount = Math.max(0, record.likeCount - 1);
    record.updatedAt = now;
    this.state.events.push({ type: "unlike", petId, signer: wallet, txSignature: tx, at: now });
    this.save();
    return { missing: false, record, txSignature: tx, liked: false, likeCount: record.likeCount };
  }

  search(query = {}) {
    const q = String(query.q || "").toLowerCase();
    const creator = query.creator ? String(query.creator).toLowerCase() : null;
    const compatibility = query.compatibility || CODEX_COMPATIBILITY;
    const id = query.id || null;

    return Object.values(this.state.records)
      .filter((record) => record.status === "active")
      .filter((record) => (id ? record.petId === id : true))
      .filter((record) => (creator ? record.creator.toLowerCase().includes(creator) : true))
      .filter((record) => (compatibility ? true : true))
      .filter((record) => {
        if (!q) return true;
        const haystack = [
          record.petId,
          record.displayName,
          record.description,
          ...(record.tags || [])
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => b.likeCount - a.likeCount)
      .map((record) => ({
        id: record.petId,
        displayName: record.displayName || record.petId,
        creator: record.creator,
        likes: record.likeCount,
        manifestUrl: record.manifestUrl,
        manifestHash: record.manifestHash,
        compatibility,
        source: "chain",
        chainVerified: true,
        programId: this.state.programId,
        cluster: this.state.cluster
      }));
  }
}

module.exports = {
  Registry,
  defaultState
};
