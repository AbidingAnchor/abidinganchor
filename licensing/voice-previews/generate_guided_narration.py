"""Warm Kokoro narration for the eight guided prayers.

English voices only. Their style vectors share one phoneme layout, so the
blends below stay inside that layout. Japanese, Chinese, and other language
packs are left out.

Delivery is tuned for prayer: unhurried, with a breath between sentences,
not the fastest or the cheapest stock voice.
"""
import os
import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

MODEL_DIR = Path(os.environ["LOCALAPPDATA"]) / "AbidingAnchor-containment" / "kokoro"
ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public" / "guided-voices"
PREVIEWS = ROOT / "public" / "voice-previews"

# Weights sum to 1. Same-language English packs only.
NARRATORS = [
    {
        "id": "male-grounded",
        "lang": "en-us",
        "blend": (("am_echo", 0.62), ("am_michael", 0.38)),
    },
    {
        "id": "male-peaceful",
        "lang": "en-gb",
        "blend": (("bm_daniel", 0.7), ("bm_george", 0.3)),
    },
    {
        "id": "female-comforting",
        "lang": "en-us",
        "blend": (("af_heart", 0.74), ("af_bella", 0.26)),
    },
    {
        "id": "female-serene",
        "lang": "en-gb",
        "blend": (("bf_isabella", 0.58), ("bf_emma", 0.42)),
    },
]

SPEED = 0.86
SENTENCE_PAUSE = 0.5
CLAUSE_PAUSE = 0.2

PREVIEW = (
    "Father, we come to You just as we are. "
    "You know the weight we carried into this moment, and You are not far from us. "
    "Breathe Your peace into our thoughts. "
    "Stay with us now, and teach our hearts to be still. "
    "In the name of Jesus, amen."
)

PRAYERS = {
    "morning": (
        "Good morning, Father. We place this day in Your hands. "
        "Thank You for the breath that woke us, and for the mercy that meets us again. "
        "Lead our thoughts toward what is true. "
        "Guard our words, our work, and the people we will meet. "
        "Where we feel rushed, slow us down enough to notice You. "
        "Give us a quiet mind, a steady heart, and the courage to love well. "
        "We trust You with what we cannot plan. "
        "In the name of Jesus, amen."
    ),
    "evening": (
        "Father, the day is ending, and we come to You without pretending. "
        "Take the worries we are still holding. "
        "Where we spoke too quickly, give us peace. "
        "Where we were unkind, teach us to be gentle tomorrow. "
        "Cover the people we love as they rest. "
        "Let Your presence be nearer than the dark. "
        "We release this day to You. "
        "In the name of Jesus, amen."
    ),
    "peace": (
        "Father, our minds are loud, and our hearts are tired. "
        "You are not alarmed by our fear. "
        "Speak peace over the thoughts that circle and will not settle. "
        "Help us take one breath, and then another, in Your care. "
        "We place what we cannot control into Your hands. "
        "Hold us close until the fear grows quiet. "
        "We trust You here. "
        "In the name of Jesus, amen."
    ),
    "strength": (
        "Father, we are weary, and we do not have to pretend we are strong. "
        "Be our strength when ours runs out. "
        "Lift the weight that is too heavy for today. "
        "Give us courage for the next faithful step, not the whole road. "
        "When we feel small, remind us that You are near. "
        "Steady our hands, and steady our hearts. "
        "In the name of Jesus, amen."
    ),
    "healing": (
        "Father, You see the places that hurt, in body and in spirit. "
        "Come close to what is wounded. "
        "Bring comfort where there is pain, and hope where we have grown discouraged. "
        "Give rest to the ones who are sick, and wisdom to the ones who care for them. "
        "Heal what we cannot fix. "
        "We wait on Your kindness. "
        "In the name of Jesus, amen."
    ),
    "guidance": (
        "Father, we do not always know which way to turn. "
        "You see the path in front of us, even when we cannot. "
        "Quiet the noise that confuses us. "
        "Make the next right step clear, and give us patience when the answer is not yet here. "
        "Lead us in what is good, and keep us from rushing ahead of You. "
        "We will follow. "
        "In the name of Jesus, amen."
    ),
    "gratitude": (
        "Father, thank You for the gifts we forget to name. "
        "Thank You for breath, for daily bread, and for the people who stay. "
        "Open our eyes to the kindness already around us. "
        "When our hearts grow heavy, remind us of Your faithfulness. "
        "We receive this day as a gift. "
        "With grateful hearts, we praise You. "
        "In the name of Jesus, amen."
    ),
    "family": (
        "Father, we lift the people we call family. "
        "Bless the ones near us, and the ones far away. "
        "Where there is strain, bring patience. "
        "Where there is distance, bring warmth. "
        "Guard our homes with peace, and teach us to speak with love. "
        "Hold every person who feels left out. "
        "Draw us closer to one another, and to You. "
        "In the name of Jesus, amen."
    ),
}


def blend_style(kokoro, parts):
    mixed = None
    for name, weight in parts:
        piece = kokoro.get_voice_style(name) * np.float32(weight)
        mixed = piece if mixed is None else mixed + piece
    return mixed


def speak(kokoro, text, style, lang):
    samples, rate = kokoro.create(
        text,
        voice=style,
        speed=SPEED,
        lang=lang,
        sentence_pause=SENTENCE_PAUSE,
        clause_pause=CLAUSE_PAUSE,
        trim=True,
    )
    samples = np.asarray(samples, dtype=np.float32)
    if samples.ndim > 1:
        samples = samples.mean(axis=1)
    peak = float(np.max(np.abs(samples)) or 1)
    samples = samples / peak * np.float32(0.9)
    tail = np.zeros(int(rate * 0.45), dtype=np.float32)
    samples = np.concatenate([samples, tail])
    return samples, rate


def to_mp3(wav_path, mp3_path):
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run(
        [
            ffmpeg,
            "-y",
            "-i",
            str(wav_path),
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "64k",
            "-ac",
            "1",
            str(mp3_path),
        ],
        check=True,
        capture_output=True,
    )


def write_audio(samples, rate, mp3_path):
    mp3_path.parent.mkdir(parents=True, exist_ok=True)
    wav_path = mp3_path.with_suffix(".wav")
    sf.write(wav_path, samples, rate, subtype="PCM_16")
    to_mp3(wav_path, mp3_path)
    wav_path.unlink(missing_ok=True)
    seconds = len(samples) / rate
    print(f"{mp3_path.relative_to(ROOT)} {seconds:.1f}s", flush=True)


def main():
    kokoro = Kokoro(str(MODEL_DIR / "kokoro-v1.0.onnx"), str(MODEL_DIR / "voices-v1.0.bin"))
    for narrator in NARRATORS:
        style = blend_style(kokoro, narrator["blend"])
        lang = narrator["lang"]
        voice_id = narrator["id"]
        samples, rate = speak(kokoro, PREVIEW, style, lang)
        write_audio(samples, rate, PREVIEWS / f"{voice_id}.mp3")
        for category, text in PRAYERS.items():
            samples, rate = speak(kokoro, text, style, lang)
            write_audio(samples, rate, PUBLIC / voice_id / f"{category}.mp3")


if __name__ == "__main__":
    main()
