---
layout: post
title: "Training through a staircase"
description: "Spiking neurons have a derivative of zero almost everywhere, and yet they train by gradient descent. An interactive look at why, with a small Spyx network where only the order of spikes matters."
tags: [spiking-neural-networks, spyx, jax, surrogate-gradients]
---

<!-- DRAFT. Search for "KADE" for every place that needs Kade's own input. Remove the drafting notes before publishing. -->

<link rel="stylesheet" href="{{ '/assets/mixers/mixers.css' | relative_url }}">
<link rel="stylesheet" href="{{ '/assets/spikes/spikes.css' | relative_url }}">

A spiking neuron says one of two things at each moment: it fires, or it stays quiet. Turn up one of its input weights very slowly and nothing happens, and nothing continues to happen, until suddenly there is one more spike. Plot the number of spikes against the weight and you get a staircase.

Gradient descent should be hopeless on a staircase. Every step is flat, so the slope is zero, and a zero slope gives no direction to move. Yet spiking networks are trained by gradient descent every day. The trick is to keep the staircase on the way forward and *pretend it was a ramp* on the way back.

This post is about that pretence: what it is, when it fails, and what it looks like in [Spyx](https://github.com/kmheckel/spyx) [[1]](#ref-1), a library for spiking networks in JAX.

> **[KADE: opening, 2–3 sentences]** Why did you build Spyx, and what were you trying to do that existing tools made hard?

## A neuron with a leak

The standard model is the *leaky integrate-and-fire* neuron, or LIF. It holds one number, the membrane potential V. At each time step V decays a little, takes in its input, and is compared with a threshold θ. In the form Spyx uses:

<div class="mx mx-eqn">S<sub>t</sub> = 1 if V<sub>t</sub> &gt; θ, else 0<br>V<sub>t+1</sub> = β · V<sub>t</sub> + w · x<sub>t</sub> − θ · S<sub>t</sub><small>x is the input · w is a weight · β is the leak, from 0 (forget everything) to 1 (forget nothing) · S is the output spike</small></div>

When the neuron fires, the threshold is subtracted from V, so it must charge up again before it can fire once more. This is a small recurrent network. Its state is V, and what it says next depends on what it has heard so far. Neftci, Mostafa and Zenke set out this view of spiking networks as a special case of recurrent networks [[2]](#ref-2). It is useful because it means that the usual tool, backpropagation through time, almost applies.

*Almost*, because of the first line. S jumps from 0 to 1 at the threshold, so its derivative is zero on both sides and undefined at the jump. The chain rule multiplies by that derivative at every spike, and the product is zero.

## The pretence

A *surrogate gradient* [[2]](#ref-2) leaves the forward pass alone, so the spikes stay all-or-nothing. In the backward pass it swaps the derivative of the step for a bump centred on the threshold. If V was close to the threshold, a small change could plausibly have made or removed a spike, so gradient passes. If V was far away, little or none does.

The figure below is one neuron with one weight. Its job is to fire a chosen number of times. Press *Train* and watch the weight walk up the staircase.

{% include spikes/neuron.html %}

Four things to try, one per button at the top:

- **Learn 8 spikes.** The blue line in the right-hand plot is the slope the backward pass reports. The staircase is flat where the dot sits, but the blue line tilts the right way, and the neuron reaches 8 spikes in eight steps.
- **Use the true derivative.** Same neuron, same start, honest calculus. The weight never moves.
- **A silent neuron.** Start from a small weight, so that the membrane never gets near the threshold. The triangular bump has edges, and beyond them it is exactly zero. Pretending does not help if you never get close enough to pretend.
- **Wake it with a long tail.** Same silent start, but the arctan surrogate never quite reaches zero. A trickle of gradient gets through, the weight creeps up, and the neuron comes to life.

Now drag the sharpness. A narrow bump is closer to the true derivative, and passes gradient at fewer steps. A wide one passes more, and is a cruder approximation. Zenke and Vogels compared surrogates systematically and found that learning is robust to the *shape* of the bump, while its *scale* can change performance substantially [[3]](#ref-3).

What does the blue slope mean, if it is not the slope of the staircase? Gygax and Zenke give a careful answer [[4]](#ref-4). For a single neuron that fires at random, with a probability that rises smoothly with V, the surrogate matches the derivative of that probability. For a deep network the story is less tidy: surrogate gradients are, in general, not the gradient of *any* loss. They are a direction that works, not the slope of a hidden smooth landscape.

## The same thing in Spyx

A surrogate in Spyx is a function that behaves as a step going forward and as a bump going back. This is the whole mechanism, lightly trimmed from [`spyx/axn.py`](https://github.com/kmheckel/spyx/blob/main/src/spyx/axn.py):

```python
def custom(bwd, fwd=heaviside):
    @jax.custom_gradient
    def f(x):
        return fwd(x), lambda g: g * bwd(x)

    return jax.jit(f)
```

`jax.custom_gradient` lets a function return its output together with its own rule for the backward pass. The rule here is "multiply by the bump". Everything else is ordinary automatic differentiation.

To see it work on a network, we need a task that truly needs spikes in time. Here is a small one. Ten input channels each fire **exactly once**, one after another, and the class is the *order* in which they fire. There are eight classes, each a fixed random order. Every spike is jittered, and the whole pattern starts at a random moment.

The task has no shortcuts by design. Every channel fires the same number of times in every example, so counting spikes tells you nothing. No two channels ever fire in the same step, so coincidences tell you nothing either. A network can only solve it by remembering.

The model is a stack of four layers. The spiking layers come from Spyx, and the linear ones come straight from Flax:

```python
model = snn.Sequential(
    nnx.Linear(CHANNELS, HIDDEN, use_bias=False, rngs=rngs),
    snn.LIF((HIDDEN,), activation=spyx.axn.triangular(), rngs=rngs),
    nnx.Linear(HIDDEN, CLASSES, use_bias=False, rngs=rngs),
    snn.LI((CLASSES,), rngs=rngs),
)
```

The last layer, `LI`, is a leaky integrator that never fires. Its voltages, summed over time, are the class scores. `snn.run` steps the model through time, and the loss is cross-entropy on those sums:

```python
cross_entropy = spyx.fn.integral_crossentropy(time_axis=0)

def loss_fn(model, x, y):
    return cross_entropy(snn.run(model, x)[0], y)
```

Mind the `time_axis=0`. `snn.run` puts time first by default, while the losses expect it second. If you leave the argument out, the loss sums over the batch instead of time.

The full script, with the data and the training call, is [`_tools/spyx_order.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/spyx_order.py). It trains 64 hidden neurons for 40 passes over 2,048 examples, then tests on 1,024 new ones. Each row is five runs with different seeds. Chance is 12.5%.

| Backward pass | Test accuracy, mean (range) | Change in input weights | Hidden spikes per example |
|---|---|---|---|
| Triangular | 100% (100–100%) | 61% | 9.9 |
| Arctan | 100% (100–100%) | 49% | 10.4 |
| SuperSpike | 100% (100–100%) | 47% | 6.1 |
| Boxcar | 100% (100–100%) | 75% | 5.7 |
| True derivative (zero) | 16.8% (12.5–31.6%) | 0% | 0.1 |
| Triangular, memory removed | 12.5% (11.9–13.5%) | 16% | 1.2 |
{: .sp-table}

Three things stand out.

**The choice of bump hardly matters here.** All four surrogates solve the task. That agrees with the robustness result above, although a task this easy cannot rank them.

**The true derivative leaves the first layer frozen.** Its input weights did not move at all, because every path to them runs through a spike. Only the readout can learn, and it has little to work with: the network starts out nearly silent, and it has no gradient to wake itself up. This is the *silent neuron* button, 64 times over.

**Without the leak there is no memory, and without memory there is no order.** The last row sets β to zero in both the hidden layer and the readout. The surrogate still works and the weights still move, but accuracy stays at chance. The leak is not a biological ornament. It is where the network keeps its past.

The last column deserves a look too. The hidden layer has 64 neurons and 80 time steps, so it could fire 5,120 times per example. It uses between 6 and 10, depending on the surrogate.

## One program, not many small ones

Spiking networks are awkward for ordinary deep learning tools. The network is small, but it must be stepped through time, one step after another. If Python drives each step, the overhead of Python can cost more than the arithmetic.

Spyx's answer is to compile the loop. `snn.run` is a thin wrapper around `jax.lax.scan`, so the walk through time becomes part of the compiled program. `compile_fit`, which the script uses, goes further and compiles *every batch of every epoch* into one program, with the data already on the device.

The Spyx paper [[1]](#ref-1) tests this idea on a GPU. On the neuromorphic version of MNIST, it reports training times within about 5% of SpikingJelly, a library with hand-written GPU kernels. The paper is open about the price, too. The whole dataset should fit in GPU memory, sequences of uneven length need padding, and changing the architecture means compiling again.

> **[KADE: please check]** The benchmark sentence is taken from the 2024 paper, which used the Haiku version of Spyx. Spyx 1.0 moved to Flax NNX. Do the speed results still hold, and do you have newer numbers you would like to use?

## The neuron as a mixing matrix

The [previous post]({% post_url 2026-12-24-every-layer-is-a-mixing-matrix %}) looked at layers as matrices that mix a sequence. The LIF neuron fits that view neatly. Unroll the equation for V and you get

<div class="mx mx-eqn">V = M · (wX − θS), &nbsp; M<sub>ij</sub> = β<sup>i−j−1</sup> for i &gt; j<small>M is zero on and above the diagonal, and depends only on the distance i − j</small></div>

So M is a causal, decaying Toeplitz matrix: a very simple state space model with a state of size one. The part that does not fit is S on the right-hand side. The spikes depend on V, and V depends on earlier spikes through the reset. That loop is why the neuron must be computed one step at a time.

Remove the reset and the loop disappears. V becomes a plain matrix product, and it can be computed in parallel across time. Fang and colleagues built their Parallel Spiking Neurons on this observation [[5]](#ref-5). Spyx includes an experimental neuron in the same spirit, `spyx.experimental.PSU_LIF`, which uses the same parallel scan as state space models. The price is that the neuron no longer quietens down after it fires.

## When is a spike worth it?

The usual case for spiking networks is energy. A neuron that stays quiet sends nothing, and hardware built for events can skip the work. The network above, with its handful of spikes, shows how sparse a solution can be.

That argument needs care. Yan and colleagues compared spiking networks with ordinary networks quantized to a matching number of bits [[6]](#ref-6). Under typical neuromorphic hardware conditions with five time steps, they find that the average spike rate must stay below 5.7% for the spiking network to win. Sparse is not enough. It has to be *very* sparse, on hardware that can benefit. On a GPU, a zero in a dense matrix product costs as much as any other number.

The stronger case may be data that already arrives as events, where timing carries the meaning. The Spiking Heidelberg Digits are recordings of spoken digits, turned into spikes by a model of the inner ear. Their authors show that classifiers need the spike *times*, and not just the counts, to do well [[7]](#ref-7). Our toy task is the same idea with everything else taken away.

If you do train a network for such hardware, there is a route out of JAX. Spyx reads and writes the Neuromorphic Intermediate Representation [[8]](#ref-8), a shared format whose paper covers seven simulators, Spyx among them, and four hardware platforms.

> **[KADE: your view, one paragraph]** Where do you think spiking networks earn their place, and where do they not? The paragraphs above report the literature. "The stronger case may be…" is **Claude's guess** at a fair position, so please replace it if you disagree.

## Try it

```bash
pip install "spyx==1.0.0" "jax<0.12.2"
```

The upper limit on JAX is there because, in December 2026, a fresh install picked JAX 0.12.2 and Flax 0.12.12, and Flax then failed to import. JAX 0.12.1 works. The [Spyx tutorial](https://github.com/kmheckel/spyx/blob/main/docs/tutorials/first-snn.md) is the natural next step, and trains on the Heidelberg digits.

> **[KADE: optional closing]** What comes next for Spyx, or what would you like a reader to build with it?

## How the numbers were made

- The table comes from [`_tools/spyx_order.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/spyx_order.py), run on a CPU with Spyx 1.0.0 and JAX 0.12.1. The spikes column is measured on one test batch of 64 examples per seed.
- The figure runs in your browser, in [`spikes-core.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/spikes/spikes-core.js). [`_tools/check_spikes.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/check_spikes.py) compares it with `spyx.nn.LIF` over 48 settings. The spikes are identical, and the membrane and the gradient agree to within 1 × 10<sup>−5</sup>.
- The task is a toy, built to isolate one ability. It says nothing about how spiking networks compare with other models on real data.

## References

<ol class="mx-refs">
<li id="ref-1">K. M. Heckel, T. Nowotny. <a href="https://arxiv.org/abs/2402.18994">Spyx: A Library for Just-In-Time Compiled Optimization of Spiking Neural Networks</a>. 2024.</li>
<li id="ref-2">E. O. Neftci, H. Mostafa, F. Zenke. <a href="https://arxiv.org/abs/1901.09948">Surrogate Gradient Learning in Spiking Neural Networks</a>. IEEE Signal Processing Magazine, 2019.</li>
<li id="ref-3">F. Zenke, T. P. Vogels. <a href="https://www.biorxiv.org/content/10.1101/2020.06.29.176925v1">The Remarkable Robustness of Surrogate Gradient Learning for Instilling Complex Function in Spiking Neural Networks</a>. Neural Computation, 2021.</li>
<li id="ref-4">J. Gygax, F. Zenke. <a href="https://arxiv.org/abs/2404.14964">Elucidating the Theoretical Underpinnings of Surrogate Gradient Learning in Spiking Neural Networks</a>. 2024.</li>
<li id="ref-5">W. Fang et al. <a href="https://arxiv.org/abs/2304.12760">Parallel Spiking Neurons with High Efficiency and Ability to Learn Long-term Dependencies</a>. NeurIPS 2023.</li>
<li id="ref-6">Z. Yan, Z. Bai, K. Tang, W.-F. Wong. <a href="https://arxiv.org/abs/2409.08290">Reconsidering the Energy Efficiency of Spiking Neural Networks</a>. 2024.</li>
<li id="ref-7">B. Cramer, Y. Stradmann, J. Schemmel, F. Zenke. <a href="https://arxiv.org/abs/1910.07407">The Heidelberg Spiking Datasets for the Systematic Evaluation of Spiking Neural Networks</a>. 2020.</li>
<li id="ref-8">J. E. Pedersen et al. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11405706/">Neuromorphic Intermediate Representation: A Unified Instruction Set for Interoperable Brain-Inspired Computing</a>. Nature Communications, 2024.</li>
</ol>

<script src="{{ '/assets/spikes/spikes-core.js' | relative_url }}"></script>
<script src="{{ '/assets/spikes/spikes.js' | relative_url }}"></script>
