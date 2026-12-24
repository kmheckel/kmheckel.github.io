"""Add GPT-2's channel-mixer (MLP) data to assets/mixers/data.json.

GPT-2's MLP is Y = GELU(X W1) W2, and GELU(h) = h * g(h) with a gate g in (0, 1).
So for each token the MLP applies the matrix W1 diag(g(x W1)) W2: a channel mixer
built from the data. This script measures how much of that per-token matrix can
be dropped, either per token (contextual sparsity) or once for all tokens (static
pruning). Run after extract_mixers.py.

    python _tools/extract_channels.py
"""
import base64, json, math, os
import numpy as np
import torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast
from passage import PASSAGE

OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "mixers", "data.json")
SHOW_LAYERS = [0, 3, 6, 9, 11]
UNITS = 80          # hidden units drawn in the figure
KEEP = [0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]


def u8(a):
    a = np.clip(np.round(np.asarray(a) * 255), 0, 255).astype(np.uint8)
    return {"shape": list(a.shape), "b64": base64.b64encode(a.tobytes()).decode()}


def gate(h):  # GPT-2's tanh GELU, written as h * gate(h)
    return 0.5 * (1 + np.tanh(math.sqrt(2 / math.pi) * (h + 0.044715 * h ** 3)))


tok = GPT2TokenizerFast.from_pretrained("openai-community/gpt2")
gpt = GPT2LMHeadModel.from_pretrained("openai-community/gpt2").eval()
ids = [tok.bos_token_id] + tok(PASSAGE)["input_ids"]
L = len(ids)

cap = {}
for l, blk in enumerate(gpt.transformer.h):
    blk.mlp.register_forward_hook(
        lambda m, i, o, l=l: cap.__setitem__(l, (i[0][0].detach().numpy().astype(np.float64), o[0].detach().numpy().astype(np.float64))))
with torch.no_grad():
    gpt(torch.tensor([ids]))

layers = []
for l, blk in enumerate(gpt.transformer.h):
    X, Yref = cap[l]
    W1 = blk.mlp.c_fc.weight.detach().numpy().astype(np.float64); b1 = blk.mlp.c_fc.bias.detach().numpy()
    W2 = blk.mlp.c_proj.weight.detach().numpy().astype(np.float64); b2 = blk.mlp.c_proj.bias.detach().numpy()
    H = X @ W1 + b1
    G = gate(H)
    A = H * G
    Y = A @ W2 + b2
    chk = float(np.abs(Y - Yref).max() / np.abs(Yref).max())
    assert chk < 1e-4, (l, chk)
    T = slice(1, L)  # skip the first token: its activations are outliers in every layer
    # A dropped unit is replaced by its mean activation, which folds into the bias
    # for free. Without this, the many small negative GELU outputs add up to a
    # large constant term and any sparsity looks far worse than it is.
    mu = A[T].mean(0)
    Ac = A - mu
    b2 = b2 + mu @ W2
    score = np.abs(Ac) * np.linalg.norm(W2, axis=1)          # each unit's contribution, per token
    static_order = np.argsort(-score[T].mean(0))
    rank = np.argsort(np.argsort(-score, axis=1), axis=1)    # 0 = largest, per token
    nU = W1.shape[1]
    err_ctx, err_static = [], []
    for k in KEEP:
        n = max(1, int(round(k * nU)))
        Yc = (Ac * (rank < n)) @ W2 + b2
        mask = np.zeros(nU, bool); mask[static_order[:n]] = True
        Ys = (Ac * mask) @ W2 + b2
        rel = lambda Z: float(np.linalg.norm(Z[T] - Y[T]) / np.linalg.norm(Y[T]))
        err_ctx.append(rel(Yc)); err_static.append(rel(Ys))
    closed = float((G[T] < 0.1).mean())
    entry = {"layer": l, "err_ctx": err_ctx, "err_static": err_static, "closed": closed, "check": chk}
    if l in SHOW_LAYERS:
        var = G[T].std(0)
        pick = np.argsort(-var)[:UNITS]
        pick = pick[np.argsort(np.argmax(G[T][:, pick], axis=0), kind="stable")]  # order by peak token
        entry["units"] = pick.tolist()
        entry["gate"] = u8(G[:, pick])
        entry["ctx_pct"] = u8(1 - rank[:, pick] / (nU - 1))            # 1 = this token's top unit
        sp = np.empty(nU); sp[static_order] = 1 - np.arange(nU) / (nU - 1)
        entry["static_pct"] = [round(float(v), 4) for v in sp[pick]]
    layers.append(entry)
    print(l, "closed %.2f" % closed, "ctx", " ".join("%.2f" % e for e in err_ctx), "| static", " ".join("%.2f" % e for e in err_static))

D = json.load(open(OUT))
D["mlp"] = {"model": "openai-community/gpt2", "hidden": int(W1.shape[1]), "keep": KEEP, "layers": layers}
json.dump(D, open(OUT, "w"), separators=(",", ":"))
print("bytes", os.path.getsize(OUT))
