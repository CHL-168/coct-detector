# 產生 vendor/cedict.js：python3 -I scripts/build_cedict.py <cedict-json 的 cedict.json> vendor/cedict.js
import json, re, sys
src, out = sys.argv[1], sys.argv[2]
d = json.load(open(src))
TONE = {'a':'āáǎàa','e':'ēéěèe','i':'īíǐìi','o':'ōóǒòo','u':'ūúǔùu','ü':'ǖǘǚǜü'}
def syl(s):
    m = re.match(r'^([A-Za-zü:]+)([1-5])$', s)
    if not m: return s
    w, t = m.group(1).replace('u:', 'ü').replace('v', 'ü'), int(m.group(2))
    lw = w.lower()
    for v in ('a', 'e'):
        if v in lw: i = lw.index(v); break
    else:
        i = lw.rfind('o') if 'ou' in lw else max((lw.rfind(c) for c in 'aeiouü'), default=-1)
    if i < 0: return w
    c = TONE[lw[i]][t - 1]
    if w[i].isupper(): c = c.upper()
    return w[:i] + c + w[i + 1:]
def py(p): return ' '.join(syl(x) for x in p.split())
BAD = re.compile(r'^(variant of|old variant of|archaic variant of|Japanese variant of|erroneous variant of|surname |see |CL:|used in |abbr\. for |\(old\) variant|Taiwan pr\.|also pr\.|\(Tw\) variant)', re.I)
G = {}
for e in d:
    w = e['traditional']
    if not (1 <= len(w) <= 4) or not re.fullmatch(r'[\u3400-\u9fff\uf900-\ufaff]+', w): continue
    if e['pinyin'][:1].isupper() and len(w) > 1: continue  # 專有名詞（人名、地名）不收
    senses = [s for s in e['english'] if not BAD.match(s)]
    senses = [re.sub(r'\s*\[[^\]]*\]', '', s).strip() for s in senses]
    senses = [s for s in senses if s and len(s) <= 70]
    if not senses: continue
    g = '; '.join(senses[:2])
    if len(g) > 80: g = g[:78].rsplit(' ', 1)[0] + '…'
    p = py(e['pinyin'])
    if w in G:
        if p.lower() == G[w][0].lower() or len(G[w][1]) > 40: continue
        G[w] = (G[w][0] + ' / ' + p, G[w][1] + ' | ' + g)
        continue
    G[w] = (p, g)
js = '/* 英文簡譯：取自 CC-CEDICT（https://cc-cedict.org/ ，經 cedict-json 1.3.20251213），授權 CC BY-SA 4.0。\n   只收 1–4 字的繁體詞，每詞最多兩個義項，已略去異體字說明。依 CC BY-SA 4.0，本檔以相同授權提供。 */\n'
js += 'globalThis.CEDICT=' + json.dumps({w: p + '\t' + g for w, (p, g) in G.items()}, ensure_ascii=False, separators=(',', ':')) + ';\n'
open(out, 'w').write(js)
print(len(G), 'words', len(js.encode()) // 1024, 'KB')
