# ChatGPT Remote Commander

ChatGPT から、自分の Linux / Windows 環境にあるファイルを読んだり編集したり、コマンドを実行したりできます。ブロックされたコマンドは、承認画面で内容を確認してから一度だけ実行するか、キャンセルできます。

## 使い始める

**接続先を持っている場合**は、ChatGPT のプラグイン設定で管理者から受け取った MCP URL（`https://<公開ホスト名>/mcp`）に接続します。チャットで登録したプラグインを選び、「作業フォルダーのファイル一覧を表示して」と頼むと、接続を確認できます。

**自分で設置する場合**は、使い方に合わせて次の手順を選びます。Docker 版は Debian 13 / Linux x86_64 で動作します。


| やりたいこと | 手順 |
| --- | --- |
| ChatGPT からインターネット経由で接続する | [Docker Compose](#docker-compose) |
| Windows ホストの指定プロジェクトだけを共有する | [Windows プロジェクトモード](#windows-プロジェクトモード) |
| Windows ホストで cmd.exe や PowerShell を実行する | [Native Windows](#native-windows) |
| Linux ホストで起動してローカルから接続する | [Native Linux](#native-linux) |

## 接続のしくみ

ChatGPT からのリクエストは Cloudflare Tunnel を通ってゲートウェイに届きます。同じホスト上の MCP クライアントは直接接続できます。

<details>
<summary>Docker Compose と Native Linux の構成図</summary>

```mermaid
flowchart LR
    chatgpt["ChatGPT"]

    subgraph compose["Docker Compose（Debian 13 Slim）"]
        tunnel["cloudflared コンテナ"]
        subgraph commander["Commander コンテナ"]
            proxy["CRC プロキシ"]
            gateway["Supergateway"]
            desktop["Desktop Commander"]
            proxy -->|"HTTP · 127.0.0.1:18769"| gateway
            gateway -->|"stdio"| desktop
        end
        tunnel -->|"HTTP · commander:18765/mcp"| proxy
    end

    chatgpt -->|"HTTPS · 公開ホスト名/mcp · 要認証"| tunnel
```

Native Linux では、同じ Linux ホスト上の MCP クライアントが CRC に直接接続します。

```mermaid
flowchart LR
    client["ローカル MCP クライアント"]
    proxy["CRC プロキシ"]
    gateway["Supergateway"]
    desktop["Desktop Commander"]
    client -->|"HTTP · 127.0.0.1:18765/mcp"| proxy
    proxy -->|"HTTP · 127.0.0.1:18769"| gateway
    gateway -->|"stdio"| desktop
```

</details>

## Docker Compose

**前提**　Docker Engine と Docker Compose が利用できること。

1. **Cloudflare で CRC 専用のリモート管理 Tunnel を作る。** 公開ホスト名に利用者認証を設定し、オリジンを `http://commander:18765` にします。
2. **Tunnel トークンを配置する。** リポジトリの `runtime/crc-tunnel.token` に保存します。親ディレクトリへのアクセスを制限し、トークンファイルを cloudflared の実行ユーザー（検証時は UID 65532）が読めるようにします。
3. **起動して確認する。** リポジトリのルートで実行します。`ps` で `commander` と `tunnel` が稼働中であることを確認します。

   ```sh
   docker compose up -d --build
   docker compose ps
   ```

4. **ChatGPT に接続先を登録する。** MCP URL は `https://<公開ホスト名>/mcp` です。

### Compose のファイルと保存先

パスを変更する場合は [`.env.example`](.env.example) を `.env` にコピーし、該当する変数を設定します。

| 項目 | 既定値 | 変更方法 |
| --- | --- | --- |
| Tunnel トークン | `runtime/crc-tunnel.token` | `CRC_TUNNEL_TOKEN_FILE` |
| Gateway 設定（読み取り専用） | `config/gateway.linux.example.json` | `CRC_COMPOSE_CONFIG` |
| ワークスペース | コンテナ内の `/workspace`、Compose ボリュームに保存 | |
| ホーム | コンテナ内の `/home/crc`、Compose ボリュームに保存 | |

Commander のポートは Compose ネットワーク内で使用します。

Docker での PDF 生成には Desktop Commander 標準の `MCP_CLIENT_DOCKER=true` を使用します。この設定では Chrome の内部サンドボックスが無効になります。

### Windows プロジェクトモード

Docker Desktop を Linux コンテナモードで使用し、Docker Compose v2.24.4 以上を用意します。Cloudflare Tunnel の設定・トークンは通常の Docker Compose と共通です。Windows の PowerShell で、リポジトリのルートから次を実行します。

```powershell
$env:PROJECT_DIR = "D:\Projects\MyApp"
docker compose -f compose.yaml -f compose.project.yaml config --quiet
docker compose -f compose.yaml -f compose.project.yaml up -d --build
docker compose -f compose.yaml -f compose.project.yaml ps
```

`PROJECT_DIR` は既存のプロジェクトディレクトリの絶対パスを指定します。未指定・空文字・存在しないディレクトリでは起動できません。ドライブ全体やユーザーホームを指定しないでください。対象外を指すジャンクションやシンボリックリンク、サブマウントを含むフォルダーは共有しないでください。

- Windows の指定フォルダーは `/workspace` に読み書き可能な状態でマウントされます。ファイルの変更や削除はホストにも反映されます。
- Commander のホスト側 Gateway 設定バインドを外し、イメージ内の標準設定（Legacy Stateful、450 ms、最大 1 プロセス、承認 UI 有効）を使用します。`CRC_COMPOSE_CONFIG` はこのモードには反映されません。
- ホーム用ボリュームは既存のものを使います。起動時に Desktop Commander の `allowedDirectories` を `["/workspace"]` に設定し、それ以外の設定は保持します。これはファイル操作の補助制限で、シェルに対するサンドボックスではありません。コンテナ内のファイルやネットワークは利用できます。
- Windows 実行ファイルは Linux コンテナ内で直接実行できません。ビルドはコンテナにインストールされた Linux 向けツールが必要です。
- プロジェクト内にホスト上で実行するスクリプトやソースがあるため、変更内容を確認してから Windows 側で実行してください。

確認:

```powershell
docker compose -f compose.yaml -f compose.project.yaml exec commander pwd
docker compose -f compose.yaml -f compose.project.yaml exec commander ls -la /workspace
```

対象を切り替える場合は `$env:PROJECT_DIR` を変更して、同じ Compose ファイル指定で `up -d --force-recreate commander` を実行します。停止・ログ確認にも同じ Compose ファイル指定を使います。

通常の名前付きボリューム構成に戻す場合は `docker compose up -d --build --force-recreate commander` を実行します。以前のワークスペース用ボリュームは削除されません。ホームに保存された `allowedDirectories` は引き継がれるため、以前の制限に戻したい場合は Desktop Commander の設定から手動で変更してください。

## Native Windows

Windows ホストの PowerShell で、Node.js 24 と npm を用意し、リポジトリのルートから実行します。依存関係のインストールとビルドは初回および更新時に行います。

```powershell
foreach ($package in 'supergateway', 'desktop-commander') {
    Push-Location "vendor/$package"
    try {
        npm.cmd ci --ignore-scripts
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed for $package" }
        npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "Build failed for $package" }
    } finally {
        Pop-Location
    }
}
node .\src\commander.mjs
```

ローカルの MCP 接続先は `http://127.0.0.1:18765/mcp` です。ChatGPT から接続する場合は、Cloudflare Tunnel のオリジンをこの URL の `http://127.0.0.1:18765` に設定し、公開ホスト名に利用者認証を設定します。Windows コマンドはゲートウェイを起動した Windows ユーザーの権限で実行されます。

`start_process` でコマンドに合った `shell` を指定します。

| `shell` | `command` の例 |
| --- | --- |
| `cmd.exe` | `echo CRC_CMD_OK` |
| `powershell.exe` | `Write-Output (20 + 22)` |
| `pwsh.exe`（PowerShell 7 をインストール済みの場合） | `Get-Location` |

実行結果が「実行中」の場合は、返された PID を `read_process_output` に渡して出力を取得します。

## Native Linux

1. **OS パッケージをインストールする。**

   ```sh
   sudo apt-get update
   sudo apt-get install --no-install-recommends \
     curl jq xz-utils ca-certificates procps fonts-liberation libasound2t64 \
     libatk-bridge2.0-0t64 libcairo2 libcups2t64 libgbm1 libnss3 libpango-1.0-0 \
     libxcomposite1 libxdamage1 libxfixes3 libxkbcommon0 libxrandr2
   ```

2. **CRC をインストールする。** リポジトリのルートで、一般ユーザーとして実行します。

   ```sh
   sh scripts/install-linux.sh
   ```

3. **サンプル設定で起動する。** リポジトリのルートで実行します。

   ```sh
   CRC_CONFIG_PATH="$PWD/config/gateway.linux.example.json" \
     "${XDG_DATA_HOME:-$HOME/.local/share}/chatgpt-remote-commander/scripts/crc"
   ```

4. **MCP クライアントから接続する。** URL は `http://127.0.0.1:18765/mcp` です。

### Native Linux のファイルと保存先

| 項目 | 既定値 | 変更方法 |
| --- | --- | --- |
| インストール先 | `${XDG_DATA_HOME:-$HOME/.local/share}/chatgpt-remote-commander` | インストール時に `CRC_INSTALL_DIR` で絶対パスを指定 |
| Gateway 設定 | `${XDG_CONFIG_HOME:-$HOME/.config}/chatgpt-remote-commander/gateway.json` | 設定ファイルを手動で配置するか、起動時に `CRC_CONFIG_PATH` を指定 |
| ワークスペース | 起動時の作業ディレクトリ | `CRC_WORKSPACE` |

インストーラーは新規インストール用です。設定ファイルは手動で管理します。

## 詳細設定と開発者向け情報

<details>
<summary>組み込み Node.js とセッション設定</summary>

Docker と Native Linux は同じインストーラーを使用します。公式 Node.js v24.24.0 を同梱し、公式リリース鍵で検証済みの SHA-256 を [vendor マニフェスト](vendor/manifest.json) から読み込んで照合します。

| 項目 | [サンプル設定](config/gateway.linux.example.json) の値 |
| --- | --- |
| Supergateway | Legacy Stateful / `streamableHttp` |
| プロセス共有 | `sequential`、最大 8 プロセス |
| セッションタイムアウト | 30 分（Supergateway の既定値） |
| プロセスのアイドルタイムアウト | 300,000 ms |
| コマンド承認 | `DC_LOCAL_COMMAND_REVIEW=1` |

セッションタイムアウトと承認パネルの操作時間は別です。

</details>

## 障害対応

- **起動しない** — Compose では `docker compose ps` と `docker compose logs commander tunnel` を確認します。Native Linux では起動時のエラーと設定ファイルのパスを確認します。起動時に `-p` でプロジェクト名を指定した場合は、確認コマンドにも同じ名前を指定します。
- **外部からだけ接続できない** — Tunnel の接続状態、公開ホスト名の認証設定、MCP URL の `/mcp` を確認します。
- **ChatGPT の「ツールを更新」で 503 が出る** — 更新時の一部の要求で再現しています。本番の通常チャットからのツール呼び出しとコマンド承認は確認済みです。更新時刻付近の観測ログを確認できます。

観測ログは `${XDG_STATE_HOME:-$HOME/.local/state}/chatgpt-remote-commander/gateway-observation.jsonl` に保存されます。Compose では Commander コンテナ内の `/home/crc/.local/state/chatgpt-remote-commander/` にあります。保存先は `CRC_LOG_DIR` で変更できます。

## 開発時の検証

<details>
<summary>Docker と Postman の検証手順</summary>

リポジトリのルートで次を実行します。本番イメージと同じランタイムで、非root実行、本番用 npm 依存、sharp、ripgrep、MCP 初期化、`tools/list`、`node:local`、Chrome 自動取得、共有ライブラリ、PDF 生成、discovery の 404、SIGTERM 終了を確認します。検証コンテナは Tunnel に接続せず、ホストのディレクトリやポートも使いません。

```sh
docker build --platform linux/amd64 --target probe --tag crc-linux-probe . &&
  docker run --rm --init --memory 3g --cpus 2 --pids-limit 256 crc-linux-probe
```

[Postman テスト](tests/postman/) はセッション終了要求を含みます。専用の検証環境でのみ環境例の `enabled` を `yes` にし、smoke を先頭から実行します。終了後は `no` に戻します。

`.gitignore` は許可リスト方式です。変更を共有する前に `git status` と `git diff --cached --name-only` を確認し、`runtime`、ログ、トークン、実環境の設定を除外してください。

</details>
