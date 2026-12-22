"""Score downloaded beds by how they move, not by their titles."""
import json
import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np

RAW = Path(__file__).resolve().parent / "raw"
SPEC = Path(__file__).resolve().parent / "spectra"
SPEC.mkdir(parents=True, exist_ok=True)
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 22050


def decode(path):
    proc = subprocess.run(
        [
            FFMPEG, "-v", "error", "-ss", "18", "-t", "36",
            "-i", str(path), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-",
        ],
        check=True,
        capture_output=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.float32)


def duration(path):
    proc = subprocess.run(
        [FFMPEG, "-i", str(path), "-f", "null", "-"],
        capture_output=True,
        text=True,
        errors="replace",
    )
    text = proc.stderr
    marker = "Duration: "
    start = text.find(marker)
    if start < 0:
        return 0
    clock = text[start + len(marker): start + len(marker) + 8]
    hh, mm, ss = clock.split(":")
    return int(hh) * 3600 + int(mm) * 60 + float(ss)


def features(samples):
    if len(samples) < SR:
        return None
    hop = 1024
    window = np.hanning(2048).astype(np.float32)
    frames = []
    cents = []
    flats = []
    rms = []
    for start in range(0, len(samples) - 2048, hop):
        chunk = samples[start:start + 2048] * window
        spec = np.abs(np.fft.rfft(chunk)) + 1e-8
        frames.append(spec)
        freqs = np.fft.rfftfreq(2048, 1 / SR)
        cents.append(float(np.sum(freqs * spec) / np.sum(spec)))
        flats.append(float(np.exp(np.mean(np.log(spec))) / np.mean(spec)))
        rms.append(float(np.sqrt(np.mean(chunk * chunk))))
    rms = np.array(rms)
    flux = []
    for left, right in zip(frames, frames[1:]):
        a = left / np.sum(left)
        b = right / np.sum(right)
        flux.append(float(np.mean(np.abs(b - a))))
    diff = np.maximum(0, np.diff(rms))
    threshold = max(float(np.percentile(diff, 92)), 1e-4)
    onsets = int(np.sum(diff > threshold))
    seconds = len(samples) / SR
    peak = float(np.max(np.abs(samples))) or 1
    quiet = float(np.percentile(rms, 20))
    loud = float(np.percentile(rms, 90))
    return {
        "centroid": round(float(np.mean(cents)), 1),
        "flatness": round(float(np.mean(flats)), 3),
        "flux": round(float(np.mean(flux)), 4),
        "onsetsPerSec": round(onsets / seconds, 2),
        "dynamic": round(loud / (quiet + 1e-6), 2),
        "peak": round(peak, 3),
    }


def verdict(row):
    reasons = []
    if row["seconds"] < 70:
        reasons.append("short")
    if row["onsetsPerSec"] > 2.4:
        reasons.append("busy")
    if row["flatness"] > 0.28 and row["flux"] < 0.012:
        reasons.append("static-pad")
    if row["centroid"] > 4200:
        reasons.append("harsh")
    if row["centroid"] < 500 and row["flatness"] > 0.2:
        reasons.append("muddy")
    if row["dynamic"] < 1.15 and row["flux"] < 0.01:
        reasons.append("flat")
    if row["peak"] > 0.99:
        reasons.append("clipped")
    return reasons


def spectrum(path, dest):
    subprocess.run(
        [
            FFMPEG, "-y", "-v", "error", "-ss", "20", "-t", "24", "-i", str(path),
            "-lavfi", "showspectrumpic=s=760x240:legend=disabled:fscale=log",
            str(dest),
        ],
        check=True,
    )


def main():
    rows = []
    for path in sorted(RAW.glob("*.mp3")):
        samples = decode(path)
        stats = features(samples)
        if not stats:
            continue
        row = {"id": path.stem, "seconds": round(duration(path), 1), **stats}
        row["flags"] = verdict(row)
        rows.append(row)
        if not row["flags"]:
            spectrum(path, SPEC / f"{path.stem}.png")
        print(path.stem, row["seconds"], row["flags"] or "listen", row["centroid"], row["flatness"], row["flux"], row["onsetsPerSec"])
    (RAW / "analysis.json").write_text(json.dumps(rows, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
