/* The two engines of sleeping-brain-core.js in C: lazy (awake neurons only) and dense (all neurons, SIMD).
   Same model, same random numbers. The race figure runs this file as WebAssembly; the timing runs use it natively.

   browser  clang --target=wasm32 -O3 -msimd128 -mbulk-memory -ffast-math -nostdlib -DREAL=float -Wl,--no-entry -Wl,--export-dynamic \
              -Wl,--allow-undefined -o ../assets/sleeping-brain/engine.wasm sleeping-brain.c
   native   node sleeping-brain.js --dump graph && gcc -O3 -march=native -ffast-math -DREAL=float -o fly32 sleeping-brain.c -lm
            ./fly32 graph lazy|dense hz_background cost_only(0|1) stimulated(0|1) steps [repeats]
            with -DREAL=double and without -ffast-math the two engines agree spike for spike. */
#define DELAY 18
#define REFR 21
#define OFF (1 << 30)
#define TB 20000
#define NB 139264          /* 139,255 rounded up to a multiple of 64 */
#define EXPORT __attribute__((visibility("default")))
typedef unsigned int u32;
#ifdef __wasm__
#include <wasm_simd128.h>
extern double js_log(double), js_exp(double);
#define LOG js_log
#define EXP js_exp
extern unsigned char __heap_base;
EXPORT unsigned heap(void) { return ((unsigned)&__heap_base + 63) & ~63u; }
#else
#include <math.h>
#define LOG log
#define EXP exp
#endif

static REAL u[NB] __attribute__((aligned(64))), s[NB] __attribute__((aligned(64)));
static int ref[NB] __attribute__((aligned(64))), arm[NB], ring[DELAY + 1][NB + 4096], rn[DELAY + 1], src[256], next[256];
/* The lazy engine touches neurons in random order, so it keeps each one's state together (one cache miss, not four).
   last = time of the last catch-up, or -1 while awake. */
static struct cell { REAL u, s; int ref, last; } z[NB] __attribute__((aligned(64)));
static REAL pm[TB], ps[TB];
static const int *ptr, *post; static const short *w;
static int n, na, t, ns, soon, faint; static double lam, tb, logq; static u32 seed;
EXPORT double updates, events, spikes, hash;

static double rnd(void) {
  seed += 0x6D2B79F5u; u32 x = (seed ^ (seed >> 15)) * (1u | seed);
  x = (x + (x ^ (x >> 7)) * (61u | x)) ^ x; return (x ^ (x >> 14)) / 4294967296.0;
}
EXPORT void setup(int n_, const int *ptr_, const int *post_, const short *w_, u32 seed_) {
  n = n_; ptr = ptr_; post = post_; w = w_; seed = seed_; na = t = ns = 0; soon = OFF; lam = 0; tb = OFF;
  for (int i = 0; i < NB; i++) { u[i] = s[i] = 0; ref[i] = i < n ? 0 : OFF; z[i] = (struct cell){0, 0, 0, 0}; }
  for (int k = 0; k <= DELAY; k++) rn[k] = 0;
  for (int k = 0; k < TB; k++) { pm[k] = EXP(-0.1 * k / 20); ps[k] = EXP(-0.1 * k / 5); }
  updates = events = spikes = hash = 0;
}
EXPORT int *stimbuf(void) { return src; }
EXPORT void stimulate(int k, double hz) {           /* indices already in stimbuf */
  ns = k; logq = LOG(1 - hz * 1e-4);
  for (int j = 0; j < k; j++) { ref[src[j]] = z[src[j]].ref = OFF; next[j] = 1 + (int)(LOG(1 - rnd()) / logq); if (next[j] < soon) soon = next[j]; }
}
EXPORT void background(double hz, int only_cost) { lam = n * hz * 1e-4; faint = only_cost; tb = lam > 0 ? 1 - LOG(1 - rnd()) / lam : OFF; }

