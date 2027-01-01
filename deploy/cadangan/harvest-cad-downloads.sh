#!/usr/bin/env bash
# Harvest daily Cloudflare edge download counts for CoreAsia Download Manager
# installers (.dmg, -Setup.exe, and .apk on assets.coreasia.id) into Postgres
# table `cad_download_stats` (migration 000023), with P2 anti-bot/unfurl hygiene.
#
# Cloudflare GraphQL httpRequestsAdaptiveGroups retention is ~8 days on Free/Pro.
# Run daily via systemd timer `coreasia-cad-harvest.timer` at 01:30 UTC (08:30 WIB)
# with `--yesterday-and-today` so both yesterday (complete) and today (rolling) stay fresh.
#
# Required environment variables (NEVER hardcode or echo secrets):
#   CF_API_TOKEN   — Cloudflare API token with Zone Analytics:Read (coreasia.id)
#   CF_ZONE_ID     — Cloudflare Zone ID for coreasia.id
# Optional environment variables:
#   CF_ASSET_HOST  — default: assets.coreasia.id
#   DB_CONTAINER   — default: coreasia-cad-db (set empty to use local psql)
#   DB_USER        — default: coreasia
#   DB_NAME        — default: coreasia_gateway
#   TARGET_DATE    — YYYY-MM-DD (UTC); default: yesterday UTC (ignored if --yesterday-and-today)
#   DRY_RUN        — set to "1" to print SQL without executing

set -euo pipefail

: "${CF_API_TOKEN:?CF_API_TOKEN wajib di-set di environment}"
: "${CF_ZONE_ID:?CF_ZONE_ID wajib di-set di environment}"

CF_ASSET_HOST="${CF_ASSET_HOST:-assets.coreasia.id}"
DB_CONTAINER="${DB_CONTAINER:-coreasia-cad-db}"
DB_USER="${DB_USER:-coreasia}"
DB_NAME="${DB_NAME:-coreasia_gateway}"
DRY_RUN="${DRY_RUN:-0}"

utc_date_offset() {
  local offset_days="$1"
  if date -u -d "${offset_days} day" "+%Y-%m-%d" >/dev/null 2>&1; then
    date -u -d "${offset_days} day" "+%Y-%m-%d"
  else
    if [[ "$offset_days" -lt 0 ]]; then
      date -u -v"${offset_days}"d "+%Y-%m-%d"
    else
      date -u -v+"${offset_days}"d "+%Y-%m-%d"
    fi
  fi
}

DATES_TO_HARVEST=()
if [[ "${1:-}" == "--yesterday-and-today" ]]; then
  DATES_TO_HARVEST=("$(utc_date_offset -1)" "$(utc_date_offset 0)")
