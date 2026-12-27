---
layout: post
title: "A fly brain from 220 kilobytes of rules"
description: "Grow a new fruit fly brain in your browser from a table of cell-type rules, give it sugar, and watch the feeding motor neuron. Byte for byte, the rules keep more of the reflex than the strongest real wires do."
tags: [connectomics, spiking-neural-networks, indirect-encodings, neuroscience]
image:
  path: /assets/images/grow-fly.png
  width: 1200
  height: 630
  alt: "The title 'A fly brain from 220 kilobytes of rules' beside a chart comparing grown brains with lists of real connections."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/grow-fly/grow-fly.css' | relative_url }}">
<div class="gf gf-src" data-base="{{ '/assets/grow-fly/' | relative_url }}" hidden></div>

The wiring diagram of a female fruit fly's brain has 2.7 million connections of five or more synapses [[1]](#ref-1). Compressed, the list takes 4.3 MB. Suppose you may keep about 220 KB of it, and the brain must still turn a taste of sugar into a command to feed. **What do you keep?**

The obvious answer is the strongest connections. A better one is to throw every individual connection away and keep statistics about *kinds* of neuron: a neuron of type A connects to a neuron of type B with this probability, with about this many synapses. Then grow a new brain by rolling dice for every pair.

Sampling connectomes from cell-type probabilities is not my idea. Lachi and colleagues built artificial networks that way [[2]](#ref-2), extending earlier work on probabilistic network "skeletons" [[3]](#ref-3). Here the types and the numbers come from a real brain, and the test is one of its own reflexes, in the simple spiking model of the whole fly by Shiu and colleagues [[4]](#ref-4).

{% include grow-fly/grow.html %}

The motor neuron to watch is MN9, which starts the proboscis on its way out. In the real wiring, sugar on the right side of the mouth gives 126 spikes from the pair in one second. Fly 1, grown from 100,000 rules, gives 141. It has never existed: only 38% of its connections are found in the real brain.

Worth trying, after loading the table (the numbers are what you will see):

- **Grow a new fly.** Fly 2 gives 199 and fly 3 gives 210. Each has about 1.37 million connections, and any two share about 38% of them.
- **Fly 2, Silence Roundup.** MN9 drops from 199 to 47. Roundup is a pair of premotor neurons that the real circuit leans on too [[4]](#ref-4) [[5]](#ref-5).
- **Fly 1, Scramble the table.** Every rule keeps its sender and its strength, and gets another rule's receiving type. MN9 gives 0.
- **Sugar + bitter.** In the real brain, with right-side sugar, bitter stops MN9 completely. Fly 1 falls from 141 to 22. Fly 3 only falls from 210 to 133. This part of the behaviour does not survive well.
- **Genome: 15,000 rules.** Flies 1, 2 and 3 give 0, 27 and 0. At 40,000 they give 110, 131 and 134.
- **Fly 1, 40,000 rules, Left side.** 72, where the real brain gives 217 on that side. More on this below.

## What is in the table

Almost every neuron in the FlyWire brain has an annotated type, such as a particular kind of taste cell or a particular premotor neuron [[6]](#ref-6). The 1,578 without one are grouped by broad class and sign. With those groups there are 8,567 types, and more than half of them have at most two cells.

A **rule** is a triple: sending type, receiving type, and whether the connection stays on its side of the brain or crosses over. For each rule I store two numbers: the fraction of possible pairs that are connected, and the mean synapse count of a connected pair, each rounded to about ±20%. The table also says how many cells of each type to make on each side, and whether the type excites or inhibits.

There are 465,207 rules. I rank them by **synapses per receiving cell**: the total the rule delivers, divided by the number of cells that receive it. The top 100,000, packed, make the 225 KB download.

Growth is then mechanical. For each rule, connect each possible pair with the stored probability, and draw each synapse count around the stored mean. The fly number seeds the dice.

## Byte for byte

Here is every table size I tried, against the other idea: keep the *N* strongest real connections, exactly as they are, and delete the rest.

{% include grow-fly/size.html %}

With sugar on the right, at about 200 KB, the grown brains give a median of 191 spikes and the list of wires gives 0. The list first gets anywhere near the reflex at a million connections and 1.7 MB.

**Now press Left side.** The picture changes a lot, and it cuts the claim down to size. The 200 KB list now gives 23 spikes, and one of 365 KB gives 148, about 70% of the real brain's 216. The rules at 200 KB give 179, about 83%. So the table is still ahead at equal size, but here the strongest wires draw level at about three times the bytes. On the right, even the whole list stays below the grown brains, partly because of an extra push the table gives them, which I come to below.

The reason is in the sensory neurons. In this dataset the right-side sugar cells send 3,827 synapses through 397 connections, and the left-side cells send 11,870 through 1,048. A list of strong wires cuts the weak side to pieces first: at 400,000 connections it keeps only 37 of the right side's 397.

## Why the rules work

A neuron in this model starts at rest and fires when its input crosses a fixed threshold. It does not care which partner the input came from. What it needs is enough synapses, arriving close together, with the right sign.

Each sugar neuron makes a modest connection onto a second-order cell, and there are dozens of sugar neurons. No single connection needs to be strong, because they arrive together. Ranking single wires by synapse count throws these away early. A rule adds them up: "sugar cells give each cell of type B this many synapses in total" is a large number, so the rule ranks high and survives.

That is also why the choice of score matters. I tried five, at 40,000 rules. Synapses per receiving cell did best (103, 147 and 150 spikes in three flies). Total synapses, and a product of two scores, also worked. Ranking by the share of the receiver's input, or by synapses per sending cell, gave 0. I picked the winner after seeing all five.

Averaging by type has a side effect worth knowing. The rules pool both sides of the brain, so a grown fly has two average sides: about 6,500 synapses leave its sugar cells on either side, more than the real right and fewer than the real left. It also gives every sugar cell the same sign, although 7 of the 64 right-side cells are net inhibitory in the data as I signed it. To check that the reflex does not depend on the extra drive, I scaled the grown right-side cells down to the real synapse total. The median over ten flies fell from 173 to 142, and all ten still reached half the real response.

## Isn't this just storing the circuit?

Partly. Many types are a single cell on each side, and a rule between two such types that always connects is a literal wire. That describes 45% of the top 40,000 rules. Rules with probability one make 24% of the connections in a grown brain.

But the literal part does not do the job by itself. With the 40,000-rule table, grow only from the rules between one-per-side types and MN9 is silent, in five flies out of five. Grow only from all the other rules and it is silent too. The reflex needs both the fixed wires and the statistical ones.

The wiring also has to be the right wiring. Take a grown brain and send every connection to a random target, keeping each neuron's number of inputs and outputs, and MN9 gives 0.

## Her rules, his neurons

A second whole fly nervous system was published recently, from a male, with many of its neurons matched to the female's types [[7]](#ref-7). That allows a test a single brain cannot: take the rules from one animal and the neurons from the other. "Neurons" here means only how many cells of each matched type there are, and on which side.

{% include grow-fly/sexes.html %}

The female's rules grow a male brain that feeds. Over twenty flies the median was 158 spikes (range 90 to 224), and all twenty reached half of the real male's response. The other direction is much weaker. His rules on her neurons give 49 to 81 spikes in five flies, and set off about 4,800 neurons where her real brain fires 425. His rules on his own neurons are just as loud, so this is something about the male table and not about the swap. The two connectomes come from different imaging and reconstruction pipelines and the male data holds far more synapses: a typical intrinsic neuron of the male's central brain receives about 2.6 times as many synapses as a female one (median 426 against 161, counting connections of five or more). I did not rescale for that, so I would not read the lopsidedness as biology.

## Where the differences between flies come from

Growth rolls two sets of dice. One decides which pairs connect. The other gives each connection a synapse count, scattered around the rule's mean. Press **No synapse dice** and every connection of a rule gets the same count.

The flies become much more alike. Over ten fresh flies (seeds 301 to 310) with 40,000 rules, right-side sugar gave 35 to 154 spikes with the dice and 89 to 132 without them. At 100,000 rules the coefficient of variation, spread divided by mean, fell from 0.21 to 0.06. Smaller tables feed reliably too: at 25,000 rules, ten flies of ten reach half the real response without the dice, and six with them.

At 40,000 rules the bitter veto also seemed to improve. With the dice it held in five flies of ten, without them in eight. Then I tried the neighbouring table sizes.

| Rules, no dice | MN9 left with bitter | Veto holds |
|---:|---:|---:|
| 25,000 | 51% | 0/10 |
| 30,000 | 52% | 0/10 |
| 40,000 | 23% | 8/10 |
| 50,000 | 30% | 4/10 |
| 70,000 | 51% | 3/10 |
| 100,000 | 39% | 2/10 |

The middle column is the median share of the sugar response that survives. A veto "holds" when that share is a quarter or less. The good result sits on one particular cut of the table. Without the dice the ten flies bunch together, and whether the bunch falls under the line depends on where I happened to stop the list.

I keep the dice. Inside one rule, the natural logarithm of the real synapse counts has a standard deviation of 0.39, and of the grown ones 0.40. A brain without that spread is more uniform than the animal it came from.

## Genes instead of a list

A list of rules still names each pair of types that connects. Can the pairs be predicted from a description of each type? Here I borrow from Barabási and Barabási [[9]](#ref-9), where two cells connect according to their genetic identities, and from Peters' rule, the old proposal that neurons connect where their axons and dendrites overlap [[14]](#ref-14). A recent preprint predicts fly wiring from shape overlap alone [[15]](#ref-15).

In my version each type has 16 "sender" numbers, 16 "receiver" numbers, one bias of each kind, and a note of how many synapses it makes and receives in each brain region. The predicted synapse count between two types is their overlap across regions, times the exponential of a score from the genes. I fitted these numbers to all pairs of types at once. The 100,000 predictions that give each receiving cell the most become an ordinary rule table, and growth goes on as before. Every predicted count is also multiplied by a **gain**. Press **Genes** in the first figure and your browser does the prediction in a second or two. The file is 343 KB, against 225 KB for the list.

{% include grow-fly/dev.html %}

The genes keep the "no". At gain 1.3 the veto held in nine flies of ten, and the worst response to other senses was 20 spikes. The 100,000-rule list managed four of ten and 210 spikes. A longer list does not help: 180,000 rules (387 KB) gave four of ten and 269.

The price is the firing rate. I chose gain 1.3 on flies 101 to 110, where 1.0 fed less reliably. On the fresh flies gain 1.3 gives a median of 243 spikes, nearly twice the real 129 (the same brain that gave 126 above, with other noise). Gain 1.0 is closer in rate, at 97, but only six flies of ten reach half the real response. In the first figure, fly 1 at gain 1.3 gives 218, and 5 with bitter. Fly 2 at gain 1.0 gives nothing at all.

This does not shrink the genome. The fitted model recovers 64% of the 100,000 highest-ranked real rules, and its file is half as big again as the list's. Overlap alone is not enough: with the genes left out, four flies of five were silent and the fifth gave 2 spikes. The scramble control is leakier as well. With receivers shuffled, one gene-grown fly of three still gave 32 spikes, and on flies 101 to 110 one of ten gave 135.

Two other ideas failed. Types born in one developmental lineage (a hemilineage) sharing most of their genes recovered 37.7% of the top rules, against 35.9% with the lineage labels shuffled and 41.1% for eight plain genes per type at about the same size. And I tried weakening excitation, after growth, onto cells that fire too much under sensory noise. On the 100,000-rule list and flies 101 to 110, one setting raised the veto from five to seven of ten but left only seven flies feeding with weights 5% down. A second setting left the veto at five.

## What this is good for

A fly's genome cannot list its connections one by one, and Zador has argued that this "genomic bottleneck" shapes what brains can be born knowing [[8]](#ref-8). Barabási and Barabási proposed that wiring follows rules between genetically defined identities [[9]](#ref-9), and Shuvaev and colleagues compress artificial networks through a small generator [[10]](#ref-10). A cell-type table is the plainest version of the idea. What I find striking is that the plainest version already carries a working reflex, on a whole brain, and across two animals. The gene model suggests that the form of the genome also decides which behaviour survives.

For anyone who evolves or searches over networks, this is an indirect encoding with a measurable target. The genome is a list of type-to-type rules. Its length can be cut until behaviour breaks, and one genome yields a population of different individuals.

<!-- KADE: a sentence or two from your neuroevolution work on indirect encodings would sit well here. -->

It is also a hint for connectomics. If a reflex can be rebuilt from type statistics, then for questions like this one, getting the types right across animals may matter more than any one neuron-to-neuron wire. One reflex in one model is a thin basis for that, so I mean it as a question to test.

## Where this stops

- **This is compression, not development.** Nothing here grows axons or follows chemical cues. The genes and region profiles were fitted to the whole connectome, and I did not test them on wiring they had not seen. The table also leans on type labels that human experts assigned using, among other things, the connectivity itself.
- **The genome is not the whole story of its own size.** The neuron list, the signs and the sizes of the types come with the table, and 0.275 mV per synapse comes from the model.
- **Flies vary a lot.** At 100,000 rules and right-side sugar, ten fresh flies ranged from 120 to 257 spikes (all ten at half the real response or more). At 40,000 rules they ranged from 33 to 178, and eight of ten reached half.
- **Bitter is badly preserved.** Over ten flies at 100,000 rules, sugar plus bitter gave 4 to 168 spikes. Real right-side sugar plus bitter gives 0. (With left-side sugar the real brain still gives 120, so the veto is not absolute there either.) The gene genome does better here, at more bytes and the wrong firing rate.
- **Roundup matters less than in the real right side.** Silencing it leaves 17% of the response there, a median of 28% in grown flies, and as much as 60% in one. From the real left side, 44% is left.
- **Selectivity is rough.** MN9 usually stays quiet when I stimulate 64 other sensory neurons that are neither taste nor visual, though some grown flies reached 49. The real female brain gave 0 to 20 on five such sets, and the real male brain 17 to 64. On flies 301 to 310, taking the worst of three sets per fly, one fly from the 100,000-rule list reached 210. Which cells are in a set matters: in a separate check, two of five random sets that happened to include mechanosensory neurons from the labellum drove the real female brain's MN9 to about 190, so this test says little either way.
- **One behaviour, one model.** The model has no spontaneous activity, plasticity, neuromodulators or body. A reflex driven by many parallel sensory inputs is a friendly case for averaging. I would not expect the same from a memory stored in individual synapses.
- I have not seen this measurement made on a whole brain before, but my search was short.

## How the numbers were made

`_tools/grow-fly.py` builds the two tables from the public files [[11]](#ref-11) [[12]](#ref-12). `_tools/grow-fly.js` then grows brains with the same code as the figures and compares them with the real wiring: `node _tools/grow-fly.js CACHE` takes about two minutes, `--curve` adds the size chart and `--more` the ranking, literal-rule and two-sex tests (about six and a half minutes for everything on a shared four-core server). Robustness claims use flies and noise seeds that the figures do not default to, weights 5% up and down, and neurons with uneven thresholds and time constants.

As a second route, `_tools/grow-fly-check.py` decodes the table with separate code, grows three brains with numpy's random numbers, and runs them in Brian2 [[13]](#ref-13). MN9 gave 245, 167 and 122 spikes, and 41, 58 and 44 with Roundup silenced. It takes about a quarter of an hour. With `--genes` it expands the gene file with its own code instead; three brains gave 267, 277 and 197 spikes on sugar, and 0, 1 and 0 with bitter added.

The two sections on dice and genes use flies 301 to 310, which nothing was tuned on, except where I say 101 to 110. A fly "feeds" if it reaches half the real response. "Other senses" is the worst of three sets of 64 cells. `_tools/grow-fly-genes.py` fits the genes and writes the file the page downloads, in about five minutes on one core; `--lineage` runs the hemilineage comparison. `node _tools/grow-fly-dev.js CACHE --first --tuning --refine` reproduces the rest in about ten minutes.

In the real wirings, neurons with no predicted transmitter are silent, except sensory neurons, which I take to be excitatory; in the male, histamine counts as inhibitory. A table gives each type its most common sign. The list of strongest wires is packed the same way as the table, with counts rounded as coarsely, and then simulated with its exact counts. Both datasets are used under CC BY 4.0: FlyWire [[1]](#ref-1) [[6]](#ref-6) [[11]](#ref-11) and the male CNS [[7]](#ref-7) [[12]](#ref-12). Two companion posts use the same model, on{% for p in site.posts %}{% if p.title == 'Twenty circuits for one taste of sugar' %} [finding minimal feeding circuits]({{ p.url | relative_url }}){% assign gf_a = true %}{% endif %}{% endfor %}{% unless gf_a %} finding minimal feeding circuits{% endunless %} and on{% for p in site.posts %}{% if p.title == 'A sleeping brain is cheap to run' %} [simulating the brain cheaply]({{ p.url | relative_url }}){% assign gf_b = true %}{% endif %}{% endfor %}{% unless gf_b %} simulating the brain cheaply{% endunless %}.

## References

<ol class="gf-refs">
<li id="ref-1">S. Dorkenwald, A. Matsliah, A. R. Sterling et al. <a href="https://doi.org/10.1038/s41586-024-07558-y">Neuronal wiring diagram of an adult brain</a>. Nature 634, 124–138, 2024.</li>
<li id="ref-2">D. Lachi, A. Huang, A. N. Mavor-Parker, A. Ghosh, B. Richards, A. Zador. <a href="https://doi.org/10.1101/2024.08.07.606541">Stochastic wiring of cell types enhances fitness by generating phenotypic variability</a>. bioRxiv, 2024.</li>
<li id="ref-3">C. Stöckl, D. Lang, W. Maass. <a href="https://doi.org/10.1101/2021.05.18.444689">Structure induces computational function in networks with diverse types of spiking neurons</a>. bioRxiv, 2021.</li>
<li id="ref-4">P. K. Shiu, G. R. Sterne, N. Spiller et al. <a href="https://doi.org/10.1038/s41586-024-07763-9">A Drosophila computational brain model reveals sensorimotor processing</a>. Nature 634, 210–219, 2024.</li>
<li id="ref-5">P. K. Shiu, G. R. Sterne, S. Engert, B. J. Dickson, K. Scott. <a href="https://doi.org/10.7554/eLife.79887">Taste quality and hunger interactions in a feeding sensorimotor circuit</a>. eLife 11:e79887, 2022.</li>
<li id="ref-6">P. Schlegel, Y. Yin, A. S. Bates et al. <a href="https://doi.org/10.1038/s41586-024-07686-5">Whole-brain annotation and multi-connectome cell typing of Drosophila</a>. Nature 634, 139–152, 2024.</li>
<li id="ref-7">S. Berg, I. R. Beckett, M. Costa, P. Schlegel et al. <a href="https://doi.org/10.1016/j.cell.2026.08.015">Sexual dimorphism in the complete <em>Drosophila</em> male central nervous system connectome</a>. Cell 189, 5504–5526, 2026.</li>
<li id="ref-8">A. M. Zador. <a href="https://doi.org/10.1038/s41467-019-11786-6">A critique of pure learning and what artificial neural networks can learn from animal brains</a>. Nature Communications 10, 3770, 2019.</li>
<li id="ref-9">D. L. Barabási, A.-L. Barabási. <a href="https://doi.org/10.1016/j.neuron.2019.10.031">A genetic model of the connectome</a>. Neuron 105, 435–445, 2020.</li>
<li id="ref-10">S. Shuvaev, D. Lachi, A. Koulakov, A. Zador. <a href="https://doi.org/10.1073/pnas.2409160121">Encoding innate ability through a genomic bottleneck</a>. PNAS 121, e2409160121, 2024.</li>
<li id="ref-11">J. Betancourt. <a href="https://zenodo.org/records/23427197">Raw connectome datasets for "Heavy-tailed connections support robust neural communication"</a>. Zenodo 23427197, 2026. CC BY 4.0; FlyWire data by [1] and [6].</li>
<li id="ref-12">Janelia FlyEM and collaborators. <a href="https://male-cns.janelia.org/download/">Male CNS connectome v1.0, download page</a>. CC BY 4.0.</li>
<li id="ref-13">M. Stimberg, R. Brette, D. F. M. Goodman. <a href="https://doi.org/10.7554/eLife.47314">Brian 2, an intuitive and efficient neural simulator</a>. eLife 8, e47314, 2019.</li>
<li id="ref-14">C. L. Rees, K. Moradi, G. A. Ascoli. <a href="https://doi.org/10.1016/j.tins.2016.11.007">Weighing the evidence in Peters' rule: does neuronal morphology predict connectivity?</a> Trends in Neurosciences 40, 63–71, 2017.</li>
<li id="ref-15">H. Fukuda. <a href="https://arxiv.org/abs/2612.09229">A shape overlap rule that predicts fly wiring also lets networks learn</a>. arXiv:2612.09229, 2026.</li>
</ol>

<script src="{{ '/assets/grow-fly/grow-fly.js' | relative_url }}" defer></script>
