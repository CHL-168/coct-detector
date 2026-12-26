# 華語 COCT 偵探社

給華語教師與學習者的語料觀察工具，搭配 COCT（國教院華語文語料庫）使用。

核心流程：**提出需求 → 檢索語料 → 匯入檔案 → 檢視結果 → 設計任務**。

- **語料分析**：用一句話描述想觀察的用法，系統依查詢公式（F1–F13，F9 未開放）組出查詢式，使用者自行到 COCT 檢索。統計完成後，整理結構化分析結果：核心語義／語用差異、顯著搭配詞與詞性對照、TBCL 詞彙／語法分級摘要、學習者常見混淆點與教學建議。
- **觀察清單**：依詞類（例句檔的詞類標記）列出固定要看的觀察面向，逐項列出證據、樣本、可信度與限制；教師加上語感判斷，勾選最多 3 項做成 DDL 發現點。一個詞也能做。
- **DDL 學習**：依分析結果設計四階段任務——預測、觀察、歸納、應用與回饋。教師核對後才給學生，並可匯出單一 HTML 學習單。

## 使用方式

- 首頁不用登入即可試用示範（「高興／快樂」統計、預先寫好的分析結果，以及學習單預覽）。示範的次數和例句出自 COCT 語料庫；例句逐字摘錄，出處（語料庫、文本編號）列在 `demo_lines.js` 的 `DEMO_SRC`。整份下載檔不放進本庫。
- 自己的 COCT 下載檔只在瀏覽器裡讀取。
- 「開始查詢」（查自己的詞、匯入檔案）與 AI 判斷需求、AI 分析、AI 挑例句需登入（目前只開放受邀帳號），每個帳號有每分鐘與每日次數上限。
- 開發用 AI 評測頁已移到 `scripts/eval/`，不放在網站根目錄。本機執行見該資料夾的 README。

## 使用規則

- 本庫不放整份語料檔，`raw/` 不上傳；只有示範用的少數例句逐字引用自 COCT。
- COCT 查詢由使用者自行操作；遇到驗證碼或登入畫面即停止，不繞過。
- 前台只放 Supabase publishable key，不放 service_role key 或其他 API key。
- 頁面是否需登入由 `config.js` 的 `AUTH_REQUIRED`／`PUBLIC_DEMO_MODE`，以及 `<script src="auth.js" data-auth="optional|required">` 明確設定；不以網域後綴判斷。資料真正的保護在資料庫 RLS 與後台函式的登入驗證。
- supabase-js 固定版本放在 `vendor/`，不經外部 CDN。
- 送給 AI 的資料：需求文字（parse-request）；DDL 學習的候選例句（select-examples，本機先篩，最多 160 句，AI 只回傳句子編號，句子不改寫）；AI 分析與設計提問的統計與例句片段（ai-sample，提示詞最多 12,000 字，輸出最多 3,000 tokens）；觀察清單的逐句標記（label-sentences，一次一個面向、每個詞最多 20 句，AI 只能從固定標籤中選）。整份下載檔不外送。

## 測試

```
npm test
npm run test:ui
```

既有測試仍包含：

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

- Supabase（免費方案）：資料表 `analyses`（核對紀錄）、`ai_usage`（既有 AI 用量）、`usage_limits`（每人每函式用量上限）。管理員的「使用狀況」頁（`admin.html`）讀 `admin_usage` 函式，只回傳次數與時間。SQL 見 `supabase/migrations/`。`20261220_usage_limits.sql` 可重複執行；**合併本 repo 不會自動改動線上 Supabase**，需由管理者另行套用。
- 線上學習單：`class_sheets`（老師發出的學習單，6 碼代碼）、`class_answers`（學生交的答案，只有座號或暱稱）。學生不登入，只能經 `get_class_sheet`、`submit_class_answer` 兩個資料庫函式讀學習單、交答案；截止後由 `keepalive()` 刪除。學生頁是 `s.html`。QR code 用 vendor/qrcode.js（qrcode-generator 2.0.4，MIT）。
- Edge Functions：`parse-request`、`select-examples`、`ai-sample`、`label-sentences`，皆需登入、只接受本站來源。次數上限可用環境變數調整，例如 `AI_SAMPLE_PER_MIN`、`AI_SAMPLE_PER_DAY`。
- `parse-request` 的提示詞由 `coct/ai/PROMPT.md`、`FORMULAS.md` 產生 `prompt.ts`，部署時從 GitHub 固定 commit 載入；改提示詞後要更新 `index.ts` 裡的 commit 再部署。
- GitHub Actions：`ci.yml`／`test.yml` 每次推送跑全部測試；`keepalive.yml` 每 3 天連一次資料庫，避免免費方案閒置暫停。

## 授權

程式碼與說明文字：CC BY-NC 4.0（標示出處、非商業使用）。國教院詞表與語法點表等資料依其原授權，詳見 `LICENSE`。
