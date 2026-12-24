"""Train a small spiking network with Spyx on a task where only order matters.

Every input channel fires exactly once per example, and never in the same step
as another channel, so neither spike counts nor coincidences reveal the class.
Each class is a fixed firing order. Every spike is jittered inside its own slot
and the whole pattern starts at a random time.

    pip install "spyx==1.0.0" "jax<0.12.2"
    python _tools/spyx_order.py                # every row of the table
    python _tools/spyx_order.py triangular     # one row
"""

import sys
import time

import jax
import jax.numpy as jnp
import optax
from flax import nnx

import spyx
import spyx.nn as snn
from spyx.optimize import compile_fit

T, CHANNELS, HIDDEN, CLASSES = 80, 10, 64, 8
SLOT, SHIFT = 5, 16  # steps per channel's slot, and the range of start times
BATCH, TRAIN_BATCHES, TEST_BATCHES, EPOCHS = 64, 32, 16, 40


def make_data(key, orders, n_batches):
    """Spikes shaped [n_batches, time, batch, channels], and integer labels."""
    k_label, k_jitter, k_shift = jax.random.split(key, 3)
    labels = jax.random.randint(k_label, (n_batches, BATCH), 0, CLASSES)
    # Jitter stops two steps short of the slot's end: spikes stay at least 3 steps apart.
    jitter = jax.random.randint(k_jitter, (n_batches, BATCH, CHANNELS), 0, SLOT - 2)
    shift = jax.random.randint(k_shift, (n_batches, BATCH, 1), 0, SHIFT)
    times = orders[labels] * SLOT + jitter + shift
    return jax.nn.one_hot(times, T, axis=1), labels


class NoMemoryLIF(snn.LIF):
    """A LIF with its leak pinned to zero: the membrane forgets every step."""

    def __call__(self, x, V):
        spikes = self.spike(V - self.threshold)
        return spikes, x - spikes * self.threshold


class NoMemoryLI(snn.LI):
    """A readout with its leak pinned to zero."""

    def __call__(self, x, V):
        return x, x


def make_model(seed, surrogate, memory=True):
    LIF, LI = (snn.LIF, snn.LI) if memory else (NoMemoryLIF, NoMemoryLI)
    rngs = nnx.Rngs(seed)
    return snn.Sequential(
        nnx.Linear(CHANNELS, HIDDEN, use_bias=False, rngs=rngs),
        LIF((HIDDEN,), activation=surrogate, rngs=rngs),
        nnx.Linear(HIDDEN, CLASSES, use_bias=False, rngs=rngs),
        LI((CLASSES,), rngs=rngs),
    )


cross_entropy = spyx.fn.integral_crossentropy(time_axis=0)
accuracy = spyx.fn.integral_accuracy(time_axis=0)


def loss_fn(model, x, y):
    return cross_entropy(snn.run(model, x)[0], y)


def metric_fn(model, x, y):
    return accuracy(snn.run(model, x)[0], y)[0]


def hidden_spikes(model, x):
    """Mean number of spikes the whole hidden layer fires per example."""
    linear, lif = model.layers[0], model.layers[1]
    return snn.run(lif, linear(x))[0].sum() / x.shape[1]


def train(seed, surrogate, memory=True):
    k_orders, k_train, k_test, k_fit = jax.random.split(jax.random.PRNGKey(seed), 4)
    orders = jax.vmap(lambda k: jax.random.permutation(k, CHANNELS))(
        jax.random.split(k_orders, CLASSES)
    )
    model = make_model(seed, surrogate, memory)
    before = model.layers[0].kernel[...]
    test_data = make_data(k_test, orders, TEST_BATCHES)
    model, history = compile_fit(
        model,
        optax.adam(2e-3),
        loss_fn,
        make_data(k_train, orders, TRAIN_BATCHES),
        epochs=EPOCHS,
        eval_data=test_data,
        metric_fn=metric_fn,
        key=k_fit,
    )
    moved = jnp.linalg.norm(model.layers[0].kernel[...] - before) / jnp.linalg.norm(before)
    spikes = hidden_spikes(model, test_data[0][0])
    return float(history["eval_metric"][-1]), float(moved), float(spikes)


RUNS = {
    "triangular": (spyx.axn.triangular(), True),
    "arctan": (spyx.axn.arctan(), True),
    "superspike": (spyx.axn.superspike(), True),
    "boxcar": (spyx.axn.boxcar(), True),
    "true derivative (zero)": (spyx.axn.custom(bwd=jnp.zeros_like), True),
    "triangular, no memory": (spyx.axn.triangular(), False),
}

if __name__ == "__main__":
    print(f"spyx {spyx.__version__}, jax {jax.__version__}, {jax.default_backend()}")
    print(f"chance = {1 / CLASSES:.1%}")
    for name in sys.argv[1:] or RUNS:
        surrogate, memory = RUNS[name]
        start = time.time()
        results = [train(seed, surrogate, memory) for seed in range(5)]
        accs, moved, spikes = jnp.array(results).T
        print(
            f"{name:24s} test accuracy {accs.mean():.1%} "
            f"(min {accs.min():.1%}, max {accs.max():.1%}), "
            f"input weights moved {moved.mean():.0%}, "
            f"hidden spikes per example {spikes.mean():.1f}, {time.time() - start:.0f}s"
        )
