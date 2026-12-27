---
layout: post
title: "A sleeping brain is cheap to run"
description: "A whole fruit fly brain, 139,255 neurons, live in your browser. In this model a neuron below two thresholds provably cannot fire until new input arrives, so almost all of them can be skipped."
tags: [spiking-neural-networks, connectomics, computational-neuroscience, performance]
image:
  path: /assets/images/sleeping-brain.png
  width: 1200
  height: 630
  alt: "The title 'A sleeping brain is cheap to run' above a map of fly neurons, almost all of them dark."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/sleeping-brain/sleeping-brain.css' | relative_url }}">

Simulate a fly's brain the obvious way, updating each of its 139,255 neurons every tenth of a millisecond, and one second of fly time costs 1.4 billion neuron updates. Give it a taste of sugar and the large majority of those updates move a number that will never matter. **How many neurons do you actually have to compute, and how can you know which ones without computing them?**

The wiring below is the real one, traced by the FlyWire consortium [[1]](#ref-1) [[2]](#ref-2). The neuron model is from Shiu and colleagues [[3]](#ref-3), who showed that this very simple model of the whole brain predicts real feeding and grooming circuits. Skipping quiet neurons is an old idea too: simulators that act on spikes and not on every clock tick have been studied for decades [[5]](#ref-5). What this post does is apply one small exact version of it to the whole fly, and measure what it saves and when it stops saving.

{% include sleeping-brain/brain.html %}

After one second of sugar, about 950 neurons have fired and about 24,000 have received at least one spike. On an average step only **374 neurons are awake, 0.27% of the brain.** Skipping the rest produces exactly the same spikes.

Worth trying, after loading the brain:

- **Step: everyone.** The spikes do not change. The time to compute one fly second, shown under the trace, goes up many times over.
- **Input: bitter, then Start over.** Only about 18 neurons are awake on average, and 55 ever fire in the first second. *Something looming* is about 135 awake.
- **Input: sugar, wait a moment, then nothing.** The input stops and the activity does not. A few hundred neurons stay awake.
- **Wiring: shuffled.** Every neuron keeps its number of connections, but they now go to random targets. The brain gets *quieter*. In the first second about 50 neurons are awake on average and about 160 fire.
- **Wiring: real fly, Background spikes: 0.1 Hz.** Each neuron now also fires by itself once every ten seconds on average. The awake count jumps to around 3,700.

## The model in five lines

Each neuron has a voltage *v*, measured from rest, and a synaptic drive *g*.

- *g* decays with a 5 ms time constant. *v* leaks towards zero with a 20 ms time constant and is pushed by *g*.
- A spike arrives 1.8 ms after it was sent and adds 0.275 mV to *g* for every synapse on that connection. Inhibitory connections subtract.
- When *v* passes 7 mV the neuron fires, and *v* and *g* reset to zero.
- For the next 2.2 ms it is frozen and ignores all input.
- For sugar, 21 taste neurons emit random spikes at 150 Hz. Here they do nothing else, which is a small simplification of Shiu's input.

One step of *h* = 0.1 ms has an exact solution:

<div class="sb sb-eqn">v &larr; a&middot;v + c&middot;g &nbsp;&nbsp;&nbsp; g &larr; b&middot;g<small>a = e<sup>&minus;h/20</sup>, b = e<sup>&minus;h/5</sup>, c = (a &minus; b)/3</small></div>

## Why a quiet neuron can be left alone

**Claim.** If *v* &le; 7 and *g* &le; 7, the neuron will not fire at any later step unless a new spike arrives.

**Proof.** The next voltage is *a·v* + *c·g*. Both *a* and *c* are positive, so this is at most (*a* + *c*) × 7. With the numbers above, *a* + *c* = 0.99995, which is less than one. So the voltage stays at or below 7. The drive only decays: a positive *g* gets smaller, and a negative *g* rises towards zero without passing it. Both conditions still hold after the step, so they hold forever. ∎

The awkward cases turn out to be easy.

- **Inhibition** only lowers *g*, which keeps the neuron inside the safe region. It can never wake anyone.
- **Excitation** is the only thing that can, and only by pushing *g* above 7 mV.
- **The refractory period** costs nothing. The state is zero and input is thrown away, so there is nothing to compute.

So the program keeps a list of awake neurons and steps only those. A neuron joins the list when an arriving spike lifts its drive above 7 mV, and leaves when the drive has decayed back to 7 or below, or when it fires.

A sleeper still has a state, and it is still changing. It can be brought up to date in one go when the next spike lands, because *k* steps of decay have a closed form:

<div class="sb sb-eqn">v<sub>k</sub> = a<sup>k</sup>v + (a<sup>k</sup> &minus; b<sup>k</sup>)/3 &middot; g &nbsp;&nbsp;&nbsp; g<sub>k</sub> = b<sup>k</sup>g<small>a few multiplications, however long it slept</small></div>

Jumping exactly between events is standard practice for integrate-and-fire neurons [[6]](#ref-6). Play with one neuron here. From rest, 26 synapses are enough to wake it, but it takes 162 arriving at once to make it fire.

{% include sleeping-brain/plane.html %}

The test is cautious. It keeps awake many neurons that will never fire: in the sugar run, only about 70 of the 374 awake would go on to spike if all input stopped that instant. A tighter test exists (it is the red curve above), but it costs a cube root, and comparing two numbers with 7 is hard to beat.

## It is not the wiring

It is tempting to say the fly brain is cheap to simulate because evolution wired it to be sparse. The shuffle button says otherwise. Three random rewirings with the same degrees gave 49 to 54 awake neurons and 141 to 161 that fired, against 374 and 948 for the real brain. The real wiring carries the sugar signal *further* than chance does.

The work is small for two plainer reasons.

1. **The input is tiny.** 21 neurons are driven and nothing else happens. This model has no spontaneous activity at all.
2. **The threshold is high compared with one connection.** The graph here keeps connections of five or more synapses, and a neuron needs the equivalent of 162, all at once, to fire from rest. Lower the threshold in the script from 7 mV to 5 mV and the average awake count goes from 374 to 863. At 3.5 mV it is 5,694.

Real brains are never silent, so the first reason is the weak point. That is what the second experiment measures.

## When skipping stops paying

Stepping everyone is wasteful, but it is very regular. The processor walks straight through memory and updates several neurons per instruction. The awake list jumps around. Add background spikes and the list grows until the regular loop wins.

{% include sleeping-brain/race.html %}

With no background, skipping wins by a factor of about 20 in the browser. At 0.1 Hz of background on the real wiring its cost rises elevenfold, from 31 ms to 341 ms. The shuffled graph rises only from 4 ms to 13 ms. So the wiring does matter here: it amplifies noise. In my Chromium runs, stepping everyone first pulls ahead at 20 Hz.

The crossover depends on the hardware. Compiled natively, the dense loop handles eight neurons per instruction on my machine in place of four, and it draws level at about 5 Hz. I would expect a GPU to move the line further, but I did not try one.

## How fast is it?

One simulated second of sugar, one processor core. The machine is a shared virtual server with a 2.1 GHz Xeon, so read the ratios more than the digits.

<div class="sb sb-tab" markdown="1">

| Program | Skipping | Stepping everyone |
|---|---|---|
| C, native | 20 ms | 277 ms |
| WebAssembly, Chromium | 31 ms | 679 ms |
| JavaScript, Chromium | 57 ms | not timed |
| WebAssembly, Chromium, processor slowed 4× | 106 ms | 3,006 ms |

</div>

All of the skipping versions run faster than the fly, the native one about fifty times faster. The last row is a rough stand-in for a phone, run on the page's main thread; I have not timed a real one. The live counter in the first figure reads higher than the table because it computes a few milliseconds at a time between drawing.

Sandia researchers ran the same model on 12 of Intel's Loihi 2 neuromorphic chips and reported 54 ms per simulated second for their sugar experiment [[7]](#ref-7). I also ran the full graph of 15 million connections on one core, with the page's two sets of 21 sugar neurons, left and right. I timed it back to back with the smaller graph and the same program, then scaled by the ratio so that the left-side run on the smaller graph counts as the 20 ms in the table. Scaled this way, the left-side run on the full graph takes about 40 ms, a little less than the chips. The loud right-side run takes about 800 ms, which is about fifteen times slower than the chips. This is a loose comparison. I rebuilt their workload from the description in the paper, their neuron model and input handling differ from mine in details, and I measured no energy, which is much of the point of that hardware. For a quiet input like the left-side one, I read it as a reminder to check the plain CPU baseline, using the sparsity, before concluding that a problem needs special silicon.

## Where this stops

- **The unknown transmitters are a guess, and it matters.** Whether a connection excites or inhibits comes from a predicted transmitter, and 19,658 neurons have none. Using "no label" as "no effect" silently deletes their output. My rule: an unlabelled neuron takes the majority sign of its cell type, and is excitatory if there is none. Photoreceptors are inhibitory, since they release histamine [[8]](#ref-8). Other rules change the numbers a lot, though the brain stays mostly asleep under all of them:

<div class="sb sb-tab" markdown="1">

| Rule for unknowns (sugar) | Awake on average | Fired |
|---|---|---|
| Cell type majority (used here) | 374 | 948 |
| All excitatory | 479 | 1,335 |
| All inhibitory | 130 | 374 |
| No effect | 151 | 376 |

</div>

- Under the last two rules the activity dies out after the input stops. Under mine it carries on. That qualitative behaviour is not something to trust.
- **Which neurons you call "sugar" matters.** I used the 21 left-side sugar/water neurons with the most output synapses; 19 are predicted cholinergic and 2 are unlabelled. The matching right-side set gives 1,692 awake and 6,043 firing, still only 1.2% of the brain. That number swings a lot with the random seed: seeds 1 to 5 give 809 to 3,486 awake.
- **Dropping weak connections is not harmless.** The download keeps pairs with five or more synapses: 2.7 million of 15 million connections and 34 million of 54 million synapses. On the full graph the left-side run is similar (341 awake with the same 21 neurons), but the right-side run is much louder (3,922 awake, not 1,692). The right side is also touchy: swapping two of its 21 neurons brings the full-graph run down to 196.
- **No spontaneous activity, no plasticity, no neuromodulators, no body.** All neurons are identical. It is a model of signal flow through wiring, and its cheapness is partly a sign of what it leaves out.
- **Exact means exact for this discretisation.** In double precision the skipping and dense engines give the same spike lists. In single precision the two can differ, because rounding differs between a long jump and many small steps.
- The argument needs a neuron whose state can only decay when left alone. A neuron with a constant bias current, pacemaker dynamics or a noise term inside every step would need a different test, or no test.

## How the numbers were made

The counts come from `_tools/sleeping-brain.js`, which runs the same JavaScript engine as the first figure on the same file (`node sleeping-brain.js`, under a minute). Random seeds are fixed. Over 20 seeds of the sugar input the average awake count ran from 186 to 383, with a median of 317.

I checked the engine against Brian2 [[9]](#ref-9): given the same spikes from the 21 input neurons, all 29,368 downstream spikes in one second match in both neuron and time step. The C program in `_tools/sleeping-brain.c`, which is also the WebAssembly in the race, matches the JavaScript spike count, and its double-precision dense and skipping versions match each other. `sleeping-brain-browser.js` repeats the browser timings, and `sleeping-brain-pack.py` rebuilds the data file from the public tables [[4]](#ref-4) and says how to make the 15-million-connection version.

The data file is 5.1 MB and is only fetched when you press the button. Before that, the first figure runs from a 0.2 MB extract holding the outputs of the neurons that fire in the first second.

Other people have put fly brains in the browser before this, including a WebGPU version with a body [[10]](#ref-10). If you want to watch a fly walk, go there. This one is for watching the parts that do nothing.

<!-- KADE: if you want a personal line about spiking networks and sparse computation from your own work, it would fit here. -->

## References

<ol class="sb-refs">
<li id="ref-1">Dorkenwald, S. et al. (2024). <a href="https://doi.org/10.1038/s41586-024-07558-y">Neuronal wiring diagram of an adult brain</a>. <em>Nature</em> 634, 124&ndash;138.</li>
<li id="ref-2">Schlegel, P. et al. (2024). <a href="https://doi.org/10.1038/s41586-024-07686-5">Whole-brain annotation and multi-connectome cell typing of <em>Drosophila</em></a>. <em>Nature</em> 634, 139&ndash;152.</li>
<li id="ref-3">Shiu, P. K. et al. (2024). <a href="https://doi.org/10.1038/s41586-024-07763-9">A <em>Drosophila</em> computational brain model reveals sensorimotor processing</a>. <em>Nature</em> 634, 210&ndash;219.</li>
<li id="ref-4">Betancourt, J. (2026). <a href="https://doi.org/10.5281/zenodo.23427197">Heavy-tailed connections support robust neural communication</a> (dataset, a copy of the FlyWire tables). Zenodo, CC BY 4.0.</li>
<li id="ref-5">Brette, R. et al. (2007). <a href="https://doi.org/10.1007/s10827-007-0038-6">Simulation of networks of spiking neurons: a review of tools and strategies</a>. <em>Journal of Computational Neuroscience</em> 23, 349&ndash;398.</li>
<li id="ref-6">Morrison, A., Straube, S., Plesser, H. E. and Diesmann, M. (2007). <a href="https://doi.org/10.1162/neco.2007.19.1.47">Exact subthreshold integration with continuous spike times in discrete-time neural network simulations</a>. <em>Neural Computation</em> 19, 47&ndash;79.</li>
<li id="ref-7">Wang, F. et al. (2025). <a href="https://arxiv.org/abs/2508.16792">Neuromorphic simulation of <em>Drosophila melanogaster</em> brain connectome on Loihi 2</a>. arXiv:2508.16792.</li>
<li id="ref-8">Hardie, R. C. (1989). <a href="https://doi.org/10.1038/339704a0">A histamine-activated chloride channel involved in neurotransmission at a photoreceptor synapse</a>. <em>Nature</em> 339, 704&ndash;706.</li>
<li id="ref-9">Stimberg, M., Brette, R. and Goodman, D. F. M. (2019). <a href="https://doi.org/10.7554/eLife.47314">Brian 2, an intuitive and efficient neural simulator</a>. <em>eLife</em> 8, e47314.</li>
<li id="ref-10"><a href="https://webgpu-fly.pages.dev/">webgpu-fly</a>, a whole fly nervous system and body in a browser tab (project page).</li>
</ol>

<script src="{{ '/assets/sleeping-brain/sleeping-brain.js' | relative_url }}" defer></script>
