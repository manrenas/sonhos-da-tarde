#!/usr/bin/env bash
# Corre o preparar-produtos e grava o resultado no main. Se alguém gravou entretanto,
# recomeça a partir da versão mais recente, para nunca escrever por cima.
set -euo pipefail

for tentativa in 1 2 3; do
    node scripts/preparar-produtos.mjs
    git add -A -- data/produtos.json assets/imagens

    if git diff --cached --quiet; then
        exit 0
    fi

    git commit --quiet -m "Preparar produtos e fotos (automático)"

    if git push --quiet origin HEAD:main; then
        exit 0
    fi

    echo "O main mudou entretanto (tentativa ${tentativa})."
    git fetch --quiet origin main
    git reset --quiet --hard FETCH_HEAD
done

echo "::error::Não foi possível gravar os produtos preparados."
exit 1
