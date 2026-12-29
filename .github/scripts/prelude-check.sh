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

# What kind of text the key is, without any of it, to tell a wrong paste from a key that Prelude does not know.
kind() {
  case "$1" in
    Bearer* | bearer*) echo "starts with the word Bearer" ;;
    \"* | \'* | *\" | *\') echo "has quotes around it" ;;
    *PRELUDE_API_KEY* | *=*[!=]*) echo "looks like NAME=value" ;;
    http*) echo "is a web address" ;;
    *BEGIN*) echo "is a signing key" ;;
    key_*) echo "is the key's ID, not the key (Prelude shows the key itself only when it is generated)" ;;
    app_*) echo "is the app's ID, not a key" ;;
    whsec_* | pk_*) echo "is a webhook or public key" ;;
    eyJ*.*.*) echo "is a token (JWT)" ;;
    sk_*) echo "starts with sk_" ;;
    *'*'* | *…* | *...*) echo "is a shortened or hidden copy" ;;
    *)
      if [[ "$1" =~ ^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$ ]]; then echo "is an id (UUID)"
      elif [[ "$1" =~ ^[A-Za-z0-9]+$ ]]; then echo "is letters and digits only"
      else echo "is letters, digits and signs"; fi ;;
  esac
}

mine=$(ask "$PRELUDE_API_KEY")
echo "Prelude's answer to the key: $mine"
case "$mine" in
  401* | 403* | *api_key*)
    echo "The saved text $(kind "$PRELUDE_API_KEY"), ${#PRELUDE_API_KEY} characters long"
    # Once more at the address that checks codes, for a number no phone has: sends nothing.
    again=$(printf 'header = "Authorization: Bearer %s"\n' "$PRELUDE_API_KEY" | curl -sS --max-time 20 -K - -H 'Content-Type: application/json' \
      -d '{"target":{"type":"phone_number","value":"+998000000000"},"code":"0000"}' "${url%/phone/history/*}/check" | jq -r '.code? // "no error code"' | tr -cd 'a-z0-9_ ' | head -c 60) || again="no answer"
    echo "Prelude's answer at a second address: $again"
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
