#!/usr/bin/env bash
# Harvest daily Cloudflare edge download counts for CoreAsia Download Manager
# installers (.dmg, -Setup.exe, and .apk on assets.coreasia.id) into Postgres
# table `cad_download_stats` (migration 000023).
#
# Cloudflare GraphQL httpRequestsAdaptiveGroups retention is short (~8 days on
# Free/Pro), so run this daily via cron (e.g. 01:30 UTC):
#   30 1 * * * /opt/coreasia/deploy/cadangan/harvest-cad-downloads.sh >> /var/log/cad-harvest.log 2>&1
#
# Required environment variables (NEVER hardcode secrets):
#   CF_API_TOKEN   — Cloudflare API token with Zone Analytics:Read
#   CF_ZONE_ID     — Cloudflare Zone ID for coreasia.id
# Optional environment variables:
#   CF_ASSET_HOST  — default: assets.coreasia.id
#   DB_CONTAINER   — default: coreasia-postgres (set empty to use local psql)
#   DB_USER        — default: coreasia
#   DB_NAME        — default: coreasia
#   TARGET_DATE    — YYYY-MM-DD (UTC); default: yesterday UTC
#   DRY_RUN        — set to "1" to print SQL without executing

set -euo pipefail

: "${CF_API_TOKEN:?CF_API_TOKEN wajib di-set di environment}"
: "${CF_ZONE_ID:?CF_ZONE_ID wajib di-set di environment}"

CF_ASSET_HOST="${CF_ASSET_HOST:-assets.coreasia.id}"
DB_CONTAINER="${DB_CONTAINER:-coreasia-postgres}"
DB_USER="${DB_USER:-coreasia}"
DB_NAME="${DB_NAME:-coreasia}"
DRY_RUN="${DRY_RUN:-0}"

if [[ -z "${TARGET_DATE:-}" ]]; then
  if date -u -d "yesterday" "+%Y-%m-%d" >/dev/null 2>&1; then
    TARGET_DATE="$(date -u -d "yesterday" "+%Y-%m-%d")"
  else
    TARGET_DATE="$(date -u -v-1d "+%Y-%m-%d")"
  fi
fi

if [[ ! "$TARGET_DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
  echo "ERROR: TARGET_DATE harus format YYYY-MM-DD, dapat: $TARGET_DATE" >&2
  exit 1
fi

START_ISO="${TARGET_DATE}T00:00:00Z"
END_ISO="${TARGET_DATE}T23:59:59Z"

# Approximate binary sizes (bytes) used to normalize Range/resumed requests into
# estimated completed downloads: GREATEST(1, ROUND(edge_bytes / asset_size)).
DMG_BYTES="${CAD_DMG_BYTES:-90000000}"
EXE_BYTES="${CAD_EXE_BYTES:-75000000}"
APK_BYTES="${CAD_APK_BYTES:-65000000}"

read -r -d '' GRAPHQL_QUERY <<'EOF' || true
query CadDownloads($zoneTag: string!, $start: Time!, $end: Time!, $host: string!) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      httpRequestsAdaptiveGroups(
        limit: 500
        filter: {
          datetime_geq: $start
          datetime_leq: $end
          clientRequestHTTPHost: $host
          edgeResponseStatus_in: [200, 206]
          clientRequestPath_in: [
            "/CoreAsia-Download-Manager.dmg",
            "/CoreAsia-Download-Manager-Setup.exe",
            "/CoreAsia-Download-Manager.apk"
          ]
        }
      ) {
        count
        sum {
          edgeResponseBytes
        }
        dimensions {
          clientRequestPath
          clientCountryName
        }
      }
    }
  }
}
EOF

PAYLOAD="$(python3 -c '
import json, sys
print(json.dumps({
    "query": sys.argv[1],
    "variables": {
        "zoneTag": sys.argv[2],
        "start": sys.argv[3],
        "end": sys.argv[4],
        "host": sys.argv[5],
    },
}))
' "$GRAPHQL_QUERY" "$CF_ZONE_ID" "$START_ISO" "$END_ISO" "$CF_ASSET_HOST")"

RESPONSE="$(curl -fsS --max-time 30 \
  -X POST "https://api.cloudflare.com/client/v4/graphql" \
  -H "Authorization: Bearer ${CF_API_TOKEN}" \
  -H "Content-Type: application/json" \
  --data "$PAYLOAD")"

SQL_STATEMENTS="$(python3 -c '
import json, sys

target_date = sys.argv[1]
dmg_bytes = max(1, int(sys.argv[2]))
exe_bytes = max(1, int(sys.argv[3]))
apk_bytes = max(1, int(sys.argv[4]))
doc = json.loads(sys.stdin.read())
if doc.get("errors"):
    sys.stderr.write("Cloudflare GraphQL error: " + json.dumps(doc["errors"]) + "\n")
    sys.exit(1)

zones = (doc.get("data") or {}).get("viewer", {}).get("zones") or []
groups = zones[0].get("httpRequestsAdaptiveGroups", []) if zones else []

def sql_lit(s: str) -> str:
    return "\x27" + s.replace("\x27", "\x27\x27") + "\x27"

allowed_sizes = {
    "/CoreAsia-Download-Manager.dmg": dmg_bytes,
    "/CoreAsia-Download-Manager-Setup.exe": exe_bytes,
    "/CoreAsia-Download-Manager.apk": apk_bytes,
}

lines = ["BEGIN;"]
for g in groups:
    dims = g.get("dimensions") or {}
    path = (dims.get("clientRequestPath") or "").strip()
    country = (dims.get("clientCountryName") or "XX").strip().upper()[:2] or "XX"
    unit = allowed_sizes.get(path)
    if unit is None:
        continue
    raw_reqs = int(g.get("count") or 0)
    edge_bytes = int((g.get("sum") or {}).get("edgeResponseBytes") or 0)
    est = max(1, round(edge_bytes / unit)) if edge_bytes > 0 else raw_reqs
    lines.append(
        "INSERT INTO cad_download_stats "
        "(stat_date, asset_path, country, raw_requests, edge_bytes, est_downloads, harvested_at) "
        f"VALUES ({sql_lit(target_date)}, {sql_lit(path)}, {sql_lit(country)}, {raw_reqs}, {edge_bytes}, {est}, NOW()) "
        "ON CONFLICT (stat_date, asset_path, country) DO UPDATE SET "
        "raw_requests = EXCLUDED.raw_requests, "
        "edge_bytes = EXCLUDED.edge_bytes, "
        "est_downloads = EXCLUDED.est_downloads, "
        "harvested_at = NOW();"
    )
lines.append("COMMIT;")
print("\n".join(lines))
' "$TARGET_DATE" "$DMG_BYTES" "$EXE_BYTES" "$APK_BYTES" <<<"$RESPONSE")"

if [[ "$DRY_RUN" == "1" ]]; then
  echo "$SQL_STATEMENTS"
  exit 0
fi

if [[ -n "$DB_CONTAINER" ]]; then
  docker exec -i "$DB_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" <<<"$SQL_STATEMENTS"
else
  psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" <<<"$SQL_STATEMENTS"
fi

echo "[$(date -u "+%Y-%m-%dT%H:%M:%SZ")] CAD download stats harvested for ${TARGET_DATE}"
