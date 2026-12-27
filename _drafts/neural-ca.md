---
layout: post
title: "A wound can be a stable shape"
description: "Neural cellular automata in your browser: 6,272 weights grow a starfish from one cell. One rule regrows its missing half but never stops growing. One stops perfectly and keeps the wound. Getting both had to be asked for."
tags: [artificial-life, neural-cellular-automata, morphogenesis, dynamical-systems]
image:
  path: /assets/images/neural-ca.png
  width: 1200
  height: 630
  alt: "The title 'A wound can be a stable shape' beside pixel starfish: one that regrew its missing half and one that stayed a half."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/neural-ca/neural-ca.css' | relative_url }}">
<div class="nc" data-src="{{ '/assets/neural-ca/models.json' | relative_url }}" data-core="{{ '/assets/neural-ca/neural-ca-core.js' | relative_url }}" hidden></div>

Below is a starfish that grows from a single cell. No cell knows the plan. Each one sees only its eight neighbours, and all of them follow the same small rule, a neural network with 6,272 weights.

I trained that rule in three ways. The first starfish, *grow*, regrows a missing half in about 50 steps, although nobody asked it to. It also never stops growing, and it soon fills the dish. The second, *persist*, was taught to stop. It holds its shape for thousands of steps. Cut it in half, and it holds *that* shape too. **Why does the rule that learned to stay whole not make itself whole?**

{% include neural-ca/dish.html %}

