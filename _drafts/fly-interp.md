---
layout: post
title: "Twenty circuits for one taste of sugar"
description: "Find your own minimal feeding circuit in a simulated fruit fly brain, in the browser. There are many answers, and each depends on a setting the wiring diagram does not contain."
tags: [mechanistic-interpretability, connectomics, spiking-networks, neuroscience]
image:
  path: /assets/images/fly-interp.png
  width: 1200
  height: 630
  alt: "The title 'Twenty circuits for one taste of sugar' beside a chart of which neurons each circuit uses."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/fly-interp/fly-interp.css' | relative_url }}">
<div class="fi" data-src="{{ '/assets/fly-interp/sub.json' | relative_url }}" data-brain="{{ '/assets/fly-interp/brain.bin' | relative_url }}" hidden></div>

Give a model of the whole fruit fly brain a taste of sugar and a motor neuron called MN9 fires. In the fly, MN9 lifts the rostrum, the first move in sticking out the proboscis to feed. In the model, 359 other neurons spike along the way. Which of them does the job?

You can ask by cutting. Mute neurons until only a handful can send spikes, and keep every cut that leaves MN9 at 80% or more of normal. You end with a tidy circuit of a dozen or so cells. It looks like an answer. **Press the button again and you get a different one.**

{% include fly-interp/find.html %}

Things worth trying:

- **Press "Find circuit #4".** It takes a few seconds (longer on a phone) and ends on 18 neurons and 113 MN9 spikes. Circuit #1, loaded at the start, has 13 neurons and also gives 113.
- **Load #1 again and press "Fresh noise".** The same neurons now give 101.
- **Take out R** from circuit #1. R marks the two Roundup cells. MN9 falls from 113 to 30.
- **Add bitter** to circuit #1. It still gives 86, although the whole brain all but stops. The reason comes further down.
- **In the weight figure**, slide to 0.95: circuit #1 drops to 46 while the whole brain gives 132.
- **In the whole-brain figure**, delete your circuit and run: 0 spikes for circuit #1. Then switch "Delete it" off and try bitter (1 spike), and bitter with the CB0219 pair muted (127).

