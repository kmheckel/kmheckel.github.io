#!/usr/bin/env python3
"""Build the cell-type rule tables for "grow-fly" from the two public connectomes.

    python3 _tools/grow-fly.py --flywire DIR --malecns DIR --cache DIR     (about 3 minutes)

--flywire DIR  fafb_connections.csv.gz, fafb_classification.csv.gz, fafb_cell_types.csv.gz and
               fafb_neurotransmitter_types.csv.gz from https://zenodo.org/records/23427197
--malecns DIR  body-annotations, body-neurotransmitters and connectome-weights (minconf-0.5)
               feather files of male-cns v1.0, https://male-cns.janelia.org/download/
--cache DIR    where to put the real wirings, which _tools/grow-fly.js compares against
Both datasets are CC BY 4.0. Needs numpy, pandas, pyarrow.

It writes assets/grow-fly/female.bin and male.bin (what the figures download). The gene genome,
assets/grow-fly/genes.bin, comes from _tools/grow-fly-genes.py.

A neuron's "type" is its annotated cell type (male: the matched FlyWire type). A neuron with
none goes in a catch-all type named by super class and sign. A rule is
(sending type, receiving type, same side or crossed): the share of possible pairs that are
connected, and the mean synapses on a connected pair, over pairs with at least 5 synapses.
"""
import argparse, gzip, json, os, struct
import numpy as np, pandas as pd

pd.set_option('future.infer_string', False)

MIN = 5

def female(d):
    f = lambda n: os.path.join(d, n)
    cl = pd.read_csv(f('fafb_classification.csv.gz'), dtype=str).fillna('').set_index('root_id')
    ct = pd.read_csv(f('fafb_cell_types.csv.gz'), dtype=str).fillna('').set_index('root_id')
    nt = pd.read_csv(f('fafb_neurotransmitter_types.csv.gz'), dtype={'root_id': str}).set_index('root_id')
    con = pd.read_csv(f('fafb_connections.csv.gz'), usecols=['pre_root_id', 'post_root_id', 'syn_count'],
                      dtype={'pre_root_id': str, 'post_root_id': str, 'syn_count': np.int32})
    ids = cl.index
    n = len(ids)
    pre = ids.get_indexer(con.pre_root_id); post = ids.get_indexer(con.post_root_id)
    ok = (pre >= 0) & (post >= 0)
    key, inv = np.unique(pre[ok].astype(np.int64) * n + post[ok], return_inverse=True)
    syn = np.bincount(inv, con.syn_count.values[ok]).astype(np.int64)
    m = syn >= MIN
    key, syn = key[m], syn[m]
    typ = ct.primary_type.reindex(ids).fillna('').to_numpy(dtype=object).astype(str)
    sc = cl.super_class.to_numpy(dtype=object).astype(str)
    t = nt.nt_type.reindex(ids).fillna('').to_numpy(dtype=object).astype(str)
    sign = np.where(np.isin(t, ['GABA', 'GLUT']), -1, np.where(t != '', 1, 0))
    sign[(sign == 0) & (sc == 'sensory')] = 1          # fly sensory neurons are mostly cholinergic
    side = (cl.side.to_numpy(dtype=object) == 'right').astype(int)
    klass = cl['class'].to_numpy(dtype=object).astype(str)
    other = (sc == 'sensory') & ~np.isin(klass, ['gustatory', 'visual'])
    return dict(ids=ids.values, n=n, pre=key // n, post=key % n, syn=syn, sign=sign, side=side,
                typ=typ, sc=sc, other=other)

