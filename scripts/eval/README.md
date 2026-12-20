# 開發用 AI 評測頁

這個頁面只給本機或開發者使用，不放在網站根目錄。

## 本機執行

在專案根目錄啟動靜態伺服器後開啟：

```
python3 -m http.server 8080
```

瀏覽器打開 `http://localhost:8080/scripts/eval/`。

頁面需登入（`AUTH_REQUIRED: true`）。評測會逐句呼叫 `parse-request`，請勿對正式帳號大量重跑。

網站根目錄的 `eval.html` 已移除，避免正式站公開內部評測入口。
