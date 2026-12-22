"""Copy the listened-to CC0 beds into the local audition folder. Does not change Worship Mode."""
import html
import json
import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(__file__).resolve().parents[2]
RAW = Path(__file__).resolve().parent / "raw"
OUT = ROOT / "public" / "music-audition"
OUT.mkdir(parents=True, exist_ok=True)
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
INDEX = {row["id"]: row for row in json.loads((RAW / "index.json").read_text(encoding="utf-8"))}

KEEP = [
    ("guessing-game", "John Bartmann", "Softly, Boldly, With A Piano", "Slow piano with rests between phrases."),
    ("annabelles-theme", "John Bartmann", "Softly, Boldly, With A Piano", "Quiet piano phrases with open space."),
    ("on-a-breeze", "John Bartmann", "Softly, Boldly, With A Piano", "Sparse piano, long pauses, soft upper harmonics."),
    ("a-secret-comes-out", "John Bartmann", "Softly, Boldly, With A Piano", "Slow piano line that keeps moving."),
    ("rusty-bicycle", "John Bartmann", "Softly, Boldly, With A Piano", "Unhurried piano. The title is playful; the recording is not."),
    ("streets-of-valencia", "John Bartmann", "Softly, Boldly, With A Piano", "Piano with a gentle forward motion."),
    ("winter-rain", "John Bartmann", "Softly, Boldly, With A Piano", "Sustained piano and soft harmonic bed."),
    ("autumn-wind", "John Bartmann", "Softly, Boldly, With A Piano", "Fuller piano bed, still slow."),
    ("feather-in-a-storm", "John Bartmann", "Softly, Boldly, With A Piano", "Sustained piano, a little wider."),
    ("poetic-love-letter", "John Bartmann", "Softly, Boldly, With A Piano", "Warmer sustained piano."),
    ("down-in-a-dream-1", "John Bartmann", "Audio Drama Soundtracks, Album Four", "Airy melody with space around it."),
    ("precious-cargo-gentle-baby-meditation-soundtrack-music", "John Bartmann", "Making Soundtracks Is Easy", "Quiet piano phrases, not a noise loop."),
    ("entering-autumn", "Patrick Davies", "Single", "Sparse ambient piano."),
    ("beyond-piano-edit", "Pablo Perez", "Single", "Soft piano, long and unhurried."),
    ("auras-5", "Pablo Perez", "Single", "Piano and strings with harmonic movement."),
    ("auras-1", "Pablo Perez", "Single", "Fuller piano and strings."),
    ("drifting-piano", "HoliznaCC0", "Background Music", "Slow piano line with air around the notes."),
]

EXTRA_PAGES = {
    "down-in-a-dream-1": "https://freemusicarchive.org/music/John_Bartmann/audio-drama-soundtracks-album-four/down-in-a-dream-1/",
    "precious-cargo-gentle-baby-meditation-soundtrack-music": "https://freemusicarchive.org/music/John_Bartmann/making-soundtracks-is-easy/precious-cargo-gentle-baby-meditation-soundtrack-music/",
}


def duration(path):
    proc = subprocess.run([FFMPEG, "-i", str(path), "-f", "null", "-"], capture_output=True, text=True, errors="replace")
    marker = "Duration: "
    start = proc.stderr.find(marker)
    clock = proc.stderr[start + len(marker): start + len(marker) + 8]
    hh, mm, ss = clock.split(":")
    return round(int(hh) * 3600 + int(mm) * 60 + float(ss), 1)


tracks = []
for slug, artist, album, heard in KEEP:
    src = RAW / f"{slug}.mp3"
    dest = OUT / f"{slug}.mp3"
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-i", str(src), "-codec:a", "libmp3lame", "-b:a", "128k", "-ac", "2", str(dest)],
        check=True,
    )
    meta = INDEX.get(slug, {})
    title = html.unescape(meta.get("title") or slug.replace("-", " ").title())
    if slug.startswith("precious-cargo"):
        title = "Precious Cargo"
    if slug == "down-in-a-dream-1":
        title = "Down in a Dream"
    page = meta.get("page") or EXTRA_PAGES[slug]
    tracks.append({
        "id": slug,
        "title": title,
        "artist": artist,
        "album": album,
        "heard": heard,
        "seconds": duration(dest),
        "file": f"/music-audition/{slug}.mp3",
        "page": page,
        "sourceUrl": meta.get("fileUrl", page),
        "license": "CC0 1.0 Universal",
        "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
        "fee": "none",
        "attributionRequired": False,
    })
    print(title, tracks[-1]["seconds"], dest.stat().st_size)

doc = {
    "status": "audition-only",
    "verified": "2026-12-18",
    "fee": "none",
    "replacesWorshipCatalog": False,
    "note": "These files are local listening copies. Worship Mode and the default Guided Prayer bed still use the public-domain hymn recordings. Nothing here is approved for that catalog yet.",
    "method": "Each file was downloaded from its Free Music Archive page after the page stated CC0 1.0. Selection used spectrograms of the recordings, not titles. Static drones, noise washes, and rhythmic or commercial cues were left out.",
    "leftOut": "John Bartmann Straylight drone album and Underwater Wonders album: the examined recordings were steady pads or broadband washes, not piano, strings, or guitar with musical motion. HoliznaCC0 lo-fi, phonk, and chip albums were not used.",
    "tracks": tracks,
}
(ROOT / "licensing" / "ambient-candidates.json").write_text(json.dumps(doc, indent=2), encoding="utf-8")
print("tracks", len(tracks))
