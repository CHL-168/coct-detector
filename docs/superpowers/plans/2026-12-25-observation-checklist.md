# 觀察面向清單（第一階段）實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 查一個詞或比較兩個詞時，依詞類選出固定的觀察清單，逐項算出證據與可信度，教師最多勾 3 項成為 DDL 學習單的發現點。

**Architecture:** 新增純函式模組 `look.js`（瀏覽器全域 `Look`，Node 用 `require`，與 `engine.js` 相同的包裝法），負責詞類分診、各面向計算、可信度、措辭與清單組裝；`engine.js` 的例句解析多保留詞類標記；新增後台函式 `label-sentences` 做 AI 逐句固定標籤；`app.js` 的「分析摘要」分頁改成清單表，勾選結果決定 DDL 的發現點。

**Tech Stack:** 原生 JavaScript（無建置流程）、Node 測試腳本（`ok()` 斷言風格，見 `tests/examples.test.js`）、Playwright e2e（scratchpad 的 `e2e_*.js`）、Supabase Edge Function（Deno/TypeScript）、OpenAI gpt-4.1-mini（json_schema 結構化輸出）。

**Spec:** `docs/superpowers/specs/2026-12-25-observation-checklist-design.md`

## Global Constraints

- 例句原文不得改字，只能用〔…〕刪節；學生頁不放統計數字。
- 措辭：不得出現「不能用」「不合語法」「錯誤」；改為「本次樣本未見」或「少見（n 次）」。
- 每類 5 項必看；條件升級後必看清單最多 6 列；一份學習單最多 3 個發現點。
- 詞類自動分類門檻：主要標記占 70% 以上，否則為「跨類詞」。
- 可信度：高＝次數較多的一方 ≥ 20、文本 ≥ 5、G² ≥ 10.83、|LR| ≥ 1 或比例差 ≥ 10 個百分點；中＝較多方 10–19、G² ≥ 6.63、|LR| ≥ 0.58，或標記依賴度高，或 AI 標籤樣本 ≥ 20 且多數標籤 ≥ 70%；無明顯差異＝合計 ≥ 20 但 G² < 6.63 或 |LR| < 0.58；資料不足＝較多方 < 10 或某詞有效例句 < 100。
- 書面語與口語方向相反時，可信度最高「中」，限制欄註明「兩語體方向相反」。
- AI 逐句標籤：一次一個面向、每詞最多 20 句；AI 提示不得引用 HSK，以臺灣華語與 COCT 語料為準；固定說明放提示最前面。
- 語料檔不得進 repo；測試只用自編短句。
- Supabase 免費方案；新後台函式要有用量上限（沿用 `check_usage_limit`）與 token 紀錄（`log_ai_tokens`）。
- 每次改 `style.css` 後重產 `sheetcss.js`（指令見 Task 8）。

## Review Focus

1. **示範導覽沒有詞類標記**：示範的「高興／快樂」只有自編例句、沒有 CKIP 標記，依賴標記的面向應顯示「資料不足（示範資料沒有詞類標記）」，而不是報錯或空白。→ Task 6 測試。
2. **只有搭配詞檔、沒放例句檔**：清單仍要出現，需要例句的面向標「資料不足（需要例句檔）」。→ Task 6 測試。
3. **跨類詞**（例如「高興」同時有 VH 與 VK）：不能自動選錯清單；要列比例、讓教師選，選完清單重算。→ Task 2、Task 8 測試。
4. **兩詞詞類不同**（例如實詞配虛詞）：只出 C1–C4，並顯示提示。→ Task 6 測試。
5. **AI 回傳不在選項內的標籤或不存在的句號**：一律丟棄，不計入統計。→ Task 7 測試。

---

## 檔案結構

| 檔案 | 動作 | 責任 |
|---|---|---|
| `engine.js` | 改 | `parseConcordance` 每列多一個 `tok`（含詞類標記）；匯出 `G2`、`log2ratio` |
| `look.js` | 新增 | 分診、詞卡標頭、各面向計算、可信度、措辭、清單組裝、轉成 DDL 發現點、AI 標籤請求與套用 |
| `look_labels.js` | 新增 | 固定標籤表（虛詞功能、評價傾向、通用功能）與格式／句型模式表，資料檔 |
| `supabase/functions/label-sentences/index.ts` | 新增 | AI 逐句選固定標籤 |
| `supabase/functions/edge-guardrails` 測試 | 改 | `tests/edge-guardrails.test.js` 加新函式的檢查 |
| `app.js` | 改 | 分析摘要清單表、勾選、教師語感判斷、AI 按鈕、DDL 發現點來源、單詞模式 DDL |
| `sheet.js` | 改 | 學習單支援只有一個詞 |
| `index.html` | 改 | 載入 `look_labels.js`、`look.js`；說明頁與下載提示 |
| `style.css`、`sheetcss.js` | 改 | 清單表樣式 |
| `tests/look.test.js` | 新增 | `look.js` 單元測試 |
| `package.json` | 改 | `npm test` 加入 `tests/look.test.js` |

---

### Task 1: 例句解析保留詞類標記

**Files:**
- Modify: `engine.js`（`parseConcordance`，約第 550 行；`api` 匯出）
- Test: `tests/examples.test.js`

