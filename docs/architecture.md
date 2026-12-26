# 通信構成と責務

Cloudflare Tunnel → Proxy（127.0.0.1:18765/mcp）→ Supergateway（127.0.0.1:18769/）→ Desktop Commander（標準入出力）

プロキシは Node.js 標準モジュールで動作し、Supergateway を子プロセスとして起動します。Build both packages under vendor/ with scripts/Install-RemoteCommander.ps1.別途ビルド済みの環境が必要です。Tunnel は別タスクです。

## セッション管理

テンプレートは stateful、streamableHttp、processSharing=sequential、maxProcesses=1 です。sessionTimeout は 450 ms、processIdleTimeout は 300000 ms です。450 ms は承認操作の制限時間ではありません。複数クライアントの同時利用は未検証です。

## ファイルの境界

新構成は src/gateway-proxy.mjs、runtime/config/gateway.json、runtime/logs/gateway-observation.jsonl を使用します。旧構成は runtime 直下を使用します。登録済みタスクはソースを更新しただけでは切り替わりません。
