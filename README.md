# 華語 COCT 偵探社

給華語教師與學習者的語料觀察工具，搭配 COCT（國教院華語文語料庫）使用。

- **動口查 COCT**：用一句話描述想觀察的用法，系統依查詢公式（F1–F13，F9 未開放）組出查詢式，使用者自行到 COCT 查詢。
- **DDL 學習單**：把查詢結果整理成學生可一步一步觀察、推論的互動學習單，教師核對後才給學生。

## 使用方式

- 首頁不用登入即可試用示範（「高興／快樂」統計與自編例句的學習單）；自己的 COCT 下載檔只在瀏覽器裡讀取。
- AI 判斷需求、AI 歸納、AI 挑例句需登入（目前只開放受邀帳號），每個帳號有每分鐘與每日次數上限。
- `eval.html` 是開發用的 AI 評測頁，需登入。

## 使用規則

- 本庫只放程式，不放語料與例句；`raw/` 不上傳。
- COCT 查詢由使用者自行操作；遇到驗證碼或登入畫面即停止，不繞過。
- 前台只放 Supabase publishable key，不放 service_role key 或其他 API key。
- 頁面是否需登入由 `<script src="auth.js" data-auth="optional|required">` 明確設定；資料真正的保護在資料庫 RLS 與後台函式的登入驗證。
- supabase-js 固定版本放在 `vendor/`，不經外部 CDN。
- 送給 AI 的資料：需求文字（parse-request）；DDL 學習單的候選例句（select-examples，本機先篩，最多 120 句，AI 只回傳句子編號，句子不改寫）；AI 歸納與設計提問的統計與例句片段（ai-sample）。整份下載檔不外送。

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

## 後台

- Supabase（免費方案）：資料表 `analyses`（核對紀錄）、`ai_usage`（AI 用量），皆以 RLS 限定本人；函式 `use_quota` 計算用量上限。SQL 見 `supabase/migrations/`。
- Edge Functions：`parse-request`、`select-examples`、`ai-sample`，皆需登入、只接受本站來源。
- `parse-request` 的提示詞由 `coct/ai/PROMPT.md`、`FORMULAS.md` 產生 `prompt.ts`，部署時從 GitHub 固定 commit 載入；改提示詞後要更新 `index.ts` 裡的 commit 再部署。
- GitHub Actions：`test.yml` 每次推送跑全部測試；`keepalive.yml` 每 3 天連一次資料庫，避免免費方案閒置暫停。

## 授權

程式碼與說明文字：CC BY-NC 4.0（標示出處、非商業使用）。國教院詞表與語法點表等資料依其原授權，詳見 `LICENSE`。
