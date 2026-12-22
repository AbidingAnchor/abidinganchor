"""Local Qwen3-TTS VoiceDesign previews. Does not replace guided prayers."""
from pathlib import Path

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

OUT = Path(__file__).resolve().parent / "qwen"
OUT.mkdir(parents=True, exist_ok=True)

PRAYER = (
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
    (
        "male-grounded",
        "A warm American man in his forties with a slightly textured baritone. "
        "Conversational and reassuring, as if sitting beside a friend. "
        "Unhurried, natural quiet breaths, meaningful pauses between sentences. "
        "No announcer voice, no exaggerated acting, no sudden pitch changes, and not monotone.",
    ),
    (
        "male-peaceful",
        "A deep, gentle American man. Reflective, compassionate, and calm. "
        "Soft but clear, speaking slowly in a quiet room. "
        "Natural breaths and unhurried pauses. "
        "No theatrical emotion, no pitch swings, and not a flat monotone.",
    ),
    (
        "female-comforting",
        "A warm, soft, mature American woman. Natural and comforting, never bright or salesy. "
        "Kind, steady, and human, with quiet breaths and gentle pauses. "
        "No announcer tone, no exaggerated emotion, no artificial pitch changes.",
    ),
    (
        "female-serene",
        "A calm woman, intimate and emotionally present, speaking gently but not in a whisper. "
        "Serene, natural, and expressive in a restrained way. "
        "Quiet breaths and meaningful pauses. "
        "No singsong delivery, no dramatic acting, and not monotone.",
    ),
]


def main():
    # bfloat16 avoids a Windows crash while casting the weights. The 1660 cannot
    # load them as float16 during from_pretrained.
    model = Qwen3TTSModel.from_pretrained(
        "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign",
        device_map="cpu",
        dtype=torch.bfloat16,
        attn_implementation="eager",
    )
    try:
        model.model.to("cuda")
        model.device = torch.device("cuda")
        print("device cuda", flush=True)
    except Exception as exc:
        model.device = torch.device("cpu")
        print(f"device cpu ({exc})", flush=True)
    for name, instruct in VOICES:
        wavs, sr = model.generate_voice_design(
            text=PRAYER,
            language="English",
            instruct=instruct,
            temperature=0.65,
            subtalker_temperature=0.65,
            max_new_tokens=1100,
        )
        path = OUT / f"{name}.wav"
        sf.write(path, wavs[0], sr)
        print(f"{name} {len(wavs[0]) / sr:.1f}s {sr}", flush=True)
        torch.cuda.empty_cache()


if __name__ == "__main__":
    import os
    os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"
    main()
