"""Train the neural cellular automata in _drafts/neural-ca.md (JAX, CPU).

The model, the sample pool and the damage training are from Mordvintsev, Randazzo,
Niklasson and Levin, "Growing Neural Cellular Automata", Distill 2020. This is a small
version: a 32 x 32 grid, 12 numbers per cell, 6,272 weights.

    pip install jax optax numpy
    python _tools/neural_ca_train.py grow 0        kind and training run (0, 1, 2; the post calls them 1, 2, 3)
    python _tools/neural_ca_train.py persist 0
    python _tools/neural_ca_train.py heal 0        starts from the finished persist 0
    python _tools/neural_ca_train.py longer 0      the control: same extra steps, no damage
    python _tools/neural_ca_train.py --pack        writes assets/neural-ca/models.json
    python _tools/neural_ca_check.py --write       adds the charts' curves to that file

grow and persist take 8 to 13 minutes each on two busy CPU cores, heal another 10 to 14.
Checkpoints go to ./neural-ca-ck. Results depend a little on the JAX version and machine.
"""
import base64, functools, json, os, sys, time
import numpy as np, jax, jax.numpy as jnp, optax

OUT = "neural-ca-ck"
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "neural-ca", "models.json")


def target(n=32, ss=8):
    """The creature: a premultiplied-RGBA starfish drawn from a formula."""
    m = n * ss
    y, x = (np.mgrid[0:m, 0:m] + 0.5) / ss - n / 2
    x, y = x / 0.9, y / 0.9 - 1.0                         # 0.9: overall size
    r, th = np.hypot(x, y), np.arctan2(x, -y)          # th = 0 points up
    k = 2 * np.pi / 5
    t = (th + k / 2) % k - k / 2                       # angle to the nearest arm's axis
    u, v = r * np.cos(t), np.abs(r * np.sin(t))        # along the arm, across the arm
    w = np.where(u < 12.6, 5.9 - 0.275 * u, 0)         # arm half-width tapers
    tip = np.hypot(u - 10.6, v) < 2.45
    body = ((v < w) & (u < 10.6)) | tip | (r < 6.2)
    inner = ((v < w - 1.25) & (u < 10.6)) | (np.hypot(u - 10.6, v) < 1.25) | (r < 5)
    img = np.zeros((m, m, 4))
    def paint(mask, c): img[mask] = [*c, 1]
    paint(body, (0.86, 0.27, 0.16))                    # rim
    paint(inner, (1.0, 0.60, 0.20))                    # flesh
    for d in (6.6, 9.8): paint(np.hypot(u - d, v) < 0.95, (1.0, 0.90, 0.55))
    for s in (-1, 1):
        paint(np.hypot(x - s * 2.3, y + 0.6) < 1.75, (1, 1, 1))
        paint(np.hypot(x - s * 2.0, y + 0.3) < 0.95, (0.08, 0.10, 0.22))
    paint((np.abs(np.hypot(x, y - 1.6) - 1.8) < 0.5) & (y > 2.2), (0.45, 0.08, 0.10))
    return img.reshape(n, ss, n, ss, 4).mean((1, 3)).astype(np.float32)

CH, HID, N, POOL, BATCH = 12, 128, 32, 256, 8
T = jnp.array(target(N))
def shift(s, dy, dx):
    p = jnp.pad(s, ((0,0),(1,1),(1,1),(0,0)))
    return p[:, 1+dy:1+dy+s.shape[1], 1+dx:1+dx+s.shape[2]]
def perceive(s):
    q = {(a,b): shift(s,a,b) for a in (-1,0,1) for b in (-1,0,1) if (a,b)!=(0,0)}
    gx = (q[-1,1]+2*q[0,1]+q[1,1]-q[-1,-1]-2*q[0,-1]-q[1,-1])/8
    gy = (q[1,-1]+2*q[1,0]+q[1,1]-q[-1,-1]-2*q[-1,0]-q[-1,1])/8
    return jnp.concatenate([s,gx,gy],-1)
def alive(s):
    a = jnp.pad(s[...,3], ((0,0),(1,1),(1,1)), constant_values=-1.)
    a = jnp.maximum(jnp.maximum(a[:,:-2],a[:,1:-1]),a[:,2:])
    a = jnp.maximum(jnp.maximum(a[:,:,:-2],a[:,:,1:-1]),a[:,:,2:])
    return (a>0.1)[...,None]
