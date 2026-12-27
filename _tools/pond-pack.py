#!/usr/bin/env python3
"""Pack the male CNS connectome v1.0 into malecns.npz, the input of _tools/pond-fly.py.

Put these three files from https://male-cns.janelia.org/download/ (CC BY 4.0) in DIR/raw/:
  body-annotations-male-cns-v1.0-minconf-0.5.feather
  body-neurotransmitters-male-cns-v1.0.feather
  connectome-weights-male-cns-v1.0-minconf-0.5.feather
Run:  OMP_NUM_THREADS=1 python3 _tools/pond-pack.py DIR      (needs numpy, pandas, pyarrow)
Writes DIR/malecns.npz.

Choices made here, which change the numbers: only neurons with an annotated superclass are kept;
self-connections are dropped; the sign of a neuron comes from its consensus transmitter (GABA and
glutamate -1, acetylcholine +1, anything else 0); its side is somaSide, else rootSide.
"""
import sys
import numpy as np, pandas as pd, pyarrow.feather as F

D = sys.argv[1]
a = pd.read_feather(D + '/raw/body-annotations-male-cns-v1.0-minconf-0.5.feather')
a = a[a.superclass.notna()]
ids = np.sort(a.bodyId.values.astype(np.int64))
a = a.set_index('bodyId').loc[ids]
n = len(ids)
nt = pd.read_feather(D + '/raw/body-neurotransmitters-male-cns-v1.0.feather',
                     columns=['body', 'consensus_nt']).set_index('body').consensus_nt
sign = np.array([-1 if x in ('gaba', 'glutamate') else 1 if x == 'acetylcholine' else 0
                 for x in nt.reindex(ids).astype(str)], np.int8)

t = F.read_table(D + '/raw/connectome-weights-male-cns-v1.0-minconf-0.5.feather', memory_map=True)
pre, post, w = (t[k].to_numpy() for k in ('body_pre', 'body_post', 'weight'))
i = np.searchsorted(ids, pre); i[i >= n] = 0
j = np.searchsorted(ids, post); j[j >= n] = 0
m = (ids[i] == pre) & (ids[j] == post) & (i != j)
i, j, w = i[m].astype(np.int64), j[m].astype(np.int64), w[m]
del pre, post, t

# one row per (pre, post) pair, sorted by pre then post (CSR)
k = i * n + j
o = np.argsort(k, kind='stable')
u, start = np.unique(k[o], return_index=True)
syn = np.add.reduceat(w[o], start).astype(np.int32)
indptr = np.zeros(n + 1, np.int64)
np.add.at(indptr, u // n + 1, 1)

def text(col):
    return np.array(a[col].fillna('').astype(str).tolist(), dtype='U')

soma = text('somaSide')
np.savez_compressed(D + '/malecns.npz', ids=ids, indptr=np.cumsum(indptr), post=(u % n).astype(np.int32),
                    syn=syn, sign=sign, cell_type=text('type'), super_class=text('superclass'),
                    sub_class=text('subclass'), side=np.where(soma != '', soma, text('rootSide')))
print('neurons %d, connections %d, synapses %d' % (n, len(u), syn.sum()))