def male(d):
    f = lambda n: os.path.join(d, n)
    a = pd.read_feather(f('body-annotations-male-cns-v1.0-minconf-0.5.feather'))
    nt = pd.read_feather(f('body-neurotransmitters-male-cns-v1.0.feather'))
    w = pd.read_feather(f('connectome-weights-male-cns-v1.0-minconf-0.5.feather'))
    idc = 'bodyId' if 'bodyId' in a else 'body'
    s = lambda c: np.array(a[c].astype(object).where(a[c].notna(), '').tolist(), dtype=str)
    scol = 'superclass' if 'superclass' in a else 'super_class'
    a = a[s(scol) != ''].sort_values(idc)
    ids = pd.Index(a[idc].values)
    n = len(ids)
    w = w[w.weight >= MIN]
    pre = ids.get_indexer(w.body_pre); post = ids.get_indexer(w.body_post)
    ok = (pre >= 0) & (post >= 0)
    syn = w.weight.values[ok].astype(np.int64)
    o = np.argsort(pre[ok].astype(np.int64) * n + post[ok])
    pre, post, syn = pre[ok][o], post[ok][o], syn[o]
    nti = nt.set_index('body' if 'body' in nt else 'bodyId')
    t = np.array(nti.consensus_nt.astype(object).reindex(ids).fillna('').tolist(), dtype=str)
    t = np.char.lower(t)
    s = lambda c: np.array(a[c].astype(object).where(a[c].notna(), '').tolist(), dtype=str)
    sc = s(scol)
    sens = np.char.find(sc, 'sensory') >= 0
    sign = np.where(np.isin(t, ['gaba', 'glutamate', 'histamine']), -1,
                    np.where(np.isin(t, ['acetylcholine', 'dopamine', 'serotonin', 'octopamine']), 1, 0))
    sign[(sign == 0) & sens] = 1
    soma, root = s('somaSide'), s('rootSide')
    side = np.char.startswith(np.where(soma != '', soma, root), 'R').astype(int)
    typ = s('flywireType' if 'flywireType' in a else 'flywire_type')
    other = sens & ~np.isin(s('class'), ['gustatory', 'visual'])
    return dict(ids=ids.values, n=n, pre=pre, post=post, syn=syn, sign=sign, side=side, typ=typ,
                sc=sc, other=other)

def table(X):
    typ = X['typ'].copy()
    u = typ == ''
    typ[u] = np.char.add('?', np.char.add(X['sc'][u], X['sign'][u].astype(str)))
    names, t = np.unique(typ, return_inverse=True)
    T = len(names)
    side = X['side']
    cnt = np.zeros((T, 2), np.int64); np.add.at(cnt, (t, side), 1)
    # grown brains list their neurons by type, left then right; perm[slot] = real neuron
    perm = np.lexsort((side, t))
    slot = np.empty(X['n'], np.int64); slot[perm] = np.arange(X['n'])
    sg = np.zeros((T, 3), np.int64); np.add.at(sg, (t, X['sign'] + 1), 1)
    tsign = sg.argmax(1) - 1
    pre, post, syn = X['pre'], X['post'], X['syn']
    crossed = (side[pre] != side[post]).astype(np.int64)
    key, inv = np.unique((t[pre] * T + t[post]) * 2 + crossed, return_inverse=True)
    c = np.bincount(inv); tot = np.bincount(inv, syn.astype(float))
    a, b, x = key // 2 // T, key // 2 % T, key % 2
    size = np.where(x == 0, cnt[a, 0] * cnt[b, 0] + cnt[a, 1] * cnt[b, 1],
                    cnt[a, 0] * cnt[b, 1] + cnt[a, 1] * cnt[b, 0])
    p = np.minimum(c / size, 1)
    w = tot / c
    strength = tot / cnt.sum(1)[b]                     # mean synapses per receiving cell
    rank = np.argsort(-strength, kind='stable')
    pc = np.clip(np.round(-2 * np.log2(p)), 0, 255).astype(np.uint8)
    wc = np.clip(np.round(2 * np.log2(w / MIN)), 0, 255).astype(np.uint8)
    oth = np.zeros((T, 2), np.int64); np.add.at(oth, (t, X['other'].astype(int)), 1)
    return dict(names=names, t=t, T=T, cnt=cnt, perm=perm, slot=slot, tsign=tsign, key=key, pc=pc, wc=wc,
                rank=rank, strength=strength, other=oth[:, 1] > oth[:, 0])

def varint(v):
    out = bytearray()
    for x in v.tolist():
        while x > 127:
            out.append((x & 127) | 128); x >>= 7
        out.append(x)
    return bytes(out)

CUTS = [5000, 10000, 15000, 25000, 40000, 100000]
SWEEP = [5000, 10000, 15000, 25000, 30000, 40000, 50000, 70000, 100000, 180000]  # for grow-fly-dev.js

