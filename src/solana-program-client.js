const fs = require("fs");
const path = require("path");
const {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction
} = require("@solana/web3.js");
const { DEVNET_PROGRAM_ID, DEVNET_RPC_URL } = require("./config");
const { validateManifest } = require("./manifest");

const PET_RECORD_LEN = 8 + 32 + 1 + 8 + 8 + 2 + 256 + 2 + 96;
const LIKE_RECORD_LEN = 8 + 32 + 32 + 8 + 1;

function requireProgramId(programId = DEVNET_PROGRAM_ID) {
  if (!programId) {
    throw new Error("Set CODEX_PET_PROGRAM_ID to the deployed Codex Pet Registry program id");
  }
  return new PublicKey(programId);
}

function loadKeypair(filePath = process.env.SOLANA_KEYPAIR || path.join(process.env.USERPROFILE || "", ".config", "solana", "id.json")) {
  const bytes = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return Keypair.fromSecretKey(Uint8Array.from(bytes));
}

function connection(rpcUrl = DEVNET_RPC_URL) {
  return new Connection(rpcUrl, "confirmed");
}

function encodeString(value, maxLength, fieldName) {
  const bytes = Buffer.from(value, "utf8");
  if (bytes.length === 0 || bytes.length > maxLength) {
    throw new Error(`${fieldName} must be 1-${maxLength} bytes`);
  }
  const len = Buffer.alloc(2);
  len.writeUInt16LE(bytes.length, 0);
  return Buffer.concat([len, bytes]);
}

function encodeInstruction(tag, values) {
  return Buffer.concat([Buffer.from([tag]), ...values]);
}

function petPda(programId, petId) {
  return PublicKey.findProgramAddressSync([Buffer.from("pet"), Buffer.from(petId)], programId);
}

function likePda(programId, petId, liker) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("like"), Buffer.from(petId), liker.toBuffer()],
    programId
  );
}

async function registerPetOnChain({ manifestUrl, keypairPath, programId, rpcUrl }) {
  const program = requireProgramId(programId);
  const payer = loadKeypair(keypairPath);
  const validation = await validateManifest(manifestUrl);
  if (!validation.ok) {
    throw new Error(`Manifest invalid: ${validation.errors.join("; ")}`);
  }

  const petId = validation.manifest.id;
  const [petRecord] = petPda(program, petId);
  const data = encodeInstruction(0, [
    encodeString(petId, 64, "petId"),
    encodeString(validation.location, 256, "manifestUrl"),
    encodeString(validation.hash, 96, "manifestHash")
  ]);

  const ix = new TransactionInstruction({
    programId: program,
    keys: [
      { pubkey: payer.publicKey, isSigner: true, isWritable: true },
      { pubkey: petRecord, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }
    ],
    data
  });

  const sig = await sendAndConfirmTransaction(connection(rpcUrl), new Transaction().add(ix), [payer]);
  return {
    status: "pass",
    action: "register_pet",
    signature: sig,
    programId: program.toBase58(),
    cluster: "devnet",
    rpcUrl: rpcUrl || DEVNET_RPC_URL,
    wallet: payer.publicKey.toBase58(),
    petId,
    petRecord: petRecord.toBase58(),
    manifestUrl: validation.location,
    manifestHash: validation.hash
  };
}

async function likePetOnChain({ petId, keypairPath, programId, rpcUrl }) {
  return sendLikeInstruction({ tag: 1, action: "like_pet", petId, keypairPath, programId, rpcUrl });
}

async function unlikePetOnChain({ petId, keypairPath, programId, rpcUrl }) {
  return sendLikeInstruction({ tag: 2, action: "unlike_pet", petId, keypairPath, programId, rpcUrl });
}

async function sendLikeInstruction({ tag, action, petId, keypairPath, programId, rpcUrl }) {
  const program = requireProgramId(programId);
  const payer = loadKeypair(keypairPath);
  const [petRecord] = petPda(program, petId);
  const [likeRecord] = likePda(program, petId, payer.publicKey);
  const data = encodeInstruction(tag, [encodeString(petId, 64, "petId")]);
  const ix = new TransactionInstruction({
    programId: program,
    keys: [
      { pubkey: payer.publicKey, isSigner: true, isWritable: true },
      { pubkey: petRecord, isSigner: false, isWritable: true },
      { pubkey: likeRecord, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }
    ],
    data
  });
  if (tag === 2) {
    ix.keys = ix.keys.slice(0, 3);
  }
  const sig = await sendAndConfirmTransaction(connection(rpcUrl), new Transaction().add(ix), [payer]);
  return {
    status: "pass",
    action,
    signature: sig,
    programId: program.toBase58(),
    cluster: "devnet",
    wallet: payer.publicKey.toBase58(),
    petId,
    petRecord: petRecord.toBase58(),
    likeRecord: likeRecord.toBase58()
  };
}

async function readPetOnChain({ petId, programId, rpcUrl }) {
  const program = requireProgramId(programId);
  const [petRecord] = petPda(program, petId);
  const account = await connection(rpcUrl).getAccountInfo(petRecord, "confirmed");
  if (!account) {
    return {
      status: "missing",
      programId: program.toBase58(),
      petId,
      petRecord: petRecord.toBase58()
    };
  }
  return {
    status: "pass",
    programId: program.toBase58(),
    petId,
    petRecord: petRecord.toBase58(),
    record: decodePetRecord(account.data)
  };
}

function decodePetRecord(data) {
  if (data.length < PET_RECORD_LEN) {
    throw new Error(`PetRecord account too small: ${data.length}`);
  }
  let offset = 0;
  const initialized = data.readUInt8(offset) !== 0;
  offset += 1;
  const creator = new PublicKey(data.subarray(offset, offset + 32)).toBase58();
  offset += 32;
  const status = data.readUInt8(offset);
  offset += 1;
  const createdAt = Number(data.readBigInt64LE(offset));
  offset += 8;
  const updatedAt = Number(data.readBigInt64LE(offset));
  offset += 8;
  const likeCount = data.readUInt16LE(offset);
  offset += 2;
  const manifestUrl = readFixedString(data, offset, 256);
  offset += 2 + 256;
  const manifestHash = readFixedString(data, offset, 96);

  return {
    initialized,
    creator,
    status: status === 1 ? "active" : String(status),
    createdAt,
    updatedAt,
    likeCount,
    manifestUrl,
    manifestHash
  };
}

function readFixedString(data, offset, maxLength) {
  const len = data.readUInt16LE(offset);
  const start = offset + 2;
  return data.subarray(start, start + Math.min(len, maxLength)).toString("utf8");
}

module.exports = {
  LIKE_RECORD_LEN,
  PET_RECORD_LEN,
  likePetOnChain,
  readPetOnChain,
  registerPetOnChain,
  unlikePetOnChain
};
