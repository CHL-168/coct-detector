// 虛構測試資料（非語料原文）
module.exports=(head,word,hits,seed)=>{const ws=['很','非常','覺得','我們','自己','真的','大家','今天','事情','應該','可能','這樣'];let s=head.replace('W',word).replace('H',hits.toLocaleString())+'\n\n編號\t詞\t總次數\t預期\t共現\t文本數\t分數\n';ws.forEach((w,i)=>{s+=`${i+1}\t${w}\t${(1000-i*50)*3}\t1\t${(seed*7+i*13)%90+6}\t5\t1.0\n`});return s;};
