#!/usr/bin/env bash
# =============================================================================
#  Dhanam FI · Port reconnaissance
#  Run on EC2 to see which ports/services are in use BEFORE deploy.sh.
# =============================================================================

C_RST=$'\e[0m'; C_BOLD=$'\e[1m'; C_INFO=$'\e[36m'; C_OK=$'\e[32m'; C_WARN=$'\e[33m'
hdr() { echo; echo "${C_BOLD}${C_INFO}=== $* ===${C_RST}"; }

hdr "All listening TCP ports (sorted)"
echo "Format:    proto  local-address:port    process"
sudo ss -ltnp 2>/dev/null | awk 'NR>1 {print $1"  "$4"  "$6}' | sort -t: -k2,2n -u || \
ss -ltn 2>/dev/null

hdr "Per-port summary (just the numbers other apps already use)"
ss -ltnH 2>/dev/null | awk '{split($4,a,":"); print a[length(a)]}' | sort -nu

hdr "PM2 processes already running (do NOT touch these)"
pm2 ls 2>/dev/null || echo "  (pm2 not installed or no processes)"

hdr "Nginx server blocks already enabled"
ls -l /etc/nginx/sites-enabled/ 2>/dev/null || echo "  (no sites-enabled dir)"

hdr "Suggestion"
for p in 3010 3011 3012 3013 3014 3015 3020 3030 4010 5010; do
  if ! ss -ltnH "( sport = :$p )" 2>/dev/null | grep -q .; then
    echo "  ${C_OK}✓${C_RST} Port $p is FREE → safe to use as APP_PORT"
    break
  else
    echo "  ${C_WARN}!${C_RST} Port $p is in use"
  fi
done
echo
echo "To force a specific port at deploy time:"
echo "    APP_PORT=3017 ./deploy/deploy.sh"
