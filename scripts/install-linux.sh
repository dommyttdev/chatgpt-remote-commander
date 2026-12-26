#!/bin/sh
set -eu

if [ "$(uname -s):$(uname -m)" != Linux:x86_64 ]; then
    echo 'CRC requires Linux x86_64.' >&2
    exit 1
fi

repo=$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)
data_home=${XDG_DATA_HOME:-"$HOME/.local/share"}
case "$data_home" in /*) ;; *) data_home="$HOME/.local/share" ;; esac
target=${CRC_INSTALL_DIR:-"$data_home/chatgpt-remote-commander"}
if [ -e "$target" ] || [ -L "$target" ]; then
    echo "Installation already exists at $target" >&2
    exit 1
fi

mkdir -p -- "$(dirname -- "$target")"
stage=$(mktemp -d -- "$(dirname -- "$target")/.crc.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
trap 'exit 1' HUP INT TERM
manifest="$repo/vendor/manifest.json"
version=$(jq -er '.linuxNode.version' "$manifest")
checksum=$(jq -er '.linuxNode["linux-x64"]' "$manifest")
archive="node-v$version-linux-x64.tar.xz"
curl -fsSL "https://nodejs.org/dist/v$version/$archive" -o "$stage/$archive"
(cd "$stage" && printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check --strict)
mkdir "$stage/node"
tar -xJf "$stage/$archive" -C "$stage/node" --strip-components=1
rm -- "$stage/$archive"

tar -C "$repo" --exclude=node_modules --exclude=dist --exclude=.git --exclude=.env \
    -cf "$stage/source.tar" vendor/desktop-commander vendor/supergateway src/commander.mjs scripts/crc
tar -xf "$stage/source.tar" -C "$stage"
rm -- "$stage/source.tar"
chmod 755 "$stage/scripts/crc" "$stage"

export PATH="$stage/node/bin:$PATH"
for name in supergateway desktop-commander; do
    (
        cd "$stage/vendor/$name"
        test "$(node -p "require('./package.json').version")" = "$(jq -er --arg n "$name" '.dependencies[$n].version' "$manifest")"
        npm ci --ignore-scripts --include=dev --include=optional --no-audit --no-fund
        npm run build
        npm ci --omit=dev --ignore-scripts --include=optional --no-audit --no-fund
        node --check dist/index.js
    )
done

mv -T --no-clobber -- "$stage" "$target"
test ! -d "$stage"
printf 'CRC launcher: %s/scripts/crc\n' "$target"
