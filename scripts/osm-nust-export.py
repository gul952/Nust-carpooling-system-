#!/usr/bin/env python3
"""Export every named OpenStreetMap feature inside the NUST H-12 campus as JSON lines, for
curating the place list. Data (c) OpenStreetMap contributors, ODbL. Run from GitHub Actions
(the dev sandbox cannot reach Overpass)."""
import json, socket, sys, time, urllib.parse, urllib.request

# Some runners have no IPv6 route to Overpass; use IPv4 only.
_orig = socket.getaddrinfo
socket.getaddrinfo = lambda *a, **k: [r for r in _orig(*a, **k) if r[0] == socket.AF_INET] or _orig(*a, **k)

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]
UA = "nust-carpool-seed-research/1.0 (student project; github.com/gul952/Nust-carpooling-system-)"
KEEP = ["amenity", "building", "barrier", "entrance", "highway", "leisure", "office", "tourism",
        "shop", "ref", "operator", "alt_name", "short_name", "name:en", "official_name",
        "addr:housename", "religion", "sport", "landuse", "man_made", "public_transport",
        "railway", "building:levels", "access"]


def overpass(query):
    last = None
    for attempt in range(3):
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


BBOX = "33.625,72.970,33.665,73.010"


def inside(poly, lat, lon):
    """Ray casting: is the point inside the ring [(lat, lon), ...]?"""
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        yi, xi = poly[i]
        yj, xj = poly[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-12) + xi:
            c = not c
        j = i
    return c


print("=== university outlines in", BBOX, "===")
uni = overpass(f"""[out:json][timeout:60];
(way["amenity"="university"]({BBOX});relation["amenity"="university"]({BBOX});
 way["landuse"="education"]({BBOX}););
out geom tags;""")["elements"]
rings = []
for el in uni:
    t = el.get("tags", {})
    name = t.get("name", "")
    ok = ("nust" in name.lower()) or ("national university of sciences" in name.lower())
    print(el["type"], el["id"], repr(name), "NUST" if ok else "other")
    if not ok:
        continue
    if el["type"] == "way" and el.get("geometry"):
        rings.append([(g["lat"], g["lon"]) for g in el["geometry"]])
    for m in el.get("members", []):
        if m.get("role") == "outer" and m.get("geometry"):
            rings.append([(g["lat"], g["lon"]) for g in m["geometry"]])
print("rings:", len(rings), "points:", [len(r) for r in rings])
print("university-like elements:", len(uni))

print("=== named features ===")
els = overpass(f"""[out:json][timeout:90];
(nwr["name"]({BBOX});nwr["entrance"]({BBOX});nwr["barrier"="gate"]({BBOX}););
out center tags;""")["elements"]
count = 0
out = open("features.jsonl", "w", encoding="utf-8")
for el in els:
    lat, lon = point(el)
    if lat is None:
        continue
    t = el.get("tags", {})
    row = {"id": el["type"][0] + str(el["id"]), "name": t.get("name", ""),
           "lat": round(lat, 6), "lon": round(lon, 6),
           "in": any(inside(r, lat, lon) for r in rings) if rings else None,
           "tags": {k: t[k] for k in KEEP if k in t}}
    out.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    count += 1
out.close()
print(f"=== {count} features written to features.jsonl ===")