**Interfaces:**
- Produces: `parseConcordance(text)` 的每列 `rows[i]` 多一個 `tok: { b: [w, tag][], q: [w, tag][], a: [w, tag][] }`，取自 `Tagged context before／Tagged query item／Tagged context after` 欄（格式 `詞_標記`，以空白分隔；標記取最後一個 `_` 之後）；欄位不存在或為 `x` 時 `tok` 為 `null`。`b` 只保留與 `t` 同一句的部分（與 `sentenceOf` 同樣以句末標點切）。
- Produces: `Obs.G2(a, na, b, nb) -> number`、`Obs.log2ratio(a, na, b, nb) -> number`（把 `engine.js` 內部的 G² 與對數比匯出；0 次時用 0.5 平滑）。

- [ ] **Step 1: 寫失敗的測試**（加在 `tests/examples.test.js` 末段，用自編句）

```js
const HT = H + `1\tT1\t我 很\t高興\t見到 你 。\t我_Nh 很_Dfa\t高興_VH\t見到_VC 你_Nh 。_PERIODCATEGORY\tu\t1\t2\n`;
const ct = O.parseConcordance(HT).rows[0];
ok(JSON.stringify(ct.tok.q) === '[["高興","VH"]]' && ct.tok.b[1][1] === 'Dfa' && ct.tok.a[0][0] === '見到', '保留詞類標記');
ok(O.parseConcordance(C).rows[0].tok === null, '沒有標記欄時 tok 為 null');
ok(Math.abs(O.G2(30, 1000, 5, 1000) - 20.0) < 1.5 && O.log2ratio(20, 1000, 10, 1000) === 1, '匯出 G2 與對數比');
```

- [ ] **Step 2: 執行測試確認失敗** — `node tests/examples.test.js .`，預期出現「失敗：保留詞類標記」。
- [ ] **Step 3: 實作** — 在 `parseConcordance` 讀取三個 Tagged 欄的索引，組 `tok`；句子切分沿用 `sentenceOf` 的邊界規則，對標記陣列做同樣的切分。匯出 `G2`、`log2ratio`。
- [ ] **Step 4: 執行 `npm test`**，全部通過。
- [ ] **Step 5: Commit** — `git add engine.js tests/examples.test.js && git commit -m "例句解析保留詞類標記，匯出 G2 與對數比"`

---

### Task 2: `look.js` 骨架——分診、可信度、措辭

**Files:**
- Create: `look.js`、`look_labels.js`
- Create: `tests/look.test.js`
- Modify: `package.json`（`test` 指令尾端加 `&& node tests/look.test.js .`）

**Interfaces:**
- Consumes: `Obs.G2`、`Obs.log2ratio`（Task 1）。
- Produces（全部掛在 `Look`）：
  - `classify(rows) -> { cls: '實詞'|'虛詞'|'跨類', sub: '名詞'|'動作動詞'|'狀態動詞'|'量詞'|'副詞'|'介詞'|'連詞'|'助詞'|null, dist: {tag, pct}[] }`；`rows` 是帶 `tok` 的例句列；`tok` 全為 null 時回傳 `{ cls: null, sub: null, dist: [] }`。
  - 標記對應：Na Nb Nc Nd Nv→名詞；VA VAC VB VC VCL VD VE VF VG VJ→動作動詞；VH VHC VI VK VL→狀態動詞；Nf→量詞；D 開頭→副詞；P 開頭→介詞；C 開頭→連詞；T、DE、Di→助詞。主要子類 ≥ 70% 才定類，否則 `cls: '跨類'`、`sub: null`。
  - `confidence(s) -> '高'|'中'|'無明顯差異'|'資料不足'`，`s = { a, na, b, nb, textsMax, tagDep, flip, label }`（`a,b` 兩方次數、`na,nb` 有效例句數、`textsMax` 次數較多一方的文本數、`tagDep` 布林、`flip` 兩語體方向相反、`label` 為 AI 標籤統計 `{ n, top }` 或 undefined）。單詞時 `b,nb` 傳隨機期望（見 Task 3）。規則照 Global Constraints。
  - `soften(text) -> string`：把「不能用」「不可以用」「不合語法」「錯誤」「不能說」換成「本次樣本未見」。
- `look_labels.js` 匯出 `LookLabels = { FUNC: { 才: [...], 就: [...], 了: [...], 再: [...], 又: [...], 還: [...], 都: [...], 也: [...] }, FUNC_GENERIC: ['時間','數量','範圍','語氣','關聯','其他'], EVAL: ['正面','負面','中性'], FRAMES: [...], PATTERNS: {...} }`。`FRAMES` 與 `PATTERNS` 的內容在 Task 3、Task 4 定。

- [ ] **Step 1: 寫失敗的測試** `tests/look.test.js`（沿用 `ok()` 寫法，`require(path.join(dir,'engine.js'))` 後再 `require('look.js')`）

