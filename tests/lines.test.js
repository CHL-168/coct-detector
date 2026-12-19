const vm=require('vm'),fs=require('fs'),dir=process.argv[2];const ctx={console};ctx.globalThis=ctx;vm.createContext(ctx);
for(const f of['tbcl.js','engine.js'])vm.runInContext(fs.readFileSync(dir+'/'+f,'utf8'),ctx);
const O=ctx.Obs;let fail=0;const ok=(n,c)=>{if(!c){fail++;console.log('✗',n)}else console.log('✓',n)};
const d={words:['高興','快樂']},slot={id:'slot-degree',words:[{w:'很'},{w:'非常'}]},part={id:'partners-x',words:[]};
const has=(r,i,s)=>(r.lines[i]||[]).some(x=>x.includes(s));
// 自編示例句，非語料
let r=O.lineIssues(d,slot,'他今天很高興地回家去了。\n祝你生日快樂，也祝你家人身體健康。',[]);
ok('Q2 沒有要觀察的搭配',has(r,1,'沒有這題要觀察'));ok('正常句無提醒',r.lines[0].length===0);
r=O.lineIssues(d,part,'快樂快樂，大家今天都要開開心心的過日子。',[]);ok('Q4 片段連在一起',has(r,0,'不只一次'));
r=O.lineIssues(d,part,'很快樂。',[]);ok('Q7 語境太少',has(r,0,'太短'));
r=O.lineIssues(d,part,'他聽到這個消息以後非常高興。',['他聽到這個消息以後非常高興。']);ok('Q11 重複使用',has(r,0,'其他題也用了'));
r=O.lineIssues(d,part,'他聽到這個消息以後非常高興。',[]);ok('Q12 只有一個詞',r.card.length===1&&r.card[0].includes('快樂'));
r=O.lineIssues(d,part,'他聽到這個消息以後非常高興。\n希望大家每天都過得健康快樂。',[]);ok('兩詞都有不提醒',r.card.length===0);
ok('片段前後各10字',O.snippet('一二三四五六七八九十甲乙丙他聽到消息很高興，大家也一起跟著拍手叫好了呢',['高興','快樂'])==='…十甲乙丙他聽到消息很高興，大家也一起跟著拍手…');
const pr=O.aiPrompt({words:['高興','快樂'],corpora:[]},[{id:'slot-degree',title:'t',teach:[],ask:{see:'a',compare:'b',infer:'c',test:'d'},grammar:[],words:[]}],[],3,{'slot-degree':'一二三四五六七八九十甲乙丙他聽到消息很高興，大家也一起跟著拍手叫好了呢'});
ok('提示詞含片段不含整句',pr.includes('例 1：…十甲乙丙')&&!pr.includes('一二三四五六七'));ok('提示詞含規則',pr.includes('不必湊數')&&pr.includes('不同題組不要用同一句'));
console.log(fail?fail+' 項失敗':'全部通過');process.exit(fail?1:0);
