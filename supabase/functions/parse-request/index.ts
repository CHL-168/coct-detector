// 需求轉換：只把使用者輸入的需求文字送給 OpenAI，回傳公式編號與槽位的規格。
// 不送語料、例句或統計數字。查詢式由網頁依規格組出並檢核，這裡不產生查詢式。
import { PROMPT, FORMULAS } from './prompt.ts';

// 結構化輸出：每一欄都必填（不適用時為 null），避免 AI 漏掉公式或槽位
const N = (t: unknown) => ({ type: [t, 'null'] });
const E = (vals: (string | null)[]) => ({ type: ['string', 'null'], enum: vals });
const SLOTS = { t: N('string'), t1: N('string'), t2: N('string'), c: N('string'), pat: N('string'), n: N('integer'), min: N('integer'), max: N('integer'), cat: E(['N', 'V', null]), vset: E(['adj', 'verb', null]), nset: E(['common', 'broad', null]), ws: { type: ['array', 'null'], items: { type: 'string' } } };
const SPEC = {
  formula: E(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F10', 'F11', 'F12', 'F13', null]),
  slots: { type: ['object', 'null'], additionalProperties: false, required: Object.keys(SLOTS), properties: SLOTS },
  target: N('string'), target2: N('string'),
  pos_target: E(['adj', 'verb', 'noun', null]),
  relation: { type: 'string', enum: ['next', 'none'] },
  neighbor_pos: E(['noun', null]),
  corpus: { type: 'string', enum: ['書面語2026', '口語2026', 'both'] },
  intent: E(['single', 'compare', 'separate', null]),
  noun_scope: E(['common', 'broad', null]),
  output: { type: 'string', enum: ['frequency_breakdown', 'collocation', 'sentences'] },
  needs_confirmation: { type: 'array', items: { type: 'string' } },
};
const FORMAT = { type: 'json_schema', json_schema: { name: 'coct_spec', strict: true, schema: { type: 'object', additionalProperties: false, required: Object.keys(SPEC), properties: SPEC } } };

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
      response_format: FORMAT,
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
    if (spec.slots) spec.slots = Object.fromEntries(Object.entries(spec.slots).filter(([, v]) => v !== null));
    return reply({ spec }, 200, origin);
  } catch {
    return reply({ error: 'AI 回覆不是可讀的格式' }, 502, origin);
  }
});
