---
layout: post
title: "The fastest way downhill keeps overshooting"
description: "Half the steps in the fastest gradient descent schedule for a bowl are too long to be safe. On paper their order cannot matter. In float64 it decides everything. A deck of step sizes to reorder, with exact arithmetic alongside."
tags: [optimization, gradient-descent, floating-point, numerical-analysis]
image:
  path: /assets/images/fastest-way-downhill.png
  width: 1200
  height: 630
  alt: "The title 'The fastest way downhill keeps overshooting' above a row of interleaved long and short step sizes and the jagged, falling loss they produce."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/fastest-way-downhill/fastest-way-downhill.css' | relative_url }}">

Take a bowl that curves gently in one direction, with curvature 1, and steeply in the other, with curvature 50. Start at (1, 1), where the loss is 25.5. Gradient descent on this bowl has a well-known speed limit: repeat any step longer than 2/L, where L = 50 is the steepest curvature, and it diverges.

Now take one step 25 times past that limit. The loss jumps from 25.5 to **60,025**. Then take a step of 1/50. The loss is **0**. You are standing exactly on the minimum. The best constant step needs 173 steps just to cut the loss a millionfold.

That is no fluke of two dimensions. David Young worked out the ideal set of step sizes for any bowl in 1953 [[1]](#ref-1), and about half of them break the limit. On paper you can play them in any order. On a real computer the order decides whether you land or explode, which is why Lebedev and Finogenov published a careful ordering in 1971 [[2]](#ref-2). Agarwal, Goel and Zhang brought that story to machine learning in 2021 [[3]](#ref-3), and their paper is the main inspiration for this post. The figures here are a way to feel it.

{% include fastest-way-downhill/deck.html %}

The springs give this string 15 curvatures, from 0.038 to 3.96. Their ratio, the *condition number*, is 103. Some settings worth trying:

- **Leave it on *Interleaved*.** Step 2 is 50.8 times the limit and throws the loss up to 226. After 64 steps it is at 2.6 × 10<sup>−11</sup>. *All equal* only gets to 0.0209, and would need 593 steps to catch up.
- **Choose *Shortest first*.** Without rounding, this looks like the best order of all: the loss never rises. In float64 it ends at 6.5 × 10<sup>20</sup>. These are the same 64 numbers.
- **Choose *Interleaved*, then drag the first bar to the far right.** The final loss does not change, but the highest loss on the way goes from 226 to 6,415. That short step was protecting the long one behind it.
- **Choose 128 steps and press *Shuffle* until it says seed 8.** Many shuffles are fine. This one ends at 9.4 × 10<sup>−15</sup> instead of 2.5 × 10<sup>−22</sup>.

## Why the order cannot matter

A bowl can be split into independent directions, each with its own curvature λ. For the string, low curvature is a slow bend of the whole thing, and high curvature is a zigzag. A gradient step of size h does something very simple to each direction. It multiplies the distance left to go by

<div class="dh dh-eqn">1 − h · λ<small>h is the step size · λ is the curvature of that direction · 0 means solved, beyond ±1 means it got worse</small></div>

A whole schedule multiplies all these factors together. Multiplication does not care about order, so neither does the end point. "No rounding" in the figure is a real computation, not a formula. Every float64 is a whole number times a power of two, so your browser can run the same descent in whole numbers of any length. Every order of the deck ends on *the same fraction*, digit for digit.

It also shows what a long step is for. A step of size h wipes out curvature 1/h completely. Gentle directions need long steps, and only long steps finish them off. The price is that a long step overshoots in every steep direction, so some shorter steps have to clean up.

Seen this way, choosing N step sizes means choosing N curvatures to cancel. The multiplier becomes a polynomial in λ that crosses zero at those N places and always equals 1 at λ = 0. You want it as flat as possible over all the curvatures you might meet.

{% include fastest-way-downhill/ripple.html %}

Spreading six steps evenly leaves a worst multiplier of 0.651. Six equal steps leave 0.787. Now choose *Chebyshev*: the zeros crowd towards both ends, all the ripples reach the same height, and the worst case drops to **0.351**. Try to beat it by dragging a handle. You can lower one ripple only by raising another.

There is a short proof that nothing does better. Suppose another six-step curve had a lower worst case. It would have to pass between the tips of the Chebyshev ripples, which alternate up and down seven times, so the two curves would cross six times inside the range. They also meet at λ = 0, where both equal 1. That makes seven meeting points, and two different polynomials of degree six can share at most six.

The gain grows with difficulty. For condition number κ, constant steps need a number of steps proportional to κ, and Chebyshev steps need about √κ [[3]](#ref-3).

The figure has a caution in it too. *Opening bowl* loads the two steps from my first paragraph. They cancel curvatures 1 and 50 perfectly, but a curvature of 25.5 between them would be multiplied by 12. That trick worked because I knew there were only two.

## Why the order matters anyway

A computer rounds after every step. In float64 each rounding is wrong by up to about one part in 10<sup>16</sup>, and that tiny error is a new displacement, with a bit of every curvature in it. The steps already played cannot help with it. **Only the steps still to come act on it.** They were designed to shrink errors as a complete set, and an incomplete set can enlarge them enormously.

So the damage done by the rounding at one step is roughly the size of the numbers at that moment, times the most that the *remaining* steps can multiply an error.

{% include fastest-way-downhill/noise.html %}

- ***Shortest first*** spends all its short steps early. They crush the zigzag directions far below anything visible, but rounding keeps putting a speck of zigzag back. By halfway only long steps are left, and together they can multiply that speck by more than 10<sup>26</sup>. Look at the beads in the first figure after step 64: the wreckage is a zigzag.
- ***Longest first*** has the mirror-image problem. The leftovers are harmless short steps, but the beads have already been flung out past 10<sup>26</sup>. Rounding errors scale with the numbers, so the cancellation that should bring everything home leaves about 10<sup>9</sup> behind.
- ***Interleaved*** keeps both lines low. Every long step has short ones nearby to clean up after it. The recipe doubles a deck by pairing each card with its opposite: 1 2, then 1 4 2 3, then 1 8 4 5 2 7 3 6. Agarwal, Goel and Zhang prove that with this kind of fractal ordering, small errors at every step grow by at most an amount that depends on κ, however long the schedule [[3]](#ref-3).

Random order is surprisingly decent, for the same reason: long and short steps get mixed. Of 1,000 shuffles of the 64-step deck, 9 missed the exact answer by more than 1%. At 128 steps it was 279, and the worst ended at 7 billion. Longer decks have more room for an unlucky run of long steps.

## What if it isn't a bowl?

All of this leans on the curvature being the same everywhere. Most functions are not so polite, and Chebyshev steps can fail on them. Agarwal, Goel and Zhang give a one-line example, log cosh(x) + 0.01x² [[3]](#ref-3). In my run from x = 1, 64 interleaved steps end at x = −1.22, while a constant 1/L converges to the minimum at 0.

For decades, uneven steps were known to speed up gradient descent only on bowls. Jason Altschuler's 2018 master's thesis began to change that with optimal sets of two and three steps [[6]](#ref-6). In July 2023 Benjamin Grimmer proved that repeating patterns with some long steps improves the textbook guarantee by a constant factor [[4]](#ref-4). That September, Altschuler and Pablo Parrilo proved a better rate with their *silver schedule* [[5]](#ref-5) [[6]](#ref-6). In units of 1/L it goes √2, 2, √2, 3.41, √2, 2, √2, 6.83, and so on. Step t is 1 + ρ<sup>v−1</sup>, where v counts how many times 2 divides t, and ρ = 1 + √2 is the silver ratio.

**What is proved** [[6]](#ref-6): for every convex function whose gradient is L-Lipschitz, in any dimension, from any start x₀, after n = 2<sup>k</sup> − 1 silver steps,

<div class="dh dh-eqn">f(x<sub>n</sub>) − f* ≤ L ‖x₀ − x*‖² / (1 + √(4ρ<sup>2k</sup> − 3))<small>which is at most L ‖x₀ − x*‖² / (2 n<sup>1.2716</sup>), where 1.2716 ≈ log₂ ρ</small></div>

Constant steps guarantee only 1/n. For strongly convex functions, a version of the schedule tuned to κ needs a number of steps proportional to κ<sup>0.7864</sup> instead of κ [[5]](#ref-5).

{% include fastest-way-downhill/silver.html %}

This family of functions shows where the gain comes from. On a straight slope the gradient is stuck at a small value d, so progress is d times the *total length* of all your steps. If the steps add up to S, the worst function in the family leaves a loss of 1/(4S + 2). Equal steps must stay below 2/L, so their total can never pass 2n. At 1,023 steps the silver schedule adds up to 6,725, with a longest step of 1,155.

Try 1,023 steps with equal steps of 1.9: the worst loss is 1.3 × 10<sup>−4</sup>, against silver's 3.7 × 10<sup>−5</sup>. Then nudge equal steps to 2.00. On the plain bowl at d = 1 they bounce from side to side for ever, and the worst loss is 0.5. Slopes reward length, bowls punish it, and the silver schedule is a precisely judged settlement between them.

Altschuler and Parrilo conjectured that no schedule fixed in advance could have a better rate. Two preprints from autumn 2026 claim to settle it. Ye and Liu prove that the exponent 1.2716 cannot be improved [[7]](#ref-7), and Jeong and Hong give a lower bound that matches the silver rate up to a constant factor [[8]](#ref-8).

## Where this stops

**Momentum gets you most of this with less drama.** Polyak's heavy ball [[9]](#ref-9), the dotted blue line in the first figure, needs 84 steps where Chebyshev needs 64. Give it a value of L that is 2% too high and it needs 65. It has no order to get wrong and no fixed length to commit to. A Chebyshev deck of 64 is only good at the end of the 64th step. For convex functions, Nesterov's 1983 method guarantees 1/n², well ahead of silver's 1/n<sup>1.27</sup> [[10]](#ref-10). What long steps offer is a method that remembers nothing between steps, and a better understanding of what a step size does.

**You must know the curvatures.** The Chebyshev deck needs both the smallest and the largest. Set the guess for L in the first figure to 95% and the loss ends at 3.4 × 10<sup>13</sup>, with or without rounding. Tuned momentum breaks in the same way. A guess 10% too high costs very little, so guess high. The silver schedule for convex functions needs only L.

**My "all equal" is the textbook choice, 2/(L + m),** where m is the smallest curvature. The best repeated step I could find for this particular string gets there in 476 steps instead of 593.

**This is not advice for training neural networks.** Their curvature changes as they learn, their gradients are noisy, and none of the guarantees above apply. There is an echo, though. Cohen and colleagues found that full-batch gradient descent on neural networks tends to settle where the sharpest curvature hovers just above 2/(step size), with a loss that jumps about in the short run and falls in the long run [[11]](#ref-11).

## How the numbers were made

The figures compute everything in your browser, in [`fastest-way-downhill-core.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/fastest-way-downhill/fastest-way-downhill-core.js). A separate Python version, [`_tools/fastest-way-downhill.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/fastest-way-downhill.py), reproduces every number in the text in a few seconds.

- **Exactness.** The Python script reruns the decks in whole-number arithmetic. All the orders in the figure and 300 more shuffles of the 64-step deck end on the identical fraction. A closed formula gives the same loss to the four digits printed.
- **Repeatability.** Step sizes are rounded to a multiple of 2<sup>−30</sup>. Browsers may disagree about the last bit of a cosine, and an unstable order would turn that bit into a different disaster.
- **Interleaving.** Agarwal, Goel and Zhang start their ordering with the longest step. I start with the shortest, which gives the same final loss here with a lower peak, 226 against 6,415. Their proof is for their version.
- **Silver.** The figure tests one family of one-dimensional functions. It illustrates the theorem and cannot check it for every convex function.

## References

<ol class="dh-refs">
<li id="ref-1">D. Young. <a href="https://doi.org/10.1002/sapm1953321243">On Richardson's Method for Solving Linear Systems with Positive Definite Matrices</a>. Journal of Mathematics and Physics 32, 243–255, 1953.</li>
<li id="ref-2">V. I. Lebedev, S. A. Finogenov. <a href="https://doi.org/10.1016/0041-5553(71)90169-8">Ordering of the iterative parameters in the cyclical Chebyshev iterative method</a>. USSR Computational Mathematics and Mathematical Physics 11(2), 155–170, 1971.</li>
<li id="ref-3">N. Agarwal, S. Goel, C. Zhang. <a href="https://arxiv.org/abs/2103.01338">Acceleration via Fractal Learning Rate Schedules</a>. ICML 2021.</li>
<li id="ref-4">B. Grimmer. <a href="https://arxiv.org/abs/2307.06324">Provably Faster Gradient Descent via Long Steps</a>. SIAM Journal on Optimization 34(3), 2588–2608, 2024.</li>
<li id="ref-5">J. M. Altschuler, P. A. Parrilo. <a href="https://arxiv.org/abs/2309.07879">Acceleration by Stepsize Hedging I: Multi-Step Descent and the Silver Stepsize Schedule</a>. Journal of the ACM 72(2), 2025.</li>
<li id="ref-6">J. M. Altschuler, P. A. Parrilo. <a href="https://arxiv.org/abs/2309.16530">Acceleration by Stepsize Hedging II: Silver Stepsize Schedule for Smooth Convex Optimization</a>. Mathematical Programming 213, 1105–1118, 2025 (online 2024).</li>
<li id="ref-7">Y. Ye, K. Liu. <a href="https://arxiv.org/abs/2609.09152">Silver Rate Is (Almost) Optimal for Gradient Descent</a>. Preprint, 2026.</li>
<li id="ref-8">Y. Jeong, Y. Hong. <a href="https://arxiv.org/abs/2611.30100">Silver rate is sharp for gradient descent</a>. Preprint, 2026.</li>
<li id="ref-9">B. T. Polyak. <a href="https://doi.org/10.1016/0041-5553(64)90137-5">Some methods of speeding up the convergence of iteration methods</a>. USSR Computational Mathematics and Mathematical Physics 4(5), 1–17, 1964.</li>
<li id="ref-10">Y. Nesterov. A method for solving a convex programming problem with convergence rate O(1/k²). Soviet Mathematics Doklady 27(2), 372–376, 1983.</li>
<li id="ref-11">J. M. Cohen, S. Kaur, Y. Li, J. Z. Kolter, A. Talwalkar. <a href="https://arxiv.org/abs/2103.00065">Gradient Descent on Neural Networks Typically Occurs at the Edge of Stability</a>. ICLR 2021.</li>
</ol>

<script src="{{ '/assets/fastest-way-downhill/fastest-way-downhill-core.js' | relative_url }}"></script>
<script src="{{ '/assets/fastest-way-downhill/fastest-way-downhill.js' | relative_url }}"></script>
