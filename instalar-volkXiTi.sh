#!/usr/bin/env bash
# volkXiTi — instalador leve para AnduinOS/Ubuntu (idempotente, sem downloads de modelos)
set -euo pipefail
cd "$(dirname "$0")"
echo "== volkXiTi: conferindo a máquina =="
faltando=()
command -v node >/dev/null 2>&1 || faltando+=(nodejs)
# ffmpeg e ffprobe vêm do mesmo pacote: basta um aviso
if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  faltando+=(ffmpeg)
fi
if [ ${#faltando[@]} -gt 0 ]; then
  echo "Faltando: ${faltando[*]}"
  echo "Instale com:  sudo apt update && sudo apt install -y nodejs ffmpeg"
  echo "(o navegador é o que você já usa; Chromium/Chrome é opcional)"
  exit 1
fi
NODE_V=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_V" -lt 20 ]; then
  echo "Node $(node --version) é antigo; o volkXiTi pede Node 20+ (ideal 22 LTS)."
  echo "No AnduinOS/Ubuntu novo o apt já traz Node suficiente; confira com: node --version"
  exit 1
fi
echo "Node $(node --version) · $(ffmpeg -version | head -1)"
# o motor precisa destes filtros/codec no ffmpeg (o pacote do Ubuntu/AnduinOS já traz)
for filtro in ass drawtext loudnorm; do
  if ! ffmpeg -hide_banner -filters 2>/dev/null | grep -w "$filtro" >/dev/null; then
    echo "Seu ffmpeg não tem o filtro '$filtro' (necessário para legenda/volume)."
    echo "Instale o ffmpeg completo:  sudo apt install -y ffmpeg"
    exit 1
  fi
done
if ! ffmpeg -hide_banner -encoders 2>/dev/null | grep -w libx264 >/dev/null; then
  echo "Seu ffmpeg não tem o codec libx264 (necessário para exportar MP4)."
  echo "Instale o ffmpeg completo:  sudo apt install -y ffmpeg"
  exit 1
fi
if [ ! -f fontes/montserrat-900.ttf ]; then
  echo "Aviso: fontes/montserrat-900.ttf não está aqui; vou usar uma fonte do sistema se houver."
  echo "Se der erro de fonte:  sudo apt install -y fonts-dejavu"
fi
mkdir -p projetos sons
if [ ! -w projetos ]; then
  echo "Sem permissão de escrita em projetos/. Extraia o volkXiTi numa pasta sua (ex.: ~/volkXiTi), não em pasta do sistema."
  exit 1
fi
chmod +x ./*.sh 2>/dev/null || true
# zero dependências npm: nada para baixar aqui (era o peso do original: ~419 MB)
for f in interface/servidor.mjs motor/*.mjs; do node --check "$f" >/dev/null; done
echo "Pronto. Abra com:  ./abrir-volkXiTi.sh"
echo "Teste rápido:      node motor/gerar-exemplo.mjs"