The model is not mine. Philip Shiu and colleagues built it from the FlyWire wiring diagram and showed that it predicts real feeding and grooming behaviour in several tests [[1]](#ref-1). The wiring is FlyWire's [[2]](#ref-2) [[3]](#ref-3). Nor is the idea that a behaviour can have many sufficient circuits. Méloux and colleagues showed it exhaustively in tiny neural networks [[5]](#ref-5), and ApproxBrain put it for fly connectomes, on a walking circuit, as "sufficiency is set-valued" [[6]](#ref-6). What I add is a version of this for sugar feeding that you can poke, the comparison with deletion, and a check of how the answers survive a change of settings.

<!-- KADE: a line here about coming to this from spiking networks and security, if you want one -->

Three things are easy to blur, so here they are once. The **wiring** is measured from one adult female's brain. The **simulation** is a very simplified neuron model run on that wiring. What **real flies** do is a third thing, and I tested none of it.

## The setup in five lines

Every neuron is a leaky integrator that spikes when it gets 7 mV above rest. A connection's strength is its synapse count times one number, 0.275 mV, negative if the sender releases GABA or glutamate. That number is the model's one free parameter [[1]](#ref-1). The 64 sugar and water taste neurons on the right side fire at random, 150 times a second. I count MN9 spikes, left and right together, over one second. The whole brain gives roughly 125 to 145, depending on the noise seed.

## Twenty answers

The search shuffles the 359 neurons, then tries to mute them in blocks, then in smaller blocks, then one by one. The shuffle order is the only thing that changes between runs. I ran it twenty times.

- The circuits have 12 to 20 neurons, and all twenty are different.
- Two of them typically share about half their members (median Jaccard overlap, shared over combined, 0.32).
- Together they use 51 neurons. Only two are in all twenty: the left and right cells of one type, CB0553.
- On noise the search never saw, a circuit alone gives a median of 76% of the whole brain's spikes (64% to 83%).

This is not because any small set will do. A hundred random sets of 14 from the pool gave no MN9 spikes at all, and neither did the 14 busiest neurons. Shuffling who every neuron connects to, while keeping how many connections each makes and receives, also gave zero in three out of three shuffles. The wiring matters. It just does not single out one dozen cells.

CB0553 has a name. It is "Roundup", a premotor neuron that Shiu's group had already described in real flies [[9]](#ref-9), and that their model paper picks as the premotor neuron with the strongest predicted silencing effect [[1]](#ref-1) [[10]](#ref-10).

## Deleting a circuit seems to confirm it

The usual second test runs the other way. Leave the whole brain alone and delete just your circuit. I did this for all twenty. MN9 drops to a median of **zero**, and never stays above 6%. So each circuit is enough on its own, and the behaviour dies without it. That is the pair of results that gets a circuit into a paper.

Now two controls. Delete 14 random neurons from the pool: nothing happens, median 100%. Delete 14 random neurons from the 51 that appear in *some* circuit: MN9 falls to a median of 10%. The deletion test was telling us that the 51 matter. It could not tell us that these particular 14 do.

{% include fly-interp/brain.html %}

Single deletions, the screen Shiu and colleagues used [[1]](#ref-1), answer a third way. By their threshold, a neuron is required if muting it alone leaves MN9 at 80% or less. In my runs that names the two Roundup cells (68% and 62%) and only those two (the next cell leaves 80%, right on the line). Delete both Roundups and 15% is left.

## Why there are so many

Look at the colours in the lead figure. The pool has 159 inhibitory neurons out of 359. The twenty circuits list 310 members between them, and 304 are excitatory. Muting a brake rarely lowers MN9, so the search almost always accepts it.

What is left is a choice among parallel excitatory routes, with the brakes off. There is a lot of spare drive: let all 51 circuit neurons speak, and nothing else, and MN9 fires 308 times, more than twice the whole brain's rate. To reach 80% you need only part of that. Which part survives depends on which cells the shuffle happened to try first.

The search also stops at an edge by construction. It keeps cutting until the next cut would push MN9 under the line. The result has no slack, so on noise it has not seen it usually lands a little under.

## The circuit depends on a number you cannot see in the wiring

Shiu's weight of 0.275 mV was chosen by tuning; it is not measured from the connectome. Move it by 5% and see what happens to your circuit.

{% include fly-interp/weights.html %}

At 0.95 times the weight the whole brain barely notices: 132 spikes against 137. The median circuit drops from 103 to 52. At 0.90 the brain still gives 111 and the median circuit 18. The 51-neuron union, which has slack, sits near 283.

So a circuit found by cutting is a property of the wiring *and* the weight. Some other settings, each as a share of the whole brain run the same way:

- **Time step** of 0.05 or 0.2 ms instead of 0.1: medians 78% and 74%, about what fresh noise gives.
- **Cells that differ.** I drew each neuron's threshold and membrane time constant around the standard values, three times. The median circuit gave 111%, 34% and 54%. Single circuits ranged from 0% to 171%. The whole brain moved too, from 80 to 116 spikes.
- **Other data choices.** Keeping the weak connections too (no 5-synapse floor) leaves the circuits nearly whole (96%). Guessed transmitter signs matter more. Give every unknown neuron no output and the circuits fall to 42%. Make every unknown neuron excitatory and the whole brain itself drops to 43 spikes.

Weight and cell-to-cell variation both bite. The weight at least bites in one direction: turning it up to 1.05 leaves the circuits working (median 131 spikes).

## One thing sugar alone cannot show

Turn on the bitter taste neurons too and MN9 goes nearly silent, from 137 spikes to 2. Real flies also refuse sugar laced with bitter, and Shiu's model reproduces it [[1]](#ref-1).

Now mute the two cells labelled CB0219 and run sugar plus bitter again: **138 spikes**. The veto is gone. Mute only one of the pair and you get 20 or 34, so both take part. With sugar alone, muting them changes little (156 against 137), and one of the two never spikes. No amount of searching for sugar circuits would have turned them up.

I do not think this is a new pathway. Shiu and colleagues described a second-order bitter neuron called Scapula: glutamate, heavily driven by bitter taste cells, synapsing onto Roundup and a second premotor neuron, Rounddown [[9]](#ref-9) [[1]](#ref-1). CB0219 is glutamatergic, receives 495 synapses from the bitter cells and contacts both (83 onto Roundup, 210 onto Rounddown). It looks like Scapula to me. I found no source that says so, so treat the match as my guess. Muting CB0480 also gives a partial rescue (50 spikes). The CB0219 rescue is sturdier than the circuits: at 0.95 times the weight it still gives 103 spikes against the whole brain's 132.

## What this means for interpretability

If you have done circuit work on a language model, this is familiar. A circuit found by ablation is defined by a metric, a threshold, an intervention and a search order. Change those and you can get another. The fly makes it easy to see because every part is small enough to count.

Three habits seem worth keeping. Run the search many times and report the spread, not one circuit. When deleting your circuit kills the behaviour, also delete a same-sized set drawn from your other answers. And perturb the things you tuned: here a 5% change to one global weight separated the circuits from the brain they came from. Others have made the same case for a connectome-constrained visual model [[7]](#ref-7), and for how tuned settings bias comparisons with shuffled wiring [[8]](#ref-8). My shuffle control has that bias: the weight was tuned on the real wiring.

## Where this stops

- **No real-fly data.** Everything above is about a model. Nothing here shows that a fly would feed with only these cells.
- **The model is bare.** Point neurons, no gap junctions, no neuromodulators, no background activity, one weight for every synapse.
- **Another fly leans on Roundup less.** I ran the same model on the male connectome [[11]](#ref-11), stimulating the 45 right-side cells matched to the female's sugar type. Its neurons receive about 2.6 times as many synapses as FlyWire's (in pairs of 5 or more, median 426 against 161 for central-brain neurons), so the weight tuned on FlyWire drives it far too hard: thousands of neurons fire. At 0.6 times the weight it is about as active as the female brain (about 450 neurons fire in a second). MN9 then gives 81 spikes (mean of three seeds), and silencing the Roundup pair leaves 54% of that, against 15% here. At 0.5 and 0.8 times the weight it leaves 41% and 53%. So Roundup's place in every circuit is a fact about this brain, not necessarily about flies.
- **One behaviour.** One stimulus, one rate (150 Hz), one readout. The stimulus is every right-side cell that FlyWire labels sugar or water, which is not the exact set Shiu used.
- **Signs are guesses in places.** Transmitters are predicted, not measured. 31 of the 64 taste cells have no prediction; I made them excitatory, as most fly sensory neurons are.
- **The search is greedy.** Twenty distinct answers show the answer is not unique. They say nothing about how many exist, or whether a smaller one does. Better searches exist [[6]](#ref-6).

## How the numbers were made

The wiring comes from a copy of the FlyWire tables on Zenodo [[4]](#ref-4), shared under CC BY 4.0: 139,255 neurons and 15,091,983 connected pairs. I kept pairs with at least 5 synapses whose sender has a sign, 2,566,980 in all. MN9 is not labelled by name in those tables. I used the two motor neurons of type CB0701, which FlyBase and Virtual Fly Brain list as MN9, citing Shiu's supplement [[10]](#ref-10). A second, independently mapped fly confirms it: the male nervous system connectome names its CB0701 pair "MN9", and both leave the brain through the pharyngeal nerve [[11]](#ref-11) [[12]](#ref-12).

The engine is a few dozen lines of JavaScript. I wrote the same model in Brian2, the simulator Shiu used, gave both the same input spikes, and compared one second of the whole brain: every spike matched, in time step and neuron, for sugar (15,640 spikes) and for sugar with bitter (19,300). That checks my engine against the equations as I wrote them in Brian2. It is not a run of Shiu's own code, which I could not open.

[`_tools/fly-interp.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/fly-interp.js) reproduces the numbers in this post from the same files and the same code the page uses, in about a minute. Flags rerun the twenty searches, the one-at-a-time screen, the Brian2 check, the alternative sign and threshold choices, and a rebuild of the data from the Zenodo files. Muting a neuron means it can spike but sends nothing. Because a muted neuron affects nothing, the small network in the lead figure gives exactly the same counts as the whole brain with everything else muted.

## References

<ol class="fi-refs">
<li id="ref-1">P. K. Shiu, G. R. Sterne, N. Spiller et al. <a href="https://doi.org/10.1038/s41586-024-07763-9">A Drosophila computational brain model reveals sensorimotor processing</a>. Nature 634, 210–219, 2024.</li>
<li id="ref-2">S. Dorkenwald, A. Matsliah, A. R. Sterling et al. <a href="https://doi.org/10.1038/s41586-024-07558-y">Neuronal wiring diagram of an adult brain</a>. Nature 634, 124–138, 2024.</li>
<li id="ref-3">P. Schlegel, Y. Yin, A. S. Bates et al. <a href="https://doi.org/10.1038/s41586-024-07686-5">Whole-brain annotation and multi-connectome cell typing of Drosophila</a>. Nature 634, 139–152, 2024.</li>
<li id="ref-4">J. Betancourt. <a href="https://zenodo.org/records/23427197">Raw connectome datasets for "Heavy-tailed connections support robust neural communication"</a>. Zenodo 23427197, 2026. CC BY 4.0; FlyWire data by [2] and [3].</li>
<li id="ref-5">M. Méloux, S. Maniu, F. Portet, M. Peyrard. <a href="https://arxiv.org/abs/2502.20914">Everything, Everywhere, All at Once: Is Mechanistic Interpretability Identifiable?</a> ICLR 2025.</li>
<li id="ref-6">A. Mahdavi, A. Zamanifar, A. Farhadi, O. Kashefi. <a href="https://arxiv.org/abs/2611.06929">ApproxBrain: Certified Sufficiency Frontiers in Connectome-Constrained Neural Systems</a>. arXiv 2611.06929, 2026.</li>
<li id="ref-7">A. Dhawan. <a href="https://arxiv.org/abs/2610.13018">FlyHack: Stress-Testing Mechanistic Claims in a Connectome-Constrained Visual Model</a>. arXiv 2610.13018, 2026.</li>
<li id="ref-8">Y. Liu. <a href="https://arxiv.org/abs/2611.14508">When Does the Real Wiring Win? Testing connectome structure–function claims against unmeasured physiology</a>. arXiv 2611.14508, 2026.</li>
<li id="ref-9">P. K. Shiu, G. R. Sterne, S. Engert, B. J. Dickson, K. Scott. <a href="https://doi.org/10.7554/eLife.79887">Taste quality and hunger interactions in a feeding sensorimotor circuit</a>. eLife 11:e79887, 2022.</li>
<li id="ref-10">FlyBase. <a href="https://flybase.org/reports/FBbt:00111298">Proboscis muscle 9 motor neuron</a> (lists CB0701, from [1]). Virtual Fly Brain, <a href="https://www.virtualflybrain.org/term/cb0553-fbbt_00051935/">CB0553, mapped to Roundup</a>; <a href="https://flybase.org/reports/FBbt:00052226">Rounddown, DNge080</a>. Read December 2026.</li>
<li id="ref-11">S. Berg, I. R. Beckett, M. Costa, P. Schlegel et al. <a href="https://doi.org/10.1016/j.cell.2026.08.015">Sexual dimorphism in the complete <em>Drosophila</em> male central nervous system connectome</a>. Cell 189, 5504–5526, 2026.</li>
<li id="ref-12">Janelia FlyEM and collaborators. <a href="https://male-cns.janelia.org/download/">Male CNS connectome v1.0, download page</a>. CC BY 4.0.</li>
</ol>

<script src="{{ '/assets/fly-interp/fly-interp.js' | relative_url }}"></script>
