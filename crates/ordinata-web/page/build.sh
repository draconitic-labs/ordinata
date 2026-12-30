#!/bin/bash
# build.sh WASM WASI_SHIM_DIST OUT : put the page together. The site's own header and footer are filled in by the site.
set -e; here="$(dirname "$0")"; mkdir -p "$3/wasi"
for f in "$2"/*.js; do cp "$f" "$3/wasi/"; done
cp "$2/../LICENSE-MIT" "$3/wasi/LICENSE-MIT.txt"; cp "$2/../LICENSE-APACHE" "$3/wasi/LICENSE-APACHE.txt"
install -m 644 "$1" "$3/ordinata.wasm"; cp "$here/../../../LICENSE" "$3/LICENSE.txt"
cp "$here"/{index.html,run.css,run.js,engine.js,social.png} "$3/"
v=$(cat "$3"/{ordinata.wasm,run.css,run.js,engine.js,social.png} | sha256sum | cut -c1-10)
sed -i "s|/run.css\"|/run.css?v=$v\"|; s|/run.js\"|/run.js?v=$v\"|" "$3/index.html"
sed -i "s|'./engine.js'|'./engine.js?v=$v'|; s|'ordinata.wasm'|'ordinata.wasm?v=$v'|" "$3/run.js"
