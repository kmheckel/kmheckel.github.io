---
layout: post
title: "The longest thought"
date: 2026-12-24
description: "A busy beaver for spiking neural networks: how long can a tiny integrate-and-fire brain stay active before it falls silent for good? Exact answers up to four neurons, towers of exponentials at five and six, and 35 open questions about perfect squares."
tags: [spiking-neural-networks, busy-beaver, coq, computability]
---

<link rel="stylesheet" href="{{ '/assets/longest/longest.css' | relative_url }}">

Here is a question that sounds as if it should have a small answer. Take a handful of spiking neurons, wire them together, and kick one of them once. Spikes excite and inhibit, the activity rattles around, and one day, perhaps, everything falls silent for good. **How long can a tiny spiking brain stay active before it stops?**

This is the *busy beaver* game. Tibor Rado posed it in 1962 for Turing machines: among all machines with n states that eventually halt, which one runs the longest? He showed that no program can compute the answer for every n [[1]](#ref-1), and Scott Aaronson's survey shows that the same recipe works for any model of computation [[2]](#ref-2). For five-state Turing machines the answer, 47,176,870 steps, was settled in 2024 by the bbchallenge collaboration, with a proof checked by the Coq proof assistant and written up in 2025 [[3]](#ref-3).

I played the same game with the simplest spiking neuron that still has memory:

- **Integrate and fire.** Each neuron holds a whole-number potential. It fires on a tick if its potential is at least 1, and then resets to 0.
- **Ternary weights.** Every connection is −1, 0 or +1. Self-connections are allowed.
- **No leak.** A potential stays where it is until a spike arrives. Inhibition is never forgotten.
- **One kick.** At tick 0 neuron 0 has potential 1 and every other neuron has 0. Nothing else ever comes in from outside.

All neurons update together. The *lifetime* is the first tick on which no neuron fires; after that nothing can ever change again. Call **L(n)** the longest lifetime of any n-neuron network that does fall silent. That is the whole game.

*This project was built over one night with Claude as a research collaborator. Every result below carries a label saying how strongly it is established.*

## Run one yourself

The figure below runs the model exactly. Pick a network, step through it or press play, and watch the spikes pile up in the raster and the potentials move in the bars. Click any weight to change it, or type a whole network. The champions for one to four neurons are there, so you can check for yourself that the best four-neuron network is silent after 39 ticks.

{% include longest/sim.html %}

The bars hold the key to the whole story. A positive potential can never exceed n: a neuron that fires restarts at 0, and it can receive at most n in one tick. So **all of the unbounded memory is inhibitory debt**: neurons pushed far below zero, which must be paid back one excitatory spike at a time before they can fire again. A debt is a counter with no upper limit. Every long-lived network below is, underneath, a machine for juggling debts.

## Small brains, exact answers

Here is what is known. I mark each claim with one of four strengths: <span class="lt-tag lt-coq">Coq</span> means a theorem checked by the Coq proof assistant with no added axioms; <span class="lt-tag">program, checked twice</span> means a computer result confirmed by a second program with separate code; <span class="lt-tag">algebra, tested</span> means a short derivation by hand, tested by program but not formalised; <span class="lt-tag">conjecture</span> means evidence, not proof.

| Neurons | L(n), in ticks | Strength |
|---|---|---|
| 1, 2, 3, 4 | **1, 3, 9, 39** | exact <span class="lt-tag lt-coq">Coq</span> |
| 5 | **at least 2<sup>2<sup>2<sup>51,729,773</sup></sup></sup>** | lower bound <span class="lt-tag lt-coq">Coq</span> |
| 6 | **more than 10↑↑16**, a tower of sixteen tens | lower bound <span class="lt-tag lt-coq">Coq</span> |
| any n | **not computable** | Minsky's theorem plus a <span class="lt-tag lt-coq">Coq</span> construction |

**One to four neurons.** Coq runs an exhaustive search over every ternary network and proves that it covers all of them. A separate program, written from the rules alone, checks all 3<sup>16</sup> = 43,046,721 four-neuron networks one by one and agrees. Exactly 12 of them reach 39 ticks, and they form two families up to relabelling.

**Memory matters.** If every neuron forgot its potential after each tick, n neurons would have at most 2<sup>n</sup> firing patterns, and the maxima would be 1, 3, 5 and 11 <span class="lt-tag">program, checked twice</span>. From three neurons on, remembered inhibition beats that ceiling. The three-neuron champion shows how: neuron 0 builds a debt of 3, and neuron 2, which excites itself, pays it back one unit per tick before neuron 0 fires one last time. <a class="lt-link" href="#lt-sim" data-lt-net="--+/++-/-++">Load it</a> and step through the nine ticks.

## Five neurons: a tower of exponentials

The jump from four neurons to five is absurd. The network `+0--+/++00-/+--00/0+-+-/-0-++` falls silent, Coq proves its exact lifetime, and that lifetime is at least

<div class="lt lt-eqn">2<sup>2<sup>2<sup>51,729,773</sup></sup></sup> ticks<small>In decimal, the number of digits in its number of digits is itself fifteen to sixteen million digits long.</small></div>

**How it counts.** The champion keeps two debts. Call them x and c. Each lap around its loop roughly doubles x and takes 3 off c. When c runs out, its remainder modulo 3 decides what happens. A remainder of 0 lets everything go quiet. A remainder of 1 or 2 turns the now enormous x into the next c, and the countdown starts again. So every survival replaces a number by an exponential of it.

{% include longest/champion.html %}

It survives four times and dies on the fifth. The first three eras are small enough to write down: 1 doubling, then 20, then 51,729,747. After that the numbers no longer fit in any computer, but Coq does not need to write them down: it proves the lap rule for every x and works with an exact closed formula for the lifetime. A computation from the exact formula even gives the last 30 digits of the lifetime: …923626725031007673057249241505.

You can <a class="lt-link" href="#lt-sim" data-lt-net="+0--+/++00-/+--00/0+-+-/-0-++">load the champion</a> into the simulator and play it at full speed. You will see the debts grow, each lap about twice as long as the one before. You will not see the end.

**Six neurons go further.** The network `+---+0/+++-0-/+-++0-/-+-+-0/--+++0/--+-+-` runs a single loop on three numbers: one, q, doubles while another, k, counts down in fours. When k runs out, a multiple of the enormous q becomes the next countdown, unless k ends on exactly 3, in which case the network dies. That happens in the sixteenth countdown, after more than 10↑↑16 ticks <span class="lt-tag lt-coq">Coq</span>. The numbers cannot be written down, so Coq follows their remainders modulo powers of 12 all the way to the end. This record came from one night of searching, and longer six-neuron networks probably exist.

**And no program can compute L.** Coq also proves that every register machine, the simple counter machines Minsky used, compiles into one of these networks with the same halting behaviour. Each register is the debt of one neuron, and a machine that halts after s steps gives a network that lives between s and 3s + 1 ticks. Minsky proved that halting is undecidable for register machines [[4]](#ref-4), so it is undecidable here too. And L cannot be computable: if it were, you could decide whether any network halts by running it for L(n) + 1 ticks. There is even an explicit universal network with 40 neurons: Coq proves that it runs a fixed 22-instruction register machine that Korec showed to be universal [[13]](#ref-13) <span class="lt-tag lt-coq">Coq</span>. Universality of spiking systems with ±1 weights is not new in itself [[5]](#ref-5). What is new, as far as I can tell, is the busy beaver function for spiking networks; the nearest relative I know is a busy beaver for reaction systems [[6]](#ref-6).

## The 35 networks nobody can decide

So is the five-neuron champion actually the best? Almost certainly, but not provably. An exhaustive search of every five-neuron network settles all but **35** of them. Those 35 have not stopped, and nobody has shown that they never will. If none of them ever stops, the champion's lifetime is exactly L(5).

The good news is that they are not mysteries in the way a random program is. The 35 are only 13 different circuits, started from different neurons. And for every one of the 35, **Coq proves that the network falls silent if and only if an explicit rule on a few whole numbers, started from a stated point, ever reaches its fatal case.** The networks have been turned, exactly, into questions about arithmetic.

**A worked example.** Take the network `+-+-+/++--+/-++-+/-+++-/--0++`. One tick after the kick, its potentials, listed in a convenient order of the neurons, are (1, 1, −X, −D, −Y) with (X, D, Y) = (1, 1, 1). From then on its whole life follows this rule, with r = D − X <span class="lt-tag lt-coq">Coq</span>:

| case (first that applies) | (X, D, Y) becomes |
|---|---|
| D ≥ 2X + 5 | (X + 3, D − X − 2, Y + 2X + 8) |
| **D = 2X + 4** | **silence** |
| 4 ≤ r ≤ X + 3 | (r − 1, Y + D + 5, r) |
| r = 3 | (2, Y + X + 8, 3) |
| r = 1 or 2 | (1, Y + X + 7, 2) |
| r = 0 | (2, Y + X + 7, 3) |

Call the first line a *lap* and the others *restarts*. During a run of laps the debt D is paid back in instalments X + 2, X + 5, X + 8, and so on, each 3 more than the last. The network dies only if the debt runs out on exactly the wrong value. After m instalments the total paid is a quadratic in m, so "lands exactly on the fatal value" means "a quadratic has a whole-number root", and that is a perfect-square question <span class="lt-tag lt-coq">Coq</span>:

<div class="lt lt-eqn">Δ = (2X + 1)² + 24D + 72 is a perfect square s², with s ≡ 2X + 1 (mod 6)<small>checked at the start of each run of laps; the network then dies before its next restart</small></div>

D roughly doubles at every restart, so Δ grows fast and perfect squares get rare. The figure below follows the rule exactly, from (1, 1, 1), using whole numbers of any size. Each dot is one restart: how far Δ is from the nearest perfect square, measured against √Δ, which is how far a random number of that size typically is. A fatal hit would be a dot on the orange line at zero.

{% include longest/cryptid.html %}

The dots scatter just below the top, with an occasional close call, much as they would for random numbers. Nothing drifts toward zero. The project followed this orbit through more than 20,000 restarts without a hit. If Δ behaved like a random number, the chance of a square at restart k would shrink like 2<sup>−k/2</sup>, and a later hit would be wildly unlikely.

**That is a heuristic, not a proof**, and the busy beaver community has seen such odds fail. Two problems in the BusyBeaverWiki's "Beaver Math Olympiad" did reach their targets after very long runs [[8]](#ref-8). This is the kind of argument Conway called "probvious", and he argued that statements of this kind may well be unprovable [[7]](#ref-7). Two other five-neuron networks also looked open at first and folded an interval onto itself, a little like the Collatz map. They turned out to fall into an exact repeating pattern, after 12,276 and 1,086 steps, and so run forever. A chaotic-looking orbit can hide exact structure.

**All 35 have the same shape.** Every circuit pays a debt in instalments that grow by 3, and dies only if exactly the wrong amount is left. For 31 of the 35, Coq proves the complete statement: the network falls silent if and only if a number computed from some state it visits is a perfect square <span class="lt-tag lt-coq">Coq</span>. The other four have extra ways to die; for them the lap has the same perfect-square form <span class="lt-tag">algebra, tested</span>. Between them, the 35 networks pose 12 distinct rules, followed along 34 distinct orbits. Following the rules in closed form, each circuit has been run for between 21 phases (by then the numbers have millions of digits) and over 100,000 phases. None has stopped. I also looked for a modulus that would rule the fatal square out, and found none: for some of the rules every modulus up to 400 allows it, and for one every modulus up to 3,999. The likely reason is that the number of laps in each phase is a square root of the current numbers, and its remainders look random. A proof will probably need a new idea.

One word I have avoided: busy beaver hunters call the hardest holdouts *cryptids*. The BusyBeaverWiki withholds that label from problems that nobody has argued are hard [[9]](#ref-9), and nobody has made that argument for these. So I call them what they are: **open** <span class="lt-tag">conjecture: none of the 35 ever stops</span>.

## How I know any of this

A busy beaver claim is only as good as the search behind it, so the checks were layered:

- **An exhaustive search** visits every five-neuron network once, up to relabelling: 12,710,324,802 cases, written in Rust.
- **A second engine**, with its own code and mostly different deciders, repeated the whole sweep. It found 3,172,925,286 that fall silent against the first engine's 3,172,925,289. The three it missed are among its own undecided cases, and an independent simulator confirmed their lifetimes. Both engines leave the same 35 open <span class="lt-tag">program, checked twice</span>.
- **Small independent checkers**, which share no code with either engine and do not search, re-tested the 166 hardest verdicts that only one engine could settle. As a test of one of them, I changed one weight in 800 proofs; 244 of the changed networks do fall silent, and the checker accepted none of those.
- **Two hostile reviews**, one of the code and one of the write-up, each with the brief to refute. Neither refuted a headline result. One fed the deciders states from networks known to halt, where any "runs forever" verdict would be a bug, including 762,772 decider calls on states from networks that halt late. It found no wrong answer.
- **Coq** for every theorem labelled as such: the small values, the five-neuron champion's exact lifetime, the six-neuron bound, the 35 exact rules, the perfect-square form of 31 of them, universality, the 40-neuron universal network, and the two leak theorems below.

What is not in Coq: the upper half of the five-neuron result. That rests on the search programs above and on the 35 open networks.

## What leak does to all this

If you train spiking networks, you will have noticed that my neuron has no leak. It is a special case of the discrete-time leaky integrate-and-fire neuron used to train deep spiking networks [[10]](#ref-10), with the decay β set to 1 and a hard reset to zero. Real chips have leak and finite precision, and any leak in finite precision turns a network into a finite automaton [[11]](#ref-11), as does even a little analog noise [[12]](#ref-12). So what survives when the neurons forget? A separate program, written from the rules alone, worked out the exact maxima for up to four neurons. An independent reimplementation agreed with it on 5,817 random networks and on every champion it listed. The table holds computer results, not Coq proofs:

| variant | n=1 | n=2 | n=3 | n=4 |
|---|---|---|---|---|
| no leak (the model above) | 1 | 3 | 9 | 39 |
| no memory at all (potential forgotten each tick) | 1 | 3 | 5 | 11 |
| subtractive leak, one unit per tick toward 0 | 1 | 3 | 5 | 11 |
| v ← ⌊v/2⌋ each tick | 1 | 3 | 8 | 19 |
| v ← ⌊3v/4⌋ each tick | 1 | 3 | 9 | 39 |
| v/2 or 3v/4, rounded toward 0 | 1 | 3 | 5 | 11 |
| clip potentials to [−1, 1] | 1 | 3 | 8 | 19 |
| clip to [−2, 2] | 1 | 3 | 9 | 25 |
| clip to [−4, 4] | 1 | 3 | 9 | 39 |
| clip to [−8, 8] | 1 | 3 | 9 | **55** |
| weights −2 … 2, no leak | 1 | 3 | 20 | **5.5 × 10<sup>15</sup>** |

Every entry is an exact maximum over all networks. The last one, exactly 5,523,389,192,778,088 ticks, needed its own enumeration of all 5<sup>16</sup> networks, run once by one program, so I trust its maximality a little less; four calculations agree on the champion's lifetime. Three things surprised me:

- **A step leak loses no power at all.** You might expect a leak of one unit per tick toward zero to cap every debt. It does for one or two neurons, but from n = 3 on two inhibitors firing together outpace it: in `+00/+00/--0`, neuron 2's potential is −t at tick t. And in general it costs nothing but neurons. Coq proves that every n-neuron network without leak is copied exactly by a step-leak network of 2n + 2 neurons: two copies of each neuron, one extra neuron that fires whenever anything else did and cancels the leak, and one starter. The copy lives exactly two ticks longer <span class="lt-tag lt-coq">Coq</span>. So halting stays undecidable under step leak, and its busy beaver is just as uncomputable. For tiny networks the leak still bites: with up to four neurons the maxima collapse to 1, 3, 5, 11.
- **Clipping can make lifetimes longer.** With potentials clipped to [−8, 8], four neurons last 55 ticks, more than the 39 they manage without clipping. The clipped champion `+--+/-+-+/+-+-/--++` never stops at all without clipping: its debt keeps growing. Clipped, the debt saturates and the network halts after about B²/2 ticks for a clip at ±B (527,877 ticks for B = 1024; 8,402,949 for B = 4096). That growth was measured, not proved, but it means a clipped network is not bounded by the unclipped record.
- **The records collapse under leak.** Under subtractive leak and under the multiplicative leaks in the table, both the five-neuron champion and the six-neuron record become immortal within 15 to 56 ticks. With clipping at any bound tried, up to ±2<sup>20</sup>, they also become immortal, after about 12B ticks. (One variant that leaks after adding the input kills both at tick 1.) They do not die young. They lose the exact "debt paid off" moment that would end them, and cycle forever. The towers need unbounded, exact debt.

**Exact fractional leak is tame.** One more result is proved in Coq. If every quiet neuron's potential is multiplied by exactly 1/q each tick, for a whole number q ≥ 2 (halving, say), with no rounding at all, the network fires exactly like one that stores only the integer part of each potential. Those integers stay in a fixed range, so a ternary network of n neurons that falls silent does so within (3n + 1)<sup>n</sup> ticks <span class="lt-tag lt-coq">Coq</span>, and that busy beaver game is computable. For other fractions, such as 3/4 or 9/10, with exact unrounded potentials, the question is open.

For practitioners, I think the takeaway is that leak and clipping are not small perturbations of this kind of dynamics. Clipping, multiplicative leak with rounding, and exact leak by 1/q all make the game computable; a leak of one unit per tick does not. And in the clipped case the longest transients can get longer rather than shorter.

**Does debt matter when you train?** I ran a small experiment: recurrent networks of 32 or 64 neurons, surrogate gradients, hard reset, no leak, 8 seeds, and a floor under the membrane potential. The plan and hypotheses were written down before any run with a finite floor. The answer depends on the task:

| floor, in thresholds | hold a count through 40 silent steps | digits, one pixel at a time |
|---|---|---|
| 0 | 25.0% | **74.6%** |
| −2 | 45.0% | 73.0% |
| −8 | 99.5% | 67.3% |
| none | **99.9%** | 57.3% |

When a value must survive silence, the trained networks keep it almost entirely below zero: erase the negative potentials at the end of the delay and accuracy falls from 99.9% to 25%; erase the positive ones and nothing happens. On digits, unlimited debt hurts, probably because it buries neurons so deep that they never fire again. These are toy tasks and small networks, so please don't read the digits column as advice: I would not expect that gain to carry over to other tasks or neuron models.

There is also a tidy hardware fact. With integer weights and thresholds and β = 1/2, a right shift that rounds *down* loses nothing: not one spike differs from exact arithmetic. Written as `v - (v >> 1)`, which rounds up, it does change spikes.

## What's next

The open problems I would most like to see solved:

1. **Settle the 35.** Does any of the 12 rules ever hit its fatal case on its orbit? A hit would give a new value of L(5). A proof of no hit seems to need a new idea, since no modulus I tried rules it out.
2. **Formalise the rest of L(5).** The 9.5 billion five-neuron cases that run forever were settled by programs, not by Coq.
3. **Beat the six-neuron record.** One night of searching found 10↑↑16. Is there a six-neuron network whose run grows even faster?
4. **Leak.** Is halting decidable for exact leak by fractions other than 1/q, such as 3/4 or 9/10?
5. **Finer weights.** Confirm the four-neuron value for weights −2 … 2 with a second program, or in Coq.
6. **Small universal networks.** Can a universal network in this model have fewer than 40 neurons?

The code, the Coq proofs and a draft paper with every result and its strength label will be linked here when the repository is public.

## References

<ol class="lt-refs">
<li id="ref-1">T. Radó. <a href="https://gwern.net/doc/cs/computable/1962-rado.pdf">On non-computable functions</a>. <em>Bell System Technical Journal</em>, 1962.</li>
<li id="ref-2">S. Aaronson. <a href="https://www.scottaaronson.com/papers/bb.pdf">The Busy Beaver Frontier</a>. 2020.</li>
<li id="ref-3">The bbchallenge Collaboration. <a href="https://arxiv.org/abs/2509.12337">Determination of the fifth Busy Beaver value</a>. arXiv:2509.12337, 2025.</li>
<li id="ref-4">M. L. Minsky. <em>Computation: Finite and Infinite Machines.</em> Prentice-Hall, 1967.</li>
<li id="ref-5">J. Wang, H. J. Hoogeboom, L. Pan, G. Păun. Spiking neural P systems with weights and thresholds. <em>Proc. 10th Workshop on Membrane Computing (WMC10)</em>, 514–533, 2009. <a href="http://www.gcn.us.es/?q=procwmc10">Proceedings</a>.</li>
<li id="ref-6">A. Alhazov, R. Freund, S. Ivanov, S. Verlan. <a href="https://link.springer.com/article/10.1007/s11047-025-10037-6">The busy beaver game for reaction systems</a>. <em>Natural Computing</em> 24, 1013–1027, 2025.</li>
<li id="ref-7">J. H. Conway. On unsettleable arithmetical problems. <em>American Mathematical Monthly</em> 120(3), 192–198, 2013.</li>
<li id="ref-8">BusyBeaverWiki. <a href="https://wiki.bbchallenge.org/wiki/Beaver_Math_Olympiad">Beaver Math Olympiad</a>. Community wiki.</li>
<li id="ref-9">BusyBeaverWiki. <a href="https://wiki.bbchallenge.org/wiki/BMO1">BMO1</a>. Community wiki.</li>
<li id="ref-10">J. K. Eshraghian, M. Ward, E. O. Neftci, X. Wang, G. Lenz, G. Dwivedi, M. Bennamoun, D. S. Jeong, W. D. Lu. <a href="https://arxiv.org/abs/2109.12894">Training spiking neural networks using lessons from deep learning</a>. <em>Proceedings of the IEEE</em>, 2023.</li>
<li id="ref-11">S. Dey, A. Dimitrov. <a href="https://arxiv.org/abs/2109.10835">Mapping and validating a point neuron model on Intel's neuromorphic hardware Loihi</a>. 2021.</li>
<li id="ref-12">W. Maass, P. Orponen. On the effect of analog noise in discrete-time analog computations. <em>Neural Computation</em> 10(5), 1071–1095, 1998.</li>
<li id="ref-13">I. Korec. Small universal register machines. <em>Theoretical Computer Science</em> 168(2), 267–301, 1996.</li>
</ol>

<script src="{{ '/assets/longest/longest.js' | relative_url }}"></script>
