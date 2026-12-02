# 원본 캐릭터 PNG(흰 배경)를 투명 배경 스프라이트로 바꾼다.
# 사용법: python3 tools/make_sprites.py . runner/assets
import sys
from PIL import Image, ImageDraw, ImageChops
import numpy as np
names = {
 '1795270705284.png':'kung_1','1795270728343.png':'kung_2','1795270750168.png':'kung_3',
 '1795270769375.png':'kung_4','1795270788896.png':'kung_5','1795272120403.png':'nodeok_1',
 '1795270895069.png':'nodeok_2','1795270916212.png':'nodeok_3','1795270938521.png':'nodeok_4',
 '1795270967239.png':'nodeok_5','1795271733147.png':'fusion'}
src, out = sys.argv[1], sys.argv[2]
for f, n in names.items():
    im = Image.open(f'{src}/{f}').convert('RGBA')
    a = np.asarray(im).astype(int)
    white = (a[:,:,:3].min(axis=2) > 225).astype(np.uint8)*255
    m = Image.fromarray(white, 'L')
    m = Image.fromarray(np.pad(white, 1, constant_values=255), 'L').copy()
    ImageDraw.floodfill(m, (0,0), 128)
    bg = (np.asarray(m)[1:-1,1:-1] == 128)
    # grow background by 1px to eat antialias fringe
    g = bg.copy()
    g[1:,:] |= bg[:-1,:]; g[:-1,:] |= bg[1:,:]; g[:,1:] |= bg[:,:-1]; g[:,:-1] |= bg[:,1:]
    fringe = g & ~bg & (a[:,:,:3].min(axis=2) > 190)
    bg |= fringe
    a[bg, 3] = 0
    img = Image.fromarray(a.astype(np.uint8), 'RGBA')
    img = img.crop(img.getbbox())
    w, h = img.size
    for size, tag, rs in ((256,'L',Image.LANCZOS),(72,'S',Image.NEAREST)):
        s = size / max(w, h)
        img.resize((max(1,round(w*s)), max(1,round(h*s))), rs).save(f'{out}/{n}_{tag}.png', optimize=True)
    print(n, img.size)
