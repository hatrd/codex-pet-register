const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_CLUSTER = "solana-localnet-sim";
const DEFAULT_PROGRAM_ID = "CPet111111111111111111111111111111111111111";
const DEVNET_PROGRAM_ID = process.env.CODEX_PET_PROGRAM_ID || "";
const DEFAULT_RPC_URL = "http://127.0.0.1:8899";
const DEVNET_RPC_URL = process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com";
const DEFAULT_WALLET = "AgentWallet111111111111111111111111111111111";
const CODEX_COMPATIBILITY = "codex-pet-v1";

module.exports = {
  ROOT,
  DEFAULT_CLUSTER,
  DEFAULT_PROGRAM_ID,
  DEVNET_PROGRAM_ID,
  DEFAULT_RPC_URL,
  DEVNET_RPC_URL,
  DEFAULT_WALLET,
  CODEX_COMPATIBILITY
};
