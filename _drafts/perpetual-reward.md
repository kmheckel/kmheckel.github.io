---
layout: post
title: "Reward hacking is a perpetual motion machine"
description: "Pay a maze-solving agent for steps towards the goal and it may walk to the door and refuse to go in. An interactive split of any hint reward into a safe part and the part that does the damage."
tags: [reinforcement-learning, reward-hacking, reward-shaping, ai-safety]
image:
  path: /assets/images/perpetual-reward.png
  width: 1200
  height: 630
  alt: "The title 'Reward hacking is a perpetual motion machine' beside a maze in which an agent shuttles between two cells, one step from the goal."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/perpetual-reward/perpetual-reward.css' | relative_url }}">

In 1998 Jette Randløv and Preben Alstrøm trained an agent to ride a simulated bicycle to a goal. In their first experiments they paid it for riding towards the goal, and did not charge it for riding away. It rode in circles around the start, 20 to 50 metres in radius, and was paid on every lap [[2]](#ref-2).

The agent did exactly what it was paid for. So which part of the hint was the mistake? There is a precise answer. A hint reward splits into two parts. One part can never change what the best behaviour is. The other is where every hack has to live, and you can compute it and take it out.

None of this theory is mine. Ng, Harada and Russell worked out which hints are safe in 1999, with the circling bicycle as a motivating example [[1]](#ref-1). Jenner, van Hoof and Gleave turned their result into a calculus with gradients, curls and discounting, and proved that the split exists [[3]](#ref-3). What I have added is a small maze to break it in.

{% include perpetual-reward/maze.html %}

The goal pays 1, once. The hint pays +0.05 for each step that brings the agent closer in a straight line. The agent walks 17 steps through the maze, stops one step short of the goal, and shuttles there for ever.

Worth trying:

- **Slide b down to 0.02, then up to 0.021.** At 0.02 the agent reaches the goal in 18 steps, and no route is shorter. At 0.021 it is trapped. A hint worth about 2% of the prize is enough.
- **Press *Remove the curl*, then slide b up to 1000.** It still takes a shortest route, although the hint is now a thousand times the size of the prize.
- **Turn the curl back on, set b to 0.05 and patience to 0.9.** The impatient agent goes straight to the goal. At 0.99 it is trapped. More foresight makes this agent easier to ruin.
- **Turn off *+b per step closer* and paint one tile near the middle.** With γ = 0.99, one tile at b = 0.02 is enough to keep the agent stepping on and off it for ever. At 0.01 it ignores the tile.

## Why it refuses to go in

Discounting means that the next step's reward counts in full, and a reward that comes t steps after that counts for γ<sup>t</sup> of its value. Stand the agent one step from the goal. Going in pays 1 + b, and then everything stops. Stepping back and forth pays b on every second step, for ever, which adds up to γb / (1 − γ²). Refusing wins as soon as

<div class="pm pm-eqn">b &gt; (1 − γ²) / (γ² + γ − 1)<small>0.268 at γ = 0.9 · 0.114 at 0.95 · 0.0205 at 0.99 · 0.0020 at 0.999</small></div>

A search in the open room gives the same four thresholds. The walls hardly matter: in 40 random mazes at γ = 0.99, the agent was always free just below this size and trapped just above it. For a patient agent the threshold is close to 2(1 − γ), so it shrinks towards zero as patience grows.

## The hint that cannot be hacked

Think of the hint as a force field and the maze as a landscape. Gravity will roll a ball downhill, but no closed track gives the ball free energy on each lap. A field that did would power a perpetual motion machine. The bicycle had found one.

Without discounting, the safe hints are the ones that behave like gravity. Give every cell s a height Φ(s) and pay the change in height at each step. Every loop then sums to exactly zero.

**With discounting that is no longer right, and the correction matters.** The safe form for γ below 1, from the 1999 paper, is

<div class="pm pm-eqn">F(s → s′) = γΦ(s′) − Φ(s)<small>with Φ(goal) = 0, because the episode ends there</small></div>

Add this up along a route that starts at s<sub>0</sub>, discounting as you go: (γΦ(s<sub>1</sub>) − Φ(s<sub>0</sub>)) + γ(γΦ(s<sub>2</sub>) − Φ(s<sub>1</sub>)) + … Each height appears twice and cancels. After T steps, only γ<sup>T</sup>Φ(s<sub>T</sub>) − Φ(s<sub>0</sub>) is left. If the route ends at the goal, the first term is zero. If the route never ends, the first term fades to zero. So:

- **Every complete route from s<sub>0</sub>, finishing or endless, collects the same total: −Φ(s<sub>0</sub>).** A payment that is the same whatever you do cannot change what you prefer to do.
- **A single lap does not sum to zero.** A loop of L steps back to s<sub>0</sub> collects −(1 − γ<sup>L</sup>)Φ(s<sub>0</sub>), which is a real profit wherever Φ is negative. But the agent is then back where it started, and the −Φ(s<sub>0</sub>) it had coming is worth only γ<sup>L</sup> as much. Lap plus remainder is −Φ(s<sub>0</sub>) again. The lap has only moved the payment forward in time.

The converse is as short. Suppose a hint gives every complete route from the same cell the same total. Call that total −Φ(s). Then the total starting with the step s → s′ is the hint for that step plus γ times −Φ(s′), and it must equal −Φ(s). Rearranged, the hint is γΦ(s′) − Φ(s). So these are the only hints that treat all routes alike.

## Splitting a hint

Most hints are not of this form, but every hint has a nearest one. Choose the heights Φ that make γΦ(s′) − Φ(s) as close as possible to the hint, by least squares over all the moves in the maze. What is left over is the **loop part**. This is the split in Jenner and colleagues' paper [[3]](#ref-3). A close relative ranks things from pairwise comparisons, where the leftover shows up results like "A beats B, B beats C, C beats A" [[4]](#ref-4).

{% include perpetual-reward/split.html %}

With the opening settings, look down the *Safe part* column: every route from the start collects 0.59. Walking to the goal earns 0.84 of prize (one, paid on the 18th step, so discounted 17 times) and 0.24 from the loop part. Shuttling at the doorstep earns no prize and 2.30 from the loop part. *Remove the curl* deletes that column. What remains is the prize plus a constant, so the agent takes a shortest route however large the hint was. It did so in all 40 mazes, for b from 0.01 to 1000.

"+b for closer, nothing for away" is the same as "+b/2 for closer, −b/2 for away", which is a slope, plus "b/2 for any step at all", which is a wage. The wage is the trouble, because retiring ends it. To make a wage w safe, you would have to pay all the future wages, w / (1 − γ), as a lump sum on arrival. Here that is 2.5, more than the prize itself. The original hint skipped the pension, so the agent declined to retire.

## What "only the loop part can be hacked" means

In this maze, for this γ, **the best behaviour for prize plus hint is the best behaviour for prize plus loop part**. If the hint misleads a perfect planner, the loop part did it. The claim runs in one direction only:

- **A loop part need not do harm.** At b = 0.02 it is there and the agent ignores it. A charge of 0.01 for every step is mostly loop part (93%, measured in squares), and it only makes the agent keener to finish. It stayed harmless in all 40 mazes, even at 1000 per step.
- **A hack need not be a loop.** A charge on some corridor could send the agent the long way round instead. The loop part holds every preference between routes, not only the ones that go in circles.
- **"Loop" and "curl" are borrowed words.** With γ below 1 the leftover is a leaky circulation: the amount flowing out of each cell is γ times the amount flowing in. It becomes a true circulation only as γ goes to 1.
- **The repair belongs to one γ.** In the first figure, remove the curl at γ = 0.99 and b = 0.05, then set patience to 0.999. The agent is trapped again, shuttling at the start. The repaired hint pays +0.031 for a step out and −0.020 for the step back, a small profit per lap. At γ = 0.99 that profit is exactly cancelled by the wait. For a patient enough agent it is a perpetual motion machine. At this hint size it happened in all 40 mazes. *Repair again* fixes it.

## Safe is not the same as useful

Does the repaired hint still help? The planner above knows the whole maze, so I tried a learner that has to explore: plain Q-learning [[5]](#ref-5).

{% include perpetual-reward/race.html %}

As it stands, no. At b = 0.05, learners with no hint solved all 40 mazes, with a median of 5,850 steps. With the repaired hint only 28 were solved within 60,000 steps, and the median was 29,500. The best policy is still the right one, but many learners did not find it in time.

Eric Wiewiora's note explains why [[6]](#ref-6). For learners like this one, a hint of the safe form does the same thing as starting the learner's value estimates at Φ. The least-squares Φ for this hint is negative everywhere except the goal, so the learner starts out a pessimist. It rates every move below zero, and zero is what pacing up and down for ever is really worth. Where the way to the goal lies open, it gets there at once: 10 of the 40 mazes were solved by the first check. Elsewhere it starts to pace, learns that pacing is not so bad, and prefers it to every move it has not tried. In mazes still unsolved at step 1,000, 88% of its moves since step 200 had simply undone the move before, against 37% with no hint.

A cheap change follows. Lift Φ by a constant, so that its lowest cell is zero, and keep Φ(goal) = 0. The hint is still exactly safe. At b = 0.05 the median falls to 200 steps, about 30 times faster than no hint. But set b to 0.2 and the same recipe takes 7,800 steps, and at 0.5 it takes 39,700. The lifted heights now promise more than the prize can deliver (in 56% of cells at b = 0.2, none at 0.05), and the learner has to be disappointed cell by cell.

So the theorem settles which behaviour is best, not how long a learner takes to find it. The repaired hints in this section all carry the same guarantee, yet they range from about 30 times faster than no hint to nearly 7 times slower.

## Where this stops

The maze is small, deterministic and fully known. The safe form also works with random transitions [[1]](#ref-1), but my route-by-route argument covers only deterministic moves. Computing the split this way needs a list of every state and move, which most real problems do not offer.

The learning result comes from one simple learner. With 30% random moves instead of 10%, the plain repaired hint had a median of 650 steps against 6,150 for no hint, though 8 of 40 mazes were still unsolved.

The bigger gap is this. In the maze I know the true reward, and the hint is an extra. In many real cases the proxy *is* the reward. OpenAI's boat-racing agent, which circled a lagoon hitting targets that kept reappearing, was optimizing the game's own score [[7]](#ref-7). There was no separate prize to protect. Skalse and colleagues also define a stricter test: no change of policy that raises the proxy may ever lower the true return. Over all stochastic policies almost nothing passes. Apart from rewards that rank every policy the same way, like a prize with and without a safe hint, a pair passes only if one of the two is constant [[8]](#ref-8).

<!-- KADE: if you'd like a line here on how this connects to your own AI safety and security work, this is the spot. -->
What I would carry over to AI safety is a question rather than a method. When a system is paid for signs of progress, is there a way to go round and be paid again? And does the answer change if the system looks further ahead than the one we tested?

## How the numbers were made

Everything in the figures is computed in your browser by [`perpetual-reward-core.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/perpetual-reward/perpetual-reward-core.js): value iteration for the planner, least squares for the split, and Q-learning for the race. The opening maze is seed 7. The 40 mazes are seeds 1 to 40. Each cell other than the start and goal is walled with probability one quarter, and a maze is redrawn until the goal can be reached.

A second program, [`_tools/perpetual-reward.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/perpetual-reward.py), reproduces every number in the text in about half a minute. It shares only the random number generator. It plans by policy iteration, solves the least squares with NumPy, and has its own Q-learner. Every count and median that both compute agrees exactly.

Some choices to know about:

- Bumping into a wall is not a move, so standing still is not an option.
- The split weights every move equally. Another weighting gives another safe part and another loop part. The claim in bold holds for all of them.
- Q-learning here has step size 0.5 and starts from zero. The count for the plain repaired hint is fragile: over the four sizes in the figure it wanders between 24 and 31 out of 40, with no trend.

## References

<ol class="pm-refs">
<li id="ref-1">A. Y. Ng, D. Harada, S. Russell. <a href="https://people.eecs.berkeley.edu/~russell/papers/icml99-shaping.pdf">Policy Invariance Under Reward Transformations: Theory and Application to Reward Shaping</a>. ICML 1999.</li>
<li id="ref-2">J. Randløv, P. Alstrøm. <a href="https://www.gwern.net/doc/reinforcement-learning/model-free/1998-randlov.pdf">Learning to Drive a Bicycle Using Reinforcement Learning and Shaping</a>. ICML 1998.</li>
<li id="ref-3">E. Jenner, H. van Hoof, A. Gleave. <a href="https://arxiv.org/abs/2208.09570">Calculus on MDPs: Potential Shaping as a Gradient</a>. 2022.</li>
<li id="ref-4">X. Jiang, L.-H. Lim, Y. Yao, Y. Ye. <a href="https://arxiv.org/abs/0811.1067">Statistical Ranking and Combinatorial Hodge Theory</a>. Mathematical Programming, 2011.</li>
<li id="ref-5">C. J. C. H. Watkins, P. Dayan. <a href="https://doi.org/10.1007/BF00992698">Q-learning</a>. Machine Learning, 1992.</li>
<li id="ref-6">E. Wiewiora. <a href="https://arxiv.org/abs/1106.5267">Potential-Based Shaping and Q-Value Initialization are Equivalent</a>. JAIR, 2003.</li>
<li id="ref-7">J. Clark, D. Amodei. <a href="https://openai.com/index/faulty-reward-functions/">Faulty Reward Functions in the Wild</a>. OpenAI, 2016.</li>
<li id="ref-8">J. Skalse, N. H. R. Howe, D. Krasheninnikov, D. Krueger. <a href="https://arxiv.org/abs/2209.13085">Defining and Characterizing Reward Hacking</a>. NeurIPS 2022.</li>
</ol>

<script src="{{ '/assets/perpetual-reward/perpetual-reward-core.js' | relative_url }}"></script>
<script src="{{ '/assets/perpetual-reward/perpetual-reward.js' | relative_url }}"></script>
