# ChatGPT Remote Commander (CRC)

## Linux

正式な動作対象は Linux x86_64 です。Debian 13 Slim を使う Docker Compose 構成と、Debian 13 へのユーザーローカルインストールを用意しています。

[Linux インストール手順](docs/installation.md) ・ [Docker 検証手順](tests/linux-probe/README.md)

## 既存 Windows 環境の運用

Windows 上の Desktop Commander を MCP クライアントから利用するためのプロキシ、運用スクリプト、Postman テストを管理します。

**移行前の構成です。** 現在の本番は runtime 直下の旧ランチャーを使用しています。src のプロキシを同時に起動しないでください。Git の履歴だけでは本番の秘密情報や外部依存は復元できません。

## 最初に確認すること

プロジェクト直下の Windows PowerShell で次を実行します。

~~~powershell
.\scripts\Test-McpGatewayHealth.ps1
~~~

両ポートの Loopback と Node、18769 の ParentOK が True か確認します。これは待ち受けの検査で、外部接続や承認画面の動作保証ではありません。

[通信構成](docs/architecture.md) ・ [環境構築](docs/installation.md) ・ [障害対応](docs/troubleshooting.md)

## 変更を共有する前に

.gitignore は許可リスト方式です。新しいソースは個別に許可し、git status と git diff --cached --name-only で対象を確認します。runtime、ログ、トークン、実環境の設定を強制追加しないでください。
