"""Local Kokoro previews only. Does not replace guided-prayer recordings."""
import os
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

MODEL_DIR = Path(os.environ["LOCALAPPDATA"]) / "AbidingAnchor-containment" / "kokoro"
OUT = Path(__file__).resolve().parent
TEXT = (
    "Father, we come to You in quiet trust. "
    "Give us peace for this moment, and keep us near to You. "
    "Amen."
)
VOICES = [
    ("af_heart", "en-us"),
    ("af_bella", "en-us"),
    ("am_michael", "en-us"),
    ("am_adam", "en-us"),
    ("bf_emma", "en-gb"),
    ("bm_george", "en-gb"),
]

def main():
    kokoro = Kokoro(str(MODEL_DIR / "kokoro-v1.0.onnx"), str(MODEL_DIR / "voices-v1.0.bin"))
    for name, lang in VOICES:
        samples, rate = kokoro.create(
            TEXT,
            voice=name,
            speed=0.85,
            lang=lang,
            sentence_pause=0.45,
            clause_pause=0.18,
        )
        path = OUT / f"kokoro-{name}.wav"
        sf.write(path, samples, rate)
        print(f"{name} {len(samples) / rate:.1f}s {path.name}")

if __name__ == "__main__":
    main()
