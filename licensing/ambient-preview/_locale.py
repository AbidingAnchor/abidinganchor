from pathlib import Path

path = Path(r"c:\Users\andre\Desktop\AbidingAnchor-2.0\src\locales\en.json")
text = path.read_text(encoding="utf-8")
needle = '"useVoice": "Use this voice",'
insert = needle + """
      "auditionMusic": "Audition music",
      "auditionTitle": "Background music",
      "auditionLead": "Listen to these pieces under the prayer voice, or on their own. Worship Mode still uses the hymn recordings until you approve a set.",
      "currentHymn": "Current hymn bed",
      "currentHymnDetail": "Abide With Me, the recording already under Guided Prayer.",
      "musicOnly": "Music only",
      "auditionWithPrayer": "With this prayer","""
if '"auditionMusic"' not in text:
    if needle not in text:
        raise SystemExit("anchor missing")
    text = text.replace(needle, insert, 1)
    path.write_text(text, encoding="utf-8")
    print("updated")
else:
    print("already")