```js
const R = (tags) => tags.map((t) => ({ t: 'x', tok: { b: [], q: [['詞', t]], a: [] } }));
ok(L.classify(R(Array(8).fill('VH').concat(['VK','VK']))).sub === '狀態動詞', '80% VH 定為狀態動詞');
ok(L.classify(R(Array(6).fill('VH').concat(Array(4).fill('VC')))).cls === '跨類', '60% 不定類，標跨類');
ok(L.classify(R(Array(10).fill('D'))).cls === '虛詞', 'D 是虛詞');
ok(L.classify([{ t: 'x', tok: null }]).cls === null, '沒有標記時不分類');
ok(L.confidence({ a: 25, na: 800, b: 4, nb: 800, textsMax: 6 }) === '高', '高');
ok(L.confidence({ a: 12, na: 800, b: 2, nb: 800, textsMax: 6 }) === '中', '中');
ok(L.confidence({ a: 25, na: 800, b: 4, nb: 800, textsMax: 6, flip: true }) === '中', '兩語體相反最高中');
ok(L.confidence({ a: 25, na: 800, b: 4, nb: 800, textsMax: 6, tagDep: true }) === '中', '標記依賴度高最高中');
ok(L.confidence({ a: 12, na: 800, b: 11, nb: 800, textsMax: 6 }) === '無明顯差異', '無明顯差異');
ok(L.confidence({ a: 8, na: 800, b: 1, nb: 800, textsMax: 3 }) === '資料不足', '較多方 < 10');
ok(L.confidence({ a: 30, na: 80, b: 2, nb: 800, textsMax: 9 }) === '資料不足', '有效例句 < 100');
ok(L.confidence({ label: { n: 24, top: 0.75 } }) === '中', 'AI 標籤樣本夠、多數 ≥ 70%');
ok(!/不能用|不合語法/.test(L.soften('「快樂」不能用在這裡，不合語法')) && /本次樣本未見/.test(L.soften('不能用')), '改寫不能用、不合語法');
```

- [ ] **Step 2: 執行確認失敗** — `node tests/look.test.js .`
- [ ] **Step 3: 實作** `look.js`（包裝：`(function (g) { const O = g.Obs || require('./engine.js'); const LB = g.LookLabels || require('./look_labels.js'); ... g.Look = api; if (typeof module !== 'undefined') module.exports = api; })(globalThis);`）與 `look_labels.js`。
- [ ] **Step 4: `npm test` 全過。**
- [ ] **Step 5: Commit** — `git add look.js look_labels.js tests/look.test.js package.json && git commit -m "觀察清單：分診、可信度與措辭"`

---

### Task 3: 實詞面向 A1–A5 與詞卡標頭

**Files:**
- Modify: `look.js`、`look_labels.js`
- Test: `tests/look.test.js`

**Interfaces:**
- Consumes: `classify`、`confidence`（Task 2）；`D`（`engine.js` 的資料物件，含 `words`、`corpora[].hits`、`corpora[].colloc` 或搭配詞列）；例句列 `rows`（含 `tok`、`text`、`reg`）。
- Produces：
  - 每個面向計算函式回傳同一種「列」：
    `Row = { dim: 'A1', name: string, must: boolean, method: '算'|'標'|'註', seen: string, ev: { stats: {w, n, pct}[], lines: number[] }, n: number, conf: string, tagDep: boolean, limits: string[], words: string[], ai?: { kind: 'label'|'note', labels?: string[] }, src?: string }`
    （`lines` 是 `rows` 的索引；`words` 是要學生在例句裡找的詞，給 DDL 用；`src` 是對應的舊 `analyse` 發現點 id，沒有就省略）。
  - `rightEnv(rows, word) -> Row`（A1：後兩個位置的詞與標記）；`leftEnv(rows, word) -> Row`（A2：前兩個位置）；`colloc(D, i) -> Row`（A3：取 `D` 的顯著搭配詞前 12 個，`ai: {kind:'note'}` 用來分組命名）；`frames(rows, word) -> Row`（A4：依 `LookLabels.FRAMES` 比對，回報每個格式次數與「其他／無法判定」比例，`tagDep: true`）；`subtype(rows, word, sub) -> Row`（A5：名詞看左側 Nf；動作動詞看右側賓語類型 N/Nh/子句 與「V得」、結果補語、趨向補語；狀態動詞看左側程度副詞 很/太/非常/有點/比較/最/好/蠻/超 與 AA/AABB 重疊；量詞看左側 Neu/Nes/Nep 與右側名詞）。
  - 單詞時的可信度：比較對象是「該位置所有詞」的平均比例（隨機期望）：`b = na × 該類在該位置的整體比例`，`nb = na`。
  - `usageGroups(rows, word) -> Row`（A6，選看：`ai: { kind: 'note-then-label' }`——先用 `notePrompt` 從 12 句請 AI 提出最多 4 個用法名稱，再以這些名稱加「其他」為固定標籤，走 Task 7 的逐句標籤）。
  - `evalOne(rows, word) -> Row`（A7，選看：`ai: { kind: 'label', labels: LookLabels.EVAL }`，未標前 `conf: '資料不足'`、`seen: '尚未請 AI 標記'`）。
  - `typical(rows, word, keyWords) -> Row`（A8／B5：候選句＝只含一次目標詞、長度 ≤ 30 字優先；`ev.lines` 放 3–5 句典型句，`ev.edge` 放 1–2 句「邊緣例」＝含目標詞但不含 `keyWords` 中任何詞的句子；A8 選看、B5 必看）。
  - `header(D, concsForWords) -> { words: [{ w, hits: [書, 口], perM: [書, 口], reg, cls, dist, level, grammar: string[], n }], note: string }`（`level` 用 `TBCL` Map；`grammar` 用 `grammar.js` 的候選語法點名稱）。
