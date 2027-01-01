"""Who talks to whom, from the packets that `npm run blind:real` captured and nothing else. python3 analyze.py <folder>

Sixteen looks at the traffic: when each phone does something nobody else is doing (by the minute, and by packets that are
not on the timetable), and whether two phones are late together by milliseconds. Each look gives every pair a score. The true
pairs are compared with 10,000 pairings at random, and the last line pays for having looked sixteen times.
"""
import json, sys
import numpy as np
from scipy import stats

O = sys.argv[1]
N, MINUTE, PERIOD, WRITE, READ, HELLO = 32, .1, 2.0, 1203, 337, 164   # bytes: both are fixed by the protocol
rng = np.random.default_rng(1)
Q = np.array(json.load(open(f'{O}/pairs.json'))); OF = np.empty(N, int); OF[Q[0::2]], OF[Q[1::2]] = Q[1::2], Q[0::2]
DRAWS = [rng.permutation(N) for _ in range(10000)]
net = np.loadtxt(f'{O}/net.txt', dtype=[('t', 'f8'), ('run', 'i4'), ('p', 'i4'), ('port', 'i4'), ('n', 'i4')])
both, scores = [], []

def standard(S):
    S = S + S.T; np.fill_diagonal(S, np.nan); sd = np.nanstd(S)
    return (S - np.nanmean(S)) / sd if sd > 1e-12 else np.where(np.isnan(S), np.nan, 0.0)
def pairs(Z, q): return Z[q[0::2], q[1::2]].mean()
def found(Z):
    hit = 0
    for u in range(N):
        r = np.where(np.isnan(Z[u]), -np.inf, Z[u]); hit += (r[OF[u]] == r.max()) / np.sum(r == r.max())
    return 100 * hit / N

for run, name in zip((1, 2), open(f'{O}/modes').read().split()):
    a = net[net['run'] == run]
    w = np.floor((a['t'] + 1.0) / PERIOD).astype(int); w -= w[a['n'] == WRITE].min() + 3      # the first three: still starting
    a, w = a[w >= 0], w[w >= 0]; W = w[a['n'] == WRITE].max() + 1
    per = {k: np.zeros((N, W), int) for k in (WRITE, READ)}
    for k in per: s = a['n'] == k; np.add.at(per[k], (a['p'][s], w[s]), 1)
    extra = ~np.isin(a['n'], (WRITE, READ, HELLO))
    print(f"\n== {name}: {len(a)} packets, {W} wake-ups of {N} phones. Writes in each: {np.unique(per[WRITE])}, reads: {np.unique(per[READ])}, other packets: {extra.sum()}")
    late = {}
    for k, off in ((WRITE, -.5), (READ, .4)):
        s = a['n'] == k; x = a[s]; d = x['t'] - off; d = (d - np.round(d / PERIOD) * PERIOD) * 1000; o = np.argsort(-x['t'])
        m = np.full((N, W), np.nan); m[x['p'][o], w[s][o]] = d[o]; late[k] = m
        print(f"   {'write' if k == WRITE else 'read '} leaves {np.nanmedian(m):.1f} ms after its time (99 in 100 before {np.nanpercentile(m, 99):.0f})")
    looks, t0 = {}, a['t'].min(); t0 -= t0 % PERIOD; M = int((a['t'].max() - t0) / MINUTE) + 2; slot = ((a['t'] - t0) / MINUTE).astype(int)
    busy = np.zeros((N, M), bool); busy[a['p'], slot] = True; busy &= busy.mean(0) < .5; busy[:, 1:] &= ~busy[:, :-1].copy()
    more = np.zeros((N, M), bool); more[a['p'][extra], slot[extra]] = True
    for label, ev in (('alone', busy), ('packets', more)):
        for k in range(6):
            tau, held = (2, 10, 25)[k % 3], k > 2; f = np.zeros((N, M)); now = np.zeros(N); wait = np.zeros(N); fade = np.exp(-1 / tau)
            for t in range(M):
                now *= fade
                if held and t % 20 == 4: now += wait; wait[:] = 0                                # the answer comes after a wake-up
                f[:, t] = now
                if held: wait += ev[:, t]
                else: now += ev[:, t]
            S = np.zeros((N, N)); n = ev.sum(1); c = ev.sum(0)
            for u in range(N):
                cu = c - ev[u]; tot = cu.sum()
                if not tot: continue
                mu = (f[u] * cu).sum() / tot; sd = np.sqrt(max((f[u] ** 2 * cu).sum() / tot - mu ** 2, 0))
                for v in range(N):
                    if v != u and n[v] and sd > 1e-9: S[u, v] = (f[u][ev[v]].sum() - n[v] * mu) / (sd * np.sqrt(n[v]))
            looks[f"{label}, answers in {tau} min{' from the wake-up' if held else ''}"] = standard(S)
    for k, m in late.items():
        r = m - np.nanmedian(m, axis=0); r = np.nan_to_num(stats.rankdata(r, axis=1, nan_policy='omit')); r -= r.mean(1)[:, None]; r /= r.std(1)[:, None]
        nm = 'write' if k == WRITE else 'read'
        looks[f'{nm} late together'] = standard(r @ r.T / W); looks[f'{nm} late, then the other'] = standard(r[:, :-1] @ r[:, 1:].T / W)
    true = Q; T = np.array([pairs(Z, true) for Z in looks.values()]); null = np.array([[pairs(Z, q) for Z in looks.values()] for q in DRAWS])
    for (label, Z), x, col in zip(looks.items(), T, null.T):
        print(f'   {label:42s} found {found(Z):5.1f} %   p = {(1 + np.sum(col >= x - 1e-12)) / 10001:.4f}')
    sd = np.where(null.std(0) > 1e-12, null.std(0), np.inf); best = (null / sd).max(1)
    print(f'   PAID FOR {len(T)} LOOKS: p = {(1 + np.sum(best >= (T / sd).max() - 1e-12)) / 10001:.4f}   best look found {max(found(Z) for Z in looks.values()):.1f} %, chance {100 / (N - 1):.1f} %')
    both.append((looks, null)); scores.append(T)
if open(f'{O}/modes').read().split() == ['one', 'one']:
    print('\n== the two halves together, one look at a time')
    for i, label in enumerate(looks): print(f"   {label:42s} p = {(1 + np.sum((both[0][1][:, i] + both[1][1][:, i]) >= scores[0][i] + scores[1][i] - 1e-12)) / 10001:.4f}")
