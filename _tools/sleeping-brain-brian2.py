#!/usr/bin/env python3
"""Check the engine of "A sleeping brain is cheap to run" against Brian2, spike for spike.
Run:  node sleeping-brain.js --dump DIR && python3 sleeping-brain-brian2.py DIR      (needs numpy, brian2; under a minute)
Brian2 gets the same graph and the same spikes from the 21 driven neurons, and integrates the rest itself."""
import sys
import numpy as np
import brian2
from brian2 import ms, mV, NeuronGroup, SpikeGeneratorGroup, Synapses, SpikeMonitor, Network

d = sys.argv[1]
load = lambda f, t=np.int32: np.fromfile(f'{d}/{f}', t)
ref = load('spikes.i32').reshape(-1, 2)
stim = load('stim.i32')[1:]
ptr, post, w = load('ptr.i32'), load('post.i32'), load('w.i16', np.int16)
brian2.defaultclock.dt = 0.1 * ms
N = len(ptr) - 1
pre = np.repeat(np.arange(N), np.diff(ptr))
driven = np.zeros(N, bool)
driven[stim] = True
G = NeuronGroup(N, '''dv/dt = (g - v) / (20*ms) : volt (unless refractory)
                      dg/dt = -g / (5*ms) : volt (unless refractory)''',
                threshold='v > 7*mV', reset='v = 0*mV; g = 0*mV', refractory=2.2 * ms, method='linear')
m = driven[ref[:, 1]]
inp = SpikeGeneratorGroup(N, ref[m, 1], (ref[m, 0] - 1) * 0.1 * ms)
objs = [G, inp]
for source, chosen in [(G, ~driven[pre]), (inp, driven[pre])]:
    chosen = chosen & ~driven[post]
    S = Synapses(source, G, 'weight : volt (constant)', on_pre='g += weight', delay=1.8 * ms)
    S.connect(i=pre[chosen], j=post[chosen])
    S.weight = w[chosen] * 0.275 * mV
    objs.append(S)
mon = SpikeMonitor(G)
net = Network(*objs, mon)
net.run(1000 * ms)
step = np.round(mon.t / (0.1 * ms)).astype(int) + 1
a = set(zip(step.tolist(), mon.i[:].tolist()))
b = set(map(tuple, ref[~m].tolist()))
print('Brian2', brian2.__version__, '| downstream spikes: Brian2', len(a), ' engine', len(b), ' same (step, neuron)', len(a & b))
