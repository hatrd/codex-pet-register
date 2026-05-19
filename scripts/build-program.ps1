$ErrorActionPreference = "Stop"

if (!$env:HOME) {
  $env:HOME = $env:USERPROFILE
}

if (!$env:RUSTUP_HOME) {
  $env:RUSTUP_HOME = Join-Path $HOME ".rustup"
}

if (!$env:CARGO_HOME) {
  $env:CARGO_HOME = Join-Path $HOME ".cargo"
}

$cargoBin = Join-Path $env:CARGO_HOME "bin"
if (($env:PATH -split ";") -notcontains $cargoBin) {
  $env:PATH = "$cargoBin;$env:PATH"
}

cargo --version
cargo-build-sbf --manifest-path program\Cargo.toml --sbf-out-dir target\deploy
