# Windows 環境の準備

Windows PowerShell 5.1、Node.js、ビルド済みの Supergateway と Desktop Commander を用意します。プロジェクト直下で node --check src/gateway-proxy.mjs を実行して構文を確認します。

1. Supergateway の dist/index.js があるプロジェクトをこのリポジトリの隣の supergateway に置きます。別の場所なら MCP_SUPERGATEWAY_DIR にルートの絶対パスを指定し、タスク実行ユーザーからも参照できるようにします。
2. runtime/config と runtime/logs を作成します。実設定が存在しない場合だけ config/gateway.example.json を runtime/config/gateway.json にコピーします。
3. commander の command に node.exe、args の先頭に Desktop Commander のエントリーファイルの絶対パスを設定します。CHANGE_ME を残さず、DC_LOCAL_COMMAND_REVIEW は 1 を維持します。
4. Tunnel を使う場合は runtime/tunnel.token を別途保護して配置します。トークンをリポジトリに保存しないでください。

## 切り替え条件

ローカル復旧手段と旧タスクの控えを用意し、保守承認後に旧構成の停止と両ポートの解放を確認します。Start-McpGateway.ps1 は前景で動作します。別端末でヘルスチェックを行い、応答と承認動作を確認してから自動起動を検討します。

Register-McpGateway.ps1 は同名タスクを置換しません。Register-CloudflareTunnel.ps1 は実登録用です。既存環境で試しに実行しないでください。
