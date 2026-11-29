"""The app's sounds as tiny WAV files for the native app.

THE SET TIMER'S FOUR TONES (tick, go, rest, done): the same tones the
website makes on the phone itself (lib/elite/sound.ts): a sine with a 15 ms
attack and an exponential fall, at the same pitches, lengths and volumes.

THE APP'S FIVE SOUNDS (Coach Yinka, Nov 28 2026: "noises to actually make
the vibe feel like the video"), made here from nothing: no samples, nothing
licensed, the same every run (the noise is seeded).
  pop     a short wooden pop: a drill ticked Done, props given
  posted  a soft rush of air rising into a low, warm thump: a post went up
  landed  three soft bell notes, a shimmer: the minutes are locked in
  passed  four notes climbing, brighter: a friend was just passed
  open    a light airy sweep: the friends' training opens
All are quiet on purpose (peaks under a third of full scale) and short.

Run from mobile/: python3 scripts/make-tones.py
"""
import math
import random
import struct
import wave
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "assets" / "sounds"

# (frequency Hz, start s, length s, volume) per tone, as in sound.ts cue()
CUES = {
    "tick": [(660, 0.0, 0.09, 0.18)],
    "go": [(990, 0.0, 0.32, 0.3)],
    "rest": [(520, 0.0, 0.3, 0.26)],
    "done": [(784, 0.0, 0.16, 0.28), (1047, 0.17, 0.34, 0.3)],
}


def render(tones):
    total = max(start + length for _, start, length, _ in tones) + 0.03
    samples = [0.0] * int(total * RATE)
    for freq, start, length, volume in tones:
        s0 = int(start * RATE)
        for i in range(int((length + 0.02) * RATE)):
            t = i / RATE
            if t < 0.015:
                env = 0.0001 * (volume / 0.0001) ** (t / 0.015)
            else:
                k = min(1.0, (t - 0.015) / max(0.001, length - 0.015))
                env = volume * (0.0001 / volume) ** k
            j = s0 + i
            if j < len(samples):
                samples[j] += env * math.sin(2 * math.pi * freq * t)
    return samples


# ---- the app's five sounds -------------------------------------------------
def bell(samples, freq, start, length, volume, attack=0.006):
    """A sine with a soft second partial, a quick attack and a long fall."""
    s0 = int(start * RATE)
    for i in range(int(length * RATE)):
        t = i / RATE
        env = volume * (min(1.0, t / attack)) * math.exp(-t * (5.0 / length))
        j = s0 + i
        if j < len(samples):
            samples[j] += env * (math.sin(2 * math.pi * freq * t) + 0.22 * math.sin(2 * math.pi * freq * 2 * t))


def air(samples, start, length, volume, low, high, seed):
    """Noise through a low-pass whose cutoff sweeps from `low` to `high` Hz,
    swelling in and falling away: a rush of air, never a hiss."""
    rnd = random.Random(seed)
    s0 = int(start * RATE)
    y = 0.0
    n = int(length * RATE)
    for i in range(n):
        k = i / n
        cutoff = low * (high / low) ** k
        a = 1.0 - math.exp(-2 * math.pi * cutoff / RATE)
        y += a * (rnd.uniform(-1, 1) - y)
        env = volume * math.sin(math.pi * k) ** 1.6
        j = s0 + i
        if j < len(samples):
            samples[j] += env * y * 3.0


def thump(samples, start, length, volume, f0, f1):
    """A low sine falling in pitch: felt more than heard."""
    s0 = int(start * RATE)
    phase = 0.0
    for i in range(int(length * RATE)):
        t = i / RATE
        f = f1 + (f0 - f1) * math.exp(-t * 18)
        phase += 2 * math.pi * f / RATE
        env = volume * min(1.0, t / 0.004) * math.exp(-t * (6.0 / length))
        j = s0 + i
        if j < len(samples):
            samples[j] += env * math.sin(phase)


def blank(seconds):
    return [0.0] * int(seconds * RATE)


def sfx_pop():
    out = blank(0.16)
    thump(out, 0.0, 0.12, 0.30, 620, 300)
    bell(out, 1240, 0.0, 0.06, 0.07, attack=0.002)
    return out


def sfx_posted():
    out = blank(0.9)
    air(out, 0.0, 0.42, 0.20, 500, 4200, seed=7)
    thump(out, 0.36, 0.45, 0.30, 150, 62)
    bell(out, 392, 0.37, 0.45, 0.05)
    return out


def sfx_landed():
    out = blank(1.0)
    for i, f in enumerate((659.25, 987.77, 1318.5)):
        bell(out, f, 0.045 * i, 0.85, 0.10)
    return out


def sfx_passed():
    out = blank(1.05)
    for i, f in enumerate((783.99, 987.77, 1174.66, 1567.98)):
        bell(out, f, 0.075 * i, 0.75, 0.095)
    return out


def sfx_open():
    out = blank(0.6)
    air(out, 0.0, 0.55, 0.13, 900, 6500, seed=11)
    bell(out, 1318.5, 0.26, 0.3, 0.035)
    return out


SFX = {"pop": sfx_pop, "posted": sfx_posted, "landed": sfx_landed, "passed": sfx_passed, "open": sfx_open}
PEAK = 0.32  # no sound of ours is louder than the timer's "go"


def fade(data):
    """The last 12 ms fall to nothing, so no sound ends on a click."""
    n = min(len(data), int(0.012 * RATE))
    for i in range(n):
        data[len(data) - 1 - i] *= i / n
    top = max(abs(v) for v in data) or 1.0
    k = min(1.0, PEAK / top)
    return [v * k for v in data]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    made = {name: render(tones) for name, tones in CUES.items()}
    made.update({name: fade(make()) for name, make in SFX.items()})
    for name, data in made.items():
        with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v)) * 32767)) for v in data))
        print(name, len(data) / RATE, "s")


if __name__ == "__main__":
    main()
