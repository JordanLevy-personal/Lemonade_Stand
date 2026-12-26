"""Render the five Market Week effects. Run with Python 3, no samples or packages."""

from math import cos, exp, log10, pi, sin, sqrt, tau, tanh
from pathlib import Path
from random import Random
from struct import pack
from wave import open as wav_open

RATE = 48000


class Effect:
    def __init__(self, seconds, seed):
        self.frames = [0.0] * round(seconds * RATE)
        self.rng = Random(seed)

    def hit(self, start, amp, hz, decay, bend=0, attack=0.0007):
        """A damped mode with an exponential pitch bend, in Hz."""
        offset = round(RATE * start)
        for i in range(min(round(decay * RATE * 9), len(self.frames) - offset)):
            t = i / RATE
            phase = hz * t + bend * decay * (1 - exp(-t / decay))
            env = (1 - exp(-t / attack)) * exp(-t / decay)
            self.frames[offset + i] += amp * env * sin(tau * phase)

    def rustle(self, start, seconds, amp, hz, width, attack=0.3):
        """Bandpass noise with a rounded rise and fall. Attack is a fraction."""
        offset = round(start * RATE)
        n = min(round(seconds * RATE), len(self.frames) - offset)
        radius = exp(-pi * width / RATE)
        real = radius * cos(tau * hz / RATE)
        imag = radius * sin(tau * hz / RATE)
        gain = amp * sqrt(6 * (1 - radius * radius))
        x = y = 0
        for i in range(n):
            x, y = x * real - y * imag + self.rng.uniform(-1, 1), x * imag + y * real
            p = i / n
            env = min(p / attack, (1 - p) / (1 - attack))
            self.frames[offset + i] += gain * sin(pi * 0.5 * env) ** 2 * y

    def write(self, name, loudest_db):
        # Match the loudest 40 ms of each effect, allowing headroom for overlaps.
        size = round(0.04 * RATE)
        samples = self.frames
        for i in range(round(0.01 * RATE)):
            samples[-1 - i] *= sin(pi * 0.5 * i / (0.01 * RATE)) ** 2
        energy = [0]
        for v in samples:
            energy.append(energy[-1] + v * v)
        rms = sqrt(max(b - a for a, b in zip(energy, energy[size:])) / size)
        gain = 10 ** (loudest_db / 20) / rms
        values = [round(32767 * 0.44 * tanh(gain * v / 0.44)) for v in samples]
        with wav_open(str(Path(__file__).with_name(name + '.wav')), 'wb') as f:
            f.setparams((1, 2, RATE, 0, 'NONE', 'PCM'))
            f.writeframes(pack('<%dh' % len(values), *values))
        peak = max(map(abs, values)) / 32767
        print(f'{name} {len(values)/RATE:.3f}s {20 * log10(peak):.1f} dBFS peak')


def select():
    s = Effect(0.09, 20)
    # A fingernail tapping a hollow wooden button.
    s.hit(0.001, 0.7, 470, 0.009, 88)
    s.hit(0.001, 0.34, 953, 0.006, 110)
    s.hit(0.002, 0.22, 1694, 0.004, 160)
    s.rustle(0, 0.014, 0.13, 1720, 2000, 0.15)
    s.hit(0.012, 0.16, 275, 0.011)
    s.write('select', -22)


def pop():
    s = Effect(0.21, 81)
    # Pressure release and two tiny drops.
    s.hit(0.001, 0.56, 188, 0.016, 212)
    s.hit(0.012, 0.73, 1150, 0.021, -802, 0.002)
    s.hit(0.013, 0.22, 1970, 0.012, -1120)
    s.rustle(0.001, 0.021, 0.09, 930, 1660)
    s.hit(0.079, 0.19, 1610, 0.009, -530)
    s.hit(0.105, 0.09, 2060, 0.006, -650)
    s.write('pop', -20)


