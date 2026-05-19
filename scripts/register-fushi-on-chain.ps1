param(
  [Parameter(Mandatory = $true)]
  [string]$ProgramId
)

$ErrorActionPreference = "Stop"

$manifest = "https://raw.githubusercontent.com/hatrd/fushi-codex-pet/main/dist/fushi-pet/fushi/pet.json"
node src/cli.js chain:register $manifest --program-id $ProgramId --url https://api.devnet.solana.com --yes
node src/cli.js chain:info fushi --program-id $ProgramId --url https://api.devnet.solana.com
