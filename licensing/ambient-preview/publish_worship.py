"""Level the approved CC0 beds and write the playable worship license record.

The previous hymn and Kevin MacLeod manifest is copied aside once, then
removed from the file the player imports.
"""
import json
import shutil
import subprocess
from pathlib import Path

import imageio_ffmpeg

ROOT = Path(r"c:\Users\andre\Desktop\AbidingAnchor-2.0")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
OLD = ROOT / "licensing" / "worship-manifest.json"
RETIRED = ROOT / "licensing" / "retired-worship-catalog-2026-12-18.json"
AMBIENT = ROOT / "licensing" / "ambient-candidates.json"
OUT = ROOT / "public" / "worship"


def main():
    if not RETIRED.exists():
        shutil.copyfile(OLD, RETIRED)
        print("archived", RETIRED.name)
    ambient = json.loads(AMBIENT.read_text(encoding="utf-8"))
    OUT.mkdir(exist_ok=True)
    tracks = []
    for source in ambient["tracks"]:
        src = ROOT / "public" / "music-audition" / f"{source['id']}.mp3"
        dest = OUT / f"{source['id']}.mp3"
        subprocess.check_call(
            [
                FFMPEG, "-y", "-i", str(src),
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ar", "44100", "-ac", "2", "-b:a", "160k",
                str(dest),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        attribution = (
            f"{source['title']} by {source['artist']}. "
            f"{source['album']}. CC0 1.0 Universal. No license fee and no attribution required."
        )
        tracks.append({
            "id": source["id"],
            "title": source["title"],
            "artist": source["artist"],
            "album": source["album"],
            "category": "instrumental",
            "file": f"/worship/{source['id']}.mp3",
            "hosted": "app-public",
            "seconds": source["seconds"],
            "bytes": dest.stat().st_size,
            "page": source["page"],
            "sourceUrl": source["sourceUrl"],
            "license": "CC0 1.0 Universal",
            "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
            "fee": "none",
            "attributionRequired": False,
            "verified": "2026-12-18",
            "attribution": attribution,
            "loudness": "EBU R128 loudnorm to -16 LUFS, true peak -1.5 dBTP, so the tracks sit at one volume.",
        })
        print(source["title"], dest.stat().st_size)
    document = {
        "verified": "2026-12-18",
        "fee": "none",
        "royalty": "none",
        "userCost": "Worship Mode stays free. These files are served with the app. No music license or streaming service was purchased.",
        "status": "approved-playable",
        "hosting": "Seventeen CC0 recordings in public/worship. The previous hymn and Kevin MacLeod list is not playable. Its license notes remain in licensing/retired-worship-catalog-2026-12-18.json.",
        "tracks": tracks,
    }
    OLD.write_text(json.dumps(document, indent=2) + "\n", encoding="utf-8")
    ambient["status"] = "approved-for-worship"
    ambient["replacesWorshipCatalog"] = True
    ambient["note"] = "Approved on 2026-12-18 for Worship Mode. The leveled copies and the playable license record are licensing/worship-manifest.json and public/worship."
    AMBIENT.write_text(json.dumps(ambient, indent=2) + "\n", encoding="utf-8")
    print("tracks", len(tracks))


if __name__ == "__main__":
    main()
