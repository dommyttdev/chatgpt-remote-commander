# ChatGPT Remote Commander (CRC)

## Linux

正式な動作対象は Linux x86_64 です。Debian 13 Slim を使う Docker Compose 構成と、Debian 13 へのユーザーローカルインストールを用意しています。

[Linux インストール手順](docs/installation.md) ・ [Docker 検証手順](tests/linux-probe/README.md)

[通信構成](docs/architecture.md) ・ [障害対応](docs/troubleshooting.md)

## 変更を共有する前に

.gitignore は許可リスト方式です。新しいソースは個別に許可し、git status と git diff --cached --name-only で対象を確認します。runtime、ログ、トークン、実環境の設定を強制追加しないでください。
