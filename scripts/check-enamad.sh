#!/usr/bin/env bash
# Read-only diagnostics. Use GET because issuer HEAD responses can differ.
set -uo pipefail
origin='https://wraplink.ir/'
issuer='https://trustseal.enamad.ir/'
query='?id=9309351&Code=b0lrfdaOPi08efvaT6GTIYqdWevON3KK'
status=0

for host in wraplink.ir trustseal.enamad.ir enamad.ir; do
    printf '\nDNS for %s\n' "$host"
    getent ahosts "$host" | awk '!seen[$1]++ {print $1}' || status=1
done

for url in "$origin" "${issuer}logo.aspx${query}" "${issuer}${query}"; do
    printf '\nGET %s\n' "$url"
    curl --silent --show-error --location --max-redirs 5 --proto '=https' \
        --connect-timeout 12 --max-time 40 --referer "$origin" \
        --dump-header - --output /dev/null \
        --write-out 'Result HTTP=%{http_code} IP=%{remote_ip} DNS=%{time_namelookup} TCP=%{time_connect} TLS=%{time_appconnect} TTFB=%{time_starttransfer} bytes=%{size_download}\n' \
        "$url" | grep -Ei '^(HTTP/|Result |location:|content-type:|content-security-policy(-report-only)?:|x-frame-options:|cross-origin-resource-policy:)' || status=1
done
exit "$status"
