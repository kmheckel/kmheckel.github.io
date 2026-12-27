---
layout: post
title: "The losing positions are an error-correcting code"
description: "A playable coin game whose losing positions turn out to be Hamming's code, then Golay's. The rule that wins the game also repairs a noisy picture."
tags: [information-theory, error-correcting-codes, combinatorial-games, voyager]
image:
  path: /assets/images/mogul-code.png
  width: 1200
  height: 630
  alt: "The title 'The losing positions are an error-correcting code' beside a planet, half speckled with noise and half repaired, above a row of coins."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/mogul-code/mogul-code.css' | relative_url }}">

Here are seven coins in a row. On your turn you flip one or two of them. The rightmost coin you flip must go from heads to tails; if you flip a second one, it can go either way. You and the page take turns, and whoever has no legal move loses. That happens when every coin shows tails.

You go first. Try to beat the page.

{% include mogul-code/seven.html %}

If you lost, it was not your fault: the opening cannot be won. Seven coins have 128 positions, and in 16 of them the player to move loses to a careful opponent. The page deals you one of those and then hands you another every time.

Those 16 positions are also one of the first error-correcting codes ever published. Add more coins, allow more flips, and the losing positions become a code that flew on Voyager.

None of this is my discovery. The coin games come from Berlekamp, Conway and Guy's *Winning Ways* [[1]](#ref-1). The link to codes is the subject of a 1986 paper by John Conway and Neil Sloane, "Lexicographic codes: error-correcting codes from game theory" [[2]](#ref-2). My part is making it playable, and checking one popular story about Voyager that turned out to be wrong.

## The page is only doing XOR

Press *Reveal the numbers*. Coin 1 carries the number 1, coin 2 carries 2, and so on up to 7. The page writes the number of every coin showing heads in binary and XORs them: in each column, an even count of ones gives 0 and an odd count gives 1.

<div class="mgc mgc-eqn">you lose if the XOR of the heads is 0<small>and it is your turn, and your opponent knows this too</small></div>

The opening has heads on 1, 2, 4 and 7, and 1 ⊕ 2 ⊕ 4 ⊕ 7 = 0. Three things to try:

- **Flip coin 7 on its own.** The XOR becomes 7. Exactly one reply brings it back to zero: flipping coins 3 and 4. The page finds it.
- **Press *Start again*, then *Make the page move*.** Now the page has to break the zero. Whatever it does, you can restore it, and *Pick a winning move* will show you how.
- **Press *New deal* with the numbers showing.** I deal fairly once you know the trick: every such deal can be won.

If you know the game of Nim, this is Nim in disguise. Treat a head on coin 5 as a pile of five stones. Flipping it to tails removes the pile, and flipping coin 2 as well leaves a pile of two in its place. Two equal piles cancel, which is why a second flip may turn a head back to tails.

## Where the numbers come from

With more flips per move, the labels 1, 2, 3, … stop working. The general recipe goes from left to right. If a move may flip up to t coins, give each coin

<div class="mgc mgc-eqn">the smallest number that is not the XOR of t − 1 or fewer earlier numbers<small>for t = 2: the smallest number not used yet, and not 0</small></div>

This works for two reasons, and each fits in a paragraph.

**You cannot go from zero to zero.** A move changes the XOR by the XOR of the numbers on the flipped coins. For that change to be 0, the rightmost number would have to equal the XOR of the others, which are at most t − 1 earlier coins. The recipe forbids exactly that.

**From anything else, you can always reach zero.** Say the XOR is s, not 0. Some coin showing heads has a 1 in the leading binary digit of s. Call its number g. Then g ⊕ s is smaller than g. Since g was the *smallest* number that few earlier coins could not make, t − 1 or fewer of them can make g ⊕ s. Flip those and flip g. The change is g ⊕ (g ⊕ s) = s, the XOR drops to 0, and the rightmost coin went from heads to tails.

So a player who sees a non-zero XOR can always hand over a zero, and a player who sees zero never can. The heads run out in the end, and the player stuck on zero is the one who cannot move.

## Why the losing positions keep their distance

Forget the numbers for a moment. Take any two different losing positions and look at the coins where they disagree. The rightmost of those coins shows heads in one position and tails in the other. If they disagreed in only t coins or fewer, flipping those coins would be a legal move from the first to the second. But a move from a losing position never lands on a losing position, or the first one would not have been losing.

**Any two losing positions therefore differ in at least t + 1 coins.** That is the definition of an error-correcting code: a set of messages so far apart that a little damage cannot turn one into another. With two flips the distance is 3. Damage one coin of a losing position and it is still closer to where it started than to any other.

