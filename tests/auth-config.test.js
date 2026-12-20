/* 登入閘門改由明確設定控制，不再用 .github.io 網域後綴判斷。 */
const fs = require('fs'), path = require('path'), A = require('assert'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let n = 0; const t = (m, f) => { f(); n++; console.log('ok', m); };

t('auth.js 不再用 github.io 後綴決定是否登入', () => {
  const src = read('auth.js');
  A(!/github\.io/.test(src));
  A(src.includes('AUTH_REQUIRED'));
  A(src.includes('PUBLIC_DEMO_MODE'));
  A(src.includes('COCT_CONFIG'));
});

t('config.js 明確開放首頁示範、不強制登入', () => {
  const ctx = { window: {} };
  vm.runInNewContext(read('config.js'), ctx);
  A.equal(ctx.window.COCT_CONFIG.AUTH_REQUIRED, false);
  A.equal(ctx.window.COCT_CONFIG.PUBLIC_DEMO_MODE, true);
});

t('首頁載入 config.js，評測頁改為必須登入', () => {
  A(read('index.html').includes('config.js'));
  const ev = read('scripts/eval/index.html');
  A(ev.includes('AUTH_REQUIRED: true'));
  A(ev.includes('PUBLIC_DEMO_MODE: false'));
  A(ev.includes('data-auth="required"'));
});

console.log(n, 'tests passed');
