// 評分：比對 AI 預測與評測集的標準答案。用法：node coct/ai/score.js 預測檔.jsonl
// 預測檔每行：{"id":"c01","spec":{...}}。只比對 expected 有列出的欄位。
const fs = require('fs');
const path = require('path');
const O = require('../../engine.js');
const dir = __dirname;
const cases = fs.readFileSync(path.join(dir, 'eval_set.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const file = process.argv[2];
if (!file) { console.log('用法：node coct/ai/score.js 預測檔.jsonl'); process.exit(0); }
const preds = new Map(fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((p) => [p.id, p.spec || {}]));
const norm = (v) => (v === undefined || v === '' ? null : v);
/* 槽位比對不計鍵的順序 */
const canon = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const stats = {}; let validOk = 0; const fails = [];
for (const c of cases) {
  const spec = { ...(preds.get(c.id) || {}) };
  if (spec.formula) Object.assign(spec, O.tidySlots(spec.formula, spec.slots, spec)); // 與網頁相同的槽位整理
  const v = O.validateSpec(spec);
  if (v.ok === c.expected_valid) validOk++; else fails.push([c.id, 'valid', c.expected_valid, v.ok, v.errors.join('；')]);
  /* 公式：有選公式時，本機要能組出合格查詢式；F9 或不屬於任何公式時應為 null */
  if (spec.formula != null) { const f = O.formulaQuery(spec.formula, spec.slots || {}); stats.formula_valid = stats.formula_valid || { ok: 0, n: 0 }; stats.formula_valid.n++; if (f.ok) stats.formula_valid.ok++; else fails.push([c.id, 'formula_valid', true, false, f.errors.join('；')]); }
  for (const [k, want] of Object.entries(c.expected)) {
    if (k === 'intent' && c.ambiguous) continue; // 模糊句的意圖由 AI 猜，只要求有待確認的白話
    stats[k] = stats[k] || { ok: 0, n: 0 };
    stats[k].n++;
    const got = norm(spec[k]);
    if (JSON.stringify(canon(got)) === JSON.stringify(canon(norm(want)))) stats[k].ok++;
    else fails.push([c.id, k, want, got]);
  }
  if (c.ambiguous) {
    stats.needs_confirmation = stats.needs_confirmation || { ok: 0, n: 0 };
    stats.needs_confirmation.n++;
    if (Array.isArray(spec.needs_confirmation) && spec.needs_confirmation.length) stats.needs_confirmation.ok++;
    else fails.push([c.id, 'needs_confirmation', '非空', spec.needs_confirmation]);
  }
}
console.log(`案例 ${cases.length}；規格可通過驗證 ${validOk}/${cases.length}`);
for (const [k, s] of Object.entries(stats)) console.log(`${k}: ${s.ok}/${s.n}`);
if (fails.length) { console.log(`失敗 ${fails.length} 項：`); for (const f of fails) console.log(' ', JSON.stringify(f)); }
