// 例句挑選：網頁先在本機把 COCT 例句檔縮小成候選句（最多 160 句），這裡請 OpenAI 依學習單每一題挑句子。
// 使用者 2026-12-20 決定例句可送 AI 篩選（已確認 COCT 使用條款允許）。AI 只回傳句子編號與理由，不改寫句子；網頁用原句放入學習單。
const PROMPT = `你協助華語教師為「資料驅動學習（DDL）」學習單挑選語料例句。學生要從例句中自己發現兩個近義詞的差別。
輸入依題目分段：第一行是比較的詞與學生的 TBCL 級別；每一題以「【題目】」開頭，寫出要學生觀察的問題和每個目標詞要挑幾句（n），接著依目標詞列出候選句，每行是「句子編號 句子」。
請依每一題，為每個目標詞各挑最多 n 句，最適合的排在前面（前面的句子給學生觀察，最後 3 句用來驗證學生歸納的規則），原則：
1. 句子能清楚呈現這一題要觀察的現象（例如觀察詞緊接在目標詞旁邊、意思明確）。
2. 句子自成一句、不靠上下文就看得懂；〔…〕表示刪節，越少越好。
3. 用詞盡量在學生級別以內，句子不要太長。
4. 避開性、暴力、歧視等不適合課堂的內容，也避開需要專門背景知識的句子。
5. 兩個詞的句子情境盡量相近，方便學生對照。
6. 同一題的句子合起來，要能讓學生自己看出這一題的規律；不要都是同一種說法。
只能從候選句中挑，不得改寫、合併或新增句子。沒有合適的句子就不要挑。
reason 用繁體中文，一句話說明為什麼這句適合（20 字以內）。`;
const FORMAT = { type: 'json_schema', json_schema: { name: 'picks', strict: true, schema: { type: 'object', additionalProperties: false, required: ['picks'], properties: { picks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'reason'], properties: { id: { type: 'string' }, reason: { type: 'string' } } } } } } } };

const ORIGINS = ['https://chl-168.github.io'];
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
const str = (x: unknown, n: number) => typeof x === 'string' && x.length > 0 && x.length <= n;

// 用量上限：每個帳號每分鐘、每天的呼叫次數。先用 check_usage_limit，尚未套用時退回 use_quota。
// 預設每分鐘 5 次、每天 40 次；可用 SELECT_EXAMPLES_PER_MIN、SELECT_EXAMPLES_PER_DAY 調整。
async function quota(req: Request, fn: string, perMin: number, perDay: number): Promise<boolean | null> {
  const headers = { apikey: req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '', Authorization: req.headers.get('Authorization') || '', 'Content-Type': 'application/json' };
  const base = Deno.env.get('SUPABASE_URL') || '';
  const call = async (rpc: string, body: unknown) => {
    const r = await fetch(`${base}/rest/v1/rpc/${rpc}`, { method: 'POST', headers, body: JSON.stringify(body) });
    if (r.status === 404) return { missing: true, ok: false, value: null as boolean | null };
    if (!r.ok) return { missing: false, ok: false, value: null as boolean | null };
    return { missing: false, ok: true, value: (await r.json()) === true };
  };
  try {
    const primary = await call('check_usage_limit', { p_fn: fn, p_per_min: perMin, p_per_day: perDay });
    if (primary.ok) return primary.value;
    if (!primary.missing) return null;
    const fallback = await call('use_quota', { p_fn: fn, p_per_min: perMin, p_per_day: perDay });
    return fallback.ok ? fallback.value : null;
  } catch { return null; }
}
// token 用量紀錄：只記數字（輸入、快取、輸出），不記內容。記錄失敗不影響回覆。
async function logTokens(req: Request, fn: string, out: any) {
  const u = out && out.usage; if (!u) return;
  try {
    await fetch(`${Deno.env.get('SUPABASE_URL') || ''}/rest/v1/rpc/log_ai_tokens`, { method: 'POST', headers: { apikey: req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '', Authorization: req.headers.get('Authorization') || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_fn: fn, p_model: String(out.model || ''), p_in: u.prompt_tokens | 0, p_cached: (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) | 0, p_out: u.completion_tokens | 0 }) });
  } catch { /* 略過 */ }
}
const envInt = (name: string, fallback: number) => { const n = Number(Deno.env.get(name)); return Number.isInteger(n) && n > 0 ? n : fallback; };