This is why a game that says nothing about noise makes a code. What the argument does not explain is how *good* the codes are. Move the sliders:

{% include mogul-code/climb.html %}

- **7 coins, 2 flips.** 16 losing positions, at least 3 flips apart. This is the code usually taught first from Richard Hamming's 1950 paper [[3]](#ref-3): four bits of data, three of checking. The reach is 100%. Every one of the 128 positions is a losing position or one flip from exactly one of them, so no space is wasted.
- **23 coins, 6 flips.** 4,096 losing positions, 7 flips apart, and the reach is 100% again. Each one is surrounded by the 2,048 positions within three flips of it, and 4,096 × 2,048 = 8,388,608, which is every position there is. This is the code Marcel Golay published in 1949 [[4]](#ref-4). Now move either slider by one step and watch the fit break.
- **24 coins, 7 flips.** Still 4,096 losing positions, but now 8 flips apart. The bars are the fingerprint: 1, 759, 2,576, 759, 1. This is the *extended* Golay code, and *Winning Ways* calls the game Mogul.

We asked for the smallest number that would do, 23 times in a row, never looking ahead, and the pieces filled a space of eight million positions with no gaps and no overlaps.

## Mogul

Here is the full game. This opening has 255,779 legal moves, and 33 of them win.

{% include mogul-code/mogul.html %}

Pick a few coins at random and watch "After your flip". Averaged over all positions, exactly one legal move in 4,096 leaves the XOR at zero, so luck will not get you far. *Pick a winning move* will.

## The same XOR mends a picture

Now treat the coins as a message. Of the 24 numbers, twelve are powers of two: 1, 2, 4, up to 2,048. Put twelve bits of data on the *other* twelve coins, any way you like. Then set the power-of-two coins so that the total XOR is zero, which can always be done in exactly one way. You have written your data as a losing position.

Send it, and let noise flip up to three coins. The receiver XORs the heads. The original position contributes 0, so whatever is left is the XOR of the numbers on the *flipped* coins. Any two sets of three or fewer coins give different XORs. (If two agreed, together they would make a losing position with six heads or fewer, and none of those exist except all tails.) So the receiver looks up which coins they were and flips them back.

{% include mogul-code/picture.html %}

- **At 5% noise,** 18.5% of the pixels arrive wrong, and 1.8% are wrong after the repair.
- **At 2%,** 932 wrong pixels become 3.
- **Press *4 flips*.** The receiver sees an XOR that no three coins explain. It knows that something broke, but six different sets of four coins fit equally well.
- **Press *5 flips*.** The rule names one or three coins with full confidence, and they are always the wrong ones. That is the worst kind of failure, and the pixel count includes it.
- **Slide to 20%.** Nearly three quarters of the blocks now have more than three flips, and the repair hardly helps: 59.8% wrong before, 55.1% after.

In coding theory, the XOR of the heads is called the *syndrome*, and the 24 numbers, written as binary columns, are the *parity-check matrix*. Every binary linear code can be described this way: put a number on each position, and the valid messages are the ones that XOR to zero. Designing a good code means choosing numbers so that no small set of them cancels. The game makes that choice greedily.

### Winning is not the same as repairing

It would be neat if repairing a block were just playing the winning move. It isn't quite. Both look for coins whose numbers XOR to s, but they accept different answers.

A repair wants the *fewest* coins, at most three, and does not care which way they turn. A winning move may use up to seven, but the rightmost must go from heads to tails. A Mogul position that can be won has about 65 winning moves on average, and at most one of them is a repair. And if noise flips one to three coins, undoing it is a legal move exactly half of the time, since the rightmost damaged coin is as likely to show tails as heads. The block inspector tells you which case you are looking at.

What the two share is the set of numbers, and so the set of targets.

## What Voyager really did with it

The usual story says this code brought home Voyager's colour pictures of Jupiter and Saturn. I was going to repeat it here. Wikipedia's page on the Golay code says so, and so do many others. NASA's own engineers describe something different.

The extended Golay code did fly on both Voyagers, and it was in use at Jupiter and Saturn between 1979 and 1981 [[5]](#ref-5). But it protected the *other* data: readings from the non-imaging instruments. A 1984 JPL report draws the system with non-imaging data passing through a Golay coder, and images going around it, straight to a second code that covered everything, a convolutional code [[6]](#ref-6). Edward Posner, Lawrence Rauch and Boyd Madsen say the same in their 1990 review [[7]](#ref-7), as does a recent history of telemetry codes [[8]](#ref-8).

The reason is good engineering. Golay coding sends two bits for every bit of data. Pictures made up about 95% of the traffic, and an uncompressed picture can live with one wrong bit in 200. The other data was allowed about one in 20,000 [[8]](#ref-8). So the few numbers that had to be right got the expensive protection. For Uranus and Neptune, Voyager 2 switched to a Reed–Solomon code with about 15% overhead instead of 100% [[8]](#ref-8). The errors became rare enough to compress the pictures before sending them [[7]](#ref-7).

So the figure above shows what the code can do, not what Voyager did with it.

## Where this stops

- **Greedy is not always best.** Hamming and Golay are the high points. In general, Conway and Sloane found these codes had dimensions "within one or two of the best codes known" in the range they tabulated, as things stood in 1986 [[2]](#ref-2), so a smarter choice can sometimes hold two or four times as many messages.
- **Mogul does not explain Golay.** The argument above proves the distance. That exactly 4,096 positions survive at 24 coins comes out of the calculation, and I do not know a one-paragraph reason for it.
- **The comparison is generous to the code.** The repaired picture used twice as many coins as the raw one. A real designer would ask whether the same power is better spent on fewer, stronger signals.
- **The noise is polite.** Every coin flips independently. Real channels have bursts, and real receivers also know which bits looked doubtful. This one ignores that.

## How the numbers were made

Everything in the figures is computed in your browser by [`mogul-code.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/mogul-code/mogul-code.js), with fixed random seeds, so the noise you see first is the noise I describe. [`_tools/mogul-code.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/mogul-code.js) checks it in about ten seconds:

- It solves Mogul from the rules alone, over all 16,777,216 positions, and gets the same 4,096 losing positions as the XOR rule. For five smaller games it also plays out every legal move literally.
- It confirms the fingerprint, and that each of the 42,504 sets of five coins sits inside exactly one losing position with eight heads. That is a known property of the Golay code, and a strict test.
- It recovers all 2,324 patterns of one to three flips from the XOR alone, and counts the legal and winning moves exactly.

The planet is a formula, not a photograph.

## References

<ol class="mgc mgc-refs">
<li id="ref-1">E. R. Berlekamp, J. H. Conway, R. K. Guy. Winning Ways for Your Mathematical Plays. Academic Press, 1982. The coin-turning games are in chapter 14, "Turn and Turn About", which is in <a href="https://www.routledge.com/Winning-Ways-for-Your-Mathematical-Plays-Volume-3/Berlekamp-Conway-Guy/p/book/9781568811437">volume 3</a> of the second edition.</li>
<li id="ref-2">J. H. Conway, N. J. A. Sloane. <a href="https://doi.org/10.1109/TIT.1986.1057187">Lexicographic codes: Error-correcting codes from game theory</a>. IEEE Transactions on Information Theory 32(3), 337–348, 1986. Section III-B identifies the Hamming and Golay codes, and names Mogul and Moebius.</li>
<li id="ref-3">R. W. Hamming. <a href="https://ieeexplore.ieee.org/document/6772729">Error detecting and error correcting codes</a>. Bell System Technical Journal 29(2), 147–160, 1950.</li>
<li id="ref-4">M. J. E. Golay. Notes on digital coding. Proceedings of the IRE 37, 657, 1949.</li>
<li id="ref-5">R. Ludwig, J. Taylor. <a href="https://voyager.gsfc.nasa.gov/Library/DeepCommo_Chapter3--141029.pdf">Voyager Telecommunications</a>. Chapter 3 of Deep Space Communications, Jet Propulsion Laboratory.</li>
<li id="ref-6">R. F. Rice. <a href="https://ntrs.nasa.gov/citations/19850004597">Mission Science Value/Cost Savings from the Advanced Imaging Communication System (AICS)</a>. JPL Publication 84-33, 1984. See Figure 1.</li>
<li id="ref-7">E. C. Posner, L. L. Rauch, B. D. Madsen. <a href="https://doi.org/10.1109/35.57695">Voyager mission telecommunication firsts</a>. IEEE Communications Magazine 28, 22–27, 1990.</li>
<li id="ref-8">M. Rice. <a href="https://doi.org/10.3390/e26080694">A History of Channel Coding in Aeronautical Mobile Telemetry and Deep-Space Telemetry</a>. Entropy 26(8), 694, 2024. See section 3.5.</li>
</ol>

<script src="{{ '/assets/mogul-code/mogul-code.js' | relative_url }}"></script>
