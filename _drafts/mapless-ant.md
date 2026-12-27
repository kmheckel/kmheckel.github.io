---
layout: post
title: "The ant that is never anywhere"
description: "An interactive ant that runs a winding route home with no position, no map and no idea what comes next. It only asks which way looks most familiar."
tags: [navigation, animal-cognition, neuroscience, robotics]
image:
  path: /assets/images/mapless-ant.png
  width: 1200
  height: 630
  alt: "The title 'The ant that is never anywhere' beside a field of arrows with a winding dashed route from start to nest."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/mapless-ant/mapless-ant.css' | relative_url }}">

My grad school notes on navigation open with the three questions every navigator must answer. The first is "Where am I?"

The ant below cannot answer it. It has no coordinates, no compass, no map and no list of landmarks. It cannot tell the start of its route from the end. It is led along a winding path once. After that it follows one rule:

<div class="an an-rule">Turn on the spot. Face the way that looks most familiar. Take a step. Repeat.</div>

The idea is not mine. Bart Baddeley, Paul Graham, Philip Husbands and Andrew Philippides, at the University of Sussex, published it in 2012 as a model of how real ants follow their routes [[1]](#ref-1). What follows is my stripped-down toy version of their model, built so that you can break it.

{% include mapless-ant/lab.html %}

Worth trying, all in world 10, where the figure starts:

- **Kidnap it: *back to 30%*.** Pick the ant up at the nest and put it back on the route. It runs the rest again and is home in 72 steps. It never notices the kidnapping, because it never knew where it was.
- **Set memory to *every view, shuffled*.** The blue marker leaps around the memory panel, and the ant walks exactly the same 103 steps.
- **Cut the view to 12 pixels, then 6.** It still gets home. At 4 pixels it is lost.
- **Start it *25 cm beside the start*.** It is lost. Keep that one in mind.
- **Click *Find plants it cannot lose*.** Of the 47 plants in view, three matter on their own. Pull up any one of those three and the ant never arrives.
- **Draw your own route.** Choose *draw a new route*, then drag across the grass.

## Why turning on the spot is enough

The trick is that an ant looks where it is going. A view stored while walking home was taken facing home. So a stored view does not say "this is the place 4 m along". It says "when things look like this, you are pointing the right way". In the Sussex paper's terms, the view goes with an action, not a place.

For that to work, a view must change a lot when the ant turns and only a little when it is slightly out of position. Geometry provides both. Turn by 30° and everything on the skyline moves by 30°. Step sideways by 10 cm and a plant 3 m away moves by about 2°, much less than one of the ant's 10° pixels. Zeil, Hofmann and Chahl measured this kind of smooth falling-off in panoramic photographs of real outdoor scenes. They found that the mismatch curve you get by turning changes little as you move away from the remembered spot [[2]](#ref-2).

Here is one memory on its own. Drag the slider and watch the valley.

{% include mapless-ant/shift.html %}

At 10 cm the valley has lost about half its depth, but its lowest point has not moved. At 25 cm it is 6° off. At 50 cm it is 24° off, and the valley is hard to tell from the ripples around it.

The full ant has 105 of these memories, one every 10 cm, so along the route there is always one close by. It does not need to know which one it used. It takes the best match over the whole set, and the best of a set does not depend on the order you search it in. That is why shuffling is harmless: over 100 random worlds, the shuffled ant's path is identical to the last bit in all 100.

## A groove with no walls

So why does a 25 cm shift so often ruin it? You might expect the memories to pull the ant back in, the way a ball rolls to the bottom of a groove. They don't.

I stood the ant beside its route in 100 random worlds, six places in each, and compared the heading it chose with the direction of the nearest bit of route:

| Distance from the route | Median error in heading | Choices within 45° of right |
|---|---|---|
| 10 cm | 1° | 100% |
| 20 cm | 2° | 97% |
| 30 cm | 6° | 77% |
| 50 cm | 64° | 40% |
| 1 m | 91° | 23% |

Random guessing would give 90° and 25%. By 1 m from the route, the ant is guessing. One more number matters: the average sideways part of its step, back towards the route. At every one of these distances it is close to zero, at most 2% of a step. Close to the route the ant walks *parallel* to it. Further out it walks anywhere. Nothing ever steers it back.

The next figure asks the ant for its choice at spots all over the field.

{% include mapless-ant/groove.html %}

With one walk in memory there is a bright ribbon of agreement and noise everywhere else. *Five walks*, side by side at the start and meeting at the nest, make the ribbon wider. From a point 37.5 cm to the side of the start, midway between two of those walks, 32 of 100 ants get home with one walk in memory and 99 with five. Baddeley and colleagues also found that more training runs gave a broader, more robust route corridor.

Now press *100 views facing the nest*, then *Drop 40 ants near the nest*. This memory is about the same size as one walk. It was gathered by looking towards the nest from 100 spots around it. The ribbon becomes a funnel. In this world 30 of the 40 ants get home, against 4 for one walk. Over 100 random worlds with one ant in each, it is 76 against 24, and with 300 views it is 94.

Real ants do something like this. When Namibian desert ants learn new landmarks near their nest, they walk in spirals, stop every so often, and turn to face a nest entrance they cannot see [[3]](#ref-3).

## What breaks it

One world can mislead, so here is each change in 100 random worlds.

{% include mapless-ant/worlds.html %}

It shrugs off a coarse view, and usually a 10° wobble in every step. A desert ant's facets are about 4° apart [[4]](#ref-4), so our ant sees much less finely than a real one. It copes badly with leaving the familiar path, or with losing the plants that made it familiar. Pulling up one plant in ten loses 40 ants in 100.

The last two rows shrink the memory. A real ant is unlikely to keep a photo album, so these ants store no views at all. Each view briefly excites 1% of a large set of cells, each wired to 10 random pixels, and every excited cell has its one output synapse switched off for good. To judge a new view, count how many of its excited cells still have a live synapse. Fewer means more familiar. This is a cartoon of a model by Ardin and colleagues of the mushroom body, a structure in the insect brain [[5]](#ref-5). Theirs has 20,000 cells. On routes of about 8 m it strayed more than 20 cm from the path two or three times per route on average, and was put back each time. In mine, 4,000 one-bit synapses bring 88 ants in 100 home, and 1,000 bring only 21. One walk switches off about 41% of the synapses in both cases, but the smaller ant judges each view by just 10 of them, so strange views too often pass for old friends.

The mushroom body is a sensible place to look. When Buehlmann and colleagues disrupted part of it with an anaesthetic in wood ants, the ants lost their learned direction to food and went back to heading for a large visual cue that attracts them innately [[6]](#ref-6).

## Is this a map?

There is a fair objection here. The blue marker in the first figure slides steadily down the memory as the ant walks. You could read the ant's position straight off it. So hasn't the memory got a map in it?

The information is in there. The ant never uses it. It keeps the heading that won and throws away which memory won. A memory that *contains* position is one thing. An animal that *consults* it is another. The funnel makes the same point from outside. An ant dropped where it has never stood, walking straight to the nest over new ground, looks very much like an ant with a map.

Whether real insects have one is an open argument:

- **For.** Menzel and colleagues tracked displaced honeybees by radar. The bees first flew the course they had meant to take, then searched, and then headed straight for the hive, or for a feeder and then the hive, from places all around the hive [[7]](#ref-7). In 2014 a team including Menzel shifted bees' internal clocks and argued that the results prove a metric cognitive map [[8]](#ref-8).
- **Against.** Thirteen researchers replied that there was still no convincing evidence, since other known mechanisms had not been ruled out [[9]](#ref-9). Graham and Philippides, two authors of the familiarity model, were among them. The bee team answered that a map remains the best explanation [[10]](#ref-10).
- **In between.** Barbara Webb's review finds that a small kit of mechanisms, chiefly path integration and view memory, covers a wide range of the data without linking places together. It also says that some results are not fully explained that way [[11]](#ref-11).

This post is no evidence for either side. It shows what one simple rule can do in a computer, not what goes on in an ant.

## Real ants do more than this

Several findings fit the toy. Australian desert ants pick up individual routes from their first runs. Caught at the nest after finishing the trip and put back, they run the route again [[12]](#ref-12). Their routes are also one-way: homebound ants that come across their own outbound path behave as if lost [[13]](#ref-13). Ants also stop and turn on the spot, and do it more when the scenery has been changed [[14]](#ref-14).

Other findings do not fit:

- **Order matters to them.** Schwarz and colleagues let ants out of a familiar channel halfway along a familiar route, so that known views came in a new order. The ants stopped to scan more often [[15]](#ref-15). Ours, by construction, cannot notice.
- **They can walk backwards.** An ant dragging heavy food cannot face the familiar way. It may drop the food, turn for a look, then go back to dragging in a corrected direction, held by its celestial compass [[16]](#ref-16). So a familiar view can set a direction that outlives the view.
- **They find their way back.** Desert ants displaced to the side can join their route anywhere along it and carry on [[12]](#ref-12). With one walk in memory, ours mostly cannot. Real ants have had more practice and have other tools, above all path integration, a running estimate of the way home.

## Where this stops

- **The world is easy.** The ground is flat, the light never changes, and the only noise is the wobble in one row of the chart. The ant can also walk straight through plants. My ant sees only a one-dimensional skyline. The Sussex model used images of 90 × 17 pixels.
- **The world is also hard.** Nothing in it is far away. A distant treeline changes little as you move, so you might expect it to help a lot. Adding 14 tall trees 30 to 60 m away helped a little: from 25 cm beside the start, 54 ants in 100 got home, not 43. I tried only that one arrangement.
- **The ant does not know it is home.** The figure stops it within 30 cm of the nest. Without that, one walk's memory has nothing to say about stopping. The Sussex model had the same problem and fixed it with learning walks around the nest.
- **Real ants do not spin fully round at every step.** Baddeley and colleagues say plainly that their scanning routine is not realistic.
- **World 10 is a chosen example.** I picked it because it does what most worlds do. The chart is the fair test.

## How the numbers were made

Everything in the figures runs in your browser, from [`core.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/mapless-ant/core.js). The other numbers, and the stored bars, come from [`_tools/mapless-ant.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/mapless-ant.js), which runs the same code. It takes a few minutes; the two mushroom body rows need the `--mushroom` flag and several minutes more.

- A world is 150 plants, up to 1.2 m tall, scattered over 18 × 10 m, with a random winding route of about 10 m. Plants within 35 cm of the route are cleared.
- Views are stored every 10 cm, facing along the route. The ant tries 120 headings, 3° apart. Familiarity is the squared pixel difference to the closest stored view.
- An ant is home within 30 cm of the nest. It is lost if it strays 3 m from the route or takes three times as many steps as the route needs.
- With 100 worlds, a middling percentage can be off by about 10 points either way.
- As a check, I wrote the model a second time in Python, with different random worlds. On the eleven rows I compared, the two versions agree to within 6 homes in 100: 43 against 49 from 25 cm to the side, for example, and 60 against 60 with a tenth of the plants gone.

## References

<ol class="an-refs">
<li id="ref-1">B. Baddeley, P. Graham, P. Husbands, A. Philippides. <a href="https://doi.org/10.1371/journal.pcbi.1002336">A Model of Ant Route Navigation Driven by Scene Familiarity</a>. PLoS Computational Biology 8(1), 2012.</li>
<li id="ref-2">J. Zeil, M. I. Hofmann, J. S. Chahl. <a href="https://doi.org/10.1364/JOSAA.20.000450">Catchment areas of panoramic snapshots in outdoor scenes</a>. Journal of the Optical Society of America A 20(3), 2003.</li>
<li id="ref-3">M. Müller, R. Wehner. <a href="https://doi.org/10.1016/j.cub.2010.06.035">Path Integration Provides a Scaffold for Landmark Learning in Desert Ants</a>. Current Biology 20, 2010.</li>
<li id="ref-4">S. Schwarz, A. Narendra, J. Zeil. <a href="https://doi.org/10.1016/j.asd.2010.10.003">The properties of the visual system in the Australian desert ant <i>Melophorus bagoti</i></a>. Arthropod Structure &amp; Development 40, 2011.</li>
<li id="ref-5">P. Ardin, F. Peng, M. Mangan, K. Lagogiannis, B. Webb. <a href="https://doi.org/10.1371/journal.pcbi.1004683">Using an Insect Mushroom Body Circuit to Encode Route Memory in Complex Natural Environments</a>. PLoS Computational Biology 12(2), 2016.</li>
<li id="ref-6">C. Buehlmann, B. Wozniak, R. Goulard, B. Webb, P. Graham, J. E. Niven. <a href="https://doi.org/10.1016/j.cub.2020.07.013">Mushroom Bodies Are Required for Learned Visual Navigation, but Not for Innate Visual Behavior, in Ants</a>. Current Biology 30, 2020.</li>
<li id="ref-7">R. Menzel et al. <a href="https://doi.org/10.1073/pnas.0408550102">Honey bees navigate according to a map-like spatial memory</a>. PNAS 102, 2005.</li>
<li id="ref-8">J. F. Cheeseman et al. <a href="https://doi.org/10.1073/pnas.1408039111">Way-finding in displaced clock-shifted bees proves bees use a cognitive map</a>. PNAS 111, 2014.</li>
<li id="ref-9">A. Cheung et al. <a href="https://doi.org/10.1073/pnas.1413581111">Still no convincing evidence for cognitive map use by honeybees</a>. PNAS 111, 2014.</li>
<li id="ref-10">J. F. Cheeseman et al. <a href="https://doi.org/10.1073/pnas.1415738111">Reply to Cheung et al.: The cognitive map hypothesis remains the best interpretation of the data in honeybee navigation</a>. PNAS 111, 2014.</li>
<li id="ref-11">B. Webb. <a href="https://doi.org/10.1242/jeb.188094">The internal maps of insects</a>. Journal of Experimental Biology 222, 2019.</li>
<li id="ref-12">M. Kohler, R. Wehner. <a href="https://doi.org/10.1016/j.nlm.2004.05.011">Idiosyncratic route-based memories in desert ants, <i>Melophorus bagoti</i>: How do they interact with path-integration vectors?</a> Neurobiology of Learning and Memory 83, 2005.</li>
<li id="ref-13">R. Wehner, M. Boyer, F. Loertscher, S. Sommer, U. Menzi. <a href="https://doi.org/10.1016/j.cub.2005.11.035">Ant Navigation: One-Way Routes Rather Than Maps</a>. Current Biology 16, 2006.</li>
<li id="ref-14">A. Wystrach, A. Philippides, A. Aurejac, K. Cheng, P. Graham. <a href="https://doi.org/10.1007/s00359-014-0900-8">Visual scanning behaviours and their role in the navigation of the Australian desert ant <i>Melophorus bagoti</i></a>. Journal of Comparative Physiology A 200, 2014.</li>
<li id="ref-15">S. Schwarz, M. Mangan, B. Webb, A. Wystrach. <a href="https://doi.org/10.1242/jeb.218701">Route-following ants respond to alterations of the view sequence</a>. Journal of Experimental Biology 223, 2020.</li>
<li id="ref-16">S. Schwarz, M. Mangan, J. Zeil, B. Webb, A. Wystrach. <a href="https://doi.org/10.1016/j.cub.2016.12.019">How Ants Use Vision When Homing Backward</a>. Current Biology 27, 2017.</li>
</ol>

<script src="{{ '/assets/mapless-ant/core.js' | relative_url }}"></script>
<script src="{{ '/assets/mapless-ant/mapless-ant.js' | relative_url }}"></script>
