# Linux へのインストール

CRC は Debian 13 / Linux x86_64 を対象とします。Docker と Native は同じスクリプトで、`vendor/manifest.json` の SHA-256 を検査してから公式 Node.js を展開し、両 OSS をビルドします。

## Docker Compose

リポジトリ直下で `docker compose build commander` を実行します。ローカルの機能検証には [Tunnel を使わない検証手順](../tests/linux-probe/README.md) を使用します。

デプロイ時は、Cloudflare で CRC 専用のリモート管理 Tunnel を用意し、サービス URL を `http://commander:18765` に設定します。外部の MCP クライアントは公開ホスト名の `/mcp` に接続します。公開ホスト名に利用者の認証を設定してください。

CRC 専用の Tunnel トークンは `runtime/crc-tunnel.token` に保存するか、`CRC_TUNNEL_TOKEN_FILE` にファイルの場所を指定します。Linux ではホスト側で親ディレクトリへのアクセスを制限し、ファイルを cloudflared コンテナのユーザー（検証時は UID 65532）が読めるようにします。必要に応じて `.env.example` を `.env` にコピーし、独自の gateway 設定へのパスを `CRC_COMPOSE_CONFIG` で指定します。Compose は設定を読み取り専用でマウントします。

`docker compose up -d` で Commander と cloudflared が起動します。Commander のポートはホストに公開されず、ワークスペースとホームディレクトリは Compose のボリュームに保存されます。Docker では Desktop Commander 公式イメージと同じ `MCP_CLIENT_DOCKER=true` を使用します。この設定では Chrome の内部サンドボックスが無効になります。

## Native Linux

Debian 13 では次のパッケージを用意します。curl、jq、xz-utils はインストール時に使用します。

```sh
sudo apt-get install --no-install-recommends \
  curl jq xz-utils ca-certificates procps fonts-liberation libasound2t64 \
  libatk-bridge2.0-0t64 libcairo2 libcups2t64 libgbm1 libnss3 libpango-1.0-0 \
  libxcomposite1 libxdamage1 libxfixes3 libxkbcommon0 libxrandr2
sh scripts/install-linux.sh
```

インストール先は `${XDG_DATA_HOME:-$HOME/.local/share}/chatgpt-remote-commander` です。インストーラーは既存の配置を上書きしません。別のディレクトリにインストールする場合は `CRC_INSTALL_DIR` に絶対パスを設定します。

`config/gateway.linux.example.json` を `${XDG_CONFIG_HOME:-$HOME/.config}/chatgpt-remote-commander/gateway.json` に手動で配置するか、`CRC_CONFIG_PATH` で使う設定ファイルを指定します。インストール先の `scripts/crc` を作業ディレクトリから実行すると、`http://127.0.0.1:18765/mcp` で待ち受けます。作業先は `CRC_WORKSPACE` で変更できます。観測ログは `${XDG_STATE_HOME:-$HOME/.local/state}/chatgpt-remote-commander` に保存されます。

## 移行前の Windows 環境

Windows PowerShell 5.1, Git, Node.js v24.16.0, npm 11.16.0

1. Run scripts/Install-RemoteCommander.ps1 from a fresh checkout. Existing dist or node_modules directories block installation. MCP_SUPERGATEWAY_DIR is no longer used.
2. runtime/config と runtime/logs を作成します。実設定が存在しない場合だけ config/gateway.example.json を runtime/config/gateway.json にコピーします。
3. Set commander.command to the absolute node.exe path and args[0] to <repository>/vendor/desktop-commander/dist/index.js (absolute path). Keep DC_LOCAL_COMMAND_REVIEW=1. Update existing configs manually.
4. Tunnel を使う場合は runtime/tunnel.token を別途保護して配置します。トークンをリポジトリに保存しないでください。

## 切り替え条件

ローカル復旧手段と旧タスクの控えを用意し、保守承認後に旧構成の停止と両ポートの解放を確認します。Start-McpGateway.ps1 は前景で動作します。別端末でヘルスチェックを行い、応答と承認動作を確認してから自動起動を検討します。

Register-McpGateway.ps1 は同名タスクを置換しません。Register-CloudflareTunnel.ps1 は実登録用です。既存環境で試しに実行しないでください。
