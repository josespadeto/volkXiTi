#!/usr/bin/env bash
# volkXiTi — abre a interface local (http://localhost:4610)
set -euo pipefail
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Falta Node ou ffmpeg. Rode primeiro:  ./instalar-volkXiTi.sh"
  echo "Ele diz o comando exato para instalar o que falta."
  exit 1
fi
exec node interface/servidor.mjs "$@"