@jax.checkpoint                      # storing 12 numbers a cell and recomputing the rest is faster here
def step(w, s, key, p=0.5):
    pre = alive(s)
    d = (jax.nn.relu(perceive(s).reshape(-1,3*CH)@w['a']+w['b'])@w['c']).reshape(s.shape)
    s2 = s + d*(jax.random.uniform(key, s.shape[:3]+(1,))<p)
    return s2*(pre & alive(s2))
def run(w, s, key, n):
    f = lambda s,k: (step(w,s,k),None)
    return jax.lax.scan(f, s, jax.random.split(key,n))[0]
def losses(s): return ((s[...,:4]-T)**2).mean((1,2,3))
def loss(w,s,key,n):
    out = run(w,s,key,n); l = losses(out); return l.mean(), (out,l)
def seed(b):
    s = np.zeros((b,N,N,CH),np.float32); s[:,N//2,N//2,3:]=1; return s
def holes(rng,b):
    y,x = np.mgrid[0:N,0:N]
    m=np.ones((b,N,N,1),np.float32)
    for i in range(b):
        c=rng.uniform(7,25,2); r=rng.uniform(3,11); m[i,(y-c[0])**2+(x-c[1])**2<r*r]=0
    return m
def main(kind, sd, iters=None):
    more = kind in ('heal','longer')          # both start from the finished persist model
    iters = iters or (2500 if more else 2000)
    rng=np.random.default_rng(sd); key=jax.random.PRNGKey(sd)
    w={'a':jnp.array(rng.normal(size=(3*CH,HID))/np.sqrt(3*CH),jnp.float32),'b':jnp.zeros(HID),'c':jnp.zeros((HID,CH))}
    if more:
        z=np.load(f'{OUT}/persist{sd}.npz'); w={k:jnp.array(z[k]) for k in 'abc'}
    opt=optax.adam(optax.piecewise_constant_schedule(1e-3 if more else 2e-3,{int(iters*.6):.3,int(iters*.85):.3}))
    st=opt.init(w)
    @functools.partial(jax.jit,static_argnums=4)
    def upd(w,st,s,key,n):
        (l,(out,ls)),g=jax.value_and_grad(loss,has_aux=True)(w,s,key,n)
        g=jax.tree.map(lambda x:x/(jnp.linalg.norm(x)+1e-8),g)
        u,st=opt.update(g,st); return optax.apply_updates(w,u),st,out,ls
    lossf=jax.jit(losses)
    pool=seed(POOL); t0=time.time(); hist=[]
    for it in range(iters):
        if kind=='grow': s=seed(BATCH)
        else:
            idx=rng.choice(POOL,BATCH,replace=False); s=pool[idx]
            idx=idx[np.argsort(-np.asarray(lossf(s)),kind='stable')]; s=pool[idx].copy()
            s[0]=seed(1)[0]
            if kind=='heal': s[-3:]*=holes(rng,3)
        key,k=jax.random.split(key); n=int(rng.choice([40,48,56,64]))
        w,st,out,ls=upd(w,st,s,k,n)
        if kind!='grow': pool[idx]=np.asarray(out)
        hist.append(float(ls.mean()))
        if it%100==0 or it==iters-1:
            print(it, f"log10 {np.log10(np.mean(hist[-50:])):.3f}", f"{time.time()-t0:.0f}s", flush=True)
            np.savez(f"{OUT}/{kind}{sd}.npz",secs=time.time()-t0,iters=it+1,hist=np.array(hist),**{k:np.asarray(v) for k,v in w.items()})
    print("DONE",kind,sd,time.time()-t0,flush=True)


def pack():
    def q(x):                                   # 16-bit integers and one scale per tensor
        s = float(np.abs(x).max() / 32767)
        return {"s": s, "q": base64.b64encode(np.round(x / s).astype("<i2").tobytes()).decode()}
    models = {}
    for kind in ("grow", "persist", "heal", "longer"):      # longer: control, not in the figures
        for i in range(3):
            z = np.load(f"{OUT}/{kind}{i}.npz")
            models[f"{kind}{i}"] = {k: q(z[k]) for k in "abc"}
    rgba = base64.b64encode(np.round(target() * 255).astype("uint8").tobytes()).decode()
    json.dump({"target": {"n": N, "rgba": rgba}, "models": models}, open(DATA, "w"), separators=(",", ":"))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1:] == ["--pack"]:
        pack()
    else:
        main(sys.argv[1], int(sys.argv[2]), *map(int, sys.argv[3:4]))
