---
layout: post
title: "Every inference trick is a matrix edit"
date: 2026-12-24
description: "An interactive tour of LLMs as mixing matrices, and of the three levers that most inference optimizations pull: the sequence, the structure of the matrix, and the bits."
tags: [llms, inference, state-space-models, quantization]
image:
  path: /assets/images/every-layer-is-a-mixing-matrix.png
  width: 1200
  height: 630
  alt: "The title 'Every inference trick is a matrix edit' beside the attention matrix of a GPT-2 induction head."
feed:
  excerpt_only: true  # the figures need JavaScript, which feed readers do not run
---

<link rel="stylesheet" href="{{ '/assets/mixers/mixers.css' | relative_url }}">
<div class="mx" data-src="{{ '/assets/mixers/data.json' | relative_url }}" hidden></div>

Strip away the details and a language model layer does two jobs. It mixes information **across tokens**, and it mixes information **across channels**. Both jobs are matrix multiplications. Write the token-mixing step as

<div class="mx mx-eqn">Y = M · X<small>X holds L tokens × d channels · M is an L × L mixing matrix · Y holds L × d outputs</small></div>

and the way you build M *is* the architecture. Attention builds M from queries and keys with a softmax. A state space model builds it from a recurrence. A convolution builds it from a kernel. This is the *matrix mixer* framework. Hwang, Lahoti, Dao and Gu set it out in the Hydra paper [[1]](#ref-1), and Albert Gu's group explains it beautifully on the Goomba Lab blog, in ["Hydra Part I – Matrix Mixer Framework"](https://goombalab.github.io/blog/2024/hydra-part1-matrix-mixer/) [[29]](#ref-29) and in Tri Dao and Albert Gu's four-part series on state space duality [[30]](#ref-30). Those posts inspired this one. They use the lens to design new sequence models. Here I borrow it for a different job: sorting the zoo of inference tricks. Almost every one of them pulls one of three levers:

<div class="mx mx-levers">
  <div class="mx-lever"><b><span class="mx-dot" style="background:#338ced"></span>Change the sequence</b><span>Fewer tokens means fewer rows and columns in M. Compress the prompt, merge tokens, or evict keys from the cache.</span></div>
  <div class="mx-lever"><b><span class="mx-dot" style="background:#e76624"></span>Structure the matrix</b><span>Force M to be banded, low rank, semiseparable or Toeplitz, so it is cheap to apply and needs only a small state.</span></div>
  <div class="mx-lever"><b><span class="mx-dot" style="background:#00a888"></span>Cut the bits</b><span>Store keys, values and weights in fewer bits. At the limit, ternary weights turn multiplication into addition.</span></div>
</div>

The bench below lets you pull all three levers on real data. It holds the queries, keys and values of four attention heads from GPT-2 small [[2]](#ref-2), captured as the model read one short passage. Each setting rebuilds M and multiplies it by the values V. It then measures how far the output drifts from the exact head, how much cache or state is left, and how many multiplications the next token would need.

{% include mixers/bench.html %}

Three experiments worth trying:

- **Choose the attention-sink head, then *Sliding window 8*.** The error is more than 400%. This head puts 87% of its weight on the first token, and the window throws that token away. Now try *StreamingLLM 4 + 8*: keeping four "sink" tokens brings the error down to about 53%, with a fifth of the cache. This is the observation behind StreamingLLM [[6]](#ref-6).
- **Choose the induction head.** In the second copy of the sentence, the row for "matrix" puts 90% of its weight on the "." that followed the *first* "matrix", 27 tokens back. This is the copying circuit described by Olsson and colleagues [[3]](#ref-3). No window shorter than that distance can help. *H2O 20%* fails too, with 90% error. Heavy-hitter eviction keeps the keys that have received the most attention *so far* [[7]](#ref-7). The first sentence gets little attention until the repeat arrives, and by then it has been evicted.
- **Choose the previous-token head, then *Toeplitz*.** A head that always looks exactly one step back depends only on distance, so a convolution captures it to within about 3%.

## One equation, many architectures

Each architecture is a recipe for M. The recipe fixes two costs: the work needed to apply M, and what you must keep in memory to produce the next row while generating text. The gallery below shows eight recipes applied to the same passage.

{% include mixers/gallery.html %}

- **Softmax attention.** M = softmax(QKᵀ/√d) with a causal mask. It is dense and depends on the data. Producing the next row needs every past key and value: the KV cache, which grows with the context.
- **Sliding-window attention**, as in Longformer [[8]](#ref-8) and Mistral 7B [[9]](#ref-9), zeroes everything outside a band. The cache now holds only w tokens.
- **Linear attention** [[10]](#ref-10) drops the softmax, so M = φ(Q)φ(K)ᵀ under a causal mask. Its rank is at most the feature size, which means it can be built up one token at a time in a fixed-size state. That is the sense in which "transformers are RNNs".
- **RetNet** [[11]](#ref-11) multiplies by a decay γ<sup>i−j</sup>. **Mamba** [[23]](#ref-23) made a state space model *selective*, so that its recurrence depends on the input. **Mamba-2** [[12]](#ref-12) recasts this with a decay that depends on the data: M<sub>ij</sub> = C<sub>i</sub>·B<sub>j</sub> · a<sub>i</sub>⋯a<sub>j+1</sub>. Dao and Gu show that this class, the *semiseparable* matrices, is exactly what linear recurrences produce. They call the correspondence structured state space duality.
- **Long convolutions** such as S4 [[13]](#ref-13) and Hyena [[14]](#ref-14) give a Toeplitz M, whose weights depend only on distance. Training can use the FFT.
- **Hydra** [[1]](#ref-1) makes M *quasiseparable*, that is, semiseparable both above and below the diagonal, for bidirectional encoders. **FNet** [[15]](#ref-15) skips learning altogether and uses a fixed Fourier matrix.

The Goomba Lab post adds a property that matters as much as the structure class: whether M is *sequence aligned*. In a sequence-aligned matrix, the parameters of every top-left (i+1) × (i+1) block are functions only of the first i+1 tokens. That buys two things: M can be generated from the data, and it extends to inputs of any length. Attention is the textbook example. In the post's experiments, adding this property to a structure class, whether Toeplitz, low rank or quasiseparable, always helped markedly.

This is where the speed comes from. A dense causal M needs memory that grows with every token generated. A semiseparable M of rank N needs only a fixed N × d state, which is why state space models and linear attention generate text with constant memory.

## Lever one: change the sequence

The bluntest way to make M cheaper is to make it smaller.

**Prompt compression** removes tokens before the model ever sees them. LLMLingua [[4]](#ref-4) uses a small language model to drop the tokens it finds most predictable. The bench does the same with GPT-2's own surprisal, removing whole rows and columns of M. One caveat: a real compressor reruns the whole model on the shorter prompt, while the bench reuses this head's keys and values.

The induction head shows why compression can be safe. Its error at 50% compression is under 1%. The repeated sentence is exactly the text GPT-2 finds predictable, so the compressor drops it, and the rows that needed the copying circuit are no longer there. The previous-token head shows the opposite: at the same setting its error is 59%, because once tokens go missing, "the previous token" is often a different word.

**Token merging** averages similar tokens instead of dropping them. ToMe [[5]](#ref-5) does this in vision transformers and adds log(size) to each merged token's score, so that it keeps the pull of both originals. The bench applies the same rule to neighbouring keys in the cache.

**KV eviction** keeps every query but throws away keys. StreamingLLM keeps a few sink tokens and a recent window. H2O keeps the "heavy hitters" with the most attention so far, plus a recent window. In matrix terms, evicting a key zeroes a column of M. That blurs the line with the next lever: eviction is *structure* chosen by the data.

## Lever two: structure the matrix

The *Low rank*, *Decay + low rank* and *Toeplitz* options do not run a new model. They find the matrix of that class that best matches the head's real M, by least squares. That makes them an optimistic bound: what a mixer of that class could do if it were trained to imitate this one head.

The four heads disagree sharply about which structure suits them:

- The **broad context head** spreads its weight smoothly, and a causal rank-2 matrix matches it to within 2% while keeping under 2% of the cache.
- The **previous-token head** needs decay. With plain low rank at r = 4 the error is 49%. Add a decay γ<sup>i−j</sup>, as RetNet and Mamba-2 do, and it falls to 5% at the same size.
- The **induction head** fits nothing cheap. Its best rank-16 fit, with or without decay, still misses by about 30%. It is also more than 100% off as a Toeplitz matrix, because what it reads depends on content, not distance.

That disagreement explains a pattern in recent architectures. Hybrids such as Jamba [[16]](#ref-16) keep a few attention layers among many Mamba layers. Distilling a trained transformer into a state space model, as in MOHAWK [[17]](#ref-17), begins by matching the mixing matrices themselves. Goomba Lab's posts ["Cross-Architecture Distillation Part I – The MOHAWK Framework"](https://goombalab.github.io/blog/2024/distillation-part1-mohawk/) [[31]](#ref-31) and ["On the Tradeoffs of SSMs and Transformers"](https://goombalab.github.io/blog/2025/tradeoffs/) [[32]](#ref-32) are good further reading here. The second argues that a fixed-size state is a compressed summary of the past, and so lacks the fine-grained recall that a head like this one depends on.

## Lever three: cut the bits

Keys and values are numbers, and numbers can be stored in fewer bits. KIVI [[18]](#ref-18) finds that keys should be quantized per channel and values per token, and reaches 2 bits per number. The bench uses KIVI's grouping, but not the recent window it keeps in full precision. Across the four heads, 8-bit keys and values change the output by under 1%. At 4 bits the change is 5–12%, and at 2 bits it is 26–66%.

The sink shows up here too. Keep the first token at 16 bits and the 4-bit error on the induction head drops from 12% to 8%. Its outlier key no longer sets the scale for the tokens grouped with it.

Weights are the other big store of numbers. GPTQ [[19]](#ref-19) and AWQ [[20]](#ref-20) quantize trained weights to about 4 bits. BitNet b1.58 [[21]](#ref-21) goes further and trains with ternary weights from the start: every weight is −1, 0 or +1, times one shared scale. The first panel below shows why training that way matters. Rounding GPT-2's trained weights to ternary after the fact distorts the values by 50%.

{% include mixers/weights.html %}

The payoff is in the second panel. With weights in {−1, 0, +1} there is nothing left to multiply: each output is a sum and difference of inputs, scaled once at the end. Here 32% of the weights round to zero and cost nothing at all.

*Scalable MatMul-free Language Modeling* [[22]](#ref-22) takes this to the end of the road. Its dense layers are ternary, which is lever three. Its token mixer is a gated recurrence that works one channel at a time. In matrix-mixer terms, that is one semiseparable M per channel, which is lever two. With both levers pulled, no matrix multiplications are left in the model.

The bench's *1.58 (ternary)* setting applies the same idea to keys and values. The next token then needs 122 multiplications instead of 7,808, at the price of an output that is badly wrong unless the model was trained for it.

### Shifts and adds, without retraining

Ternary weights need a model trained for them. ShiftAddLLM [[24]](#ref-24) gets rid of multiplications in a model that is already trained. It rewrites each weight matrix as a sum of a few binary matrices, W ≈ α<sub>1</sub>b<sub>1</sub> + α<sub>2</sub>b<sub>2</sub> + α<sub>3</sub>b<sub>3</sub>, where every b<sub>i</sub> is ±1 and every scale α is a power of two, or a sum of a few, so applying it takes only bit shifts. Products with the binary matrices are not computed at all. For each group of 8 inputs, all 256 signed sums are precomputed once. Each row of a binary matrix then turns into an 8-bit key that looks up its partial sum. Multiplication becomes shifts, lookups and additions.

The authors fit the codes against the layer's real activations, not just the weights, and give more bits to the layers that need them. They report clear gains over other post-training methods at 3 and 2 bits on OPT and LLaMA models, with large savings in memory and energy. The panel below follows the same recipe on the real slice of GPT-2 shown earlier, with every number computed in your browser.

{% include mixers/shiftadd.html %}

The bars at the top of the weights figure compare the two ideas on the whole matrix. With each scale written as two powers of two, a 3-bit shift-add code distorts the values by 20%. That matches the best binary code with full-precision scales at the same width, and beats 3-bit rounding at 30%. This is a simplified version, with no activation-aware fitting and no per-layer bit budgets, so the real method should do better than these numbers.

## All three levers on one chart

Each panel sweeps one lever on the head currently chosen in the bench. The horizontal axis is how much cache or state is kept, from 0.5% to all of it. The vertical axis is how far the output moves. Lower and further left is better. The white ring is whatever the bench is set to now, so you can see how a combination compares with any single lever. Click any point to load that setting into the bench.

{% include mixers/frontier.html %}

Switch heads and watch the panels redraw. No single lever wins everywhere. Sinks plus a window rescue the sink head and do nothing for the induction head. Low rank is nearly free on the broad head and useless on the induction head. Fewer bits cost every head something, but they never fail as badly as a structure that does not fit. That is why deployed systems stack the levers rather than choose one. KIVI keeps a window of recent tokens at full precision while squeezing the rest to 2 bits. Jamba picks a different structure for different layers. The MatMul-free model is built from structure and ternary numbers together.

## Experts: the same lens on the channel mixer

So far M has mixed tokens. The other half of every layer mixes channels, Y = X·W, and here the matrix is learned once and shared by every token. Mixture-of-experts layers [[25]](#ref-25) break that sharing. They hold E weight matrices W<sub>1</sub>…W<sub>E</sub>, and a router sends each token to only k of them:

<div class="mx mx-eqn">Y = Σ<sub>e</sub> diag(R<sub>:,e</sub>) · X · W<sub>e</sub><small>R is an L × E routing matrix, zero except for each token's top k experts</small></div>

In matrix-mixer terms, R plays for channels the role M plays for tokens. It is a matrix built from the data, and it is forced to be very sparse. It is lever two, structure, applied to the channel mixer, and the same trade appears. Switch Transformer [[26]](#ref-26) sends each token to one expert. Mixtral [[27]](#ref-27) sends it to two of eight. Here is the real R of Switch Transformer on our passage:

{% include mixers/experts.html %}

Each of these experts holds 4.7 million weights, and each token touches one of the eight in a layer. The *compute* is that of a dense layer an eighth the size. The *memory* is not: all eight experts must be stored, because the next token may need any of them. The router is also far from even-handed. In layer 3 the busiest expert takes 19 of the 70 tokens, while another takes 2. The deepest layers route with near certainty, giving their chosen expert 97% of the router's weight on average, against 61% in the first expert layer. The router also reads context. In layer 5, most repeated words return to the same expert, but in the second copy of the sentence "layer", "language", "model" and "matrix" all move from expert 4 to expert 3.

Because experts save compute but not memory, MoE inference leans hard on lever three. QMoE [[28]](#ref-28) compresses the 1.6-trillion-parameter Switch Transformer to under 1 bit per parameter, about 0.8 bits, with only minor loss of accuracy. A sparse structure on one side and very few bits on the other: the same pairing as the MatMul-free model, applied to experts.

## The other half: channel mixing

Experts are one kind of channel mixer. GPT-2 uses the plainer and older kind, a dense MLP, and it holds two thirds of the weights in each block. The last section wrote the channel mixer as a single matrix W. Now look inside it, and ask whether all three levers work on channels too.

The first surprise is that the MLP is already a mixer built from data. For a token x, GPT-2's MLP computes h = x·W<sub>1</sub> + b<sub>1</sub> and then y = GELU(h)·W<sub>2</sub> + b<sub>2</sub>. GELU(h) is just h times a gate g(h) between 0 and 1 [[33]](#ref-33). So, apart from the two fixed bias vectors, the MLP applies one matrix to each token, W<sub>1</sub>·diag(g(h))·W<sub>2</sub>:

<div class="mx mx-eqn">y = (x · W<sub>1</sub> + b<sub>1</sub>) · diag(g(h)) · W<sub>2</sub> + b<sub>2</sub><small>W<sub>1</sub>, W<sub>2</sub>, b<sub>1</sub> and b<sub>2</sub> are fixed; the diagonal gate in the middle is built from the token</small></div>

The middle factor plays the part that the softmax plays in attention: a cheap, data-dependent step between fixed projections. The SwiGLU MLPs of most current models make this explicit, with a second projection that computes the gate [[34]](#ref-34). And an expert layer, from the last section, is the same trick at the scale of whole blocks of units.

When a gate is nearly shut, its unit adds almost nothing, and that is lever one for channels. If each token needs only some of the 3,072 hidden units, the rest can be skipped. Deja Vu [[35]](#ref-35) calls this *contextual sparsity*. It trains small predictors that guess which units and heads a token needs, and reports more than 2× faster generation for OPT-175B without loss of quality. The alternative is to remove the same units for every token, which is ordinary pruning. Here are both on GPT-2:

{% include mixers/channels.html %}

The per-token choice wins at most settings. In layer 6, keeping 30% of the units per token leaves 35% error; a fixed set of units needs about 60% of them to match that. The gap can close when very few units are kept. In layer 11, the fixed set does better between 5% and 15%, probably because ranking units one at a time ignores how their outputs cancel each other. This is the same lesson as the sequence side, where data-dependent structure beat fixed structure. Our per-token choice is an oracle, though. It ranks the units by their real outputs, which a deployed system has to predict. GPT-2 is also a hard case: only 28% to 45% of its gates are nearly shut, depending on the layer, while the OPT models at the centre of Deja Vu use ReLU, which gives exact zeros.

Lever two has a long history on channels too, because W<sub>1</sub> and W<sub>2</sub> are just big matrices. The simplest structure is low rank: keep the top r directions of each matrix from its singular value decomposition, so that W becomes two thin matrices. On the sequence side, low rank was nearly free for the broad head. Here is the same test on GPT-2's MLP:

{% include mixers/lowrank.html %}

The first panel explains the result. The MLP weights have no small set of dominant directions. A tenth of the rank keeps only about 30% of each matrix's energy, and half the rank keeps about 80%. Both curves sit close to the diagonal, where every direction would matter equally. Cutting them hurts at once. In layer 6, rank 96 costs 16% of the MLP's compute and leaves an error above 100%, while dropping hidden units per token at that compute leaves about 54%. Even at rank 614, which costs as much as the full layer, the better of the two low-rank fits still misses by 42%.

Weighting the cut by real inputs helps a lot. This is the core idea of SVD-LLM [[36]](#ref-36): drop the directions that change X·W the least, not the ones with the smallest singular values. Our activation-aware fit lowers the error at every rank in four of the five layers shown, but it does not close the gap. Methods like SVD-LLM also update the remaining weights afterwards and are judged on downstream quality, not on one layer's output. Still, the picture fits what the post has found so far: a structure must match the matrix it replaces. Some attention heads, like the broad head, are nearly low rank. The MLP, trained to store many unrelated facts, is not.

Other structures fit better. Monarch Mixer [[37]](#ref-37) builds a whole model from Monarch matrices, products of block-diagonal matrices and permutations, and uses them to mix *both* tokens and channels. Qiu and colleagues [[38]](#ref-38) compared many such structures as replacements for dense layers and found that a block tensor-train family, which contains Monarch, beats dense layers at equal compute on several tasks. At the far end of the expert idea, PEER [[39]](#ref-39) routes each token to a small set, 128 by default, of over a million single-unit experts. That is contextual sparsity again, learned in training rather than found afterwards.

There is a real difference between the two halves, though. Tokens come in order, so M has a geometry: near and far, before and after. That is why banded, decaying, Toeplitz and semiseparable matrices fit it so well. Hidden units have no order. You can shuffle them, along with the matching columns of W<sub>1</sub>, entries of b<sub>1</sub> and rows of W<sub>2</sub>, and the model does not change. Channel structure therefore has to come from somewhere else: low rank, sparsity, block factorizations, or routing. To my eye, the counterpart of Mamba on the sequence side, a structured channel mixer whose structure depends on the data, is still mostly open ground. Experts and gated MLPs are the two simplest members of that family.

Lever three, finally, is where channel mixing has had the most work of all. When a model generates one token at a time, most of the cost is reading the weights, so every bit saved on W<sub>1</sub> and W<sub>2</sub> pays off directly. GPTQ, AWQ, ShiftAddLLM and BitNet from earlier in this post are all, first of all, channel-mixer methods.

## Where the lens stops

The title overstates things a little, on purpose. The view is about *what* M is, not *how* it is computed. FlashAttention, paged KV caches, batching and speculative decoding make the same M faster to evaluate or schedule without editing it at all. They are just as important, but they live on a different axis.

Finally, the bench measures one head in one layer on 61 tokens. Errors in a single head can grow or wash out across 12 layers, and real methods are judged by downstream quality, not by the distance between head outputs. Read the numbers as a microscope, not a benchmark.

## How the numbers were made

The data comes from the Hugging Face checkpoints of GPT-2 small, Mamba-2 (130M) and Switch Transformer (base, 8 experts), run on CPU by [`_tools/extract_mixers.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/extract_mixers.py). The script checks its own work:

- The softmax recomputed from the stored queries and keys matches GPT-2's own attention to within 1 × 10<sup>−6</sup>.
- Each Mamba-2 matrix, multiplied by its inputs, reproduces the layer's scan output to within 1 × 10<sup>−6</sup>.

The channel figure's gates and errors come from a second script, [`_tools/extract_channels.py`](https://github.com/kmheckel/kmheckel.github.io/blob/main/_tools/extract_channels.py). It checks that the MLP rebuilt from the gate equation matches GPT-2's own MLP output in every layer, to within about 1 × 10<sup>−6</sup> of the largest output.

Everything else, from eviction and merging to the least-squares fits and quantization, runs in your browser in [`mixers-core.js`](https://github.com/kmheckel/kmheckel.github.io/blob/main/assets/mixers/mixers-core.js). The simplifications are worth stating plainly:

- Merging only joins neighbouring keys.
- H2O keeps half its budget for recent tokens.
- Quantization uses KIVI's grouping without its full-precision window.
- The structured options are best fits, not trained models.
- In the channel figure, the first token is left out of every error, because its MLP activations are outliers in every layer. Units are ranked by the size of their contribution to the output, |a<sub>j</sub>|·‖W<sub>2</sub> row j‖, after the unit's average output is moved into the bias. The fixed choice is ranked on this same passage, which flatters it.
- The low-rank figure cuts W<sub>1</sub> and W<sub>2</sub> to the same rank r, at a cost of r·(768 + 3,072) multiply-adds against 768 × 3,072 for the dense matrices, so rank 614 costs as much as the full layer. The activation-aware fit whitens each matrix with the covariance of its inputs on a separate calibration text (403 tokens, with light damping), truncates, and maps back.
- The shift-add codes are fitted to the weights alone, by alternating least squares with every scale rounded to two powers of two.

## References

<ol class="mx-refs">
<li id="ref-1">S. Hwang, A. Lahoti, T. Dao, A. Gu. <a href="https://arxiv.org/abs/2407.09941">Hydra: Bidirectional State Space Models Through Generalized Matrix Mixers</a>. NeurIPS 2024.</li>
<li id="ref-2">A. Radford, J. Wu, R. Child, D. Luan, D. Amodei, I. Sutskever. Language Models are Unsupervised Multitask Learners. OpenAI, 2019.</li>
<li id="ref-3">C. Olsson et al. <a href="https://arxiv.org/abs/2209.11895">In-context Learning and Induction Heads</a>. 2022.</li>
<li id="ref-4">H. Jiang, Q. Wu, C.-Y. Lin, Y. Yang, L. Qiu. <a href="https://arxiv.org/abs/2310.05736">LLMLingua: Compressing Prompts for Accelerated Inference of Large Language Models</a>. EMNLP 2023.</li>
<li id="ref-5">D. Bolya, C.-Y. Fu, X. Dai, P. Zhang, C. Feichtenhofer, J. Hoffman. <a href="https://arxiv.org/abs/2210.09461">Token Merging: Your ViT But Faster</a>. ICLR 2023.</li>
<li id="ref-6">G. Xiao, Y. Tian, B. Chen, S. Han, M. Lewis. <a href="https://arxiv.org/abs/2309.17453">Efficient Streaming Language Models with Attention Sinks</a>. ICLR 2024.</li>
<li id="ref-7">Z. Zhang et al. <a href="https://arxiv.org/abs/2306.14048">H<sub>2</sub>O: Heavy-Hitter Oracle for Efficient Generative Inference of Large Language Models</a>. NeurIPS 2023.</li>
<li id="ref-8">I. Beltagy, M. E. Peters, A. Cohan. <a href="https://arxiv.org/abs/2004.05150">Longformer: The Long-Document Transformer</a>. 2020.</li>
<li id="ref-9">A. Q. Jiang et al. <a href="https://arxiv.org/abs/2310.06825">Mistral 7B</a>. 2023.</li>
<li id="ref-10">A. Katharopoulos, A. Vyas, N. Pappas, F. Fleuret. <a href="https://arxiv.org/abs/2006.16236">Transformers are RNNs: Fast Autoregressive Transformers with Linear Attention</a>. ICML 2020.</li>
<li id="ref-11">Y. Sun et al. <a href="https://arxiv.org/abs/2307.08621">Retentive Network: A Successor to Transformer for Large Language Models</a>. 2023.</li>
<li id="ref-12">T. Dao, A. Gu. <a href="https://arxiv.org/abs/2405.21060">Transformers are SSMs: Generalized Models and Efficient Algorithms Through Structured State Space Duality</a>. ICML 2024.</li>
<li id="ref-13">A. Gu, K. Goel, C. Ré. <a href="https://arxiv.org/abs/2111.00396">Efficiently Modeling Long Sequences with Structured State Spaces</a>. ICLR 2022.</li>
<li id="ref-14">M. Poli et al. <a href="https://arxiv.org/abs/2302.10866">Hyena Hierarchy: Towards Larger Convolutional Language Models</a>. ICML 2023.</li>
<li id="ref-15">J. Lee-Thorp, J. Ainslie, I. Eckstein, S. Ontañón. <a href="https://arxiv.org/abs/2105.03824">FNet: Mixing Tokens with Fourier Transforms</a>. NAACL 2022.</li>
<li id="ref-16">O. Lieber et al. <a href="https://arxiv.org/abs/2403.19887">Jamba: A Hybrid Transformer-Mamba Language Model</a>. 2024.</li>
<li id="ref-17">A. Bick, K. Y. Li, E. P. Xing, J. Z. Kolter, A. Gu. <a href="https://arxiv.org/abs/2408.10189">Transformers to SSMs: Distilling Quadratic Knowledge to Subquadratic Models</a>. NeurIPS 2024.</li>
<li id="ref-18">Z. Liu et al. <a href="https://arxiv.org/abs/2402.02750">KIVI: A Tuning-Free Asymmetric 2bit Quantization for KV Cache</a>. ICML 2024.</li>
<li id="ref-19">E. Frantar, S. Ashkboos, T. Hoefler, D. Alistarh. <a href="https://arxiv.org/abs/2210.17323">GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers</a>. ICLR 2023.</li>
<li id="ref-20">J. Lin et al. <a href="https://arxiv.org/abs/2306.00978">AWQ: Activation-aware Weight Quantization for LLM Compression and Acceleration</a>. MLSys 2024.</li>
<li id="ref-21">S. Ma et al. <a href="https://arxiv.org/abs/2402.17764">The Era of 1-bit LLMs: All Large Language Models are in 1.58 Bits</a>. 2024.</li>
<li id="ref-22">R.-J. Zhu et al. <a href="https://arxiv.org/abs/2406.02528">Scalable MatMul-free Language Modeling</a>. 2024.</li>
<li id="ref-23">A. Gu, T. Dao. <a href="https://arxiv.org/abs/2312.00752">Mamba: Linear-Time Sequence Modeling with Selective State Spaces</a>. 2023.</li>
<li id="ref-24">H. You, Y. Guo, Y. Fu, W. Zhou, H. Shi, X. Zhang, S. Kundu, A. Yazdanbakhsh, Y. C. Lin. <a href="https://arxiv.org/abs/2406.05981">ShiftAddLLM: Accelerating Pretrained LLMs via Post-Training Multiplication-Less Reparameterization</a>. NeurIPS 2024.</li>
<li id="ref-25">N. Shazeer, A. Mirhoseini, K. Maziarz, A. Davis, Q. Le, G. Hinton, J. Dean. <a href="https://arxiv.org/abs/1701.06538">Outrageously Large Neural Networks: The Sparsely-Gated Mixture-of-Experts Layer</a>. ICLR 2017.</li>
<li id="ref-26">W. Fedus, B. Zoph, N. Shazeer. <a href="https://arxiv.org/abs/2101.03961">Switch Transformers: Scaling to Trillion Parameter Models with Simple and Efficient Sparsity</a>. JMLR 2022.</li>
<li id="ref-27">A. Q. Jiang et al. <a href="https://arxiv.org/abs/2401.04088">Mixtral of Experts</a>. 2024.</li>
<li id="ref-28">E. Frantar, D. Alistarh. <a href="https://arxiv.org/abs/2310.16795">QMoE: Practical Sub-1-Bit Compression of Trillion-Parameter Models</a>. MLSys 2024.</li>
<li id="ref-29">Goomba Lab blog (A. Gu's group). <a href="https://goombalab.github.io/blog/2024/hydra-part1-matrix-mixer/">Hydra Part I – Matrix Mixer Framework</a> and <a href="https://goombalab.github.io/blog/2024/hydra-part2-model/">Hydra Part II – The Model</a>. July 2024. Companion posts to [1].</li>
<li id="ref-30">T. Dao, A. Gu. State Space Duality (Mamba-2), Goomba Lab blog, May 2024: <a href="https://goombalab.github.io/blog/2024/mamba2-part1-model/">Part I – The Model</a>, <a href="https://goombalab.github.io/blog/2024/mamba2-part2-theory/">Part II – The Theory</a>, <a href="https://goombalab.github.io/blog/2024/mamba2-part3-algorithm/">Part III – The Algorithm</a>, <a href="https://goombalab.github.io/blog/2024/mamba2-part4-systems/">Part IV – The Systems</a>.</li>
<li id="ref-31">Goomba Lab blog. <a href="https://goombalab.github.io/blog/2024/distillation-part1-mohawk/">Cross-Architecture Distillation Part I – The MOHAWK Framework</a>. August 2024. Companion post to [17].</li>
<li id="ref-32">A. Gu. <a href="https://goombalab.github.io/blog/2025/tradeoffs/">On the Tradeoffs of SSMs and Transformers</a>. Goomba Lab blog, July 2025.</li>
<li id="ref-33">D. Hendrycks, K. Gimpel. <a href="https://arxiv.org/abs/1606.08415">Gaussian Error Linear Units (GELUs)</a>. 2016.</li>
<li id="ref-34">N. Shazeer. <a href="https://arxiv.org/abs/2002.05202">GLU Variants Improve Transformer</a>. 2020.</li>
<li id="ref-35">Z. Liu et al. <a href="https://arxiv.org/abs/2310.17157">Deja Vu: Contextual Sparsity for Efficient LLMs at Inference Time</a>. ICML 2023.</li>
<li id="ref-36">X. Wang, Y. Zheng, Z. Wan, M. Zhang. <a href="https://arxiv.org/abs/2403.07378">SVD-LLM: Truncation-aware Singular Value Decomposition for Large Language Model Compression</a>. ICLR 2025.</li>
<li id="ref-37">D. Y. Fu et al. <a href="https://arxiv.org/abs/2310.12109">Monarch Mixer: A Simple Sub-Quadratic GEMM-Based Architecture</a>. NeurIPS 2023.</li>
<li id="ref-38">S. Qiu, A. Potapczynski, M. Finzi, M. Goldblum, A. G. Wilson. <a href="https://arxiv.org/abs/2406.06248">Compute Better Spent: Replacing Dense Layers with Structured Matrices</a>. ICML 2024.</li>
<li id="ref-39">X. O. He. <a href="https://arxiv.org/abs/2407.04153">Mixture of A Million Experts</a>. 2024.</li>
</ol>

<script src="{{ '/assets/mixers/mixers-core.js' | relative_url }}"></script>
<script src="{{ '/assets/mixers/mixers.js' | relative_url }}"></script>