EXPORT void run(int steps, int lazy) {
  const double em_ = EXP(-0.1 / 20), es_ = EXP(-0.1 / 5);
  const REAL em = em_, es = es_, ks = 5.0 / 15, C = 5.0 / 15 * (em_ - es_), TH = 7;
  for (int T = t + steps; t < T;) {
    t++;
    int *sp = ring[t % (DELAY + 1)], c = 0;
    while (tb < t + 1) {
      int i = (int)(rnd() * n); tb -= LOG(1 - rnd()) / lam;
      if (faint) { if (c < NB) sp[c++] = ~i; } else if (lazy) { if (t > z[i].ref) { sp[c++] = i; z[i].u = z[i].s = 0; z[i].ref = t + REFR; if (z[i].last >= 0) z[i].last = t; } }
      else if (t > ref[i]) { sp[c++] = i; u[i] = s[i] = 0; ref[i] = t + REFR; }
    }
    if (t >= soon) { soon = OFF; for (int j = 0; j < ns; j++) {
      if (next[j] == t) { sp[c++] = src[j]; next[j] = t + 1 + (int)(LOG(1 - rnd()) / logq); }
      if (next[j] < soon) soon = next[j]; } }
    if (lazy) {
      int m = 0; updates += na;
      for (int a = 0; a < na; a++) {
        int i = arm[a]; struct cell *q = z + i; if (t <= q->ref) { q->last = t; continue; }
        REAL x = em * q->u + C * q->s; q->s *= es;
        if (x > TH) { sp[c++] = i; q->u = q->s = 0; q->ref = t + REFR; q->last = t; continue; }
        q->u = x; if (q->s > TH) arm[m++] = i; else q->last = t;
      }
      na = m;
    } else {
      updates += n;
      for (int b = 0; b < n; b += 64) {                /* blocks of 64, written so that the compiler vectorises them */
        int any = 0; REAL *U = u + b, *S = s + b; int *R = ref + b;
#ifdef __wasm__                                        /* clang will not vectorise this for wasm, so spell it out, 4 lanes at a time */
        v128_t hit = wasm_i32x4_splat(0);
        for (int k = 0; k < 64; k += 4) {
          v128_t U4 = wasm_v128_load(U + k), S4 = wasm_v128_load(S + k), on = wasm_i32x4_gt(wasm_i32x4_splat(t), wasm_v128_load(R + k));
          v128_t x = wasm_f32x4_add(wasm_f32x4_mul(wasm_f32x4_splat(em), U4), wasm_f32x4_mul(wasm_f32x4_splat(C), S4));
          U4 = wasm_v128_bitselect(x, U4, on); hit = wasm_v128_or(hit, wasm_f32x4_gt(U4, wasm_f32x4_splat(TH)));
          wasm_v128_store(U + k, U4); wasm_v128_store(S + k, wasm_v128_bitselect(wasm_f32x4_mul(S4, wasm_f32x4_splat(es)), S4, on));
        }
        any = wasm_v128_any_true(hit);
#else
        for (int k = 0; k < 64; k++) {
          int on = t > R[k]; REAL x = em * U[k] + C * S[k];
          U[k] = on ? x : U[k]; S[k] = on ? S[k] * es : S[k]; any |= U[k] > TH;
        }
#endif
        if (any) for (int k = 0; k < 64; k++) if (U[k] > TH) { sp[c++] = b + k; U[k] = S[k] = 0; R[k] = t + REFR; }
      }
      if (t % 1000 == 0) for (int i = 0; i < n; i++) { if (u[i] < 1e-20 && u[i] > -1e-20) u[i] = 0; if (s[i] < 1e-20 && s[i] > -1e-20) s[i] = 0; }
    }
    rn[t % (DELAY + 1)] = c; spikes += c;
    for (int j = 0; j < c; j++) if (sp[j] >= 0) hash += (double)(((u32)t * 2654435761u) ^ ((u32)sp[j] * 2246822519u));  /* order-free fingerprint */
    int d = (t + 1) % (DELAY + 1), *q = ring[d];
    for (int j = 0; j < rn[d]; j++) {
      int f = q[j]; REAL ws = 0.275; if (f < 0) { f = ~f; ws = 0.275e-9; }
      int a = ptr[f], b = ptr[f + 1]; events += b - a;
      if (lazy) for (int e = a; e < b; e++) {
        int i = post[e]; struct cell *q = z + i; if (t <= q->ref) continue;
        int k = t - q->last;
        if (q->last >= 0) {
          if (k > 0) { if (k < TB) { REAL A = pm[k], B = ps[k]; q->u = A * q->u + ks * (A - B) * q->s; q->s *= B; } else q->u = q->s = 0; q->last = t; }
          q->s += ws * w[e];
          if (q->s > TH) { q->last = -1; arm[na++] = i; }
        } else q->s += ws * w[e];
      } else for (int e = a; e < b; e++) { int i = post[e]; s[i] += t > ref[i] ? ws * w[e] : 0; }
    }
    rn[d] = 0;
  }
}

#ifndef __wasm__
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <xmmintrin.h>
static void *load(const char *dir, const char *name) {
  char p[4096]; snprintf(p, sizeof p, "%s/%s", dir, name); FILE *h = fopen(p, "rb"); if (!h) { perror(p); exit(1); }
  fseek(h, 0, SEEK_END); long k = ftell(h); rewind(h); void *b = malloc(k); if (fread(b, 1, k, h) != (size_t)k) exit(1); fclose(h); return b;
}
int main(int c, char **v) {
  if (c < 7) { fprintf(stderr, "usage: %s graph lazy|dense hz cost_only stimulated steps [repeats]\n", v[0]); return 1; }
  _mm_setcsr(_mm_getcsr() | 0x8040);                   /* flush denormals to zero */
  int *P = load(v[1], "ptr.i32"), *Q = load(v[1], "post.i32"), *I = load(v[1], "stim.i32"); short *W = load(v[1], "w.i16");
  int steps = atoi(v[6]), reps = c > 7 ? atoi(v[7]) : 1; double best = 1e18;
  for (int r = 0; r < reps; r++) {
    setup(139255, P, Q, W, 1);
    if (atoi(v[5])) { memcpy(src, I + 1, 4 * I[0]); stimulate(I[0], 150); }
    if (atof(v[3]) > 0) background(atof(v[3]), atoi(v[4]));
    struct timespec a, b; clock_gettime(CLOCK_MONOTONIC, &a); run(steps, v[2][0] == 'l'); clock_gettime(CLOCK_MONOTONIC, &b);
    double ms = 1e3 * (b.tv_sec - a.tv_sec) + 1e-6 * (b.tv_nsec - a.tv_nsec); if (ms < best) best = ms;
  }
  printf("{\"ms\":%.2f,\"spikes\":%.0f,\"events\":%.0f,\"awake\":%.1f,\"hash\":%.0f}\n", best * 10000 / steps, spikes, events, updates / steps, hash);
}
#endif
