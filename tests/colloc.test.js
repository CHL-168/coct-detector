const vm=require('vm'),fs=require('fs'),dir=process.argv[2],mk=require('./mk.js');
const ctx={console};ctx.globalThis=ctx;vm.createContext(ctx);
for(const f of['tbcl.js','engine.js'])vm.runInContext(fs.readFileSync(dir+'/'+f,'utf8'),ctx);
const O=ctx.Obs;let fail=0;const eq=(n,g,e)=>{if(JSON.stringify(g)!==JSON.stringify(e)){fail++;console.log('✗',n,'得到',JSON.stringify(g),'應為',JSON.stringify(e))}else console.log('✓',n)};
const simple='您的查詢 “W” 傳回 H 筆結果', cqp='您的查詢 “[word="W"]” 傳回 H 筆結果', cqpPos='您的查詢 “[word="W" & pos="VE"]” 傳回 H 筆結果';
eq('簡單查詢取詞',O.parseColloc(mk(simple,'以為',1234,1)).word,'以為');
eq('CQP 查詢取詞',O.parseColloc(mk(cqp,'以為',1234,1)).word,'以為');
eq('CQP 加詞類取詞',O.parseColloc(mk(cqpPos,'認為',5678,2)).word,'認為');
eq('次數',O.parseColloc(mk(simple,'以為',12345,1)).hits,12345);
let ok=true;try{O.fromPasted(['以為','認為'],'書面語2026',mk(cqp,'以為',1234,1),mk(cqp,'認為',5678,2))}catch(e){ok=e.message}
eq('CQP 檔案可比較',ok,true);
let sw;try{O.fromPasted(['以為','認為'],'書面語2026',mk(simple,'認為',1234,1),mk(simple,'以為',5678,2));sw='沒擋'}catch(e){sw='擋下'}
eq('放錯格要擋下',sw,'擋下');
console.log(fail?fail+' 項失敗':'全部通過');process.exit(fail?1:0);
