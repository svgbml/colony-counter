# python train.py 1|2 <folder>     (needs numpy and scikit-learn)
# 1: learns the first forest from s1.*, 2: the second from s2.*. Every plate is judged by a forest that
# never saw a plate of the same species (6 groups of species); the final forest uses all plates.
import sys, json, numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from joblib import Parallel, delayed
stage, D = sys.argv[1], sys.argv[2]
P = json.load(open(f'{D}/s{stage}.json')); W = max(p['width'] for p in P)
A = np.fromfile(f'{D}/s{stage}.f32', np.float32).reshape(-1, W); X, y = np.nan_to_num(A[:, :-1]), A[:, -1]
plate = np.repeat(np.arange(len(P)), [p['n'] for p in P])
species = sorted({p['f'][:4] for p in P}); fold = np.array([species.index(p['f'][:4]) % 6 for p in P])
n = np.array([p['n'] for p in P]); box = np.array([p['boxes'] for p in P])
w = 1 / np.sqrt(np.maximum(box, 10))[plate]; w /= w.mean()   # a full plate should not count 200 times as much as an empty one
TREES, LEAVES = (90, 16) if stage == '1' else (90, 12)
def fit(mask):
    m = HistGradientBoostingClassifier(max_iter=TREES, max_leaf_nodes=LEAVES, learning_rate=0.1, min_samples_leaf=60, l2_regularization=5, early_stopping=False, random_state=0)
    return m.fit(X[mask], y[mask], sample_weight=w[mask])
def export(m):
    r = lambda v: float(f'{v:.4g}'); trees = []
    for (t,) in m._predictors:
        N = t.nodes; tr = []; idx = {}
        for i, q in enumerate(N):
            if not q['is_leaf']: idx[i] = len(idx)
        ref = lambda i: r(N[i]['value']) if N[i]['is_leaf'] else [idx[i]]
        for i in idx:
            q = N[i]; kid = [ref(q['left']), ref(q['right'])]
            tr.append([int(q['feature_idx']), r(q['num_threshold'])] + kid)
        trees.append(tr if tr else [r(N[0]['value'])])
    # nested: [feature, limit, left, right]; a leaf is a number
    def nest(tr, v): return v if not isinstance(v, list) else tr[v[0]][:2] + [nest(tr, tr[v[0]][2]), nest(tr, tr[v[0]][3])]
    return {'start': r(m._baseline_prediction.item()), 'trees': [nest(t, [0]) if isinstance(t[0], list) else t[0] for t in trees]}
ms = Parallel(n_jobs=4)(delayed(fit)(fold[plate] != k if k < 6 else np.ones(len(y), bool)) for k in range(7))
p = np.zeros(len(y))
for k in range(6): p[fold[plate] == k] = ms[k].predict_proba(X[fold[plate] == k])[:, 1]
json.dump({'fold': fold.tolist(), 'models': [export(m) for m in ms[:6]]}, open(f'{D}/folds{stage}.json', 'w'))
json.dump(export(ms[6]), open(f'{D}/final{stage}.json', 'w'), separators=(',', ':'))
np.save(f'{D}/p{stage}.npy', p)
for t in (.3, .4, .5, .6):
    c = np.bincount(plate, p > t, len(P)); tp = np.bincount(plate, (p > t) & (y > .5), len(P)); e = np.abs(c - box) / box; mid = (box >= 15) & (box <= 300)
    print(f'cut {t}: median error {np.median(e):.1%}, 15-300 colonies: {np.median(e[mid]):.1%}, within 10% {np.mean(e[mid] <= .1):.0%}, within 25% {np.mean(e[mid] <= .25):.0%}; precision {tp.sum() / c.sum():.3f} recall {tp.sum() / box.sum():.3f}; mean F1 {np.mean(2 * tp / (c + box)):.3f}')
c = np.bincount(plate, p > .5, len(P)); tp = np.bincount(plate, (p > .5) & (y > .5), len(P)); f1 = 2 * tp / (c + box)
print(' '.join(f'{s}:{np.mean([f1[i] for i, q in enumerate(P) if q["f"][:4] == s]):.2f}' for s in species))
print([(P[i]['f'], int(c[i]), int(box[i]), int(tp[i])) for i in np.argsort(f1)[:25]])
