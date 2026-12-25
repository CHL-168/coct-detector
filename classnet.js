/* 線上學習單的連線：學生不登入，只用前台公開的 publishable key 呼叫兩個後台函式。
   get_class_sheet(代碼) 讀學習單；submit_class_answer 交答案。學生看不到別人的答案（見 supabase/migrations/20261225_class_sheets.sql）。 */
(function (g) {
  const C = { url: 'https://fdlmkflolqfijbarxrgt.supabase.co', key: 'sb_publishable_vPf4iklK1pg97HEizKo4QA_FlJHGhLP', page: 'https://chl-168.github.io/coct-detector/s.html' };
  const say = (t) => (/too_many_attempts/.test(t) ? '輸錯太多次了，請 10 分鐘後再試。' : /sheet_closed/.test(t) ? '這份學習單已經截止，交不出去了。可以改用「複製我的答案」交給老師。' : /class_full/.test(t) ? '這個班級交的人數已滿，請告訴老師。' : '連不上，請檢查網路後再試一次。');
  async function rpc(fn, body) {
    let r; try { r = await fetch(`${C.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.key }, body: JSON.stringify(body) }); } catch { throw new Error(say('')); }
    const t = await r.text(); if (!r.ok) throw new Error(say(t)); return t ? JSON.parse(t) : null;
  }
  const norm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const api = {
    norm,
    link: (code) => `${C.page}?c=${norm(code)}`,
    get: (code) => rpc('get_class_sheet', { p_code: norm(code) }),
    submit: (code, p) => rpc('submit_class_answer', { p_code: norm(code), p_token: p.token, p_name: p.name, p_answers: p.answers, p_summary: p.summary, p_text: p.text }),
    /* 匯出的單一 HTML 裡用的精簡版（不依賴這個檔案） */
    inline: (code) => `const CLASS={url:${JSON.stringify(C.url)},key:${JSON.stringify(C.key)},code:${JSON.stringify(norm(code))}};async function classSubmit(p){let r;try{r=await fetch(CLASS.url+'/rest/v1/rpc/submit_class_answer',{method:'POST',headers:{'Content-Type':'application/json',apikey:CLASS.key},body:JSON.stringify({p_code:CLASS.code,p_token:p.token,p_name:p.name,p_answers:p.answers,p_summary:p.summary,p_text:p.text})})}catch(e){throw new Error('連不上，請檢查網路後再試一次，或改用「複製我的答案」。')}if(!r.ok){const t=await r.text();throw new Error(/sheet_closed/.test(t)?'這份學習單已經截止，交不出去了。可以改用「複製我的答案」交給老師。':/class_full/.test(t)?'這個班級交的人數已滿，請告訴老師。':'沒有交出去，請再試一次，或改用「複製我的答案」。')}return r.json()}`,
  };
  g.ClassNet = api; if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
