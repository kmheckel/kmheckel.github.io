"""Reproduce the numbers in _drafts/neural-ca.md from the shipped weights.

A NumPy twin of assets/neural-ca/neural-ca-core.js: same rule, same random numbers, so
what this prints is what the figures show. Needs numpy only; about a minute on two cores.

    python _tools/neural_ca_check.py            print every number
    python _tools/neural_ca_check.py --write    also store the two charts' curves
    python _tools/neural_ca_check.py --control  also test persist trained longer without damage
    python _tools/neural_ca_check.py --js       also run the JavaScript in Node and compare
"""
import base64, json, os, subprocess, sys, time
from multiprocessing import Pool
os.environ.setdefault("OMP_NUM_THREADS", "1")
import numpy as np

CH, HID, LIVE = 12, 128, 0.1
W, H = 64, 48                              # the dish in the post
CX, CY = 32, 24                            # where the first cell goes
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "neural-ca", "models.json")


def load(path=DATA):
    d = json.load(open(path))
    un = lambda t: np.frombuffer(base64.b64decode(t["q"]), "<i2") * t["s"]
    models = {k: dict(a=un(m["a"]).reshape(3 * CH, HID), b=un(m["b"]), c=un(m["c"]).reshape(HID, CH))
              for k, m in d["models"].items()}
    n = d["target"]["n"]
    t = np.frombuffer(base64.b64decode(d["target"]["rgba"]), np.uint8).reshape(n, n, 4) / 255
    full = np.zeros((H, W, 4))
    full[CY - n // 2:CY + n // 2, CX - n // 2:CX + n // 2] = t
    return models, full


def draw(seed, k):
    """Numbers k (an array) of mulberry32's stream from this seed."""
    M = np.uint32
    with np.errstate(over="ignore"):
        t = M(seed & 0xFFFFFFFF) + (k + 1).astype(M) * M(0x6D2B79F5)
        t = (t ^ (t >> M(15))) * (t | M(1))
        t = t ^ (t + (t ^ (t >> M(7))) * (t | M(61)))
        return (t ^ (t >> M(14))) / 4294967296


def alive(s):
    a = np.pad(s[..., 3], 1) > LIVE
    a = a[:-2] | a[1:-1] | a[2:]
    return a[:, :-2] | a[:, 1:-1] | a[:, 2:]


def seeded(*spots):
    s = np.zeros((H, W, CH))
    for x, y in spots or [(CX, CY)]:
        s[y, x, 3:] = 1
    return s


def step(m, s, t, seed):
    pre = alive(s)
    n = s.shape[0] * s.shape[1]
    on = pre & (draw(seed, np.arange(t * n, (t + 1) * n)).reshape(pre.shape) < 0.5)
    p = np.pad(s, ((1, 1), (1, 1), (0, 0)))
    y, x = np.nonzero(on)
    g = lambda dy, dx: p[y + 1 + dy, x + 1 + dx]
    gx = (g(-1, 1) + 2 * g(0, 1) + g(1, 1) - g(-1, -1) - 2 * g(0, -1) - g(1, -1)) / 8
    gy = (g(1, -1) + 2 * g(1, 0) + g(1, 1) - g(-1, -1) - 2 * g(-1, 0) - g(-1, 1)) / 8
    out = s.copy()
    out[y, x] += np.maximum(np.concatenate([g(0, 0), gx, gy], 1) @ m["a"] + m["b"], 0) @ m["c"]
    out[~(pre & alive(out))] = 0
    return out


def run(m, s, t, n, seed):
    for k in range(n):
        s = step(m, s, t + k, seed)
    return s


def error(s, target):
    """Squared error of the visible picture (RGBA held to 0..1) over that of an empty dish.
    0 is perfect, 1 is as wrong as nothing at all."""
    seen = np.clip(np.nan_to_num(s[..., :4], nan=0.0, posinf=1.0, neginf=0.0), 0, 1)
    return ((seen - target) ** 2).sum() / (target ** 2).sum()


def scramble(s, seed):
    s = s.copy()
    ids = np.argwhere(s[..., 3] > LIVE)
    r = draw(seed, np.arange(len(ids)))
    perm = list(range(len(ids)))
    for t, i in enumerate(range(len(ids) - 1, 0, -1)):
        j = int(r[t] * (i + 1))
        perm[i], perm[j] = perm[j], perm[i]
    old = s.copy()
    s[ids[:, 0], ids[:, 1], 4:] = old[ids[perm, 0], ids[perm, 1], 4:]
    return s


# ---------------------------------------------------------------- the report
KINDS = ("grow", "persist", "heal")
if "--control" in sys.argv: KINDS += ("longer",)      # persist plus heal's extra training steps, but no damage
STEPS = sorted({1, 2, 4, 7, 10, 14, 18, 22, 26, 30, 34, 38, 40, 42, 46, 50, 54, 58, 64, 70, 76, 84, 92, 100, 200, 500, 1000, 2000, 5000}
               | {round(100 * 50 ** (i / 34)) for i in range(35)})
AGES = [15, 20, 25, 30, 35, 40, 50, 64, 80, 100]
YY, XX = np.mgrid[0:H, 0:W]
CUTS = {"half": XX < CX, "other half": XX >= CX, "hole": (XX - CX) ** 2 + (YY - CY - 1) ** 2 < 25, "arm": YY >= CY - 5}   # cells removed


def cut(s, how):
    s = s.copy()
    s[CUTS[how]] = 0
    return s


def study(name):
    np.seterr(all="ignore")
    models, goal = load()
    m, out = models[name], {}
    s, t, out["horizon"], out["living"] = seeded(), 0, [], {}
    for b in STEPS:
        s, t = run(m, s, t, b - t, 1), b
        out["horizon"].append(error(s, goal)); out["living"][b] = int((s[..., 3] > LIVE).sum())
    out["largest"] = float(np.abs(s).max())
    s, t, out["age"], out["cut_now"] = seeded(), 0, [], []
    for b in AGES:
        s, t = run(m, s, t, b - t, 1), b
        c = cut(s, "half")
        out["cut_now"].append(error(c, goal)); out["age"].append(error(run(m, c, t, 50, 1), goal))
    t0 = 64 if name.startswith("grow") else 100
    for how in ("nothing", "half", "other half", "hole", "arm", "scramble", "zero"):
        rows = []
        for seed in range(1, 6):
            s = run(m, seeded(), 0, t0, seed)
            if how in CUTS: s = cut(s, how)
            if how == "scramble": s = scramble(s, 7)
            if how == "zero": s[..., 4:] = 0
            a = run(m, s, t0, 50, seed); b = run(m, a, t0 + 50, 150, seed)
            rows.append([error(s, goal), error(a, goal), error(b, goal)])
        out[how] = rows
    two = np.maximum(np.roll(goal, -16, 1), np.roll(goal, 16, 1))
    s = run(m, seeded((16, CY), (48, CY)), 0, t0, 1); e = error(s, two)
    out["two"] = [e, error(run(m, s, t0, 200, 1), two)]
    return name, out


def main():
    t0 = time.time()
    with Pool(2) as pool:
        res = dict(pool.map(study, [k + str(i) for k in KINDS for i in range(3)], chunksize=1))
    f = lambda v: f"{v:7.3f}"
    print("error against step, update seed 1 (0 perfect, 1 = an empty dish)")
    marks = [40, 64, 100, 200, 500, 1000, 2000, 5000]
    print(" " * 9, *(f"{b:7d}" for b in marks))
    for k in sorted(res, key=lambda k: (KINDS.index(k[:-1]), k)):
        r = res[k]
        print(f"{k:9s}", *(f(r["horizon"][STEPS.index(b)]) for b in marks), "  living", r["living"][64], r["living"][1000], r["living"][5000], f"  largest number {r['largest']:.2g}")
    print("\nleft half cut at this age, error 50 steps later, seed 1")
    print(" " * 9, *(f"{b:7d}" for b in AGES))
    for k in res: print(f"{k:9s}", *map(f, res[k]["age"]))
    print("straight after a cut at step 100:", *map(f, (res[k]["cut_now"][-1] for k in res)))
    for how in ("nothing", "half", "other half", "hole", "arm", "scramble", "zero"):
        print(f"\n{how}: done at step 64 (grow) or 100; error at once, 50 and 200 steps later; mean of 5 update seeds [worst]")
        for k in res:
            a = np.array(res[k][how]); print(f"{k:9s}", *(f"{x:7.3f} [{y:.3f}]" for x, y in zip(a.mean(0), a.max(0))))
    print("\ntwo seeds: error at step 64/100, and 200 steps later")
    for k in res: print(f"{k:9s}", *map(f, res[k]["two"]))
    print(f"\n{time.time() - t0:.0f} s")
    if "--write" in sys.argv:
        d = json.load(open(DATA)); r4 = lambda a: [float(f"{v:.4g}") for v in a]
        d["curves"] = {"horizon": {"x": STEPS, "error": {k: r4(res[k]["horizon"]) for k in res if k[:-1] != "longer"}},
                       "age": {"x": AGES, "error": {k: r4(res[k]["age"]) for k in res if k[:-1] != "longer"}}}
        json.dump(d, open(DATA, "w"), separators=(",", ":"))
    if "--js" in sys.argv:
        js = r"""const p=process.argv[1],C=require(p+'/neural-ca-core.js'),d=JSON.parse(require('fs').readFileSync(p+'/models.json'));
        const t=Float64Array.from(C.b64bytes(d.target.rgba),v=>v/255),g=C.goal(t,d.target.n,64,48,[[32,24]]),o={};
        for(const k in d.models){const m=C.unpackModel(d.models[k]),D=new C.Dish(64,48,1);D.plant(32,24);o[k]=[];
        for(let i=1;i<=1000;i++){D.step(m);if([64,200,1000].includes(i))o[k].push(D.error(g));}}console.log(JSON.stringify(o));"""
        o = json.loads(subprocess.run(["node", "-e", js, os.path.abspath(os.path.dirname(DATA))], capture_output=True, text=True, check=True).stdout)
        gap = {k: max(abs(a / res[k]["horizon"][STEPS.index(b)] - 1) for a, b in zip(o[k], (64, 200, 1000))) for k in res}
        print("JavaScript against NumPy, largest relative gap in the error at steps 64, 200, 1000:", {k: f"{v:.1g}" for k, v in gap.items()})


if __name__ == "__main__":
    main()
