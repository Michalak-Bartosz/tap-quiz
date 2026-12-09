#!/usr/bin/env bash
# Builds the MkDocs site into the given directory (default dist/docs) and adds raw Markdown copies under md/<lang>/
# so AI assistants can fetch plain text. Requires: pip install -r docs-requirements.txt
set -euo pipefail
out="${1:-dist/docs}"
cd "$(dirname "$0")/.."
# Self-hosted docs fonts: reuse the app's woff2 files (see docs/assets/fonts.css).
mkdir -p docs/assets/fonts
cp src/assets/fonts/work-sans-*.woff2 src/assets/fonts/bricolage-grotesque-*.woff2 docs/assets/fonts/
mkdocs build --strict --site-dir "$out"
for lang in en pl; do
  mkdir -p "$out/md/$lang"
  (cd "docs/$lang" && find . -name '*.md' | tar -cf - -T -) | tar -xf - -C "$out/md/$lang"
  # The raw copies are for AI assistants: drop the screenshot placeholders.
  find "$out/md/$lang" -name '*.md' -exec sed -i -E '/^\{\{shot:[^}]*\}\}$/d; s/\{\{shot:[^}]*\}\}//g' {} +
done