- `LookLabels.FRAMES`（第一版）：`X的N`（右一為「的」、右二為 N 開頭）、`N很X`（左一為「很」、左二為 N 開頭）、`X地V`、`V得X`（左一為「得」）、`是X的`、`把N V X`（左側五詞內有「把」）、`X了`、`X過`、`X著`、`不X`、`沒X`。

- [ ] **Step 1: 寫失敗的測試**（自編帶標記的句子，至少每個函式一則）

```js
const mk = (b, q, a) => ({ t: 'x', text: 'T' + Math.random(), reg: '書', tok: { b, q, a } });
const S = [mk([['我','Nh'],['很','Dfa']], [['高興','VH']], [['的','DE'],['事','Na']]), mk([['他','Nh'],['不','D']], [['高興','VH']], [['了','T']])];
ok(L.rightEnv(S, '高興').ev.stats.some((x) => x.w === '的'), 'A1 右側環境有「的」');
ok(L.leftEnv(S, '高興').ev.stats.some((x) => x.w === '很'), 'A2 左側環境有「很」');
const F = L.frames(S, '高興');
ok(F.ev.stats.find((x) => x.w === 'X的N').n === 1 && F.ev.stats.find((x) => x.w === '不X').n === 1 && F.tagDep === true, 'A4 可觀察格式');
ok(/無法判定/.test(F.seen) || F.ev.stats.some((x) => x.w === '其他／無法判定'), 'A4 回報無法判定比例');
ok(L.subtype(S, '高興', '狀態動詞').ev.stats.some((x) => x.w === '很'), 'A5 狀態動詞看程度修飾');
ok(L.subtype([mk([['一','Neu'],['本','Nf']], [['書','Na']], [])], '書', '名詞').ev.stats[0].w === '本', 'A5 名詞看量詞');
ok(L.rightEnv([], '高興').conf === '資料不足', '沒有例句時資料不足');
const TY = L.typical([mk([], [['高興','VH']], [['見到','VC']]), { ...mk([], [['高興','VH']], []), t: '大家都很高興。' }], '高興', ['見到']);
ok(TY.ev.edge && TY.ev.edge.length >= 1, 'A8 有邊緣例（不含觀察詞的句子）');
ok(L.evalOne(S, '高興').conf === '資料不足' && L.evalOne(S, '高興').ai.labels.includes('中性'), 'A7 未標前資料不足');
```

- [ ] **Step 2: 執行確認失敗。**
- [ ] **Step 3: 實作上述函式與 `header`。** `seen` 用一句話描述最突出的 1–3 項，數字只放在 `ev`，措辭經過 `soften`。
- [ ] **Step 4: `npm test` 全過。**
- [ ] **Step 5: Commit** — `git commit -am "觀察清單：實詞面向與詞卡標頭"`（新檔已在 Task 2 加入）

---

### Task 4: 虛詞面向 B1–B7

**Files:**
- Modify: `look.js`、`look_labels.js`
- Test: `tests/look.test.js`

**Interfaces:**
- Consumes: `Row` 格式、`confidence`（Task 2、3）。
- Produces：
  - `clausePos(rows, word) -> Row`（B1：以 `，。！？；：` 切分句；位置分「分句首」「動詞前」「動詞後」「分句尾」，動詞＝標記 V 開頭；`tagDep: true`）。
  - `coOccur(rows, word) -> Row`（B2：前後三詞內的否定〔不、沒、沒有、別〕與體貌情態〔了、過、著、在、正在、已經、會、要、能〕次數，加前一詞、後一詞的詞類分布前 5）。
  - `patterns(rows, word) -> Row`（B3：依 `LookLabels.PATTERNS[word]` 或通用模式比對，`ai: {kind:'note'}` 用來命名）。`PATTERNS` 第一版：`才: ['才…就','才…呢','數量＋才']`、`就: ['一…就','就是','只要…就']`、`把: ['把N V了','把N V得','把N V到']`、`是: ['是…的']`、`越: ['越…越']`、`又: ['又…又']`、`都: ['都…了','連…都']`；通用：`['…了','…嗎','…呢']`。每個模式以正則表示，比對 `t`。
  - `funcClues(rows, word) -> Row`（B4：先算線索——後面三詞內有數量詞〔Neu〕、句尾有「了」、前面有時間詞〔Nd〕的比例；`ai: { kind: 'label', labels: LookLabels.FUNC[word] || LookLabels.FUNC_GENERIC }`）。
  - `sentType(rows) -> Row`（B6：依句末標點與句尾助詞 嗎/呢/吧/啊 分陳述、疑問、祈使、感嘆）。
  - B5 用 Task 3 的 `typical(rows, word, keyWords)`，`keyWords` 取 B2、B3 最突出的詞。
  - `chains(rows, word) -> Row`（B7：與左右緊鄰的 D 類詞連用，如「才剛」「就要」，列前 5）。
  - `LookLabels.FUNC` 第一版：`才: ['時間晚','數量少','條件','強調']`、`就: ['時間早','數量多','條件結果','強調','限定']`、`了: ['完成','變化','語氣']`、`再: ['重複（未然）','順序','程度']`、`又: ['重複（已然）','並列','語氣']`、`還: ['持續','追加','程度','語氣']`、`都: ['總括','已經','強調']`、`也: ['同樣','讓步','語氣']`。

- [ ] **Step 1: 寫失敗的測試**

