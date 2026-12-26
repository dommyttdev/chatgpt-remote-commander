# Linux 検証（第2段階）

本番移行前の使い捨て検証イメージ。Windows 側の `runtime`、既存 Tunnel、
ポート公開、ホストマウント、Docker ソケットは一切使用しない。
対象は Debian 13 / linux-amd64。既存 vendor のソースは変更しない。

## 実行方法

リポジトリのルートで PowerShell から実行する。本番と同じ Dockerfile の
`probe` ステージを使う。Node.js v24.24.0 の Linux x64 アーカイブは
公式リリース鍵で検証した SHA-256 を `vendor/manifest.json` から読み込む。

```powershell
docker build --platform linux/amd64 --target probe --tag crc-linux-probe .
if ($LASTEXITCODE -ne 0) { throw 'Linux probe build failed' }
docker run --rm --init --memory 3g --cpus 2 --pids-limit 256 crc-linux-probe
if ($LASTEXITCODE -ne 0) { throw 'Linux probe failed; review PASS/FAIL above' }
```

ビルド時のみ curl、jq、xz-utils、npm の開発依存を使う。実行ステージには
ca-certificates、procps、Chrome 用の共有ライブラリとフォントを入れる。
システムの PATH に Node.js を追加しない。実行ユーザーはコンテナ内の非rootユーザー。

## 判定項目

- 両 OSS のビルド後、lockfile を使って本番用依存だけを再インストールできる。
- 非rootかつ組み込み Node.js、sharp、vendor の ripgrep、ps が動く。
- Desktop Commander の stdio MCP 初期化と `tools/list` が成功する。
- `node:local` の実行にも組み込み Node.js が使われる。
- OSS 自身の Chrome 自動取得、`ldd` の不足ライブラリ、PDF生成を確認する。
- Linux プロキシは新方式の discovery に 404 を返し、従来の MCP 接続を通す。
- SIGTERM で正常終了する。

初回の Debian Slim 構成では、Chrome 自動取得後に `ldd` で共有ライブラリ
25 件の不足が確認された。本番ステージはその検出結果に基づく依存を入れ、
Desktop Commander 標準の Docker 用 Chrome 起動設定を使用する。

承認 UI の Run once と Tunnel 接続は別途実機で確認する。
