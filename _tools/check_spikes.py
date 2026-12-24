"""Check the spiking neuron figure against Spyx itself.

Runs the figure's JavaScript in Node and compares its membrane trace, spikes and
surrogate gradient with spyx.nn.LIF differentiated by JAX.

    pip install "spyx==1.0.0" "jax<0.12.2"
    python _tools/check_spikes.py
"""

import itertools
import json
import os
import subprocess

import jax
import jax.numpy as jnp
import numpy as np
from flax import nnx

import spyx
import spyx.nn as snn

CORE = os.path.join(os.path.dirname(__file__), "..", "assets", "spikes", "spikes-core.js")
SPIKES = "010010001010000100101000000010010101000001001000101000010010"
INPUT = [int(c) for c in SPIKES]
AXONS = {
    "triangular": spyx.axn.triangular,
    "arctan": spyx.axn.arctan,
    "superspike": spyx.axn.superspike,
    "none": lambda k: spyx.axn.custom(bwd=jnp.zeros_like),
}
JS = """
const C = require(process.argv[1]), a = JSON.parse(process.argv[2]);
console.log(JSON.stringify(a.cases.map(p => C.simulate(a.input, p))));
"""


def spyx_run(case):
    neuron = snn.LIF(
        (1,), beta=case["beta"], activation=AXONS[case["surrogate"]](case["k"]), rngs=nnx.Rngs(0)
    )
    x = jnp.array(INPUT, jnp.float32).reshape(-1, 1, 1)

    def count(w):
        def step(V, x_t):
            s, V_next = neuron(w * x_t, V)
            return V_next, (s, V)

        _, (s, V) = jax.lax.scan(step, neuron.initial_state(1), x)
        return s.sum(), (V.ravel(), s.ravel())

    return jax.value_and_grad(count, has_aux=True)(case["w"])


def main():
    cases = [
        {"surrogate": s, "k": k, "w": w, "beta": b, "threshold": 1}
        for (s, k), w, b in itertools.product(
            [("triangular", 2.0), ("arctan", 2.0), ("superspike", 25.0), ("none", 0.0)],
            [0.13, 0.31, 0.62, 1.27],
            [0.0, 0.55, 0.9],
        )
    ]
    args = json.dumps({"input": INPUT, "cases": cases})
    out = subprocess.run(
        ["node", "-e", JS, os.path.abspath(CORE), args], check=True, capture_output=True, text=True
    )
    worst = 0.0
    for case, js in zip(cases, json.loads(out.stdout), strict=True):
        (_, (V, s)), slope = spyx_run(case)
        assert np.array_equal(np.array(s), js["s"]), f"spikes differ: {case}"
        errors = [np.abs(np.array(V) - js["V"]).max(), abs(float(slope) - js["slope"])]
        assert max(errors) < 1e-3, f"values differ: {case} {errors}"
        worst = max(worst, *errors)
    print(f"{len(cases)} settings agree; largest difference {worst:.1e}")


if __name__ == "__main__":
    main()