```js
const T = [mk([['他','Nh']], [['才','Da']], [['來','VA'],['。','PERIODCATEGORY']]), mk([['三','Neu'],['點','Nf']], [['才','Da']], [['到','VCL']])];
ok(L.clausePos(T, '才').ev.stats.find((x) => x.w === '動詞前').n === 2, 'B1 動詞前');
ok(L.coOccur([mk([], [['才','Da']], [['來','VA'],['了','T']])], '才').ev.stats.some((x) => x.w === '了'), 'B2 共現「了」');
ok(L.patterns([{ ...T[0], t: '他十點才起床，八點就走了。' }], '才').ev.stats.some((x) => x.w === '才…就'), 'B3 才…就');
ok(L.funcClues(T, '才').ai.labels.includes('時間晚'), 'B4 用「才」的標籤表');
ok(L.funcClues(T, '居然').ai.labels.includes('語氣'), 'B4 沒有標籤表時用通用標籤');
ok(L.sentType([{ t: '你才來嗎？', tok: null }]).ev.stats[0].w === '疑問', 'B6 疑問句');
```

- [ ] **Step 2–4: 失敗 → 實作 → `npm test` 全過。**
- [ ] **Step 5: Commit** — `git commit -am "觀察清單：虛詞面向"`

---

### Task 5: 兩詞對比面向 C1–C7

**Files:**
- Modify: `look.js`
- Test: `tests/look.test.js`

**Interfaces:**
- Consumes: Task 3、4 的單詞面向函式；`Obs.G2`、`Obs.log2ratio`；`D`（兩詞）；兩組例句列 `[rowsA, rowsB]`。
- Produces：
  - `prefer(D, rowsAB) -> Row`（C1：三欄表；`ev.cols = { a: {w,n,m}[], both: {w,n,m}[], b: {w,n,m}[] }`，來源是搭配詞（`D` 的搭配詞列）與 A1/A2 的前後詞；偏好門檻用 `confidence` 為「高」或「中」者；`src` 對到舊 `analyse` 的 `partners-*` 或 `shared`）。
  - `side(fnA, rowsAB, words) -> Row`：把同一單詞面向函式套到兩詞，`ev.pair = [RowA, RowB]`，每一項用兩詞的次數算 `confidence`。C2 為 `side(cls==='虛詞' ? clausePos : frames, …)`；C3 為兩詞前後三詞內的功能詞（否定、體貌、程度副詞、的/地/得）並排；C6 為 `side(subtype, …)`（選看）。
  - `sameFrame(rowsAB, words) -> Row`（C4：找兩詞左一與右一的「詞」都相同的原句對，最多 4 對；`ev.lines` 放成對的索引；`ai: {kind:'note'}`；找不到時 `conf: '資料不足'`、`seen: '本次樣本沒有前後相同的句子'`）。
  - `evalPair(rowsAB, words) -> Row`（C5：`ai: {kind:'label', labels: LookLabels.EVAL}`；未標時 `conf: '資料不足'`、`seen: '尚未請 AI 標記'`）。
  - `confusion(D) -> Row`（C7：`ai: {kind:'note'}`，`must: false`，`limits: ['推論，不是語料事實']`）。
  - 書面語與口語分開算一次，方向相反時把 `flip: true` 傳給 `confidence`，並在 `limits` 加「兩語體方向相反」。

- [ ] **Step 1: 寫失敗的測試**

```js
const A = Array(25).fill(0).map((_, i) => ({ ...mk([['很','Dfa']], [['高興','VH']], [['見到','VC']]), text: 'A' + (i % 8) }));
const B = Array(25).fill(0).map((_, i) => ({ ...mk([['很','Dfa']], [['快樂','VH']], [['的','DE'],['生活','Na']]), text: 'B' + (i % 8) }));
const C1 = L.prefer({ words: ['高興','快樂'], corpora: [] }, [A, B]);
ok(C1.ev.cols.a.some((x) => x.w === '見到') && C1.ev.cols.b.some((x) => x.w === '的') && C1.ev.cols.both.some((x) => x.w === '很'), 'C1 三欄表');
ok(L.sameFrame([[mk([['很','Dfa']], [['高興','VH']], [['。','P']])], [mk([['很','Dfa']], [['快樂','VH']], [['。','P']])]], ['高興','快樂']).ev.lines.length === 1, 'C4 找到同框句');
ok(L.sameFrame([[A[0]], [B[0]]], ['高興','快樂']).conf === '資料不足', 'C4 沒有同框句');
ok(L.confusion({ words: ['高興','快樂'] }).limits.includes('推論，不是語料事實'), 'C7 標推論');
```

- [ ] **Step 2–4: 失敗 → 實作 → `npm test` 全過。**
- [ ] **Step 5: Commit** — `git commit -am "觀察清單：兩詞對比面向"`

---

### Task 6: 清單組裝與轉成 DDL 發現點

**Files:**
- Modify: `look.js`
- Test: `tests/look.test.js`

