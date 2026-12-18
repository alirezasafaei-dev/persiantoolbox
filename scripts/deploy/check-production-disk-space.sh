#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 || -z "$1" ]]; then
  echo '[production-disk] expected the production release directory' >&2
  exit 64
fi

directory="$1"
while [[ ! -d "$directory" ]]; do
  directory="$(dirname -- "$directory")"
done

# Leave room for the source copy, dependency installation and standalone build.
minimum_kib=4194304
available_kib="$(df -Pk -- "$directory" | awk 'NR == 2 { print $4 }')"
if [[ ! "$available_kib" =~ ^[0-9]+$ ]]; then
  echo '[production-disk] could not determine available disk space' >&2
  exit 1
fi

if (( available_kib < minimum_kib )); then
  printf '[production-disk] insufficient space: %s MiB available, %s MiB required\n' \
    "$(( available_kib / 1024 ))" "$(( minimum_kib / 1024 ))" >&2
  exit 1
fi

printf '[production-disk] %s MiB available on the release filesystem\n' \
  "$(( available_kib / 1024 ))"
