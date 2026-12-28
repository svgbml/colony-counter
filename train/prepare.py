# python prepare.py <folder>    reads <folder>/raw (the unpacked dataset), writes <folder>/im/*.rgba and <folder>/gt.json
import json, os, sys, numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
D = sys.argv[1]
def turn(b, k, w, h):
    x, y, bw, bh = b
    return {'0': (x, y, bw, bh), '90': (w - y - bh, x, bh, bw), '270': (y, h - x - bw, bh, bw), '180': (w - x - bw, h - y - bh, bw, bh)}[k]
def one(job):
    name, boxes = job
    im = Image.open(f'{D}/raw/{name}').convert('RGB'); k = min(1, 1600 / max(im.size))
    im = im.resize((round(im.size[0] * k), round(im.size[1] * k)), Image.LANCZOS); w, h = im.size
    open(f'{D}/im/{name[:-4]}.rgba', 'wb').write(im.convert('RGBA').tobytes())
    boxes = [[v * k for v in b] for b in boxes]
    I = np.pad(np.asarray(im).mean(2).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    def total(x0, y0, x1, y1):
        x0, x1 = np.clip([x0, x1], 0, w).astype(int); y0, y1 = np.clip([y0, y1], 0, h).astype(int)
        return I[y1, x1] - I[y0, x1] - I[y1, x0] + I[y0, x0], (x1 - x0) * (y1 - y0)
    share = {}
    for t in ('0', '90', '180', '270'):
        c = []
        for b in boxes:
            x, y, bw, bh = turn(b, t, w, h)
            s, n = total(x + bw * .25, y + bh * .25, x + bw * .75, y + bh * .75); S, N = total(x - bw * .15, y - bh * .15, x + bw * 1.15, y + bh * 1.15)
            if n > 0 and N > n: c.append(s / n - (S - s) / (N - n) > 4)
        share[t] = np.mean(c) if c else 0
    best = max(share, key=share.get)
    if share[best] <= share['0'] + .25: best = '0'
    return {'f': name[:-4], 'w': w, 'h': h, 'turned': int(best), 'b': [[round(float(v), 1) for v in turn(b, best, w, h)] for b in boxes]}
if __name__ == '__main__':
    os.makedirs(f'{D}/im', exist_ok=True); j = json.load(open(f'{D}/raw/annot_COCO.json')); by = {}
    for a in j['annotations']: by.setdefault(a['image_id'], []).append(a['bbox'])
    with ProcessPoolExecutor() as ex: r = list(ex.map(one, [(m['file_name'], by.get(m['id'], [])) for m in j['images']]))
    json.dump(r, open(f'{D}/gt.json', 'w')); print(len(r), 'photos,', sum(x['turned'] > 0 for x in r), 'turned')
