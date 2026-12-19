#!/usr/bin/env bash
# volkXiTi — modo celular: o telefone controla, este PC renderiza.
# Mostra o endereço da rede local e o código de pareamento no terminal.
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Falta Node ou ffmpeg. Rode primeiro:  ./instalar-volkXiTi.sh"
  echo "Ele diz o comando exato para instalar o que falta."
  exit 1
fi
echo "Modo celular: use só na sua rede Wi-Fi ou pelo Tailscale."
echo "Nunca abra esta porta no roteador para a internet."
exec node interface/servidor.mjs --celular "$@"
