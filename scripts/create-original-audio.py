"""Render the original ambient cue 'Garden Light'; no sampled recordings."""
import array
import math
import random
import wave
from pathlib import Path

RATE = 22050
DURATION = 96
samples = array.array('f', [0.0]) * (RATE * DURATION)
rng = random.Random(4817)
voicings = [
    [48, 55, 62, 64], [45, 57, 60, 67], [53, 60, 64, 69],
    [50, 57, 65, 69], [43, 55, 62, 71], [48, 59, 64, 67],
    [41, 53, 60, 69], [45, 55, 60, 64], [50, 60, 65, 69],
    [43, 57, 62, 67], [53, 60, 67, 69], [48, 55, 62, 64],
]

def voice(note, start, duration, gain, pad=False):
    frequency = 440 * 2 ** ((note - 69) / 12)
    first = int(start * RATE)
    count = min(int(duration * RATE), len(samples) - first)
    phase = rng.random() * math.tau
    for i in range(max(0, count)):
        t = i / RATE
        if pad:
            envelope = min(t / 2, 1) * min((duration - t) / 3, 1) * .55
            signal = math.sin(math.tau * frequency * t + phase)
            signal += .22 * math.sin(math.tau * frequency * 1.002 * t)
        else:
            envelope = min(t / .012, 1) * math.exp(-t / 1.9) * min((duration - t) / .4, 1)
            signal = math.sin(math.tau * frequency * t)
            signal += .24 * math.sin(math.tau * frequency * 2 * t) * math.exp(-t)
            signal += .06 * math.sin(math.tau * frequency * 3 * t) * math.exp(-2*t)
        samples[first + i] += signal * envelope * gain

for bar, chord in enumerate(voicings):
    start = bar * 7.4
    for note in chord:
        voice(note, start, 10, .035, True)
    for step, offset in enumerate([.25, 1.85, 3.15, 5.4]):
        note = chord[(step + bar) % len(chord)] + (12 if step % 2 else 0)
        voice(note, start + offset, 5, .13 if step == 0 else .085)
        voice(note, start + offset + .28, 4, .022)

pcm = array.array('h')
for i, sample in enumerate(samples):
    t = i / RATE
    fade = min(t / 3, 1, (DURATION - t) / 6)
    pcm.append(int(max(-.95, min(.95, sample * fade)) * 32767))
output = Path('public/audio/garden-light.wav')
output.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(output), 'wb') as stream:
    stream.setnchannels(1)
    stream.setsampwidth(2)
    stream.setframerate(RATE)
    stream.writeframes(pcm.tobytes())
print(output)