def coin():
    s = Effect(0.34, 11)
    # The edge strikes twice, with slightly different resonances on each impact.
    for start, scale, amp in [(0, 0.81, 0.73), (0.041, 0.95, 1)]:
        s.rustle(start, 0.013, amp * 0.2, 2520, 2240, 0.11)
        for hz, level, decay in [(705, 0.65, 0.014), (1661, 0.255, 0.035),
                                 (1691, 0.14, 0.032), (2911, 0.11, 0.022),
                                 (4591, 0.09, 0.014), (5807, 0.035, 0.018)]:
            s.hit(start + 0.001, amp * level, hz * scale, decay)
    s.hit(0.051, 0.43, 372, 0.019)
    s.rustle(0.082, 0.029, 0.19, 1480, 1400, 0.15)
    s.write('coin', -23.5)


def paper():
    s = Effect(0.49, 34)
    # The page lifts with a sweep, flexes, then settles in two soft snaps.
    for i in range(24):
        p = i / 24
        t = 0.012 + p * 0.24
        a = sin(pi * p) ** 1.75
        s.rustle(t, 0.077, 0.15 * a, 270 + 580 * p, 370)
        s.rustle(t, 0.069, 0.115 * a, 810 + 1980 * p, 900)
        s.rustle(t, 0.068, 0.065 * a, 2600 + 3220 * p, 2130)
    for t, a in [(0.035, 0.38), (0.161, 0.6), (0.206, 1), (0.243, 0.45),
                 (0.297, 0.86), (0.316, 0.2), (0.344, 0.31)]:
        s.hit(t, a * 0.71, 204, 0.012, 165)
        s.hit(t, a * 0.45, 412, 0.009, 210)
        s.rustle(t, 0.040, 0.26 * a, 1310, 1410, 0.10)
        s.rustle(t, 0.030, 0.20 * a, 2950, 2450, 0.17)
        for _ in range(6):
            s.rustle(t + s.rng.uniform(0, 0.028), 0.006, a * 0.11,
                     s.rng.uniform(1600, 6400), 2600, 0.12)
    s.write('paper', -21.5)


def pour():
    s = Effect(1.45, 57)
    # Water striking the glass. The cavity gets smaller as the level rises.
    for i in range(32):
        p = i / 32
        amp = sin(pi * p) ** 0.5
        start = 0.074 + p
        s.rustle(start, 0.135, 0.071 * amp, 3130, 2700)
        s.rustle(start, 0.130, 0.14 * amp, 390 + 400 * p, 450)
        s.rustle(start, 0.136, 0.095 * amp, 844 + 780 * p, 650)
    # Different-size air bubbles resonating in irregular clusters.
    for _ in range(410):
        p = s.rng.random()
        hz = (365 + 414 * p) * 2 ** s.rng.uniform(-0.45, 1.96)
        s.hit(0.113 + p, s.rng.uniform(0.045, 0.365) * sin(pi * p) ** 0.5,
              hz, s.rng.uniform(0.005, 0.016), -hz * s.rng.uniform(0.09, 0.38))
    # Ice tumbling, then a couple of stray drops.
    for start, scale, amp in [(0.01, 0.96, 0.71), (0.062, 1.13, 0.94),
                              (0.16, 1, 0.61), (0.66, 0.91, 0.56),
                              (1.06, 0.96, 0.78), (1.092, 1.04, 0.50)]:
        s.rustle(start, 0.026, amp * 0.39, 1690, 1350, 0.08)
        s.hit(start, amp * 0.62, 602 * scale, 0.016)
        s.hit(start, amp * 0.36, 2140 * scale, 0.028)
        s.hit(start, amp * 0.12, 4097 * scale, 0.021)
    s.hit(1.14, 0.21, 926, 0.017, -330)
    s.hit(1.249, 0.13, 1240, 0.014, -401)
    s.write('pour', -20.5)


if __name__ == '__main__':
    select()
    pop()
    coin()
    paper()
    pour()
