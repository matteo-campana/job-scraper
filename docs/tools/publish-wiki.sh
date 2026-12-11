#!/usr/bin/env bash
# Pubblica le pagine di wiki/ sulla wiki GitHub del repository (<repo>.wiki.git).
#
# Uso:  docs/tools/publish-wiki.sh ["messaggio di commit"]
#
# Prerequisito: la wiki deve esistere. Su GitHub apri la scheda Wiki e crea la prima pagina
# dall'interfaccia web: questo inizializza il repository .wiki.git. Poi lancia lo script.
# Le pagine si modificano in wiki/ con una pull request; la wiki è solo una copia pubblicata.
# Su GitHub lo lancia il workflow .github/workflows/wiki.yml a ogni push su main che tocca wiki/
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/wiki"
ORIGIN="$(git -C "$ROOT" remote get-url origin)"
WIKI_URL="${WIKI_URL:-${ORIGIN%.git}.wiki.git}"
MSG="${1:-Aggiorna la wiki da $(git -C "$ROOT" rev-parse --short HEAD)}"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

git clone --quiet --depth 1 "$WIKI_URL" "$TMP/wiki"
# la wiki rispecchia wiki/: le pagine tolte da qui vengono tolte anche là
find "$TMP/wiki" -maxdepth 1 -type f -name '*.md' -delete
cp "$SRC"/*.md "$TMP/wiki/"
# nel repository i link tra pagine hanno ".md" (navigabili su GitHub); la wiki li vuole senza estensione
sed -E -i 's/\]\(([A-Za-z0-9_-]+)\.md(#[^)]*)?\)/](\1\2)/g' "$TMP"/wiki/*.md

cd "$TMP/wiki"
git add -A
if git diff --cached --quiet; then
  echo "Wiki già aggiornata."
  exit 0
fi
git commit --quiet -m "$MSG"
git push --quiet
PUBLIC_URL="$(printf '%s' "${WIKI_URL%.wiki.git}" | sed -E 's#//[^/@]+@#//#')" # senza credenziali
echo "Wiki pubblicata: $PUBLIC_URL/wiki"
