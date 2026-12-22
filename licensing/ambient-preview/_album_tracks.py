import re
import urllib.request

ALBUMS = [
    "audio-drama-soundtracks-album-four",
    "underwater-wonders",
    "making-soundtracks-is-easy",
    "singles",
]

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "AbidingAnchor-staging-research"})
    return urllib.request.urlopen(req, timeout=40).read().decode("utf-8", "replace")

for album in ALBUMS:
    url = f"https://freemusicarchive.org/music/John_Bartmann/{album}"
    html = fetch(url)
    links = sorted(set(re.findall(rf"https://freemusicarchive.org/music/John_Bartmann/{album}/[a-z0-9-]+/", html)))
    print("\n==", album, len(links))
    for link in links:
        print(link.split("/")[-2])
