"""Extract the real mixing matrices used by the "matrix mixers" post.

Runs GPT-2 small and Mamba-2 (130M) on one short passage and writes
assets/mixers/data.json. Requires: torch, transformers, numpy.

    python _tools/extract_mixers.py
"""
import base64, json, math, os
import numpy as np
import torch
import torch.nn.functional as F
from transformers import (AutoModelForCausalLM, AutoTokenizer, GPT2LMHeadModel,
                          GPT2TokenizerFast)
import transformers.models.mamba2.modeling_mamba2 as mm2
from passage import PASSAGE

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "mixers", "data.json")
torch.manual_seed(0)


def pack(a):
    """Store an array as base64 int16 with one scale, to keep the page light."""
    a = np.asarray(a, dtype=np.float64)
    s = float(np.abs(a).max()) / 32767 or 1.0
    q = np.round(a / s).astype("<i2")
    return {"shape": list(a.shape), "scale": s, "b64": base64.b64encode(q.tobytes()).decode()}


# ---------------------------------------------------------------- GPT-2 small
tok = GPT2TokenizerFast.from_pretrained("openai-community/gpt2")
gpt = GPT2LMHeadModel.from_pretrained("openai-community/gpt2", attn_implementation="eager").eval()
ids = [tok.bos_token_id] + tok(PASSAGE)["input_ids"]
tokens = ["⟨bos⟩"] + [tok.decode([i]) for i in ids[1:]]
L = len(ids)

qkv, ln_in = {}, {}
def grab(layer):
    def f(mod, inp, out):
        qkv[layer] = out[0].detach()
    return f
def grab_in(layer):
    def f(mod, inp, out):
        ln_in[layer] = inp[0][0].detach()
    return f
for l, blk in enumerate(gpt.transformer.h):
    blk.attn.c_attn.register_forward_hook(grab(l))
    blk.attn.c_attn.register_forward_hook(grab_in(l))

with torch.no_grad():
    out = gpt(torch.tensor([ids]), output_attentions=True)

logp = F.log_softmax(out.logits[0], -1)
surprisal = [None] + [float(-logp[i - 1, ids[i]]) / math.log(2) for i in range(1, L)]

HEADS = [  # (layer, head, nickname) chosen by a survey of all 144 heads
    (4, 11, "previous-token head"),
    (5, 1, "induction head"),
    (7, 11, "attention-sink head"),
    (1, 10, "broad context head"),
]
heads = []
for l, h, nick in HEADS:
    x = qkv[l]  # (L, 3*768)
    q, k, v = (x[:, i * 768 + 64 * h: i * 768 + 64 * (h + 1)].numpy() for i in range(3))
    # sanity check against the model's own attention
    logits = q @ k.T / 8.0
    logits[np.triu_indices(L, 1)] = -np.inf
    A = np.exp(logits - logits.max(1, keepdims=True)); A /= A.sum(1, keepdims=True)
    err = np.abs(A - out.attentions[l][0, h].numpy()).max()
    assert err < 1e-4, err
    heads.append({"layer": l, "head": h, "name": nick, "q": pack(q), "k": pack(k), "v": pack(v)})
    print(f"GPT-2 L{l}H{h} ({nick}) verified, max |dA| = {err:.1e}")

# ------------------------------------------------ ternary channel mixing demo
l, h = 5, 1
W = gpt.transformer.h[l].attn.c_attn.weight.detach().numpy()  # (768, 2304), y = x W + b
b = gpt.transformer.h[l].attn.c_attn.bias.detach().numpy()
Wv = W[:, 1536 + 64 * h: 1536 + 64 * (h + 1)]
bv = b[1536 + 64 * h: 1536 + 64 * (h + 1)]
X = ln_in[l].numpy()
Y = X @ Wv + bv

def rel(a, ref):
    return float(np.linalg.norm(a - ref) / np.linalg.norm(ref))

def int_quant(W, bits):  # symmetric, one scale per output column
    qmax = 2 ** (bits - 1) - 1
    s = np.abs(W).max(0, keepdims=True) / qmax
    return np.clip(np.round(W / s), -qmax - 1, qmax) * s

def ternary(W):  # BitNet b1.58 absmean
    g = np.abs(W).mean()
    T = np.clip(np.round(W / (g + 1e-8)), -1, 1)
    return T, g

T, g = ternary(Wv)
weight_bits = [{"label": f"{bits}-bit", "bits": bits, "err": rel(X @ int_quant(Wv, bits) + bv, Y)}
               for bits in (8, 6, 4, 3, 2)]
