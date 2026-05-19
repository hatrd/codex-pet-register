$ErrorActionPreference = "Stop"

if (!(Test-Path target\deploy\codex_pet_registry_program.so)) {
  throw "Missing target\deploy\codex_pet_registry_program.so. Run scripts\build-program.ps1 first."
}

solana program deploy target\deploy\codex_pet_registry_program.so --url https://api.devnet.solana.com