**Interfaces:**
- Consumes: Task 2–5 全部函式；舊 `Obs.analyse(D, opt)` 的發現點陣列 `P`。
- Produces：
  - `checklist(D, concs, opt) -> { header, cls: {cls, sub, dist}[], mode: 'A'|'B'|'C', mixed: boolean, rows: Row[], note: string }`
    - `concs` 為 `[{rows}|null, {rows}|null]`（與 `app.js` 的 `CONC.c` 相同）；`opt = { tbcl, grammar, pick: { [word]: sub } }`（`pick` 是教師替跨類詞選的子類）。
    - 1 個詞：實詞用 A1–A5 必看、A6–A8 選看（A8 一律計算，DDL 挑句時會用到）；虛詞用 B1–B5 必看、B6–B7 選看；跨類且未選子類時，`rows` 為空、`note: '跨類詞，請先選一類'`。
    - 2 個詞：C1–C5 必看，C6–C7 選看；兩詞大類不同時只出 C1–C4，`mixed: true`，`note: '兩詞詞類不同，只比較不分詞類的面向'`。
    - 沒有例句檔（`concs` 全為 null）或 `tok` 全為 null：需要例句或標記的列仍輸出，`conf: '資料不足'`，`seen` 分別為「需要例句檔」「示範資料沒有詞類標記」。
    - 條件升級：選看列若 `conf === '高'` 且效果量最大（|LR| ≥ 1.5 或比例差 ≥ 20 個百分點），升到必看最後一列；必看最多 6 列。
  - `toPoint(row, D, P) -> point`：`row.src` 對到 `P` 時回傳該發現點；否則依 `row` 產生與 `analyse` 相同形狀的發現點：`{ id: 'look-' + row.dim, type: row.name, title, stitle, words: row.words.map((w) => ({ w, level, tier, side })), grammar: [], skip: [], ask: { see, compare, infer, test }, teach: [row.seen], care: row.limits }`。`ask` 文字：`see` ＝「看一看句子。『X』{面向描述}？把它們找出來。」，`compare`（兩詞時）＝「兩個詞一樣嗎？哪裡不一樣？」，單詞時＝「哪些地方常出現？哪些地方很少出現？」，`infer` ＝「你覺得為什麼會這樣？」，`test` ＝「找一個和你的想法不一樣的句子。你的想法要改嗎？」。
  - `preselect(list) -> string[]`：預設勾選必看中可信度「高」的前 3 列的 `dim`；不足 3 列時補「中」。

- [ ] **Step 1: 寫失敗的測試**（Review Focus 第 1、2、4 項在這裡測）

```js
const D2 = { words: ['高興','快樂'], corpora: [{ name: '書面語2026', hits: [100, 100] }] };
const k1 = L.checklist(D2, [{ rows: A }, { rows: B }], {});
ok(k1.mode === 'C' && k1.rows.filter((r) => r.must).length >= 5 && k1.rows.filter((r) => r.must).length <= 6, '兩詞：必看 5–6 列');
const k2 = L.checklist(D2, [null, null], {});
ok(k2.rows.length > 0 && k2.rows.filter((r) => r.method === '算' && r.dim !== 'C1').every((r) => r.conf === '資料不足'), '沒有例句檔：清單仍出現，標資料不足');
const k3 = L.checklist(D2, [{ rows: [{ t: '我很高興。', tok: null }] }, { rows: [{ t: '我很快樂。', tok: null }] }], {});
ok(k3.rows.some((r) => /沒有詞類標記/.test(r.seen)), '示範資料沒有詞類標記');
const Dmix = { words: ['高興','才'], corpora: D2.corpora };
const k4 = L.checklist(Dmix, [{ rows: A }, { rows: T }], {});
ok(k4.mixed && k4.rows.every((r) => ['C1','C2','C3','C4'].includes(r.dim)), '兩詞詞類不同只出 C1–C4');
ok(L.preselect(k1).length <= 3, '預設最多勾 3 項');
const pt = L.toPoint(k1.rows.find((r) => r.dim === 'C2'), D2, []);
ok(pt.id === 'look-C2' && pt.ask.see && pt.ask.test, 'toPoint 產生發現點');
```

- [ ] **Step 2–4: 失敗 → 實作 → `npm test` 全過。**
- [ ] **Step 5: Commit** — `git commit -am "觀察清單：組裝、預設勾選、轉成發現點"`

---

### Task 7: AI 逐句標籤（後台函式＋前端請求與套用）

**Files:**
- Create: `supabase/functions/label-sentences/index.ts`
- Modify: `look.js`、`tests/edge-guardrails.test.js`
- Test: `tests/look.test.js`

**Interfaces:**
- 後台函式輸入：`{ dim: string(≤8), words: string[1..2], labels: string[2..8]（每個 ≤ 12 字）, sentences: { id: string(≤8), w: string, t: string(≤80) }[1..40] }`。輸出：`{ labels: { id, label }[] }`。
- OpenAI：`json_schema` strict，`label` 用 `enum: labels`；system 提示固定文字放最前面（先說明任務、臺灣華語、不得引用 HSK、看不出來選最後一項「其他」或「中性」）；user 內容是分段純文字（`〈詞〉` 下一行一句「id 句子」）；`temperature: 0`。
- 用量上限：`LABEL_SENTENCES_PER_MIN` 預設 6、`LABEL_SENTENCES_PER_DAY` 預設 60，沿用 `quota()`；回覆後呼叫 `logTokens(req, 'label-sentences', out)`（與 `select-examples/index.ts` 相同寫法）。CORS 與錯誤訊息沿用 `select-examples`。
- 前端：
  - `Look.labelRequest(row, rowsAB, words) -> { dim, words, labels, sentences }`：每詞最多 20 句，句子用 `Obs.snippet` 縮到 ≤ 80 字，id 用 `${詞序}-${索引}`。
  - `Look.applyLabels(row, reply, rowsAB) -> Row`：丟棄不在 `labels` 內的標籤與不存在的 id；統計各標籤比例寫進 `ev.stats`；`conf` 用 `confidence({ label: { n, top } })`；兩詞時另外用兩詞各自的主要標籤次數算一次並取較低者；`seen` 經 `soften`。
  - 命名與註解（A3、B3、C4、C7）用既有 `ai-sample`：`Look.notePrompt(row, D) -> string`，固定說明在前，回覆限 60 字，結果放 `row.note` 並在畫面標「推論」。

