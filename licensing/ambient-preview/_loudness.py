import json
import re
import subprocess
from pathlib import Path
import imageio_ffmpeg

ff = imageio_ffmpeg.get_ffmpeg_exe()
root = Path(r"c:\Users\andre\Desktop\AbidingAnchor-2.0\public\worship")
rows = []
for path in sorted(root.glob("*.mp3")):
    proc = subprocess.run(
        [ff, "-i", str(path), "-af", "loudnorm=print_format=json", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    match = re.search(r"\{[^{}]*\"input_i\"[\s\S]*?\}", proc.stderr)
    data = json.loads(match.group(0)) if match else {}
    rows.append((path.name, data.get("input_i"), data.get("input_tp")))
for name, i, tp in rows:
    print(f"{name} {i} {tp}")
