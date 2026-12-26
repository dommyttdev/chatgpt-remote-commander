# 障害対応

## 起動できない

Compose では `docker compose ps` と `docker compose logs commander tunnel` を確認します。Native では、`scripts/crc` が出力する起動エラーと、`CRC_CONFIG_PATH` が指す設定ファイルを確認します。

## 待ち受けているが応答しない

CRC の観測ログ `gateway-observation.jsonl` で HTTP ステータスと要求の時刻を確認します。Compose の既定の保存先は Commander コンテナ内の `/home/crc/.local/state/chatgpt-remote-commander/` です。外部だけで失敗する場合は、Tunnel の接続状態と公開ホスト名の認証を確認します。

ChatGPT のプラグイン設定で「ツールを更新」が失敗したときは、同時刻の Supergateway の応答を確認します。本番切り替え時は、ツール更新の要求の一部が 503 になった一方、チャットからのツール呼び出しとコマンド承認は成功しました。

## テストと復旧

tests/postman の環境例は enabled=no です。専用の検証時間に限り yes に変更し、smoke を先頭から順に実行します。セッション終了要求を含むため本番操作と並行させません。終了後は no に戻します。