- [ ] **Step 1: 寫失敗的測試**（Review Focus 第 5 項）

```js
const row = L.evalPair([A, B], ['高興','快樂']);
const rq = L.labelRequest(row, [A, B], ['高興','快樂']);
ok(rq.sentences.length <= 40 && rq.labels.join() === '正面,負面,中性', '請求：每詞最多 20 句、固定標籤');
const got = L.applyLabels(row, { labels: [{ id: rq.sentences[0].id, label: '正面' }, { id: 'zz', label: '正面' }, { id: rq.sentences[1].id, label: '很好' }] }, [A, B]);
ok(got.ev.stats.reduce((a, x) => a + x.n, 0) === 1, '丟掉不存在的句號與不在選項內的標籤');
ok(!/不能用/.test(L.applyLabels(row, { labels: [] }, [A, B]).seen), '套用後措辭仍經過改寫');
```

並在 `tests/edge-guardrails.test.js` 加：`label-sentences/index.ts` 含 `check_usage_limit`、`log_ai_tokens`、`json_schema`、`enum`、`Access-Control-Allow-Origin` 白名單只有 `https://chl-168.github.io`。

- [ ] **Step 2: 執行確認失敗。**
- [ ] **Step 3: 實作前端函式與後台函式。** 後台以 esbuild 轉譯檢查語法（`node -e "require('esbuild').transform(...)"`，esbuild 在 scratchpad 的 `tsck/node_modules`）。
- [ ] **Step 4: `npm test` 全過；部署 `label-sentences`（Supabase 專案 `fdlmkflolqfijbarxrgt`，`verify_jwt: true`）。**
- [ ] **Step 5: Commit** — `git add supabase/functions/label-sentences look.js tests && git commit -m "AI 逐句固定標籤：label-sentences 後台函式與前端套用"`

---

### Task 8: 分析摘要改成清單表，勾選決定 DDL 發現點

**Files:**
- Modify: `app.js`（`analysisHTML()` 約第 83 行；`draw()` 中 `P = Obs.analyse(...)` 約第 539 行；DDL 用到 `P` 的地方）、`index.html`（第 170 行的 script 順序：`engine.js` 之後加 `look_labels.js`、`look.js`）、`style.css`、`sheetcss.js`
- Test: Playwright e2e（scratchpad 的 `t/e2e_look2.js`，新寫）與既有 `e2e_full/ddl/wz/ctx/guest`

**Interfaces:**
- Consumes: `Look.checklist`、`Look.preselect`、`Look.toPoint`、`Look.labelRequest`、`Look.applyLabels`、`Look.notePrompt`；`CONC.c`；`cloud().functions.invoke('label-sentences', { body })`；`cap.sample(prompt)`。
- Produces（app 狀態，存進現有 `save()` 的資料）：`LK = { key, list, picked: string[], judge: { [dim]: '可用'|'可用但少見'|'不自然'|'不可用' }, pick: { [word]: sub } }`。
- 行為：
  - 詞卡標頭在表格上方，一詞一張卡；跨類詞顯示比例與子類選單（改選後 `LK.pick` 更新並重算）。
  - 清單表欄位：面向（必看／選看標籤）、語料看到什麼、證據（點開列出統計與例句原文，例句來自 `CONC.c`）、樣本、可信度、標記依賴度、限制、教師語感（四選一，獨立顯示）、「放進學習單」勾選（第 4 項勾選時擋下並提示「最多 3 項」）。
  - `method` 為「標」且未標記的列顯示按鈕「請 AI 標記這些句子」；未登入時按鈕停用並提示登入。「註」的列顯示「請 AI 命名／註解」，回覆標「推論」。
  - 結果為「本次樣本未見」或「少見」的項目，旁邊附全語料計數查詢式（`Obs.slotQuery(word, w, side)`）與「複製」按鈕。
  - DDL：`P` 改為 `LK.picked.map((dim) => Look.toPoint(row, D, Obs.analyse(D, opt())))`；`LK.picked` 為空時用 `Look.preselect` 的結果；DDL 頁頂顯示「這份學習單的發現點來自分析摘要的勾選（n／3）」與「回分析摘要修改」連結。
  - 例句挑選：對 `look-*` 發現點，`Obs.exampleCandidates` 的排序把 ≤ 30 字的句子排前面（超過 30 字每多 1 字加 1 分），並在每個發現點的候選裡保留 Task 3 `typical` 的 1–2 句邊緣例，放進「驗一驗用的新句子」。
  - 樣式：沿用新風格 token（`--panel`、`--line`、`--r`），可信度用小標籤（高＝`--a` 綠、中＝金、無明顯差異／資料不足＝灰）。改完執行：
    `python3 -c "import json;c=open('style.css').read();open('sheetcss.js','w').write('/* 由 style.css 產生，供匯出學習單使用 */\nwindow.SHEET_CSS='+json.dumps(c,ensure_ascii=False)+';\n')"`

