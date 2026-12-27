---
layout: post
title: "The universe that ends at tick 32"
description: "One line of XOR copies any drawing you make, mutations included. On a 64-wide world it also kills every drawing by tick 32. Why it happens, and why perfect copying is not enough for life."
tags: [artificial-life, cellular-automata, self-reproduction, evolution]
image:
  path: /assets/images/tick-32.png
  width: 1200
  height: 630
  alt: "The title 'The universe that ends at tick 32' beside a grid holding eight copies of a small winking face."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/tick-32/tick-32.css' | relative_url }}">

Take a grid of cells, 64 by 64, each on or off. On every tick, each cell looks at its eight neighbours and turns on if an odd number of them are on. That is the whole rule: become the XOR of your neighbours. The grid wraps around, so walking off the right edge brings you back on the left.

Draw something and press Play. It dissolves into static. Then, at tick 16, eight perfect copies snap out of the noise. Keep going and they dissolve too. At tick 31 the world is full of healthy-looking static. At tick 32 it is empty, for good. **The ending is the same for every drawing you could possibly make.**

{% include tick-32/world.html %}

The copying is an old discovery, and it isn't mine. Edward Fredkin noticed it around 1961 [[1]](#ref-1). A 1971 MIT thesis by his student Edwin Banks describes his rule, using the four nearest neighbours, and credits Terry Winograd with extending it to any neighbourhood [[2]](#ref-2). The eight-neighbour version here is usually called Fredkin's Replicator [[3]](#ref-3). The algebra of such rules on finite, wrap-around worlds comes from Martin, Odlyzko and Wolfram [[4]](#ref-4). What I want to add is something to play with, and a question: if self-reproduction is this cheap, what is missing?

Four things worth trying:

- **Play the face to the end.** It starts with 51 live cells. At tick 15 there are 928, at tick 16 exactly 8 × 51 = 408, at tick 31 there are 2,048, and at tick 32 none.
- **Choose *Hiss*.** Half the cells start on, at random. At tick 31 there are still 2,000 live cells. One tick later, none.
- **Tick *count myself too*.** Now each cell includes itself in the XOR. The world no longer dies: at tick 32 your first frame comes back, cell for cell.
- **Add one row and one column: side 65, with the box unticked.** Nothing dies. From tick 1 on, the world repeats every 63 ticks.

## Why eight copies, and why they vanish

The argument needs no algebra, only counting. Because the rule is XOR, a drawing evolves as if each of its live cells were alone in the world, with all the results XORed together. So it is enough to follow one cell.

After one tick a single live cell has become its eight neighbours. After two ticks, a cell is on if an *odd number of two-step routes* lead to it from the start. Now the trick. Going north and then east lands in the same place as going east and then north. Any route made of two different moves has a partner with the moves swapped, and the two cancel. The only routes without a partner are those that make the *same* move twice.

{% include tick-32/routes.html %}

So two ticks of the rule amount to one tick with strides twice as long. The same argument applies to the long strides, so four ticks give strides of 4, eight ticks give strides of 8, and tick 16 puts eight copies 16 cells out. In algebra this is the one-line fact that squaring has no cross terms when you count modulo 2:

<div class="tk tk-eqn">(a + b + c + …)² = a² + b² + c² + …<small>each cross term, such as ab, appears twice, and twice anything is 0 modulo 2</small></div>

Now double once more, on a world 64 cells wide. At tick 32 the strides are 32 cells: exactly half way round. Going 32 east and going 32 west end on the *same cell*. The left and right copies land on top of each other and cancel. So do the top and bottom copies. The four diagonal copies all land on one spot, and four is even. Nothing is left. If the cell also counts itself, there is a ninth copy that never moved, and nothing cancels it. That is why the first frame returns.

Any side that is a power of two behaves like this, with the end at half the side: tick 16 for a side of 32, tick 64 for 128.

## The static at tick 31 is already hollow

It looks as if a full, busy world disappears in one tick. It doesn't. Watch the *bits of tick 0 left* counter in the first figure. It measures how much you could still work out about the first frame from the current one. A 64 × 64 world starts with 4,096 bits, and the rule erases exactly 128 of them on every tick.

A way to picture it: the space of possible worlds splits into 128 fuses, each 32 notches long, and every tick burns one notch off each. At tick 31 one notch is left on each fuse. The static still has about 2,000 live cells, but it is one of only 2<sup>128</sup> possible patterns, out of 2<sup>4096</sup>. Two rows of cells would be enough to store it. The population tells you nothing about how close the end is.

On any side that is not a power of two, the loss stops before everything is gone. A side of 59 loses a single bit on the first tick, whether the number of live cells was odd or even, and then nothing ever again. A finite world that loses nothing must sooner or later repeat. How much later varies wildly.

{% include tick-32/sides.html %}

With *count myself too*, a 64-wide world repeats after 32 ticks, a 65-wide one after 63, and a 59-wide one after **536,870,911**. At 60 ticks a second that is about 104 days.

I did not wait 104 days. The doubling argument gives any power-of-two number of ticks in one pass over the grid. The number 536,870,911 is 2<sup>29</sup> − 1, so it takes 29 passes. You can check it: in the first figure choose side 59, tick *count myself too*, and press *Go* on the number already in the box. The first frame is back. Type 536,870,910 and you get a woven pattern with 2,109 live cells and no face in it.

Exactly how far do these claims reach?

| Claim | Holds for |
|---|---|
| Side 64 is empty at tick 32 | every drawing |
| Side 64 is still alive at tick 31 | all but 1 in 2<sup>128</sup> of possible drawings |
| Eight separate copies at tick 16 on side 64 | drawings up to 16 cells wide and tall; bigger ones overlap |
| Counting itself, side 64 returns at tick 32 | every drawing; only 1 in 2<sup>2048</sup> returns sooner |
| Counting itself, side 59 returns at tick 536,870,911 | every drawing; some return sooner, but a single live cell does not |

## So why isn't this alive?

Test it against the usual checklist. It reproduces. It has heredity: change one cell of the face and the difference spreads to 416 cells by tick 15, then folds up at tick 16 into eight copies that all carry the same scar. In *Theory of Self-Reproducing Automata*, John von Neumann noted that growing crystals pass any naive definition of self-reproduction. His suggested way round it was to require inheritable mutations as well [[5]](#ref-5). Taken as a bare checklist, that is a test this rule passes.

He was after something bigger, though. McMullin argues that his real problem was how machines could *grow in complexity* by evolution [[6]](#ref-6). His design was a constructor that reads a description, builds what it describes and copies the description into the result. Change the description and you may get a different builder.

Christopher Langton gave a sharp answer in 1984, and his example is almost this rule: XOR over a cell and its four nearest neighbours. One live cell becomes five. Is that self-reproduction? "Clearly not," he wrote, because the cell was reproduced by the "transition 'physics'" and not by itself. Copying should be "actively directed by the configuration itself" [[7]](#ref-7). A November 2026 preprint turns the same intuition into a formal definition, and proves that the four-neighbour version of the rule fails it: blank out whichever part you call the machine, and the rest is still copied [[8]](#ref-8).

Langton's objection is about who does the copying. I think there is a second one, about what the copying can lead to. Richard Lewontin's recipe for evolution by natural selection has three parts: variation, heredity, and *differences in fitness* [[9]](#ref-9). Here is the XOR world tested on the third part, next to a toy that has it.

{% include tick-32/families.html %}

In the first panel, draw any mutant you like. At tick 16 there are 8 copies of A and 8 of B. A blank square with one dot in it would also leave 8. The families do not even get in each other's way: they pass through one another as if the other were not there. That is the same XOR fact again. Two drawings in one world evolve exactly as each would alone, overlaid.

So every drawing has the same number of offspring, whatever it looks like. Selection needs a difference in who leaves more copies, and here there is none. A mutant can neither win nor lose. The rule copies a face, a smudge and a printing error equally well.

In the second panel I put in the missing part by hand. There are only 64 homes, and B's copies are slightly better at getting one. At 1.10× a mutant that starts with 8 homes takes over in 158 of 200 runs. Set it to 1.00× and, left to run until every race is decided, it takes over in about 25 on average: 1 in 8, the share it started with. (After the 200 generations shown, seed 2 has 22, with 8 still undecided.) That is luck, not selection. Even luck needs a limited number of homes, and the XOR world has no such limit.

So the replicator separates two things that are easy to run together. Copying can be free and exact. What is hard is a copy whose *content* changes how well it copies. Hiroki Sayama's evoloop is a good example of that step. It is a descendant of Langton's loop, in a deterministic nine-state cellular automaton. Its loops run into each other and vary, the smaller ones reproduce faster, and the population evolves towards the smallest [[10]](#ref-10). There the rule still does the work, as physics must, but what each loop *is* makes a difference to how many there will be.

<!-- KADE: a line here on your own evolutionary or neuroevolution work would fit, if a run ever stalled because every candidate scored the same. -->

## Where this stops

- **Equal fitness is a statement about counting copies.** At each power of two, up to tick 16 here, every drawing has eight, though wide drawings overlap their own copies and are harder to see. If you count something else, such as how soon a copy is legible, small drawings do better. But they gain nothing by it, because nothing is scarce.
- **The rule has no mutations of its own.** It is deterministic, and the scar is yours. I called it a mutation because it is inherited.
- **Lewontin's recipe is about evolution by selection.** It is not a definition of life. A world can pass it and be very dull; my 64 homes do.
- **The second toy is rigged on purpose.** I set B's advantage. In a living system, or in evoloop, it has to come from what the thing does.
- **The clean ending needs a wrap-around world whose sides are powers of two.** On an endless grid no finite drawing ever dies, and the copies return at every large enough power of two.

## How the numbers were made

The figures share one small file, [`tick-32-core.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/tick-32/tick-32-core.js), and compute everything live. The script [`_tools/tick-32.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/tick-32.js) checks it and prints every other number here in under a minute.

- **Doubling against simulating.** A separate simulator that just counts neighbours agrees with the doubling shortcut after 301 ticks, on five sides and under both rules. 200 random 64 × 64 worlds all died at exactly tick 32, with never fewer than 1,872 live cells at tick 31.
- **Bits left.** These come from Gaussian elimination on the full map from tick 0 to tick t, at ticks 1, 16, 31 and 32 for side 64 and at every tick for side 16. The general count for a power-of-two side N is N² − 2Nt. The reason: in suitable coordinates the world is 2N separate loops of N/2 places, and the rule XORs each loop with itself shifted by one place. After t ticks, each loop has N/2 − t bits left.
- **Long cycles come from algebra.** To show that a cycle has length P, the script checks that the pattern repeats after P ticks and does *not* repeat after P/p ticks for any prime p dividing P. Each check uses the doubling shortcut and is exact. The cycle is stepped through tick by tick only where it is under 4,200 ticks and the side is at most 66. Those 110 cases all agree.
- **One cell is the worst case.** Every drawing is a XOR of shifted single cells, so its cycle length divides that of a single cell.
- **Selection.** The second toy is the standard Wright–Fisher model with 64 homes, 200 generations and seed 2. Other seeds move the counts by several runs.

## References

<ol class="tk-refs">
<li id="ref-1">S. Wolfram. <a href="https://www.wolframscience.com/nksonline/page-876b/">A New Kind of Science</a>, historical notes, pp. 876–877 and <a href="https://www.wolframscience.com/nksonline/page-1179b/">1179</a>. Wolfram Media, 2002.</li>
<li id="ref-2">E. R. Banks. <a href="https://dspace.mit.edu/handle/1721.1/12576">Information Processing and Transmission in Cellular Automata</a>. PhD thesis, MIT, 1971. For the extension it cites T. Winograd, “A Simple Algorithm for Self-Replication”, MIT AI Memo 197, 1970.</li>
<li id="ref-3">N. J. A. Sloane. <a href="https://arxiv.org/abs/1503.01168">On the Number of ON Cells in Cellular Automata</a>. 2015.</li>
<li id="ref-4">O. Martin, A. M. Odlyzko, S. Wolfram. <a href="https://doi.org/10.1007/BF01223745">Algebraic Properties of Cellular Automata</a>. <em>Communications in Mathematical Physics</em> 93, 219–258, 1984.</li>
<li id="ref-5">J. von Neumann, edited and completed by A. W. Burks. <em>Theory of Self-Reproducing Automata</em>, p. 86. University of Illinois Press, 1966. The passage is quoted in B. McMullin's <a href="https://doras.dcu.ie/19065/">PhD thesis</a>.</li>
<li id="ref-6">B. McMullin. <a href="https://doi.org/10.1162/106454600300103674">John von Neumann and the Evolutionary Growth of Complexity: Looking Backward, Looking Forward</a>. <em>Artificial Life</em> 6(4), 347–361, 2000.</li>
<li id="ref-7">C. G. Langton. <a href="https://doi.org/10.1016/0167-2789(84)90256-2">Self-Reproduction in Cellular Automata</a>. <em>Physica D</em> 10, 135–144, 1984.</li>
<li id="ref-8">K. Doubrovinski. <a href="https://arxiv.org/abs/2611.31293">Copying versus self-construction in cellular automata: an algorithmic-information approach to self-reproduction</a>. arXiv preprint, November 2026.</li>
<li id="ref-9">R. C. Lewontin. <a href="https://doi.org/10.1146/annurev.es.01.110170.000245">The Units of Selection</a>. <em>Annual Review of Ecology and Systematics</em> 1, 1–18, 1970.</li>
<li id="ref-10">H. Sayama. <a href="https://doi.org/10.1162/106454699568818">A New Structurally Dissolvable Self-Reproducing Loop Evolving in a Simple Cellular Automata Space</a>. <em>Artificial Life</em> 5(4), 343–365, 1999.</li>
</ol>

<script src="{{ '/assets/tick-32/tick-32-core.js' | relative_url }}"></script>
<script src="{{ '/assets/tick-32/tick-32.js' | relative_url }}"></script>
