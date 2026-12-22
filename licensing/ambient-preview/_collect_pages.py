import re
import urllib.request

PAGES = [
    "https://freemusicarchive.org/music/John_Bartmann/",
    "https://freemusicarchive.org/music/John_Bartmann/100-ambient-atmospheric-soundtracks-straylight-drones-collection",
    "https://freemusicarchive.org/music/pablo-perez/",
    "https://freemusicarchive.org/music/holiznacc0/",
]

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "AbidingAnchor-staging-research"})
    return urllib.request.urlopen(req, timeout=40).read().decode("utf-8", "replace")

for page in PAGES:
    try:
        html = fetch(page)
    except Exception as error:
        print("FAIL", page, error)
        continue
    links = sorted(set(re.findall(r'https://freemusicarchive.org/music/[^"\s]+', html)))
    print("\n==", page, "links", len(links))
    for link in links:
        if link.rstrip("/").count("/") >= 5:
            print(link)
