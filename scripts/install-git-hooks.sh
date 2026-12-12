#!/usr/bin/env bash
# Install repo git hooks (idempotent).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOOKS="$ROOT/.git/hooks"
mkdir -p "$HOOKS"

cat > "$HOOKS/pre-push" <<'EOF'
#!/usr/bin/env bash
# Bump Footballica app build on every push so deploy can be compared in-UI.
set -euo pipefail
ROOT="$(git rev-parse --show-toplevel)"
WEB="$ROOT/web"
BUMP="$WEB/scripts/bump-app-build.mjs"
JSON="$WEB/src/lib/app-build.json"

if [[ ! -f "$BUMP" ]]; then
  echo "[pre-push] bump script missing — skip"
  exit 0
fi

BUMP_REASON=pre-push node "$BUMP"

if git diff --quiet -- "$JSON" 2>/dev/null; then
  exit 0
fi

git add -- "$JSON"
# Auto-commit only the build counter so the push carries the new version.
git commit -m "$(cat <<'MSG'
chore: bump app build

MSG
)"
echo "[pre-push] committed app-build bump — re-run push to include it"
exit 1
EOF

chmod +x "$HOOKS/pre-push"
echo "Installed: $HOOKS/pre-push"
