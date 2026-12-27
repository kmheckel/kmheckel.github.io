---
layout: post
title: "Where you put the switch"
description: "A fly leg and a swimming worm both drive opposing muscles with separate motor neurons. Their wiring puts the choice between sides in different places. A tour of two connectomes through Principles of Neural Design."
tags: [connectomics, neuroscience, c-elegans, drosophila]
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/pond/pond.css' | relative_url }}">
<div class="pd pd-src" data-base="{{ '/assets/pond/' | relative_url }}" hidden></div>

A muscle can only pull. To move a joint both ways you need two muscles and two sets of motor neurons. A fruit fly does this in each leg. A nematode, *C. elegans*, does it with the dorsal and ventral sides of its body. **Where, above the motor neurons, is the choice between the two made?**

Peter Sterling and Simon Laughlin's *Principles of Neural Design* [[1]](#ref-1) asks why brains are built as they are, and answers with ten rules of economy. The book has a worm in chapter 2, which follows computation from bacterium to worm, and a fly in chapter 9, on the first stage of fly vision. Chapter 13 is about efficient wiring [[2]](#ref-2). The full wiring diagram of the fly's nerve cord came after the book, so I wanted to hold some of its rules against it, and against the worm's.

Most of what follows retells what others found. The one-line versions of the principles are my own wording, not quotes, and I wrote them without the book's text to hand.

{% include pond/switch.html %}

In the fly leg, most premotor cells already have a side. A cell that drives the muscle that bends a joint mostly leaves the muscle that straightens it alone. Inhibitory cells are one-sided too. In the worm, the cells above the motor neurons mostly feed both dorsal and ventral. Press **Forward or backward** and the worm's cells suddenly look like the fly's.

So both animals keep their choices on separate lines. They differ in *which* choice. The fly's premotor cells choose a direction of a joint. The worm's command cells choose a direction of travel, and the alternation between the two sides of the body is made lower down. A leg joint and a swimming wave are different jobs, so this is a comparison of designs, not a like-for-like test.

## Send only what is needed

One way to read the rules "send only what is needed" and "sparsify" is this: do not make one signal carry two meanings that the receiver must pull apart.

