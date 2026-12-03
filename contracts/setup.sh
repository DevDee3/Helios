#!/usr/bin/env bash
# Fetch the pinned Solidity dependencies into contracts/lib.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p lib

fetch() { # name url commit-or-tag
  if [ ! -d "lib/$1/.git" ]; then
    git clone --quiet "$2" "lib/$1"
  fi
  git -C "lib/$1" fetch --quiet --tags
  git -C "lib/$1" checkout --quiet "$3"
  echo "$1 @ $3"
}

fetch forge-std              https://github.com/foundry-rs/forge-std                v1.16.1
fetch openzeppelin-contracts https://github.com/OpenZeppelin/openzeppelin-contracts v5.6.1
fetch base-std               https://github.com/base/base-std                       b97145b22f7152505c2bdc448fff69d710528d9a
