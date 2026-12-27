#!/usr/bin/env python3
"""Build assets/sleeping-brain/fly.bin from the public FlyWire tables.

Data: Zenodo record 23427197 (CC BY 4.0), https://doi.org/10.5281/zenodo.23427197
      a copy of the FlyWire connectome of the adult female fly brain:
      Dorkenwald et al. 2024 and Schlegel et al. 2024, Nature 634.
Get these four files (216 MB) and put them in one folder:
      fafb_connections.csv.gz  fafb_classification.csv.gz
      fafb_cell_types.csv.gz   fafb_neurotransmitter_types.csv.gz
Run:  python3 sleeping-brain-pack.py FOLDER OUT.bin [--min 5]      (needs numpy, pandas; about 1 minute)
      --min 1 keeps every connection (about 22 MB). Use it for the comparison with the Loihi 2 paper.

What it does
  1. Adds up synapses over neuropils for each ordered pair, and keeps pairs with at least --min synapses.
  2. Sorts neurons by super class, side, class, cell type and id. Neighbours in that order share targets,
     so the file compresses better, and the figure can draw each class as a block.
  3. Gives each neuron a sign. GABA and glutamate are -1, other known transmitters +1. An unknown
     transmitter takes the majority sign of the labelled neurons of the same cell type, and +1 if there is
     no majority. Photoreceptors are -1 whatever the label, because they release histamine.
  4. Writes: u32 header length, JSON header, then n flag bytes, n u16 out-degrees,
     target deltas and synapse counts as LEB128 varints. The whole file is gzipped.
"""
import sys, json, gzip, zlib, struct
import numpy as np, pandas as pd

folder, out = sys.argv[1:3]
least = int(sys.argv[sys.argv.index('--min') + 1]) if '--min' in sys.argv else 5
rd = lambda f, **k: pd.read_csv(f'{folder}/fafb_{f}.csv.gz', keep_default_na=False, **k)

N = rd('classification').merge(rd('cell_types')[['root_id', 'primary_type']], how='left', on='root_id')
N = N.merge(rd('neurotransmitter_types', usecols=['root_id', 'nt_type']), how='left', on='root_id').fillna('')
order = ['sensory', 'optic', 'visual_projection', 'visual_centrifugal', 'central', 'ascending', 'endocrine', 'descending', 'motor']
N['rank'] = N.super_class.map({s: i for i, s in enumerate(order)})
N = N.sort_values(['rank', 'side', 'class', 'sub_class', 'primary_type', 'root_id'], kind='stable').reset_index(drop=True)
n = len(N)

E = rd('connections', usecols=['pre_root_id', 'post_root_id', 'syn_count'])
where = pd.Series(np.arange(n), index=N.root_id)
key = where.loc[E.pre_root_id].to_numpy() * n + where.loc[E.post_root_id].to_numpy()
key, inv = np.unique(key, return_inverse=True)
syn = np.bincount(inv, weights=E.syn_count.to_numpy()).astype(np.int64)
total = len(key)
keep = syn >= least
five = syn >= 5
rank_out = np.bincount(key[five] // n, weights=syn[five], minlength=n)  # ranks the sugar neurons, so --min does not change them
pre, post, syn = key[keep] // n, key[keep] % n, syn[keep]

raw = N.nt_type.map({'GABA': -1, 'GLUT': -1, '': 0}).fillna(1).to_numpy().astype(int)
vote = pd.Series(raw).groupby(N.primary_type).transform('sum').to_numpy().copy()
vote[N.primary_type == ''] = 0
kind = np.where(vote < 0, -1, 1)
sign = np.where(raw == 0, kind, raw)
photo = N.primary_type.isin(['R1-6', 'R7', 'R8', 'ocellar_retinula_cell']).to_numpy()
sign[photo] = kind[photo] = -1
type_sign = np.where((vote == 0) & (raw != 0), raw, kind)
type_sign[photo] = -1
# bits 0-1: raw label (0 unknown, 1 plus, 2 minus); bit 2: sign used is minus; bit 3: sign by type alone is minus
flags = ((raw == 1) * 1 + (raw == -1) * 2 + (sign < 0) * 4 + (type_sign < 0) * 8).astype(np.uint8)

deg = np.bincount(pre, minlength=n)
syn_out = np.bincount(pre, weights=syn, minlength=n)

def pick(mask, k=None):
    i = np.where(mask)[0]
    if k: i = np.sort(i[np.argsort(-rank_out[i], kind='stable')][:k])
    return i.tolist()
taste = lambda s, side: (N.sub_class == s) & (N.side == side)
stim = {
    'sugar': pick(taste('sugar/water', 'left'), 21), 'sugarAll': pick(taste('sugar/water', 'left')),
    'sugarRight': pick(taste('sugar/water', 'right'), 21), 'bitter': pick(taste('bitter', 'left')),
    'looming': pick((N.primary_type == 'LC4') & (N.side == 'left')),
}

def varint(x):
    x = np.asarray(x, np.uint64); nb = 1 + sum((x >= 1 << (7 * k)).astype(int) for k in range(1, 5))
    buf = np.zeros(nb.sum(), np.uint8); pos = np.cumsum(nb) - nb
    for k in range(5):
        m = nb > k
        buf[pos[m] + k] = ((x[m] >> np.uint64(7 * k)) & np.uint64(127)).astype(np.uint8) | ((nb[m] > k + 1).astype(np.uint8) << 7)
    return buf.tobytes()

delta = np.diff(post, prepend=0)                 # first target of each neuron is stored as is
first = np.r_[True, pre[1:] != pre[:-1]]
delta[first] = post[first]
A, B = varint(delta), varint(syn - least)
starts = np.r_[0, np.where(np.diff(N['rank']))[0] + 1].tolist()
label = (N.primary_type.where(N.primary_type != '', '(untyped)') + '|' + N.side).to_numpy()
run = np.r_[0, np.where(label[1:] != label[:-1])[0] + 1]
names, idx = np.unique(label[run], return_inverse=True)
head = dict(n=n, m=len(post), min=least, pairs=int(total), a=len(A), b=len(B),
            classes=[order[N['rank'][s]] for s in starts], starts=starts, stim=stim,
            names=names.tolist(), runLen=np.diff(np.r_[run, n]).tolist(), runName=idx.tolist(),
            source='FlyWire FAFB v783 via doi.org/10.5281/zenodo.23427197, CC BY 4.0; Dorkenwald et al. 2024, Schlegel et al. 2024')
h = json.dumps(head, separators=(',', ':')).encode()
h += b' ' * (-(4 + len(h)) % 8)
body = struct.pack('<I', len(h)) + h + flags.tobytes() + deg.astype('<u2').tobytes() + A + B
with open(out, 'wb') as f:
    f.write(gzip.compress(body, 9, mtime=0))
print(n, 'neurons;', total, 'pairs in the source;', len(post), 'kept;', int(syn.sum()), 'synapses')
print('unknown transmitter:', int((raw == 0).sum()), ' set to +:', int(((raw == 0) & (sign > 0)).sum()), ' set to -:', int(((raw == 0) & (sign < 0)).sum()))
print('photoreceptors:', int(photo.sum()), ' of them unknown:', int((photo & (raw == 0)).sum()))
for k, v in stim.items():
    print(k, len(v), dict(zip(*np.unique(N.nt_type.to_numpy()[v], return_counts=True))), 'out synapses', int(syn_out[v].sum()))
print('raw bytes', len(body), ' gzipped', len(gzip.compress(body, 9, mtime=0)))
