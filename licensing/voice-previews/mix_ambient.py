"""Mix an original quiet pad under narration. No third-party music."""
from pathlib import Path

import numpy as np
import soundfile as sf

SRC = Path(__file__).resolve().parent / "kokoro-long"
OUT = Path(__file__).resolve().parents[2] / "public" / "voice-previews"
FILES = {
    "male-grounded": "kokoro-male-grounded-am_michael.wav",
    "male-peaceful": "kokoro-male-peaceful-bm_george.wav",
    "female-comforting": "kokoro-female-comforting-af_sarah.wav",
    "female-serene": "kokoro-female-serene-bf_emma.wav",
}


def bed(n, sr):
    t = np.arange(n) / sr
    chords = [(98.0, 146.8, 196.0), (87.3, 130.8, 174.6)]
    pad = np.zeros(n, dtype=np.float32)
    hold = int(sr * 8)
    for i, freqs in enumerate((chords * 8)[: int(np.ceil(n / hold))]):
        start = i * hold
        end = min(n, start + hold)
        if start >= n:
            break
        local = t[start:end]
        tone = sum(np.sin(2 * np.pi * f * local) for f in freqs) / 3
        window = np.hanning(end - start).astype(np.float32)
        pad[start:end] += (tone * window).astype(np.float32)
    rng = np.random.default_rng(19)
    noise = rng.normal(0, 1, n).astype(np.float32)
    alpha = 0.015
    acc = 0.0
    air = np.empty(n, dtype=np.float32)
    for i, sample in enumerate(noise):
        acc += alpha * (float(sample) - acc)
        air[i] = acc
    mix = pad * 0.55 + air * 0.25
    fade_in = int(sr * 2.5)
    fade_out = int(sr * 3.5)
    mix[:fade_in] *= np.linspace(0, 1, fade_in, dtype=np.float32)
    mix[-fade_out:] *= np.linspace(1, 0, fade_out, dtype=np.float32)
    peak = np.max(np.abs(mix)) or 1
    return mix / peak


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, filename in FILES.items():
        voice, sr = sf.read(SRC / filename, always_2d=False)
        voice = np.asarray(voice, dtype=np.float32)
        if voice.ndim > 1:
            voice = voice.mean(axis=1)
        peak = np.max(np.abs(voice)) or 1
        voice = voice / peak * 0.9
        music = voice + bed(len(voice), sr) * 0.11
        music_peak = np.max(np.abs(music)) or 1
        if music_peak > 0.98:
            music *= 0.98 / music_peak
        sf.write(OUT / f"{name}.wav", voice, sr, subtype="PCM_16")
        sf.write(OUT / f"{name}-music.wav", music, sr, subtype="PCM_16")
        print(f"{name} {len(voice) / sr:.1f}s")


if __name__ == "__main__":
    main()