elif [[ $# -gt 0 ]]; then
  DATES_TO_HARVEST=("$@")
elif [[ -n "${TARGET_DATE:-}" ]]; then
  DATES_TO_HARVEST=("$TARGET_DATE")
else
  DATES_TO_HARVEST=("$(utc_date_offset -1)")
fi

for d in "${DATES_TO_HARVEST[@]}"; do
  if [[ ! "$d" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]]; then
    echo "ERROR: tanggal harus format YYYY-MM-DD, dapat: $d" >&2
    exit 1
  fi
done

# Probe live Content-Length via HEAD on R2 public host, falling back to verified binary sizes.
probe_content_length() {
  local asset_path="$1"
  local fallback="$2"
  local hdr len
  hdr="$(curl -fsSI --max-time 10 -A "CoreAsia-Harvester/1.0" "https://${CF_ASSET_HOST}${asset_path}" 2>/dev/null || true)"
  len="$(printf '%s\n' "$hdr" | awk 'tolower($1) == "content-length:" { gsub("\r", "", $2); if ($2 ~ /^[0-9]+$/ && $2 + 0 > 1000000) print $2 }' | tail -n 1)"
  if [[ -n "$len" ]]; then
    printf '%s' "$len"
  else
    printf '%s' "$fallback"
  fi
}

DMG_BYTES="${CAD_DMG_BYTES:-$(probe_content_length "/CoreAsia-Download-Manager.dmg" "100398090")}"
EXE_BYTES="${CAD_EXE_BYTES:-$(probe_content_length "/CoreAsia-Download-Manager-Setup.exe" "123178872")}"
APK_BYTES="${CAD_APK_BYTES:-$(probe_content_length "/CoreAsia-Download-Manager.apk" "65295152")}"

read -r -d '' GRAPHQL_QUERY <<'EOF' || true
query CadDownloads($zoneTag: string!, $start: Time!, $end: Time!, $host: string!) {
  viewer {
    zones(filter: { zoneTag: $zoneTag }) {
      httpRequestsAdaptiveGroups(
        limit: 1000
        filter: {
          datetime_geq: $start
          datetime_leq: $end
          clientRequestHTTPHost: $host
          clientRequestHTTPMethodName: "GET"
          edgeResponseStatus_in: [200, 206]
          userAgentBrowser_notin: [
            "Unknown",
            "GoogleBot",
            "Facebot",
            "LinkedInBot",
            "Twitterbot",
            "BingBot",
            "AppleBot",
            "YandexBot",
            "AhrefsBot",
            "SemrushBot",
            "PetalBot",
            "Bytespider",
            "Curl",
            "ChromeHeadless",
            "Python",
            "Wget",
            "Go-http-client"
          ]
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
          userAgentBrowser
          userAgentOS
        }
      }
    }
  }
}
EOF

harvest_one_date() {
  local target_date="$1"
  local start_iso="${target_date}T00:00:00Z"
  local end_iso="${target_date}T23:59:59Z"
  local payload response sql_statements

  payload="$(python3 -c '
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
' "$GRAPHQL_QUERY" "$CF_ZONE_ID" "$start_iso" "$end_iso" "$CF_ASSET_HOST")"

  response="$(curl -fsS --max-time 30 \
    -X POST "https://api.cloudflare.com/client/v4/graphql" \
    -H "Authorization: Bearer ${CF_API_TOKEN}" \
    -H "Content-Type: application/json" \
    --data "$payload")"

  sql_statements="$(python3 -c '
import json, sys
from collections import defaultdict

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

bot_exact = {
    "unknown", "googlebot", "facebot", "linkedinbot", "twitterbot",
    "bingbot", "applebot", "yandexbot", "ahrefsbot", "semrushbot",
    "petalbot", "bytespider", "curl", "chromeheadless", "python",
    "wget", "go-http-client",
}
bot_substrings = (
    "bot", "crawler", "spider", "headless", "preview",
    "unfurl", "slurp", "facebook", "meta-external",
)

def is_bot_or_unfurl(path: str, country: str, browser: str, os_name: str) -> bool:
    b = (browser or "").strip().lower()
    o = (os_name or "").strip().lower()
    if not b or b in bot_exact:
        return True
    if any(sub in b for sub in bot_substrings):
        return True
    if country == "US" and o in ("android", "ios") and path in (
        "/CoreAsia-Download-Manager.dmg",
        "/CoreAsia-Download-Manager-Setup.exe",
    ):
        return True
    return False

agg = defaultdict(lambda: [0, 0])
dropped_reqs = 0
for g in groups:
    dims = g.get("dimensions") or {}
    path = (dims.get("clientRequestPath") or "").strip()
    country = (dims.get("clientCountryName") or "XX").strip().upper()[:2] or "XX"
    browser = dims.get("userAgentBrowser") or ""
    os_name = dims.get("userAgentOS") or ""
    if path not in allowed_sizes:
        continue
    raw_reqs = int(g.get("count") or 0)
    edge_bytes = int((g.get("sum") or {}).get("edgeResponseBytes") or 0)
    if is_bot_or_unfurl(path, country, browser, os_name):
        dropped_reqs += raw_reqs
        continue
    agg[(path, country)][0] += raw_reqs
    agg[(path, country)][1] += edge_bytes

lines = [
    "BEGIN;",
    f"DELETE FROM cad_download_stats WHERE stat_date = {sql_lit(target_date)};",
]
for (path, country), (raw_reqs, edge_bytes) in sorted(agg.items()):
    unit = allowed_sizes[path]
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
sys.stderr.write(
    f"[harvest] date={target_date} clean_rows={len(agg)} post_gql_dropped_reqs={dropped_reqs} "
    f"sizes=({dmg_bytes},{exe_bytes},{apk_bytes})\n"
)
print("\n".join(lines))
' "$target_date" "$DMG_BYTES" "$EXE_BYTES" "$APK_BYTES" <<<"$response")"

  if [[ "$DRY_RUN" == "1" ]]; then
    echo "$sql_statements"
  else
    if [[ -n "$DB_CONTAINER" ]]; then
      docker exec -i "$DB_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" <<<"$sql_statements"
    else
      psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" <<<"$sql_statements"
    fi
    echo "[$(date -u "+%Y-%m-%dT%H:%M:%SZ")] CAD download stats harvested for ${target_date}"
  fi
}

for target_date in "${DATES_TO_HARVEST[@]}"; do
  harvest_one_date "$target_date"
done