// 送給 OpenAI 的輸入用分段純文字，比 JSON 省下重複的欄位名稱和題目 id（在測試資料上，輸入字數約少六成）。
function compact(words: string[], level: number, points: any[], sentences: any[]) {
  const out = [`比較：${words.join('、')}｜學生 TBCL 第 ${level} 級`];
  for (const p of points) {
    const mine = sentences.filter((s) => s.point === p.id); if (!mine.length) continue;
    out.push('', `【${p.title}】${p.ask ? `觀察：${p.ask}｜` : ''}每詞 n=${p.n}`);
    for (const w of words) { const ws = mine.filter((s) => s.word === w); if (ws.length) out.push(`〈${w}〉`, ...ws.map((s) => `${s.id} ${s.t}`)); }
  }
  return out.join('\n');
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: '只接受 POST' }, 405, origin);
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return reply({ error: '尚未設定 OpenAI 金鑰' }, 503, origin);
  const perMin = envInt('SELECT_EXAMPLES_PER_MIN', 5), perDay = envInt('SELECT_EXAMPLES_PER_DAY', 40);
  const ok = await quota(req, 'select-examples', perMin, perDay);
  if (ok === null) return reply({ error: '暫時無法確認用量，請稍後再試' }, 503, origin);
  if (!ok) return reply({ error: `使用次數已達上限（每分鐘 ${perMin} 次、每天 ${perDay} 次），請稍後再試` }, 429, origin);
  let b: any;
  try { b = await req.json(); } catch { return reply({ error: '格式不對' }, 400, origin); }
  const words = Array.isArray(b.words) ? b.words.filter((w: unknown) => str(w, 6)).slice(0, 2) : [];
  const points = Array.isArray(b.points) ? b.points.filter((p: any) => p && str(p.id, 40) && str(p.title, 120)).slice(0, 20).map((p: any) => ({ id: p.id, title: p.title, ask: str(p.ask, 200) ? p.ask : '', n: Number.isInteger(p.n) && p.n >= 1 && p.n <= 14 ? p.n : 3 })) : [];
  const sentences = Array.isArray(b.sentences) ? b.sentences.filter((s: any) => s && str(s.id, 10) && str(s.point, 40) && str(s.word, 6) && str(s.t, 80)).slice(0, 200).map((s: any) => ({ id: s.id, point: s.point, word: s.word, t: s.t })) : [];
  if (!words.length || !points.length || !sentences.length) return reply({ error: '沒有可挑選的句子' }, 400, origin);
  const level = Number.isInteger(b.level) && b.level >= 1 && b.level <= 7 ? b.level : 3;
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MODEL') || 'gpt-4.1-mini',
      temperature: 0,
      response_format: FORMAT,
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: compact(words, level, points, sentences) }],
    }),
  });
  if (!r.ok) return reply({ error: `AI 服務回應錯誤（${r.status}）` }, 502, origin);
  try {
    const out = await r.json(); await logTokens(req, 'select-examples', out); const ids = new Set(sentences.map((s: any) => s.id));
    const picks = JSON.parse(out.choices[0].message.content).picks.filter((p: any) => ids.has(p.id)).map((p: any) => ({ id: p.id, reason: String(p.reason || '').slice(0, 60) }));
    return reply({ picks }, 200, origin);
  } catch {
    return reply({ error: 'AI 回覆不是可讀的格式' }, 502, origin);
  }
});
