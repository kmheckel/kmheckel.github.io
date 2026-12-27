---
layout: post
title: "The machine that improves without learning"
description: "Ashby's Homeostat answers every crisis by rewiring itself at random. It keeps no memory of what failed, and yet it breaks down less and less with age. An interactive look at where the improvement comes from, and at what would turn it into learning."
tags: [adaptive-systems, cybernetics, ultrastability, simulation]
image:
  path: /assets/images/homeostat.png
  width: 1200
  height: 630
  alt: "The title 'The machine that improves without learning' beside a curve of crisis rate against age. It falls, then one unit is reversed and it starts again from the top."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/homeostat/homeostat.css' | relative_url }}">

Here is a machine with an odd life story. It has four needles, wired to push and pull on each other. When a needle swings too far, the machine rips out its wiring and puts in a new one, chosen at random. It takes no notes. It never works out what went wrong. Its thousandth guess is exactly as bad as its first. And yet the older it gets, the less often it breaks down. In the simulation below, a machine aged 100,000 steps has about 100 times fewer crises than it had in its youth.

**How can something improve if it never learns?**

The machine is a cartoon of the Homeostat, which W. Ross Ashby finished building at Barnwood House, a psychiatric hospital in Gloucester, in March 1948 [[1]](#ref-1). The explanation is his too. In *Design for a Brain* he argued that small random knocks weed out the fragile wirings, so that a machine is improved simply by "roughing it" [[2]](#ref-2). What I add here is a version you can torment.

{% include homeostat/lead.html %}

Let it reach age 10,000, by which time crises have dropped from about 21 per 1,000 steps to 2.4. (*Run on to 100,000* takes them to 0.19.) Then try these, using *Start over* between them:

- **Reverse unit 1.** Every input to one of the four units changes sign. Half of the machines have a crisis within 30 steps. As newborns they took 34. Ten thousand steps of getting better are gone, and the new curve climbs onto the dashed one, which shows newborns.
- **Double the noise.** This hurts, but age now counts for something: half of the machines last about 500 steps or more. For newborns in the same doubled noise it is only 26. (Press *Halve the noise again* before you start over.)
- **Rewire only the unit in pain.** A new wiring now replaces just the inputs of the needle that went too far. At age 10,000 the rate is down to 0.09 crises per 1,000 steps, against 2.4 with everyone rewired. Remember this one. It turns out to be a different kind of machine.

## Bad wirings die young

Each step, the needles move by

<div class="hs hs-eqn">x ← x + 0.1 · W x + noise<small>x holds the four needles · W is the 4 × 4 wiring, each entry drawn uniformly from −1 to 1 · a needle beyond ±1 is a crisis</small></div>

Whether a wiring W is any good depends mostly on its growth rate, the largest real part among its eigenvalues. Below zero, the needles drift back to the centre after any push, provided the time step is small enough. (At the step of 0.1 used here, about 8% of these wirings, mostly ones close to the line, still swing slowly outward, so the line is a very good guide but not an exact one.) Above zero, some push feeds itself until a needle hits the limit.

Random wirings are mostly awful. Only 3.8% are stable. An unstable one lasts 44 steps on average, and the median stable one lasts 2,665. A few last for more than 100,000.

Now do the bookkeeping. A machine keeps guessing until it happens on a good wiring, and bad guesses are over quickly. So after a while, nearly every machine you look at is sitting in one of the rare good ones. In the long run,

<div class="hs hs-eqn">chance of being in service ∝ chance of being drawn × average lifetime<small>the guesses stay the same; the time spent on each one does not</small></div>

Slide the age below and watch the two halves of that sentence. The top histogram shows the wirings the machines are using. The bottom one shows the replacements they have just drawn.

{% include homeostat/filter.html %}

With *everyone* rewired, the top histogram slides left across the line, from 4% stable to 96%. The bottom one only jitters, between 3% and 5%. Wirings drawn after age 10,000 have a median lifetime of 35 steps, and so do wirings drawn before age 100.

There is a strict way to check that nothing else is going on. Take 40,000 newborn wirings, record how long each lasts, and throw everything else away. If every crisis really is a fresh start, those lifetimes alone must determine the whole ageing curve, through what is called the renewal equation. I ran it. The prediction follows the simulated curve over five powers of ten in age, to within about 13%. The larger gaps come late, where crises are rare and the samples are noisy. The ageing curve needs no ingredient that the newborns did not already have.

## "So it's just survivorship bias"

Yes. That is the whole mechanism. But it is worth being careful about *whose* survival.

The classic case is Frank Proschan's study of air-conditioning units on aircraft [[3]](#ref-3). Pool the failures of a whole fleet, and the failure rate seems to fall with the time since the last failure, as if the units got better with use. Look at each plane separately and its rate is constant. Some planes just have a higher rate than others. The short gaps come mostly from those, and the long gaps from the good ones. The improvement is in the statistics.

In the Homeostat no machine ever leaves the sample. All 400 are still there at the end, and all 400 are in the count. What dies is the wiring, and a dead wiring is replaced from the same bag. That turns a trick of averaging into a real benefit. If you owned one of these machines, you could expect less trouble next year than this year.

Physicists meet the same arithmetic in glassy materials. In Bouchaud's trap model [[4]](#ref-4), a system hops between states whose lifetimes vary enormously. The longer you wait, the deeper the trap you will probably find it in, so its behaviour depends on its age although nothing in it is wearing in.

## What would make it learning?

If falling error is not enough, what is? I think the useful question is: **what survives a failure?**

Between crises, the Homeostat does carry a trace of its past, because the wiring now in service has passed a long test. But that trace exists only as long as the wiring does. At the next crisis it goes, and the machine is a newborn in the full sense.

This is why reversing one unit is so cruel. You might hope that a well-tested wiring would be at least half right afterwards. It is always wrong. For a stable machine with four units, the determinant of W is positive, because it is the product of four eigenvalues whose real parts are all negative. Reversing a unit multiplies one row by −1, so the determinant turns negative, and then at least one eigenvalue must be a positive number. The machine runs away. The same argument works for any number of units. In a test of 5,000 stable wirings, not one stayed stable.

That gives us a clean experiment. Let two worlds take turns: A, the normal machine, and B, the same machine with unit 1 reversed. No wiring is stable in both. So each switch forces a failure, and we can count crises on the first visit to A, the second, the third. Psychologists call an improvement here *savings*.

{% include homeostat/savings.html %}

**Rewire everyone: no savings.** About 43 crises on the first visit, about 42 on the fourth. Ashby saw this in his own machine and said so plainly. Given a problem A, then B, then A again, it treats A "as if it had never encountered A before" [[5]](#ref-5).

**A notebook with four lines: big savings.** The guessing is just as blind. But wirings that served well are written down and tried first, and by the fourth visit to A the average has gone from 38 crises to 4.

**Only the unit in pain: savings with no notebook at all.** This is the surprise. The average goes from 10 crises to 3. Go back to the histograms, switch to *only the unit in pain*, and move the slider. Now the *bottom* histogram moves too: 4% of the first wirings are stable, and 30% of the replacements drawn near the end. The guesses themselves are getting better.

The reason is that a crisis no longer wipes everything. The rows that were not blamed stay, and with age they are more and more often rows that have held up well. Each new guess is usually one random row joining three of those. Nobody stored a memory on purpose. Assigning blame, even this crudely, left one behind.

So here is where I would draw the line. When only the thing in use gets better, you are looking at selection. When the *next guess* gets better, something has been learned. The same line runs through random search and evolution: random search draws every candidate afresh, while evolution draws the next candidate from the survivors.

It is also a practical test for anything that seems to improve with experience, whether it is a team, a trading strategy or a self-tuning server. Break it in a way that forces a new choice, and see whether the new choice is better than the first one was.

## The real Homeostat

My cartoon takes liberties, so here is what the hardware was, from Ashby's own description [[2]](#ref-2)[[5]](#ref-5).

There were four units. Each carried a pivoted magnet with a wire dipping into a trough of water, which turned the magnet's angle into a voltage and so into an output current. Each unit's output went to the coils of the other three, and could also act on itself. The random part was a telephone-style stepping switch, or *uniselector*, one per unit, with 25 positions. Its values were copied from Fisher and Yates' table of random numbers. When a magnet went past about 45°, that unit's switch moved on, one position every few seconds, until the trouble stopped. Ashby called values that sit still and then jump like this *step-functions*. The four switches gave 25<sup>4</sup> = 390,625 combinations.

So the differences matter:

- **The real machine blamed the unit in pain.** Each switch answered only to its own needle. That is my second setting, not my first. In Ashby's recorded demonstration of forgetting, only one connection was under switch control, so no unblamed switch could have carried anything over. My model suggests that with all four switches live it would have shown some savings. That is a guess about a machine I can't run.
- **Its choices were finite and fixed.** Twenty-five settings per unit, in a set order, covering only the links between units. Mine draws fresh numbers forever, self-feedback included.
- **Its knocks came from the operator.** Mine come from constant noise. Without knocks, a stable setting would simply stay.
- **My needles restart at the centre after a crisis**, and my units obey a straight-line law right up to the limit.
- **My reversal is harsher.** It flips all of a unit's inputs, its own feedback included. Spare that feedback, and half the old machines last 135 steps or more, instead of 38 (both measured from centred needles). Ashby typically reversed a single connection, and showed the machine finding a new stable setting.

## Where this stops

**The improvement has a ceiling.** Weights between −1 and 1 can only be so stable, and noise gets everyone in the end. With the noise doubled from birth, the rate falls only from about 31 per 1,000 steps to about 5.

**Blind guessing does not scale.** The chance that a random wiring is stable is 25% for two units, 3.8% for four and about 0.01% for eight. Ashby measured the same decline on his hardware for two, three and four units [[2]](#ref-2). He later returned to it with Gardner [[6]](#ref-6), and Robert May derived a famous general result about large systems [[7]](#ref-7). A blind machine with a hundred units would, for all practical purposes, never find a wiring worth keeping.

**A forgiving world is assumed.** Failure here costs one crisis and a rewiring. If a crisis kills you, there is no second guess, and Proschan's planes are the better picture.

**My line between selection and learning is a proposal**, not a theorem. Ashby himself was happy to use ultrastability, his name for this second loop, as an account of learned behaviour. What he saw clearly is that a brain needs more than this. It must add new adaptations without destroying the old, and a good part of the second edition of his book is about how.

## How the numbers were made

The three figures run in your browser with fixed seeds, so the numbers above are the ones you will see until you press *New machines*. The rest come from one script, `_tools/homeostat.js`, which uses the same code as the figures and takes about a minute and a half: lifetimes from 40,000 wirings, the ageing curve from 1,000 machines run for 100,000 steps, and reversals from 2,000 machines. I checked the stable fractions, the reversal result and the first 10,000 steps of the ageing curve with a separate program that shares no code with the figures.

## References

<ol class="hs-refs">
<li id="ref-1">The W. Ross Ashby Digital Archive. <a href="https://www.rossashby.info/biography.html">Biography: the Homeostat</a>. Quotes Ashby's journal on the day it first worked. Ashby's first published account is "Design for a brain", <em>Electronic Engineering</em> 20, 379, December 1948.</li>
<li id="ref-2">W. R. Ashby. <a href="https://archive.org/details/designforbrain00ashb"><em>Design for a Brain</em></a>. Wiley, 1952 (the link is to the corrected 1954 reprint). The machine is in section 8/8, "roughing it" in 13/4 and 13/5, the counts of stable settings in 20/12, and the arithmetic of selection in 23/4.</li>
<li id="ref-3">F. Proschan. <a href="https://doi.org/10.1080/00401706.1963.10490105">Theoretical explanation of observed decreasing failure rate</a>. <em>Technometrics</em> 5(3), 375–383, 1963.</li>
<li id="ref-4">J.-P. Bouchaud. <a href="https://doi.org/10.1051/jp1:1992238">Weak ergodicity breaking and aging in disordered systems</a>. <em>Journal de Physique I</em> 2, 1705–1713, 1992.</li>
<li id="ref-5">W. R. Ashby. <a href="https://archive.org/details/designforbrainor00ashb"><em>Design for a Brain: The Origin of Adaptive Behaviour</em></a>. Second edition, Chapman &amp; Hall, 1960. The quotation is from section 10/5; the machine is described in chapter 8.</li>
<li id="ref-6">M. R. Gardner, W. R. Ashby. <a href="https://doi.org/10.1038/228784a0">Connectance of large dynamic (cybernetic) systems: critical values for stability</a>. <em>Nature</em> 228, 784, 1970.</li>
<li id="ref-7">R. M. May. <a href="https://doi.org/10.1038/238413a0">Will a large complex system be stable?</a> <em>Nature</em> 238, 413–414, 1972.</li>
</ol>

<script src="{{ '/assets/homeostat/homeostat-core.js' | relative_url }}"></script>
<script src="{{ '/assets/homeostat/homeostat.js' | relative_url }}"></script>
