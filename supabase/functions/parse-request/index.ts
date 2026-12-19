// 需求轉換：只把使用者輸入的需求文字送給 OpenAI，回傳公式編號與槽位的規格。
// 不送語料、例句或統計數字。查詢式由網頁依規格組出並檢核，這裡不產生查詢式。
import { PROMPT, FORMULAS } from './prompt.ts';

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
  let text = '';
  try { text = String((await req.json()).request || '').trim(); } catch { return reply({ error: '格式不對' }, 400, origin); }
  if (!text || text.length > 200) return reply({ error: '需求要在 1 到 200 字之間' }, 400, origin);
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MODEL') || 'gpt-4.1-mini',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PROMPT + '\n\n---\n\n' + FORMULAS },
        { role: 'user', content: text },
      ],
    }),
  });
  if (!r.ok) return reply({ error: `AI 服務回應錯誤（${r.status}）` }, 502, origin);
  try {
    const out = await r.json();
    const spec = JSON.parse(out.choices[0].message.content);
    return reply({ spec }, 200, origin);
  } catch {
    return reply({ error: 'AI 回覆不是可讀的格式' }, 502, origin);
  }
});
