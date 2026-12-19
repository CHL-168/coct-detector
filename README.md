# 華語 COCT 偵探社

給華語教師與學習者的語料觀察工具，搭配 COCT（國教院華語文語料庫）使用。

- **動口查 COCT**：用一句話描述想觀察的用法，系統依查詢公式（F1–F13，F9 未開放）組出查詢式，使用者自行到 COCT 查詢。
- **DDL 學習單**：把查詢結果整理成學生可一步一步觀察、推論的互動學習單，教師核對後才給學生。

## 使用規則

- 本庫只放程式，不放語料與例句；`raw/` 不上傳。
- COCT 查詢由使用者自行操作；遇到驗證碼或登入畫面即停止，不繞過。
- 前台只放 Supabase publishable key，不放 service_role key 或其他 API key。
- 送給 AI 的資料：需求文字（parse-request）；DDL 學習單的候選例句（select-examples，本機先篩，最多 120 句，AI 只回傳句子編號，句子不改寫）。整份下載檔不外送。

## 測試

```
node test.js
node test_single.js
node tests/parse.test.js .
node tests/colloc.test.js .
node tests/breakdown.test.js .
node tests/examples.test.js .
node tests/lines.test.js .
node tests/formula.test.js .
```

查詢公式與 AI 提示規格見 `coct/ai/FORMULAS.md`、`coct/ai/PROMPT.md`。
