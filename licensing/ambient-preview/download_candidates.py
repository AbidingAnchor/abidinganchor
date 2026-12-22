"""Download CC0 candidates for local audition. Does not touch the worship catalog."""
import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "raw"
ROOT.mkdir(parents=True, exist_ok=True)

PIANO = [
    "guessing-game",
    "streets-of-valencia",
    "annabelles-theme",
    "rusty-bicycle",
    "autumn-wind",
    "winter-rain",
    "a-secret-comes-out",
    "poetic-love-letter",
    "feather-in-a-storm",
    "on-a-breeze",
]
STRAY = [
    "above-the-clouds-master",
    "approaching-neverland-master",
    "blue-whale-master",
    "cendence-master",
    "clarion-master",
    "cold-morning-master",
    "dusty-sopranos-master",
    "edge-of-the-sky-master",
    "ethereal-moments-master",
    "foggy-trees-master",
    "glass-bell-master",
    "healing-ground-master",
    "ice-crystal-harp-master",
    "innocent-jade-master",
    "invocation-master",
    "light-particles-master",
    "memory-shores-master",
    "nostalgia-master",
    "profound-mystery-master",
    "riverside-retreat-master",
    "starbeams-master",
    "straight-towards-the-sun-master",
    "sweet-embrace-master",
    "surfacing-master",
    "submerged-master",
]
SINGLES = [
    "https://freemusicarchive.org/music/patrick-davies/single/entering-autumn/",
    "https://freemusicarchive.org/music/pablo-perez/single/auras-1/",
    "https://freemusicarchive.org/music/pablo-perez/single/auras-5/",
    "https://freemusicarchive.org/music/pablo-perez/single/beyond-piano-edit/",
    "https://freemusicarchive.org/music/holiznacc0/background-music/drifting-piano/",
    "https://freemusicarchive.org/music/TRG_Banks/This_train_doesnt_stop_at_Rugby/Through_the_gravitational_field/",
    "https://freemusicarchive.org/music/holiznacc0/nature-spirit/",
]

PAGES = []
for slug in PIANO:
    PAGES.append(f"https://freemusicarchive.org/music/John_Bartmann/softly-boldly-with-a-piano/{slug}/")
for slug in STRAY:
    PAGES.append(
        "https://freemusicarchive.org/music/John_Bartmann/"
        f"100-ambient-atmospheric-soundtracks-straylight-drones-collection/{slug}/"
    )
PAGES.extend(SINGLES)


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "AbidingAnchor-staging-research"})
    return urllib.request.urlopen(req, timeout=60).read()


def main():
    index = []
    for page in PAGES:
        slug = page.rstrip("/").split("/")[-1]
        dest = ROOT / f"{slug}.mp3"
        try:
            html = fetch(page).decode("utf-8", "replace")
        except Exception as error:
            print("PAGE FAIL", slug, error)
            continue
        if "CC0 1.0" not in html and "CC0" not in html:
            print("SKIP LICENSE", slug)
            continue
        match = re.search(r'"fileUrl":"(https:[^"]+\.mp3)"', html)
        if not match:
            print("NO FILE", slug)
            continue
        file_url = match.group(1).replace("\\/", "/")
        title_match = re.search(r"<h1[^>]*>\s*([^<]+)", html)
        title = re.sub(r"\s+", " ", title_match.group(1)).strip() if title_match else slug
        if not dest.exists() or dest.stat().st_size < 10000:
            try:
                data = fetch(file_url)
            except Exception as error:
                print("FILE FAIL", slug, error)
                continue
            dest.write_bytes(data)
        index.append({
            "id": slug,
            "title": title,
            "page": page,
            "fileUrl": file_url,
            "license": "CC0 1.0 Universal",
            "bytes": dest.stat().st_size,
        })
        print(slug, dest.stat().st_size)
    (ROOT / "index.json").write_text(json.dumps(index, indent=2), encoding="utf-8")
    print("kept", len(index))


if __name__ == "__main__":
    main()