The model is not mine. It comes from "Growing Neural Cellular Automata" by Alexander Mordvintsev, Ettore Randazzo, Eyvind Niklasson and Michael Levin [[1]](#ref-1), and so do the three ways of training it. They saw patterns that would not stop growing, and patterns that healed without being taught to. They also named the failure at the centre of this post: "unresponsiveness to damage (overstabilization)". What I add is a small version you can cut up in the browser, three training runs of each kind, and some measurements of when healing is there and when it goes.

Worth trying, all with training run 1:

- **Leave *grow* alone.** At step 64 its error is 0.005. At step 200 it is 0.16, and at step 1,000 it is 4.3, more than four times as wrong as an empty dish.
- **Restart *grow* and cut it in half near step 64.** The error jumps to 0.50, then falls to about 0.02 within 50 steps. Then the overgrowth takes over.
- **Choose *persist*, wait for step 100, and cut it in half.** The error goes to 0.50 and settles at about 0.45. The cut edge seals over, and you have a stable half starfish with one eye.
- **Choose *heal* and do the same.** A cloud of loose cells fills the gap, then condenses. The error falls to about 0.11. *Punch out the face* and it comes back almost perfectly, to about 0.02.
- **Press *Two seeds*.** You get two starfish. The plan is in the rule, so every seed carries it.

The last one shows how different this is from the simplest self-copying rules. There is a one-line XOR rule that copies any drawing you give it. This rule can make only one thing, but it can make it from almost nothing.

## What each rule was asked for

Each cell holds 12 numbers. Four are visible: red, green, blue and opacity. Eight are hidden, with no meaning given in advance. On each step a cell reads its own 12 numbers and how they change across its neighbours, feeds those 36 values to the network, and adds the result to its state. Only a random half of the cells update on each step, so there is no global clock. A cell with no neighbour above 10% opacity dies.

The network is the same in all three cases. Only the question changes:

- ***grow***: start from one cell, run 40 to 64 steps, compare with the picture.
- ***persist***: the same, but often start from where an earlier run ended. The paper calls this a *sample pool*. The finished creature goes back in the pool and is graded again later.
- ***heal***: the same as persist, but wipe random circles out of three of the eight creatures in each batch before running them.

So *grow* is graded on a stretch of a path. Nothing in its score mentions step 65.

{% include neural-ca/horizon.html %}

A tidy summary would be that, without the pool, a rule grows its pattern in exactly the training time and then dies or explodes. That is half right. None of my three *grow* runs died, and none broke at step 64. All three were still below an error of 0.011 at step 100. Then all three ran away: 4.3, 2.8 and 8.3 at step 1,000. By step 5,000 nearly all 3,072 cells of the dish were alive, and in two of the runs the numbers inside the cells had passed 10<sup>38</sup>. In the original paper some patterns died and some happened to be almost stable, so expect other targets to fail in other ways.

The pool changes this completely. At step 1,000 the three *persist* runs have errors of 0.003, 0.004 and 0.030. A creature in my pool was, on average, a few hundred steps old when it was graded, so this is well past what training looked at. It is not forever, though. At step 5,000 one run is still at 0.005, while the others have drifted to 0.12 and 0.08.

## Why stopping is not healing

It is tempting to say the pool makes the starfish an *attractor*, a state that the dynamics return to. That is true for small errors. The end of one run is the start of the next, so any small mistake the rule makes is fed back to it, and it is scored on putting it right.

But the pool only contains mistakes that the rule makes *itself*. It holds growing starfish, finished starfish and slightly wrong starfish. It never holds half a starfish. Training says nothing about where half a starfish should go, and "stay there" is a perfectly good answer.

It may even be the natural answer. To stop growing, a rule has to learn that a cell at the rim, with nothing beyond it, should stay as it is. A fresh cut looks a lot like a rim. *grow* never learned that lesson. At step 64 its edges are still pushing outwards, so when you remove half the body, it simply carries on growing. On this reading *grow* never heals. It is still being born.

That idea makes a prediction. If stopping is what costs *persist* its ability to regrow, then a *young* persist starfish, cut before it has settled, should still recover. The next figure tests it. Each creature loses its left half at a different age.

{% include neural-ca/age.html %}

It does. Cut at step 20, the three *persist* runs get back to an error of 0.05 to 0.07. Cut at step 100, they are stuck at 0.31 to 0.44. (The button repeats this with new random updates. The early numbers move around, up to about 0.13 in one of my repeats, but the slope stays.) The ability fades as the body fills in, and nobody trained for that either. *grow* regrows its half at every age shown.

There is a second sign that *grow* is only growing. Punch out its face, and the error does not fall. It rises, from 0.28 to between 0.32 and 0.34 after 50 steps. Growing outwards can replace a missing side. It cannot repair a hole in the middle.

## Healing had to be asked for

The *heal* runs began from the finished *persist* rules and trained for 2,500 more rounds, now with damage. Here is what each rule does with the same injuries. The numbers are the error 50 steps after the damage, for training runs 1, 2 and 3, averaged over five sets of random updates.

<div class="nc nc-tab" markdown="1">

| | cut in half | face punched out | only one arm left |
|---|---|---|---|
| *just after the damage* | *0.50–0.51* | *0.27–0.29* | *0.90* |
| grow | 0.02, 0.02, 0.02 | 0.32, 0.34, 0.33 | 0.82, 0.89, 0.88 |
| persist | 0.45, 0.34, 0.31 | 0.16, 0.13, 0.14 | 0.88, 0.87, 0.87 |
| persist, trained longer | 0.45, 0.37, 0.35 | 0.16, 0.14, 0.14 | 0.89, 0.88, 0.88 |
| heal | 0.12, 0.15, 0.08 | 0.02, 0.03, 0.03 | 0.56, 0.64, 0.69 |

</div>

The row "persist, trained longer" is the control. It had the same 2,500 extra rounds, but no damage. It became better at staying still, with an undamaged error of 0.005 or less at step 100, and no better at healing.

So healing came partly for free, in two forms. A rule that has not learned to stop will regrow a missing side. A rule that has learned to stop will still close about half the error of a hole. Dependable healing of both kinds took training on damage, and it had a price. The *heal* rules hold still less well: their undamaged error is one and a half to two times that of *persist* at step 100, and at step 5,000 it has reached 0.18 to 0.27.

Nothing I trained can regrow a starfish from one arm.

## The part you can't see

One more experiment. Two starfish, grown identically for 100 steps. In the second, every living cell swaps its eight hidden numbers with some other cell. Not one colour changes. If the picture were the whole state, the two would carry on alike.

{% include neural-ca/inside.html %}

They do not. In *heal* run 1 the error passes 1 within 50 steps, and the creature swells into a lumpy blob. Fifty steps after the shuffle, the three *heal* runs are between 0.7 and 1.4, and all three are still getting worse at step 200. *persist* takes the same treatment more calmly, at 0.10 to 0.22 after 50 steps.

Setting the hidden numbers to *zero* is much gentler for *heal* in all three runs: 0.11, 0.35 and 0.07. Wrong messages do more harm than silence. My reading is that the hidden numbers tell a cell which part of the body it is in. *heal* has learned to act on that when something is missing, so false directions send it building in the wrong places. The scores fit that story, but they don't prove it.

This is also why "it looks right" is a weak test. At step 64 *grow* has the best picture of the three, and it is the one about to fill the dish.

## What this does and doesn't say about biology

Some of the parallels are striking. A newborn mouse can regrow a piece of its heart, and has lost that ability by the seventh day [[2]](#ref-2). Most starfish need some of the central disc to regrow, but a few, such as *Linckia*, can grow a whole new body from a single arm [[3]](#ref-3). My digital starfish can't.

I would not lean on them. The *persist* rule loses its regrowth because of how I scored it. The mouse has a history, a metabolism and cells that differ from each other. What the model does show is smaller, but I think it is solid: growing, stopping and healing are separate abilities, even when a single local rule does all three. Having one does not give you the others. A rule that keeps its shape but can't repair it isn't broken. It is doing what it was trained to do.

The same goes for anything trained on a rollout. A score at the end of a trajectory describes that trajectory. If you want a state that the system comes *back* to, some of the training has to start from places it was knocked away to.

## Where this stops

- **One picture, one size.** One starfish on a 32 × 32 training grid, with three runs per rule. The paper's lizard healed well without damage training, and mine did not, so this depends on the target and on luck.
- **The side matters.** The button removes the left half. With the right half removed, *grow* gets back only to between 0.09 and 0.20 after 50 steps. *persist* stays at 0.42 or more, and *heal* reaches 0.11 to 0.14.
- **"Attractor" is loose here.** With random updates nothing sits exactly still, and some runs drift. Kvalsund and Stovold studied gecko models trained with the pool and with damage, using updates without randomness. They found cycles and near-cycles rather than fixed points, and large knocks could push a model into a second stable mode [[4]](#ref-4). The half starfish looks like a relative of that.
- **Stability can be improved in other ways.** Stovold reports that giving each organism an identity channel makes organisms grown close together more stable [[5]](#ref-5). I did not try it.
- **Others have compared these recipes at a larger scale.** Zuo, Shi and Liu trained 30 models that all passed the same reconstruction test. At 4,096 steps, eight of their ten *grow* models had drifted off target, while every *persist* and *regenerate* model kept it, and damage recovery separated *persist* from *regenerate* [[7]](#ref-7). My smaller runs agree that damage separates the two, and that *grow* does not hold its target, but two of my three *persist* runs had drifted by step 5,000. Their main question, whether random updates matter in training or only when running, is one I did not test.
- **Hidden numbers can be steered as well as scrambled.** Randazzo and colleagues nudged every cell's state on purpose, and could reshape a trained lizard. It recovered when they stopped [[6]](#ref-6).

## How the numbers were made

The error is the squared difference between the visible picture and the target, divided by the same figure for an empty dish. So 0 is perfect and 1 is no better than nothing. Colours are held between 0 and 1 first, as your screen does.

Everything was trained on two busy CPU cores with [`_tools/neural_ca_train.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/neural_ca_train.py). *grow* and *persist* took 2,000 rounds and 8 to 13 minutes per run. *heal* added 2,500 rounds and 10 to 14 minutes. That is my second recipe for *heal*: a first try, trained from scratch with smaller holes, healed poorly, so I replaced it. The rules are smaller than the paper's (12 numbers per cell, not 16) and training was short, so better healing than mine is certainly possible.

[`_tools/neural_ca_check.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/neural_ca_check.py) reproduces the numbers in this post from the weights your browser loads, in about a minute. The control row needs `--control`. It uses the same random numbers as the figures, and over 1,000 steps its errors match the JavaScript to better than one part in a billion. The dish runs live, so your numbers after a cut will depend a little on when you press the button. I also repeated the half-cut test in the JAX training code with different random numbers, and got the same pattern in every run.

## References

<ol>
<li id="ref-1">A. Mordvintsev, E. Randazzo, E. Niklasson, M. Levin. <a href="https://distill.pub/2020/growing-ca/">Growing Neural Cellular Automata</a>. Distill, 2020.</li>
<li id="ref-2">E. R. Porrello, A. I. Mahmoud, E. Simpson, J. A. Hill, J. A. Richardson, E. N. Olson, H. A. Sadek. <a href="https://doi.org/10.1126/science.1200708">Transient Regenerative Potential of the Neonatal Mouse Heart</a>. Science 331, 2011.</li>
<li id="ref-3">C. H. Edmondson. <a href="http://hbs.bishopmuseum.org/pubs-online/pdf/op11-8.pdf">Autotomy and Regeneration in Hawaiian Starfishes</a>. Occasional Papers of the Bernice P. Bishop Museum 11(8), 1935.</li>
<li id="ref-4">M.-K. Kvalsund, J. Stovold. <a href="https://arxiv.org/abs/2604.12720">Stability and Geometry of Attractors in Neural Cellular Automata</a>. 2026.</li>
<li id="ref-5">J. Stovold. <a href="https://arxiv.org/abs/2508.06389">Identity Increases Stability in Neural Cellular Automata</a>. ALIFE 2025.</li>
<li id="ref-6">E. Randazzo, A. Mordvintsev, E. Niklasson, M. Levin. <a href="https://distill.pub/selforg/2021/adversarial/">Adversarial Reprogramming of Neural Cellular Automata</a>. Distill, 2021.</li>
<li id="ref-7">F. Zuo, J. Shi, Y. Liu. <a href="https://arxiv.org/abs/2609.36797">Where Does Randomness Matter in Neural Cellular Automata?</a> arXiv:2609.36797, 2026.</li>
</ol>

<script src="{{ '/assets/neural-ca/neural-ca-core.js' | relative_url }}"></script>
<script src="{{ '/assets/neural-ca/neural-ca.js' | relative_url }}"></script>