- [ ] **Step 1: 寫失敗的 e2e** `e2e_look2.js`（以 `e2e_full.js` 為範本：放入自編、帶標記的例句檔與搭配詞檔；攔截 `label-sentences` 回固定答案）。斷言：
  - 分析摘要有 `table.look`，必看列數 5–6；
  - 勾第 4 項時出現「最多 3 項」提示，勾選數仍為 3；
  - 按「請 AI 標記」後，該列可信度不再是「資料不足」，且 `label-sentences` 收到的 `sentences.length <= 40`；
  - 進 DDL 頁，發現點數等於勾選數；
  - 頁面文字不含「不能用」；
  - 跨類詞選子類後，清單列改變；
  - `errors []`。
- [ ] **Step 2: 執行確認失敗** — `node /tmp/claude-0/s/389334438501/scratchpad/t/e2e_look2.js`
- [ ] **Step 3: 實作 app.js、index.html、style.css 的改動，重產 sheetcss.js。**
- [ ] **Step 4: 驗證** — `npm test`；`node tests/ui-headless.test.js`；e2e：`e2e_look2 e2e_full e2e_ddl e2e_wz e2e_ctx e2e_guest e2e_frame e2e_cmp e2e_bulk e2e_look`，全部 `errors []`。既有 e2e 若因發現點來源改變而失敗，修正腳本中的選取步驟（不得改變被測行為的期望，只改操作路徑）。
- [ ] **Step 5: Commit** — `git add -A && git commit -m "分析摘要改成觀察清單，勾選決定 DDL 發現點"`

---

### Task 9: 單一詞模式——必須放例句檔、可以做 DDL

**Files:**
- Modify: `app.js`（`run` 與 bulk 判斷，約第 341 行；`$('f-ddl').disabled` 約第 536 行；下載提示）、`sheet.js`（`pool`、`checks`，約第 46 行）、`index.html`（說明頁「要下載哪些檔」）
- Test: `tests/analysis-ddl.test.js`（加單詞學習單）、e2e `e2e_look2.js` 加單詞情境

**Interfaces:**
- Consumes: `Look.checklist`（1 個詞）、`Look.toPoint`。
- Produces：
  - 單詞模式的檔案檢查表：例句檔、搭配詞檔為必要，頻率分析為選擇性；缺例句檔時檢查表顯示「這次要放例句檔（concordance.txt）」並停用「找出語料現象」。
  - `$('f-ddl').disabled` 只在 `D.mode === 'frame'` 時為 true。
  - `sheet.js`：`D.words.length === 1` 時，`pool(p)` 回傳 `[lines, []]`，驗一驗改成「這句的用法和你歸納的規則一樣嗎？」的是非題；學習單其他部分只顯示一組例句。
  - 下載提示（說明頁與「到 COCT 查詢」步驟）：單一詞改列「例句、搭配詞（必要）＋頻率分析（選擇性）」。

- [ ] **Step 1: 寫失敗的測試**：`analysis-ddl.test.js` 加一則——以單詞 `D` 與一個 `toPoint` 發現點產生學習單資料，斷言只有一組例句、驗一驗題型為是非題；e2e 加——單詞只放搭配詞檔時「找出語料現象」停用，放入例句檔後可進 DDL 並下載學習單。
- [ ] **Step 2–4: 失敗 → 實作 → `npm test`、ui-headless、e2e 全過。**
- [ ] **Step 5: Commit** — `git commit -am "單一詞也能做 DDL；單詞模式需要例句檔"`

---

### Task 10: 說明頁、上線與回測

**Files:**
- Modify: `index.html`（說明頁加「觀察清單」一節：分診、必看／選看、可信度四級、AI 只標籤不判斷、少見≠不能用）、`README.md`（功能清單一行）
- Create: `docs/superpowers/specs/2026-12-25-observation-checklist-backtest.md`（回測紀錄）

- [ ] **Step 1:** 寫說明頁內容與 README，`npm test` 與 `e2e_help.js` 通過。
- [ ] **Step 2:** 推上 GitHub，確認 CI 與 Pages 成功（`gh api "repos/CHL-168/coct-detector/actions/runs?per_page=2" ...`）；更新 claude.ai artifact（slug `8bebd7c4-2178-4eb3-a225-5eca0673b8bb`，帶上 `look.js`、`look_labels.js` 與所有改動檔）。
- [ ] **Step 3:** 回測：用使用者上傳的真實「漂亮」例句與搭配詞檔（只在本機讀，不進 repo）跑單詞清單；請使用者再提供 2～4 組（建議「高興／快樂」「才」「不／沒」）。每組記下各面向的結論、可信度、人工判斷是否合理、門檻要不要調，寫進回測紀錄（只記結論與數字，不貼原句）。
- [ ] **Step 4:** 查 `ai_token_log`，記下 `label-sentences` 每次平均輸入／輸出 token。
- [ ] **Step 5: Commit** — `git add index.html README.md docs/superpowers/specs/2026-12-25-observation-checklist-backtest.md && git commit -m "觀察清單說明頁與回測紀錄"`
