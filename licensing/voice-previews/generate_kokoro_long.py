"""Kokoro comparison of the same prayer. Stock voices, not designed narrators."""
import os
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

MODEL_DIR = Path(os.environ["LOCALAPPDATA"]) / "AbidingAnchor-containment" / "kokoro"
OUT = Path(__file__).resolve().parent / "kokoro-long"
OUT.mkdir(parents=True, exist_ok=True)
TEXT = (
    "Father, we come to You just as we are. "
    "You know the weight we carried into this moment, and You are not far from us. "
    "Breathe Your peace into our thoughts. "
    "Where we are anxious, give us quiet trust. "
    "Where we are tired, let us rest in Your care. "
    "Hold the people we love, and hold us too. "
    "We do not have to be strong before You. We only have to be near. "
    "Stay with us now, and teach our hearts to be still. "
    "In Jesus' name, amen."
)
VOICES = [
    ("male-grounded", "am_michael", "en-us"),
    ("male-peaceful", "bm_george", "en-gb"),
    ("female-comforting", "af_sarah", "en-us"),
    ("female-serene", "bf_emma", "en-gb"),
]

def main():
    kokoro = Kokoro(str(MODEL_DIR / "kokoro-v1.0.onnx"), str(MODEL_DIR / "voices-v1.0.bin"))
    for name, voice, lang in VOICES:
        samples, rate = kokoro.create(
            TEXT,
            voice=voice,
            speed=0.72,
            lang=lang,
            sentence_pause=0.72,
            clause_pause=0.28,
        )
        path = OUT / f"kokoro-{name}-{voice}.wav"
        sf.write(path, samples, rate)
        print(f"{name} {len(samples) / rate:.1f}s")

if __name__ == "__main__":
    main()