**Fly.** I took three pairs of opposing muscles in each of the six legs: bend and straighten at two joints, and rotate forward and back. Between 88% and 96% of premotor synapses come from cells that give at least nine tenths of their output in a pair to one side. Shuffling which motor neuron each connection lands on (keeping its synapse count), or shuffling muscle names among motor neurons, gives 61% to 81%. The data are the male nerve cord connectome [[3]](#ref-3). The modules of premotor cells that serve groups of muscles were described in the female [[4]](#ref-4).

The worm has far fewer contacts per cell, and a cell with few contacts looks one-sided more easily. So I thinned the fly to match: the same number of cells as the worm has, each with the worm's contact counts. The fly still gives 92%, although the range over 500 draws is wide (69% to 100%). If I also count the fly's weakest connections, which I otherwise drop below five synapses, it gives 78%.

**Worm.** The motor neurons themselves are strictly one-sided: 99.8% of their output to muscle goes to their own side [[5]](#ref-5). Above them it is different. Only 7% of premotor contacts onto the excitatory motor neurons come from cells that are nine tenths dorsal or ventral. Shuffled labels give 8%, so this is no sidedness at all. Counting cells with even a single contact gives 10%. In the male it is 21% (shuffled 17%). Adding the gap junctions, the direct electrical links, raises the hermaphrodite to 15% (shuffled 9%).

The same cells are sharply divided between the motor neurons for backward movement (the A class) and for forward movement (the B class): 85% of contacts, against 11% with shuffled labels. Without the two AVA cells, the busiest, it is still 73%. The male gives 58% (shuffled 17%). This is old knowledge: which command interneurons drive backward and forward movement was worked out from wiring and cell killing in the 1980s [[6]](#ref-6) [[7]](#ref-7).

Where, then, does dorsal meet ventral? One layer down. The excitatory motor neurons on one side contact the inhibitory D cells that relax the other side: 73% of those contacts go across, against 52% with the D cells' sides shuffled [[7]](#ref-7). One class, VA, is much weaker at 61%. The wave also uses feel. Forward-driving B motor neurons sense the bend ahead of them and pass it on [[8]](#ref-8), and the backward-driving A neurons can generate rhythm on their own [[9]](#ref-9). A wiring diagram does not show either.

## Minimize wire

Wire costs space and energy, so put cells that talk near each other.

**Fly.** 74% of premotor synapses onto leg motor neurons come from a cell in the same body segment and on the same side. If the sources are shuffled among the same synapses, the figure is 16%. A repeated, local premotor circuit was already shown by Cheong and colleagues [[10]](#ref-10). I did not measure physical wire length.

**Worm.** Here I can. Take the real positions of 280 neurons along the body, and then deal the same positions out at random.

{% include pond/wiring.html %}

The real worm spends about half the wire of a shuffled one, and none of 20,000 shuffles came close. It is also far from the best you can do: swapping pairs of neurons until no swap helps gives a layout 3.4 times cheaper. With plain distance instead of distance squared the factor is 1.8. That does not show the worm wastes wire. My cost ignores almost everything that pins a neuron in place, such as sense organs that must sit at the nose. Chen, Hall and Chklovskii included those, and found the real worm much closer to the optimum than my crude version does [[11]](#ref-11). Others have argued about which parts of the worm are optimally placed and which are not [[12]](#ref-12) [[13]](#ref-13).

## Build it once and use it again

A fly does not wire its six legs from six separate plans. Its nerve cord neurons are born from stem cells that repeat from segment to segment. Each stem cell's offspring split into two families, called **hemilineages**, which tend to share a transmitter and a job [[14]](#ref-14) [[15]](#ref-15).

Here is a test. For each muscle on one leg, write down its "recipe": the share of its premotor synapses from each group of cells, on the same side or the other side. Then ask which muscle on another leg has the closest recipe.

{% include pond/recipe.html %}

Grouped by hemilineage, the recipes carry over at 0.86 (front to middle), 0.73 (front to hind) and 0.81 (middle to hind), where 1 is as good as left against right. Grouped by cell type, they give 0.61, 0.50 and 0.58. That is the same as throwing cell types into random bags: 0.61, 0.50 and 0.57, with a spread of about 0.02 over 20 draws. Keeping only types that reach all six legs gives 0.79, 0.71 and 0.78. But those types carry less than half of the synapses (47%), so much of the failure of types may be types that are missing or differently named on some legs.

**What failed.** This result depends on the yardstick. If I ask only how often the matching muscle is the single closest one out of 16, hemilineages get 72%, 55% and 61%, cell types 70%, 62% and 67%, and random bags 66%, 60% and 65%. By that test no grouping is clearly better. What hemilineages do better is keep matching muscles far apart from non-matching ones, relative to how far apart they are between left and right.

There is a second catch. The motor neurons of the middle and hind legs were matched to front-leg ones partly by their inputs [[10]](#ref-10), and cell types were named partly by connectivity. That is circular in part, and it will make legs look more alike than an independent naming would. Read these scores as upper limits.

The same principle of reuse, with far fewer copies, is what a genome must do. A companion post{% for p in site.posts %}{% if p.title == 'A fly brain from 220 kilobytes of rules' %} [grew a fly brain from a table of type-to-type rules]({{ p.url | relative_url }}){% assign pd_rules = true %}{% endif %}{% endfor %}{% unless pd_rules %} grew a fly brain from a table of type-to-type rules{% endunless %}. Here the birth family looks like a better unit than the type, by one yardstick, for carrying a leg's plan to the next leg.

<!-- KADE: a sentence from your neuroevolution work on what a "design principle" should buy a search method would fit here. -->

## Born together, wired together?

The worm lets you ask the lineage question cell by cell, because every cell division from egg to hatching is known [[16]](#ref-16). I took pairs of neurons born in the embryo that are at most four divisions apart, left out left-right and dorsal-ventral twins, and compared them with pairs that sit equally far apart but are less related.

| Close relatives against other pairs at the same distance | Hermaphrodite | Male |
|---|---|---|
| Have a chemical connection | 21% vs 15% | 18% vs 9% |
| Share partners (0 to 1) | 0.12 vs 0.09 | 0.10 vs 0.06 |
| Have a gap junction | 5% vs 5% | 7% vs 3% |

So lineage predicts wiring, a little. A stricter control, which only trades neurons within the same stretch of body, leaves the chemical result borderline in the hermaphrodite (p = 0.07) and clear in the male (p = 0.002). The two animals share one embryonic lineage, so they are not two independent tests. Earlier studies linked lineage and worm wiring [[17]](#ref-17), including one showing that lineage adds information beyond cell type [[18]](#ref-18). This is a small retelling of theirs.

## Adapt and match

The last of the ten rules is to adapt, match, learn and forget. A still picture cannot show learning. It can show growth. Witvliet and colleagues mapped the brain of eight worms from birth to adulthood [[19]](#ref-19).

{% include pond/growth.html %}

Synapses grow 3.4-fold from the average first-stage larva to the average adult (about five-fold from the newborn). Weak and strong connections grow by about the same factor (2.3 to 2.6), measured with one pair of young worms to sort them and another to track them. Yet the adult is not only a larger young larva: 15% of adult synapses sit on connections seen in none of the four youngest worms. A connection seen in all four first-stage larvae is in both adults 94% of the time, and one seen in only one of them 23% of the time. Each worm is a different individual, so some of this is variation and some is reconstruction.

## Score card

My reading of each rule, and what these two wiring diagrams say about it.

<div class="pd pd-scroll" markdown="1">

| The rule, in my words | Fly leg | Worm |
|---|---|---|
| Let molecules do the computing | not tested | not tested |
| Use the physics of the cell as the calculator | not tested | not tested |
| Mix graded signals and spikes to suit the distance | not tested | not tested |
| Keep few cells active at once | not tested | not tested |
| Send only what the receiver needs | separate lines for each side of a joint | separate lines for forward and back, shared for dorsal and ventral |
| Send no faster than needed | not tested | not tested |
| Spend as little wire as you can | mostly local | about half of shuffled; not the minimum |
| Make parts as small as physics allows | not tested | not tested |
| Add special parts where they pay | many one-sided cells; benefit not tested | an extra inhibitory layer; benefit not tested |
| Adapt, match, learn and forget | not tested | growth seen; learning not tested |

</div>

Wiring diagrams speak to a few of the ten and are silent on the rest. That seems worth saying out loud: much of the book is about chemistry, energy and noise, and none of that is in a list of who connects to whom.

## Where this stops

- **One animal each, mostly.** The fly numbers come from one male. The worm wiring is a composite of a few animals [[5]](#ref-5).
- **No activity.** Nothing here was simulated or recorded. A one-sided cell is a statement about anatomy.
- **Unequal units.** Fly synapse counts and worm section counts are different measures, and the worm premotor comparison rests on a few dozen cells.
- **Circular labels** in the fly, as above.
- **Crude wire.** One dimension, soma positions only, muscle positions estimated from their names.
- **Short search.** I have not seen the fly-and-worm "switch" comparison made, but I looked only briefly.

## How the numbers were made

`_tools/pond-worm.py` reads the adult and developmental connectomes from OpenWorm's ConnectomeToolbox [[20]](#ref-20) and neuron positions from CElegansNeuroML [[21]](#ref-21), whose README states that the Virtual Worm positions are in the public domain. It takes under a minute on one core. The page carries only summaries: counts per cell, shuffle costs, a list of swaps and totals per animal. `_tools/pond-pack.py` packs the male CNS files, v1.0, used under CC BY 4.0 [[3]](#ref-3), into one file of neurons and connections. `_tools/pond-fly.py` reads that file and takes under a minute.

Companion posts on the fly:{% for p in site.posts %}{% if p.title == 'Twenty circuits for one taste of sugar' %} [finding minimal feeding circuits]({{ p.url | relative_url }}){% assign pd_a = true %}{% endif %}{% endfor %}{% unless pd_a %} finding minimal feeding circuits{% endunless %},{% for p in site.posts %}{% if p.title == 'A sleeping brain is cheap to run' %} [simulating the brain cheaply]({{ p.url | relative_url }}){% assign pd_b = true %}{% endif %}{% endfor %}{% unless pd_b %} simulating the brain cheaply{% endunless %} and{% for p in site.posts %}{% if p.title == 'A fly brain from 220 kilobytes of rules' %} [growing a brain from rules]({{ p.url | relative_url }}){% assign pd_c = true %}{% endif %}{% endfor %}{% unless pd_c %} growing a brain from rules{% endunless %}.

## References

<ol class="pd-refs">
<li id="ref-1">P. Sterling, S. Laughlin. <a href="https://doi.org/10.7551/mitpress/9780262028707.001.0001">Principles of Neural Design</a>. MIT Press, 2015.</li>
<li id="ref-2">Table of contents and publisher summaries: <a href="https://muse.jhu.edu/book/40220">Project MUSE, book 40220</a>.</li>
<li id="ref-3">S. Berg, I. R. Beckett, M. Costa, P. Schlegel et al. <a href="https://doi.org/10.1016/j.cell.2026.08.015">Sexual dimorphism in the complete <em>Drosophila</em> male central nervous system connectome</a>. Cell 189, 5504–5526, 2026. Data: <a href="https://male-cns.janelia.org/download/">male CNS v1.0</a>, CC BY 4.0.</li>
<li id="ref-4">E. Lesser, A. W. Azevedo, J. S. Phelps et al. <a href="https://doi.org/10.1038/s41586-024-07600-z">Synaptic architecture of leg and wing premotor control networks in Drosophila</a>. Nature 631, 369–377, 2024.</li>
<li id="ref-5">S. J. Cook, T. A. Jarrell, C. A. Brittin et al. <a href="https://doi.org/10.1038/s41586-019-1352-7">Whole-animal connectomes of both <em>Caenorhabditis elegans</em> sexes</a>. Nature 571, 63–71, 2019.</li>
<li id="ref-6">M. Chalfie, J. E. Sulston, J. G. White, E. Southgate, J. N. Thomson, S. Brenner. <a href="https://doi.org/10.1523/JNEUROSCI.05-04-00956.1985">The neural circuit for touch sensitivity in <em>C. elegans</em></a>. Journal of Neuroscience 5, 956–964, 1985.</li>
<li id="ref-7">J. G. White, E. Southgate, J. N. Thomson, S. Brenner. <a href="https://doi.org/10.1098/rstb.1986.0056">The structure of the nervous system of the nematode <em>C. elegans</em></a>. Phil. Trans. R. Soc. B 314, 1–340, 1986.</li>
<li id="ref-8">Q. Wen, M. D. Po, E. Hulme et al. <a href="https://doi.org/10.1016/j.neuron.2012.08.039">Proprioceptive coupling within motor neurons drives <em>C. elegans</em> forward locomotion</a>. Neuron 76, 750–761, 2012.</li>
<li id="ref-9">S. Gao, S. A. Guan, A. D. Fouad et al. <a href="https://doi.org/10.7554/eLife.29915">Excitatory motor neurons are local oscillators for backward locomotion</a>. eLife 7, e29915, 2018.</li>
<li id="ref-10">H. S. J. Cheong, K. Eichler, T. Stürner et al. <a href="https://doi.org/10.7554/eLife.96084">Organization of circuits linking descending input to motor output in the <em>Drosophila</em> Male Adult Nerve Cord connectome</a>. eLife 13, RP96084, 2026.</li>
<li id="ref-11">B. L. Chen, D. H. Hall, D. B. Chklovskii. <a href="https://doi.org/10.1073/pnas.0506806103">Wiring optimization can relate neuronal structure and function</a>. PNAS 103, 4723–4728, 2006.</li>
<li id="ref-12">M. Kaiser, C. C. Hilgetag. <a href="https://doi.org/10.1371/journal.pcbi.0020095">Nonoptimal component placement, but short processing paths, due to long-distance projections in neural systems</a>. PLoS Comput. Biol. 2, e95, 2006.</li>
<li id="ref-13">A. Pérez-Escudero, G. G. de Polavieja. <a href="https://doi.org/10.1073/pnas.0703183104">Optimally wired subnetwork determines neuroanatomy of <em>Caenorhabditis elegans</em></a>. PNAS 104, 17180–17185, 2007.</li>
<li id="ref-14">R. M. Harris, B. D. Pfeiffer, G. M. Rubin, J. W. Truman. <a href="https://doi.org/10.7554/eLife.04493">Neuron hemilineages provide the functional ground plan for the <em>Drosophila</em> ventral nervous system</a>. eLife 4, e04493, 2015.</li>
<li id="ref-15">E. C. Marin, B. J. Morris, T. Stürner et al. <a href="https://doi.org/10.7554/eLife.97766">Systematic annotation of a complete adult male <em>Drosophila</em> nerve cord connectome reveals principles of functional organisation</a>. eLife, 2024.</li>
<li id="ref-16">J. E. Sulston, E. Schierenberg, J. G. White, J. N. Thomson. <a href="https://doi.org/10.1016/0012-1606(83)90201-4">The embryonic cell lineage of the nematode <em>Caenorhabditis elegans</em></a>. Developmental Biology 100, 64–119, 1983.</li>
<li id="ref-17">A. Pathak, N. Chatterjee, S. Sinha. <a href="https://doi.org/10.1371/journal.pcbi.1007602">Developmental trajectory of <em>Caenorhabditis elegans</em> nervous system governs its structural organization</a>. PLoS Comput. Biol. 16, e1007602, 2020.</li>
<li id="ref-18">J. K. Matelsky, B. Wester, K. P. Körding. <a href="https://doi.org/10.1101/2022.11.01.514680">Mitotic lineage adds predictive information beyond cell type in the <em>C. elegans</em> connectome</a>. bioRxiv, 2022.</li>
<li id="ref-19">D. Witvliet, B. Mulcahy, J. K. Mitchell et al. <a href="https://doi.org/10.1038/s41586-021-03778-8">Connectomes across development reveal principles of brain maturation</a>. Nature 596, 257–261, 2021.</li>
<li id="ref-20">OpenWorm. <a href="https://github.com/openworm/ConnectomeToolbox">ConnectomeToolbox</a> (code MIT), commit ffe5702, which packages the supplementary tables of [5] and [19].</li>
<li id="ref-21">OpenWorm. <a href="https://github.com/openworm/CElegansNeuroML">CElegansNeuroML</a>, commit b36380a.</li>
</ol>

<script src="{{ '/assets/pond/pond.js' | relative_url }}" defer></script>
