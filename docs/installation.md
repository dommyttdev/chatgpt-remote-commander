# Windows 環境の準備

Windows PowerShell 5.1, Git, Node.js v24.16.0, npm 11.16.0

1. Run scripts/Install-RemoteCommander.ps1 from a fresh checkout. Existing dist or node_modules directories block installation. MCP_SUPERGATEWAY_DIR is no longer used.
2. runtime/config と runtime/logs を作成します。実設定が存在しない場合だけ config/gateway.example.json を runtime/config/gateway.json にコピーします。
3. Set commander.command to the absolute node.exe path and args[0] to <repository>/vendor/desktop-commander/dist/index.js (absolute path). Keep DC_LOCAL_COMMAND_REVIEW=1. Update existing configs manually.
4. Tunnel を使う場合は runtime/tunnel.token を別途保護して配置します。トークンをリポジトリに保存しないでください。

## 切り替え条件

ローカル復旧手段と旧タスクの控えを用意し、保守承認後に旧構成の停止と両ポートの解放を確認します。Start-McpGateway.ps1 は前景で動作します。別端末でヘルスチェックを行い、応答と承認動作を確認してから自動起動を検討します。

Register-McpGateway.ps1 は同名タスクを置換しません。Register-CloudflareTunnel.ps1 は実登録用です。既存環境で試しに実行しないでください。
