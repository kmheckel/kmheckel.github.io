---
layout: post
title: "The perfect image generator is a photocopier"
description: "Diffusion training has an exact best answer, and all it can do is copy the training set. Give each pixel a narrower view and it starts to invent. It also loses count of the fingers. A toy you can run in the browser, with no network and no training."
tags: [diffusion-models, generative-models, deep-learning]
image:
  path: /assets/images/photocopier.png
  width: 1200
  height: 630
  alt: "The title 'The perfect image generator is a photocopier' beside a pixel hand with six fingers and a histogram of finger counts."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/photocopier/photocopier.css' | relative_url }}">

Suppose you train an image generator until its training loss cannot go any lower. On its own terms, it is now perfect. What does it draw?

It draws its training images, pixel for pixel, and nothing else. A diffusion model learns to remove noise, and for a finite training set the best possible noise remover can be written down as a formula. Run that formula and you have a photocopier. So everything new that a diffusion model makes comes from *missing* its training target.

Mason Kamb and Surya Ganguli asked which way of missing gives useful novelty [[1]](#ref-1). Their answer: let each pixel see only the patch of image around it. That one restriction yields new images. They also trace wrong numbers of limbs back to it. The theory in this post is theirs. What I have added is a toy small enough to count: 200 pixel hands, every one with exactly five fingers.

There is no neural network below. Each dream starts as noise, and the exact formula cleans it up in 30 steps.

{% include photocopier/dream.html %}

Things worth trying:

- <button type="button" class="pc-link" data-pc="57,0">See everything</button> All 40 dreams are exact copies. The finger count is always right, because nothing was drawn.
- <button type="button" class="pc-link" data-pc="7,0">See 7 × 7</button> No copies at all. Most hands are cleanly formed (37 of 40), but only 11 have five fingers, and 14 have six.
- <button type="button" class="pc-link" data-pc="29,0">See 29 × 29</button> In between. 25 of 40 are copies. Of the other 15, one has five fingers.
- <button type="button" class="pc-link" data-pc="3,0">See 3 × 3</button> Too little to go on. Only 3 of 40 are cleanly formed.

These counts belong to one training set. Over five training sets and 200 dreams per setting, the shape holds:

| Patch | Exact copies | Five fingers | Cleanly formed |
|---|---|---|---|
| whole image | 100% | 100% | 100% |
| 29 × 29 | 68.5% | 70% | 98% |
| 17 × 17 | 11.5% | 34% | 90.5% |
| 7 × 7 | 0% | 33.5% | 93.5% |
| 3 × 3 | 0% | 19.5% | 8.5% |

## Why the perfect denoiser copies

At each step, the denoiser gets a noisy image x and must guess the clean one. If the squared error is to be as small as possible, the best guess is the average of everything x might have been, weighted by how likely each one is. With a finite training set there are only so many candidates:

<div class="pc pc-eqn">guess = Σ<sub>n</sub> w<sub>n</sub> · hand<sub>n</sub><small>w = softmax over n of −‖x − a·hand<sub>n</sub>‖² / 2v, where a is how much signal is left and v is the variance of the noise</small></div>

That is the whole model. This closed form is well known [[2]](#ref-2), and so is the fact that sampling from it returns only training images [[3]](#ref-3). You may recognise the shape: a softmax over similarities, used to average stored values. It is attention, with the training set as keys and values.

Sampling makes the copying inevitable. At first the noise is so strong that all 200 hands get similar weights and the guess is a blur. Then one hand happens to fit the noise slightly better. The next image moves towards it, so it fits better still. The vote runs away, and by the last step one hand holds all of it.

## A vote in every pixel

Now put blinkers on. Each pixel still compares x with the training hands, but only inside its own patch. It holds its own vote and copies the centre pixel of whichever patches win. Kamb and Ganguli prove that this is the best possible denoiser among those that see only that patch. They call it the local score machine.

Neighbouring pixels see almost the same patch, so they mostly agree. Pixels far apart share nothing, and they are free to follow different hands. Here is one step of the six-fingered dream, opened up:

{% include photocopier/votes.html %}

Drag to the last step and read the table. Fingers 1, 2 and 6 are certain: 100% of their votes say “1st”, “2nd” and “5th”. Fingers 1 and 6 have patches that reach an end of the palm, and finger 2 is just as sure. Finger 4 gives 34% to “3rd” and 66% to “4th”. Finger 5 gives 54% to “3rd” and 46% to “4th”. Read off the top vote for each finger and you get 1st, 2nd, 3rd, 4th, 3rd, 5th. The count has slipped back by one in the middle, and no pixel can see enough to object. Locally there is nothing to object to, because every one of those voters agrees that there is a finger here.

Then open *A copy, whole image*, which starts from the same noise. After 5 steps the lead belongs to hand #78, with 22% of the vote. After 8 steps it has 94%. The table ends as a clean diagonal, 1st to 5th.

## Every part right, the total wrong

So a six-fingered hand need not contain any local mistake. Here is an example you can check by eye. A and B are the knuckle rows of two legal hands, and the fake takes its left part from A and its right part from B. The number at the end is the finger count:

<pre class="pc pc-seam">A     <b>##...##...##...##...##......</b> 5
B     <b>.....##...##...##...##...##.</b> 5
fake  <u>##...##...##...##...##...##.</u> 6</pre>

A and B are identical for 23 pixels in the middle. They disagree only about which finger is which. Slide a window along the fake: any window up to 24 pixels wide also appears, at the same place, in A or in B. On this row alone, you need one 25 pixels wide to catch it.

How many such fakes are there? For one row of 28 pixels, we can count every one. This time the training set is not 200 hands but every hand the recipe can make, which gives 891 different knuckle rows. This count looks at the knuckle row alone, with windows one pixel tall. The square patches above also see where the palm ends, which catches the fakes sooner: from 19 pixels only real hands are left, instead of 25.

{% include photocopier/count.html %}

With a 7-pixel window, 6,340 rows pass every local check, and only 891 of them are real. Widening the window to 15 pixels removes just 319 fakes. Then the count falls quickly, and at 25 pixels only the real hands are left.

So more training data would not fix the count. Here the training set is already complete. The number of fingers is not written in any small patch.

The count explains why wrong hands are available, not how often each one is drawn. Seven-fingered rows are the most common fakes, yet the sampler drew sevens only 5% of the time at 7 × 7. The sampler is also looser than the strict rule. With 200 training hands, 73.5% of the dreamed knuckle rows pass it at that width.

## Look first, then squint

If the trouble is that nobody sees the whole hand, how long does somebody need to look? The second slider in the first figure lets every pixel see everything for the opening steps, and only then narrows the view to the patch.

<button type="button" class="pc-link" data-pc="7,10">Look first for 10 steps, then 7 × 7</button> gives five fingers in all 40 dreams, with only 5 exact copies. Over the five training sets, 96% of dreams have five fingers and 17% are copies, so 79% are new hands with the right count. Look for 5 steps and it is too early: 23 of 40. Look for 20 and the photocopier is back: 37 of 40 are copies.

The order of events explains it. Heavy noise hides small details but not the broad layout, so the layout gets settled early. Which hand it is, and so where the fingers go, is mostly fixed after about 10 steps. Finger lengths are still open, and patches can mix those without harming the count. This limits what counts as new: in 79% of these dreams the knuckle row is still copied from a training hand. The invention has moved into the lengths.

## What it says about real models

Kamb and Ganguli tested the idea on trained networks. They measured how wide a patch small convolutional models use at each noise level, and found that it shrinks as the noise clears. With those widths plugged in, a machine that also lets patches move to other places in the image matched the outputs of trained networks closely, image by image. The median r² was about 0.94 to 0.96 for the best architecture on each of four small-image datasets. It also reproduced their mistakes, such as trousers with three legs. They blame patches that are too small late in the process. For a model with attention, the match was weaker, with a median r² of about 0.77.

**Where the locality comes from is disputed.** Kamb and Ganguli start from the architecture: convolutions look at neighbourhoods. Niedoba and colleagues, working at the same time, found a similar local bias in several architectures, including transformers, which have no such restriction built in [[5]](#ref-5). Lukoianov and colleagues argue that it comes from the data [[6]](#ref-6). Nearby pixels in photographs are correlated, so looking nearby is simply good statistics. When they altered the training images so that pixels along a W shape varied together, the network learned to look along the W. They also report that a plain linear filter predicts trained networks better than the earlier patch-based formulas. My toy has nothing to say on this. I imposed the blinkers by hand.

The photocopier is not only a thought experiment either. Carlini and colleagues generated images from 350,000 of the most duplicated captions in Stable Diffusion's training data, and found near-copies of 109 training images [[4]](#ref-4). That is rare, and they searched where it was most likely. But it is the direction in which the training target pulls.

We usually treat the training loss as the goal and the remaining error as waste. For a generator trained on a finite dataset, the remaining error is where all the new images come from, so it is worth asking what kind of error it is. In the toy, one kind gives nothing but new hands with the wrong count two times in three. Another, with the same small patches but a wide look at the start, gives mostly new hands with the right count.

## Where this stops

- **This does not show why large image models miscount fingers.** Those models use attention, text prompts, compressed latents and vast datasets, and their hands appear in every pose. Kamb and Ganguli offer locality as the explanation for their small models. The toy shows that locality is *enough* to cause miscounting, not that it is the cause elsewhere.
- **My patches are tied to their place.** A pixel compares itself only with the same spot in each training hand. The version that lets patches move, which better matches most of the networks in the paper, is not tested here.
- **The patch width is fixed, or switched once.** In trained networks it shrinks gradually.
- **“Perfect” means perfect at the training loss on a finite set of images.** Judged against all possible hands, the photocopier is a poor model.
- **Finger count is a crude score.** It reads one row of pixels. Some hands with five fingers still have odd shapes above the knuckles.

## How the numbers were made

Each hand is drawn on a 28 × 16 grid: a palm 4 pixels tall and five fingers 2 pixels wide, 5 to 10 tall, with gaps of 1 to 3 pixels. Sampling uses 30 deterministic steps, as in DDIM [[7]](#ref-7). A finger is a run of ink on the row above the palm. Everything in the figures runs in your browser in [`photocopier-core.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/photocopier/photocopier-core.js).

The table and the five-set averages come from [`_tools/photocopier.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/photocopier.js), which takes a minute or so and uses the same code. From one training set to another, the share of five-fingered hands at 7 × 7 ran from 27.5% to 42.5%, so do not read much into differences of a few points. The script also checks itself:

- The fast denoiser matches the textbook formula, written separately with explicit patches, to within 10<sup>−13</sup>.
- The exact count comes from a dynamic programme. Testing all 2<sup>28</sup> rows one at a time gives the same counts, at window widths 7 and 23.
- With `--long`, it varies the setup at 7 × 7. Using 100 steps instead of 30 leaves the share of five-fingered hands at 32.5% (two training sets). Training sets of 50, 200 and 800 hands give 37%, 32% and 36% (three sets each).

## References

<ol class="pc-refs">
<li id="ref-1">M. Kamb, S. Ganguli. <a href="https://arxiv.org/abs/2412.20292">An Analytic Theory of Creativity in Convolutional Diffusion Models</a>. ICML 2025.</li>
<li id="ref-2">T. Karras, M. Aittala, T. Aila, S. Laine. <a href="https://arxiv.org/abs/2206.00364">Elucidating the Design Space of Diffusion-Based Generative Models</a>. NeurIPS 2022. The finite-dataset formula is derived in Appendix B.3.</li>
<li id="ref-3">C. Scarvelis, H. Sáez de Ocáriz Borde, J. Solomon. <a href="https://arxiv.org/abs/2310.12395">Closed-Form Diffusion Models</a>. TMLR 2025.</li>
<li id="ref-4">N. Carlini, J. Hayes, M. Nasr, M. Jagielski, V. Sehwag, F. Tramèr, B. Balle, D. Ippolito, E. Wallace. <a href="https://arxiv.org/abs/2301.13188">Extracting Training Data from Diffusion Models</a>. USENIX Security 2023.</li>
<li id="ref-5">M. Niedoba, B. Zwartsenberg, K. Murphy, F. Wood. <a href="https://arxiv.org/abs/2411.19339">Towards a Mechanistic Explanation of Diffusion Model Generalization</a>. ICML 2025.</li>
<li id="ref-6">A. Lukoianov, C. Yuan, J. Solomon, V. Sitzmann. <a href="https://arxiv.org/abs/2509.09672">Locality in Image Diffusion Models Emerges from Data Statistics</a>. NeurIPS 2025.</li>
<li id="ref-7">J. Song, C. Meng, S. Ermon. <a href="https://arxiv.org/abs/2010.02502">Denoising Diffusion Implicit Models</a>. ICLR 2021.</li>
</ol>

<script src="{{ '/assets/photocopier/photocopier-core.js' | relative_url }}"></script>
<script src="{{ '/assets/photocopier/photocopier.js' | relative_url }}"></script>
