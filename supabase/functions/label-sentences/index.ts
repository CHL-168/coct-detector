// AI 逐句固定標籤：觀察清單的「標」類面向（評價傾向、虛詞功能、用法分群）。
// 一次一個面向、每詞最多 20 句；AI 只能從網頁給的標籤中選一個，網頁再自己統計比例。句子不改寫、不保存。
const PROMPT = `你協助華語教師標記語料例句。任務：替每一個句子，從給定的標籤中選出最符合「目標詞在這個句子裡的用法」的一個。
原則：
1. 以臺灣華語和 COCT 語料的實際用法為準，不得引用 HSK 或其他考試的分類。
2. 只看目標詞在這一句的用法，不要猜作者的立場；〔…〕和「…」表示刪節。
3. 看不出來或都不符合時，選最後一個標籤（通常是「其他」或「中性」）。
4. 每一句都要回答，只能用給定的標籤，id 照抄。
輸入格式：第一行是觀察面向，第二行是可選的標籤；接著依目標詞分段，〈詞〉下一行一句，每行是「id 句子」。`;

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
// 預設每分鐘 6 次、每天 60 次；可用 LABEL_SENTENCES_PER_MIN、LABEL_SENTENCES_PER_DAY 調整。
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

function compact(dim: string, labels: string[], words: string[], sentences: any[]) {
  const out = [`面向：${dim}`, `標籤：${labels.join('｜')}`];
  for (const w of words) { const ws = sentences.filter((s) => s.w === w); if (ws.length) out.push('', `〈${w}〉`, ...ws.map((s) => `${s.id} ${s.t}`)); }
  return out.join('\n');
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: '只接受 POST' }, 405, origin);
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return reply({ error: '尚未設定 OpenAI 金鑰' }, 503, origin);
  const perMin = envInt('LABEL_SENTENCES_PER_MIN', 6), perDay = envInt('LABEL_SENTENCES_PER_DAY', 60);
  const ok = await quota(req, 'label-sentences', perMin, perDay);
  if (ok === null) return reply({ error: '暫時無法確認用量，請稍後再試' }, 503, origin);
  if (!ok) return reply({ error: `使用次數已達上限（每分鐘 ${perMin} 次、每天 ${perDay} 次），請稍後再試` }, 429, origin);
  let b: any;
  try { b = await req.json(); } catch { return reply({ error: '格式不對' }, 400, origin); }
  const dim = str(b.dim, 8) ? b.dim : '';
  const words = Array.isArray(b.words) ? b.words.filter((w: unknown) => str(w, 6)).slice(0, 2) : [];
  const labels = Array.isArray(b.labels) ? [...new Set(b.labels.filter((l: unknown) => str(l, 12)))].slice(0, 8) as string[] : [];
  const sentences = Array.isArray(b.sentences) ? b.sentences.filter((s: any) => s && str(s.id, 8) && words.includes(s.w) && str(s.t, 80)).slice(0, 40).map((s: any) => ({ id: s.id, w: s.w, t: s.t })) : [];
  if (!dim || !words.length || labels.length < 2 || !sentences.length) return reply({ error: '沒有可標記的句子' }, 400, origin);
  const FORMAT = { type: 'json_schema', json_schema: { name: 'labels', strict: true, schema: { type: 'object', additionalProperties: false, required: ['labels'], properties: { labels: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'label'], properties: { id: { type: 'string' }, label: { type: 'string', enum: labels } } } } } } } };
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MODEL') || 'gpt-4.1-mini',
      temperature: 0,
      response_format: FORMAT,
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: compact(dim, labels, words, sentences) }],
    }),
  });
  if (!r.ok) return reply({ error: `AI 服務回應錯誤（${r.status}）` }, 502, origin);
  try {
    const out = await r.json(); await logTokens(req, 'label-sentences', out); const ids = new Set(sentences.map((s: any) => s.id));
    const got = JSON.parse(out.choices[0].message.content).labels.filter((x: any) => x && ids.has(x.id) && labels.includes(x.label)).map((x: any) => ({ id: x.id, label: x.label }));
    return reply({ labels: got }, 200, origin);
  } catch {
    return reply({ error: 'AI 回覆不是可讀的格式' }, 502, origin);
  }
});
