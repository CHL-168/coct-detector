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

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (req.method !== 'POST') return reply({ error: '只接受 POST' }, 405, origin);
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return reply({ error: '尚未設定 OpenAI 金鑰' }, 503, origin);
  let prompt = '';
  try { prompt = String((await req.json()).prompt || ''); } catch { return reply({ error: '格式不對' }, 400, origin); }
  if (!prompt.trim() || prompt.length > 60000) return reply({ error: '提示詞要在 1 到 60000 字之間' }, 400, origin);
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MODEL') || 'gpt-4.1-mini',
      temperature: 0.3,
      max_tokens: 6000,
      messages: [
        { role: 'system', content: '你協助台灣的華語教師分析語料與設計教材。一律用繁體中文回答，並嚴格依照使用者指定的輸出格式。' },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!r.ok) return reply({ error: `AI 服務回應錯誤（${r.status}）` }, 502, origin);
  try {
    const out = await r.json(), c = out.choices[0];
    return reply({ text: String(c.message.content || ''), truncated: c.finish_reason === 'length' }, 200, origin);
  } catch {
    return reply({ error: 'AI 回覆不是可讀的格式' }, 502, origin);
  }
});
