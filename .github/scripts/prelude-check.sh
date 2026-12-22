#!/usr/bin/env bash
# Checks PRELUDE_API_KEY with Prelude: asks for a verification that does not exist, which sends no message and costs
# nothing. The same question with a made-up key shows what a refusal looks like. Fails only when the key is refused;
# when Prelude cannot be reached it warns, so its outage does not stop a deploy. Never prints the key.
set -euo pipefail
url=${PRELUDE_API_URL:-https://api.prelude.dev}/v2/verification/phone/history/vrf_00000000000000000000000000

if [ -z "${PRELUDE_API_KEY:-}" ]; then
  echo "PRELUDE_API_KEY is not set: no key to check"
  exit 0
fi
if [[ "$PRELUDE_API_KEY" =~ [[:space:]] ]]; then
  echo "::error::PRELUDE_API_KEY has a space or a line break in it: save it again, the key alone"
  exit 1
fi

# "<HTTP status> <Prelude's error code>"; 000 when there was no answer.
ask() {
  local body status
  body=$(mktemp)
  status=$(printf 'header = "Authorization: Bearer %s"\n' "$1" | curl -sS --max-time 20 --retry 2 -o "$body" -w '%{http_code}' -K - "$url") || status=000
  echo "$status $(jq -r '.code? // empty' "$body" 2>/dev/null | tr -cd 'a-z0-9_' | head -c 60)"
  rm -f "$body"
}

mine=$(ask "$PRELUDE_API_KEY")
echo "Prelude's answer to the key: $mine"
case "$mine" in
  401* | 403* | *api_key*)
    echo "::error::Prelude refuses PRELUDE_API_KEY ($mine): copy the key again from Prelude's dashboard into the production environment's secrets"
    exit 1 ;;
  000* | 429* | 5*)
    echo "::warning::Prelude did not answer ($mine): the key was not checked"
    exit 0 ;;
esac
fake=$(ask "sk_made_up_key_that_cannot_work")
if [ "$mine" = "$fake" ]; then
  echo "::warning::Prelude answers a made-up key the same way ($fake): the key could not be checked"
else
  echo "The Prelude key works (a made-up one gets: $fake)"
fi
