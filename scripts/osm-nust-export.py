#!/usr/bin/env python3
"""Export every named OpenStreetMap feature inside the NUST H-12 campus as JSON lines, for
curating the place list. Data (c) OpenStreetMap contributors, ODbL. Run from GitHub Actions
(the dev sandbox cannot reach Overpass)."""
import json, sys, time, urllib.parse, urllib.request

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
UA = "nust-carpool-seed-research/1.0 (student project; github.com/gul952/Nust-carpooling-system-)"
KEEP = ["amenity", "building", "barrier", "entrance", "highway", "leisure", "office", "tourism",
        "shop", "ref", "operator", "alt_name", "short_name", "name:en", "official_name",
        "addr:housename", "religion", "sport", "landuse", "man_made", "public_transport",
        "railway", "building:levels", "access"]


def overpass(query):
    last = None
    for attempt in range(2):
        for ep in ENDPOINTS:
            try:
                data = urllib.parse.urlencode({"data": query}).encode()
                req = urllib.request.Request(ep, data=data, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=120) as r:
                    return json.loads(r.read().decode())
            except Exception as e:  # noqa: BLE001
                last = f"{ep}: {e}"
                print("  endpoint failed:", last)
                time.sleep(3)
    raise SystemExit(f"all Overpass endpoints failed. last={last}")


def point(el):
    if "lat" in el:
        return el["lat"], el["lon"]
    c = el.get("center")
    return (c["lat"], c["lon"]) if c else (None, None)


UNI = """
(
  way["amenity"="university"]["name"~"NUST|National University of Sciences",i];
  relation["amenity"="university"]["name"~"NUST|National University of Sciences",i];
  way["landuse"="education"]["name"~"NUST|National University of Sciences",i];
)
"""

print("=== university areas ===")
uni = overpass(f"[out:json][timeout:60];{UNI};out center tags bb;")["elements"]
for el in uni:
    t = el.get("tags", {})
    print(el["type"], el["id"], t.get("name"), el.get("bounds"))

area_q = f"""[out:json][timeout:120];
{UNI}->.u;
.u map_to_area -> .a;
(
  nwr(area.a)["name"];
  nwr(area.a)["entrance"];
  nwr(area.a)["barrier"="gate"];
);
out center tags;"""
els = overpass(area_q)["elements"]
mode = "area"
if len(els) < 20:
    mode = "bbox-fallback"
    bbox = "33.625,72.970,33.665,73.010"
    els = overpass(f"""[out:json][timeout:120];
(nwr["name"]({bbox});nwr["entrance"]({bbox});nwr["barrier"="gate"]({bbox}););
out center tags;""")["elements"]
print(f"=== {len(els)} features ({mode}) ===")
for el in els:
    lat, lon = point(el)
    if lat is None:
        continue
    t = el.get("tags", {})
    row = {"id": el["type"][0] + str(el["id"]), "name": t.get("name", ""),
           "lat": round(lat, 6), "lon": round(lon, 6), "tags": {k: t[k] for k in KEEP if k in t}}
    print("J " + json.dumps(row, ensure_ascii=False, separators=(",", ":")))
