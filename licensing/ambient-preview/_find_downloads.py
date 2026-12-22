import re
import urllib.request

url = "https://freemusicarchive.org/music/John_Bartmann/softly-boldly-with-a-piano/guessing-game/"
req = urllib.request.Request(url, headers={"User-Agent": "AbidingAnchor-staging-research"})
html = urllib.request.urlopen(req, timeout=40).read().decode("utf-8", "replace")
print("len", len(html))
for pattern in (r"https?://[^\"']+\.mp3", r"href=\"([^\"]+)\""):
    found = re.findall(pattern, html)
    print(pattern, len(found))
hrefs = re.findall(r'href="([^"]+)"', html)
for item in hrefs:
    low = item.lower()
    if any(token in low for token in ("mp3", "download", "track", "file", "guessing", "bartmann")):
        print(item[:240])
print("--- snippets ---")
for token in ("mp3", "audio", "download", ".wav", "file_url", "track_file"):
    idx = html.lower().find(token)
    print(token, idx)
    if idx >= 0:
        print(html[max(0, idx - 80): idx + 160].replace("\n", " ")[:240])
print("--- json keys ---")
for match in re.findall(r'"file":"([^"]+)"', html)[:10]:
    print(match[:240])
for match in re.findall(r'https://[^"\\ ]{10,180}', html):
    if "mp3" in match or "audio" in match or "storage" in match:
        print("URL", match[:240])