def pack(G, cuts, extra):
    body = bytearray()
    body += G['cnt'].astype('<u2').tobytes()                     # left, right count per type
    body += (G['tsign'] + 1).astype(np.uint8).tobytes()
    body += G['other'].astype(np.uint8).tobytes()                # mostly non-taste, non-visual sensory
    lo = 0
    for hi in cuts:
        r = np.sort(G['rank'][lo:hi])                            # sorted by key inside each block
        body += varint(np.diff(G['key'][r], prepend=0))
        body += G['pc'][r].tobytes() + G['wc'][r].tobytes()
        lo = hi
    groups = {}
    for name, types in dict(sugar=['LB3'], mn9=['CB0701'], roundup=['CB0553'], bitter=['LB1a', 'LB1b'],
                            rounddown=['DNge080'], cb0219=['CB0219'], cb0480=['CB0480']).items():
        groups[name] = [int(i) for i in np.flatnonzero(np.isin(G['names'], types))]
    head = dict(T=G['T'], n=int(G['cnt'].sum()), cuts=cuts, groups=groups,
                strength=[round(float(G['strength'][G['rank'][c - 1]]), 3) for c in cuts])
    head.update({k: v for k, v in extra.items() if k != 'map'})
    if 'map' in extra:
        head['mapped'] = True
        body += extra['map'].astype('<i2' if extra['map'].max() < 32767 else '<i4').tobytes()
    h = json.dumps(head, separators=(',', ':')).encode()
    return gzip.compress(struct.pack('<I', len(h)) + h + bytes(body), 9, mtime=0)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--flywire', required=True); ap.add_argument('--malecns', required=True)
    ap.add_argument('--cache', required=True)
    args = ap.parse_args()
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'grow-fly')
    os.makedirs(out, exist_ok=True); os.makedirs(args.cache, exist_ok=True)
    F = female(args.flywire); GF = table(F)
    M = male(args.malecns); GM = table(M)
    idx = {s: i for i, s in enumerate(GF['names']) if not s.startswith('?')}
    fmap = np.array([idx.get(s, -1) for s in GM['names']])       # male type -> female type
    for name, X, G, extra in (('female', F, GF, {}), ('male', M, GM, {'map': fmap})):
        blob = pack(G, CUTS, extra)
        open(os.path.join(out, name + '.bin'), 'wb').write(blob)
        # the real wiring, renumbered to the grown layout
        pre, post = G['slot'][X['pre']], G['slot'][X['post']]
        o = np.argsort(pre * X['n'] + post)
        sw = (X['syn'] * X['sign'][X['pre']])[o]
        np.concatenate([[0], np.cumsum(np.bincount(pre, minlength=X['n']))]).astype(np.int32).tofile(f'{args.cache}/{name}.ptr')
        post[o].astype(np.int32).tofile(f'{args.cache}/{name}.post')
        np.clip(sw, -32767, 32767).astype(np.int16).tofile(f'{args.cache}/{name}.w')
        # every rule, for the size curve (not shipped to the browser)
        full = pack(G, CUTS + [len(G['key'])] if len(G['key']) > CUTS[-1] else CUTS, extra)
        open(f'{args.cache}/{name}.full.bin', 'wb').write(full)
        if name == 'female':
            open(f'{args.cache}/female.sweep.bin', 'wb').write(pack(G, SWEEP, extra))
            sensory = np.zeros(X['n'], np.uint8); sensory[G['slot']] = X['sc'] == 'sensory'
            sensory.tofile(f'{args.cache}/female.sensory')
        more = dict(bytes180=len(pack(G, CUTS + [180000], extra))) if name == 'female' else {}
        stats = dict(neurons=X['n'], edges=len(X['pre']), synapses=int(X['syn'].sum()), types=G['T'],
                     untyped=int((X['typ'] == '').sum()), rules=len(G['key']),
                     types_le2=float((G['cnt'].sum(1) <= 2).mean()), bytes=len(blob), fullbytes=len(full), **more)
        json.dump(stats, open(f'{args.cache}/{name}.stats.json', 'w'))
        print(name, stats)

if __name__ == '__main__':
    main()