weight_bits.append({"label": "ternary", "bits": 1.58, "err": rel(X @ (T * g) + bv, Y)})
zeros = float((T == 0).mean())
# a small real slice for the animated adder: 8 inputs -> 4 outputs
rows = np.arange(8) * 97 % 768
cols = np.array([3, 17, 29, 51])
ternary_demo = {
    "x": [round(float(v), 3) for v in X[7, rows]],     # hidden state of token 7 (" Cam")
    "T": T[np.ix_(rows, cols)].astype(int).tolist(),
    "rows": rows.tolist(), "cols": cols.tolist(), "gamma": float(g),
    "token": tokens[7],
}
print("weight-bit errors", [(w["label"], round(w["err"], 3)) for w in weight_bits], "zeros", zeros)

# ------------------------------------------------------------- Mamba-2 130M
mtok = AutoTokenizer.from_pretrained("AntonV/mamba2-130m-hf")
mam = AutoModelForCausalLM.from_pretrained("AntonV/mamba2-130m-hf").eval()

captured = {}
orig_scan = mm2.mamba2_scan_forward
def spy(module, hidden_states, B, C, dt, cache, **kw):
    y = orig_scan(module, hidden_states, B, C, dt, cache, **kw)
    captured[module.layer_idx] = (hidden_states[0].detach(), B[0].detach(), C[0].detach(),
                                  dt[0].detach(), y[0].detach())
    return y
mm2.mamba2_scan_forward = spy

def mamba_matrices(text_ids):
    captured.clear()
    with torch.no_grad():
        mam(torch.tensor([text_ids]))
    return dict(captured)

@torch.no_grad()
def ssd_matrix(mod, cap, head):
    """M[t, j] = (C_t . B_j) * exp(A * sum_{k=j+1..t} dt_k) * dt_j  (lower triangular)."""
    x, B, C, dt, y = cap
    A = -torch.exp(mod.A_log.float())[head]
    d = F.softplus(dt[:, head].float() + mod.dt_bias[head].float())
    lo, hi = mod.time_step_limit
    d = d.clamp(lo, hi)
    cs = torch.cumsum(d, 0)
    Lm = len(d)
    decay = torch.exp(A * (cs[:, None] - cs[None, :]))
    M = (C.float() @ B.float().T) * decay * d[None, :]
    M = torch.tril(M)
    P = mod.head_dim
    xh = x[:, head * P:(head + 1) * P].float()
    yh = y[:, head * P:(head + 1) * P].float()
    rec = M @ xh + mod.D[head].float() * xh
    err = float((rec - yh).abs().max() / yh.abs().max())
    return M.detach().numpy(), err, float(-A * d.mean())

mids = mtok(PASSAGE)["input_ids"]
mtokens = [mtok.decode([i]) for i in mids]
caps = mamba_matrices(mids)
rev_caps = mamba_matrices(mids[::-1])

# pick heads: one long-memory, one short-memory, from a middle layer
layer = 12
mod = mam.backbone.layers[layer].mixer
cands = []
for hh in range(mod.num_heads):
    M, err, rate = ssd_matrix(mod, caps[layer], hh)
    assert err < 1e-3, (hh, err)
    cands.append((rate, hh))
cands.sort()
long_h = cands[0][1]                                    # slowest decay: long memory
short_h = min(cands, key=lambda c: abs(c[0] - 0.4))[1]  # forgets within a few tokens
mamba = []
for hh, nick in ((long_h, "slow-decay head"), (short_h, "fast-decay head")):
    M, err, rate = ssd_matrix(mod, caps[layer], hh)
    Mr, _, _ = ssd_matrix(mod, rev_caps[layer], hh)
    # backward pass on the reversed text, mapped back: upper[i, j] = Mr[L-1-i, L-1-j], j >= i
    upper = Mr[::-1, ::-1].copy()
    assert np.allclose(np.tril(upper, -1), 0)
    mamba.append({"layer": layer, "head": int(hh), "name": nick, "M": pack(M),
                  "Mback": pack(upper), "decay_per_token": rate})
    print(f"Mamba-2 L{layer}H{hh} ({nick}) verified, rel err {err:.1e}, mean decay {rate:.3f}/token")

data = {
    "passage": PASSAGE,
    "gpt2": {"model": "GPT-2 small (124M)", "tokens": tokens, "surprisal_bits": surprisal,
             "head_dim": 64, "heads": heads},
    "weights": {"layer": 5, "head": 1, "rows": L, "bits": weight_bits, "ternary_zero_frac": zeros,
                "demo": ternary_demo},
    "mamba2": {"model": "Mamba-2 (130M)", "tokens": mtokens, "heads": mamba},
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as f:
    json.dump(data, f, separators=(",", ":"))
print("wrote", os.path.relpath(OUT), os.path.getsize(OUT) // 1024, "KB")
