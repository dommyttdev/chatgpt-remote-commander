# 通信構成と責務

Cloudflare Tunnel → CRC（`commander:18765/mcp`）→ Supergateway（`127.0.0.1:18769`）→ Desktop Commander（標準入出力）

CRC は組み込み Node.js で動作し、Supergateway を子プロセスとして起動します。Compose では Tunnel が別コンテナから接続します。Native では CRC が既定で `127.0.0.1:18765` に待ち受けます。

## セッション管理

テンプレートは stateful、streamableHttp、processSharing=sequential、maxProcesses=1 です。sessionTimeout は 450 ms、processIdleTimeout は 300000 ms です。450 ms は承認操作の制限時間ではありません。複数クライアントの同時利用は未検証です。

## ファイルの境界

ランチャーは `src/commander.mjs` を起動し、`CRC_CONFIG_PATH` の設定を使用します。観測ログの保存先は `CRC_LOG_DIR` で変更できます。既定値は [インストール手順](installation.md) を参照してください。
