# 障害対応

## 起動できない

Test-McpGatewayHealth.ps1 で 18765 と 18769 の所有 PID を確認します。使用中なら二重起動を避け、既存タスクを確認します。Node.js の一括終了は行いません。設定が見つからない場合は runtime/config/gateway.json と外部プログラムのパスを確認します。

## 待ち受けているが応答しない

18769 の ParentOK が False なら親子関係を確認します。旧構成は runtime/gateway-observation.jsonl、新構成は runtime/logs/gateway-observation.jsonl をローカルで確認します。生ログは共有せず、時刻とエラー種別を抜き出します。外部だけが失敗する場合は Tunnel の状態を別途確認します。

## テストと復旧

tests/postman の環境例は enabled=no です。専用の検証時間に限り yes に変更し、smoke を先頭から順に実行します。セッション終了要求を含むため本番操作と並行させません。終了後は no に戻します。

Stop-McpGateway.ps1 は新プロキシの子プロセスも強制終了します。接続中の遠隔端末から実行しないでください。移行失敗時はローカルで新構成の停止とポート解放を確認し、保存した旧タスクと旧設定に戻して再確認します。
