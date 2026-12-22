import re
import urllib.request

url = "https://freemusicarchive.org/music/John_Bartmann/discography"
req = urllib.request.Request(url, headers={"User-Agent": "AbidingAnchor-staging-research"})
html = urllib.request.urlopen(req, timeout=40).read().decode("utf-8", "replace")
links = sorted(set(re.findall(r'https://freemusicarchive.org/music/John_Bartmann/[a-z0-9-]+', html)))
for link in links:
    print(link)
print("count", len(links))
