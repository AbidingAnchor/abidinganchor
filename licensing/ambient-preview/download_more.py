import re
import subprocess
import urllib.request
from pathlib import Path

import imageio_ffmpeg

RAW = Path(__file__).resolve().parent / "raw"
SPEC = Path(__file__).resolve().parent / "spectra"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
PAGES = []
for slug in [
    "coral-flyby", "depth-of-flight", "dive-deeper", "endless-seascape",
    "living-shipwreck", "open-oceans", "untamed-reef", "water-forest",
]:
    PAGES.append(f"https://freemusicarchive.org/music/John_Bartmann/underwater-wonders/{slug}/")
for slug in ["down-in-a-dream-1", "liquid-surreal-dreaming-1"]:
    PAGES.append(f"https://freemusicarchive.org/music/John_Bartmann/audio-drama-soundtracks-album-four/{slug}/")
PAGES.append(
    "https://freemusicarchive.org/music/John_Bartmann/making-soundtracks-is-easy/"
    "precious-cargo-gentle-baby-meditation-soundtrack-music/"
)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "AbidingAnchor-staging-research"})
    return urllib.request.urlopen(req, timeout=60).read()


for page in PAGES:
    slug = page.rstrip("/").split("/")[-1]
    dest = RAW / f"{slug}.mp3"
    html = fetch(page).decode("utf-8", "replace")
    if "CC0" not in html:
        print("license", slug)
        continue
    match = re.search(r'"fileUrl":"(https:[^"]+\.mp3)"', html)
    if not match:
        print("nofile", slug)
        continue
    if not dest.exists():
        dest.write_bytes(fetch(match.group(1).replace("\\/", "/")))
    png = SPEC / f"{slug}.png"
    subprocess.run(
        [FFMPEG, "-y", "-v", "error", "-ss", "15", "-t", "24", "-i", str(dest),
         "-lavfi", "showspectrumpic=s=760x240:legend=disabled:fscale=log", str(png)],
        check=True,
    )
    print("ok", slug, dest.stat().st_size)
