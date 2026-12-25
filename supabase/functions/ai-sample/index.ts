// GitHub Pages 版的 AI 寫作：網頁組好提示詞（AI 歸納、依語料設計提問），這裡轉給 OpenAI，回傳文字。
// 提示詞可能含統計與例句片段；使用者 2026-12-20 決定例句可送 AI（已確認 COCT 使用條款允許）。只限已登入的帳號（verify_jwt）。
const ORIGINS = ['https://chl-168.github.io'];
const cors = (origin: string | null) => ({
  'Access-Control-Allow-Origin': origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});
const reply = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });

// 用量上限：每個帳號每分鐘、每天的呼叫次數。
// 先用 usage_limits / check_usage_limit（見 supabase/migrations/20261220_usage_limits.sql）；
// 若線上尚未套用該遷移，再退回既有 use_quota。查不到額度時一律拒絕。
// 預設：每分鐘 6 次、每天 60 次。可用環境變數 AI_SAMPLE_PER_MIN、AI_SAMPLE_PER_DAY 調整。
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
const PROMPT_MAX = 12000;
const TOKEN_MAX = 3000; /* 歸納要回語義、語用、DDL 四階段等多個欄位，2000 會截斷 JSON */

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: '只接受 POST' }, 405, origin);
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return reply({ error: '尚未設定 OpenAI 金鑰' }, 503, origin);
  const perMin = envInt('AI_SAMPLE_PER_MIN', 6), perDay = envInt('AI_SAMPLE_PER_DAY', 60);
  const ok = await quota(req, 'ai-sample', perMin, perDay);
  if (ok === null) return reply({ error: '暫時無法確認用量，請稍後再試' }, 503, origin);
  if (!ok) return reply({ error: `使用次數已達上限（每分鐘 ${perMin} 次、每天 ${perDay} 次），請稍後再試` }, 429, origin);
  let prompt = '';
  try { prompt = String((await req.json()).prompt || ''); } catch { return reply({ error: '格式不對' }, 400, origin); }
  if (!prompt.trim() || prompt.length > PROMPT_MAX) return reply({ error: `提示詞要在 1 到 ${PROMPT_MAX} 字之間` }, 400, origin);
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MODEL') || 'gpt-4.1-mini',
      temperature: 0.3,
      max_tokens: TOKEN_MAX,
      messages: [
        { role: 'system', content: '你協助台灣的華語教師分析語料與設計教材。一律用繁體中文回答，並嚴格依照使用者指定的輸出格式。' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!r.ok) return reply({ error: `AI 服務回應錯誤（${r.status}）` }, 502, origin);
  try {
    const out = await r.json(); await logTokens(req, 'ai-sample', out); const c = out.choices[0];
    return reply({ text: String(c.message.content || ''), truncated: c.finish_reason === 'length' }, 200, origin);
  } catch {
    return reply({ error: 'AI 回覆不是可讀的格式' }, 502, origin);
  }
});
