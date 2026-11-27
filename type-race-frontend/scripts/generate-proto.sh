#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/type-race-frontend"
PROTO_DIR="$ROOT_DIR/type-race/src/main/proto"
OUT_DIR="$FRONTEND_DIR/src/generated"
TOOLS_DIR="$FRONTEND_DIR/.tools"
mkdir -p "$TOOLS_DIR"

PROTOC_BIN="${PROTOC:-$(command -v protoc || true)}"
if [[ -z "$PROTOC_BIN" ]]; then
  MAVEN_PROTOC="$HOME/.m2/repository/com/google/protobuf/protoc/3.25.9/protoc-3.25.9-linux-x86_64.exe"
  if [[ -r "$MAVEN_PROTOC" ]]; then
    cp "$MAVEN_PROTOC" "$TOOLS_DIR/protoc"
    chmod +x "$TOOLS_DIR/protoc"
    PROTOC_BIN="$TOOLS_DIR/protoc"
  fi
fi
if [[ ! -x "$PROTOC_BIN" ]]; then
  echo "protoc executável não encontrado. Instale protoc 3.25+ ou defina PROTOC=/caminho/protoc." >&2
  exit 1
fi

GRPC_WEB_PLUGIN="$TOOLS_DIR/protoc-gen-grpc-web"
JS_PLUGIN="$FRONTEND_DIR/node_modules/.bin/protoc-gen-js"
if [[ ! -x "$JS_PLUGIN" ]]; then
  echo "protoc-gen-js ausente. Execute yarn install no frontend." >&2
  exit 1
fi
if [[ ! -x "$GRPC_WEB_PLUGIN" ]]; then
  curl --fail --location --silent --show-error \
    https://github.com/grpc/grpc-web/releases/download/2.1.1/protoc-gen-grpc-web-2.1.1-linux-x86_64 \
    --output "$GRPC_WEB_PLUGIN"
  echo "d7f0000b84ecebceeb317204f60dc2716708f9276d11ae8b4b5d3a10af49d65f  $GRPC_WEB_PLUGIN" | sha256sum --check --status || {
    rm -f "$GRPC_WEB_PLUGIN"
    echo "Checksum inválido para protoc-gen-grpc-web 2.1.1." >&2
    exit 1
  }
  chmod +x "$GRPC_WEB_PLUGIN"
fi

mkdir -p "$OUT_DIR"
"$PROTOC_BIN" \
  --proto_path="$PROTO_DIR" \
  --plugin="protoc-gen-js=$JS_PLUGIN" \
  --plugin="protoc-gen-grpc-web=$GRPC_WEB_PLUGIN" \
  --js_out=import_style=commonjs,binary:"$OUT_DIR" \
  --grpc-web_out=import_style=typescript,mode=grpcwebtext:"$OUT_DIR" \
  "$PROTO_DIR/game.proto"
echo "Clientes TypeScript/JavaScript gerados em src/generated a partir de game.proto."
