"""把 capture.js 拍的 PNG 轉成網頁用的 WebP，並寫出圖上編號的位置（guide/marks.js）。
用法：python3 scripts/guide/pack.py 截圖資料夾"""
import glob, json, os, sys
from PIL import Image
src, root = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', '..', 'guide')
meta = {}
for f in sorted(glob.glob(os.path.join(src, 'meta*.json'))): meta.update(json.load(open(f)))
os.makedirs(root, exist_ok=True)
for k in meta:
    im = Image.open(os.path.join(src, k + '.png')).convert('RGB'); im.thumbnail((1800, 4000)); im.save(os.path.join(root, k + '.webp'), quality=82, method=6)
open(os.path.join(root, 'marks.js'), 'w').write('/* 由 scripts/guide 產生：每張圖的寬高與編號位置（%） */\nwindow.GUIDE_SHOTS=' + json.dumps(meta, separators=(',', ':')) + ';\n')
print(len(meta), '張', sum(os.path.getsize(os.path.join(root, k + '.webp')) for k in meta) // 1024, 'KB')
