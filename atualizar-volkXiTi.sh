#!/usr/bin/env bash
# volkXiTi — atualização simples: se for clone git, puxa; senão orienta baixar o zip novo.
# Nunca mexe em projetos/ nem em sons/ (seus arquivos ficam).
set -euo pipefail
cd "$(dirname "$0")"
if [ -d .git ]; then
  if [ -n "$(git status --porcelain -- . ':(exclude)projetos' ':(exclude)sons' 2>/dev/null)" ]; then
    echo "Há alterações locais no código; não vou atualizar por cima."
    echo "Guarde suas alterações (git stash) ou baixe o zip novo numa pasta separada."
    exit 1
  fi
  git pull --ff-only
else
  echo "Esta cópia veio de zip. Baixe o volkXiTi-linux.zip novo e extraia por cima,"
  echo "sem apagar as pastas projetos/ e sons/."
fi
chmod +x ./*.sh 2>/dev/null || true
./instalar-volkXiTi.sh
