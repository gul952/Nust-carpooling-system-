#!/usr/bin/env python3
"""Query OpenStreetMap (Overpass API) for NUST H-12 campus features and Islamabad sector
centres, and print a compact table. Data (c) OpenStreetMap contributors, ODbL.
Run from GitHub Actions (the dev sandbox cannot reach Overpass)."""
import json, sys, time, urllib.parse, urllib.request

ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
UA = "nust-carpool-seed-research/1.0 (student project; github.com/gul952/Nust-carpooling-system-)"

def overpass(query):
    last = None
    for attempt in range(2):
        for ep in ENDPOINTS:
            try:
                data = urllib.parse.urlencode({"data": query}).encode()
                req = urllib.request.Request(ep, data=data, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=90) as r:
                    return json.loads(r.read().decode())
            except Exception as e:  # noqa: BLE001
                last = f"{ep}: {e}"
                print("  endpoint failed:", last)
                time.sleep(3)
    raise SystemExit(f"all Overpass endpoints failed. last={last}")

def point(el):
    if "lat" in el: return el["lat"], el["lon"]
    c = el.get("center")
    return (c["lat"], c["lon"]) if c else (None, None)

def rows(elements, keys):
    out = []
    for el in elements:
        t = el.get("tags", {})
        lat, lon = point(el)
        if lat is None: continue
        extra = ",".join(f"{k}={t[k]}" for k in keys if k in t)
        out.append((t.get("name", t.get("ref", "")), el["type"][0] + str(el["id"]), round(lat, 5), round(lon, 5), extra))
    return sorted(out, key=lambda r: (r[0].lower(), r[2]))

# ---- 1. NUST H-12 campus ----
BBOX = "33.625,72.970,33.665,73.010"
campus_q = f"""[out:json][timeout:80];
(
  nwr["name"]({BBOX});
  nwr["barrier"="gate"]({BBOX});
  nwr["entrance"]({BBOX});
  nwr["ref"]["barrier"]({BBOX});
);
out center tags;"""
print("=== CAMPUS (named features in bbox", BBOX, ") ===")
els = overpass(campus_q)["elements"]
keys = ["amenity", "building", "barrier", "entrance", "highway", "leisure", "office", "tourism", "shop", "ref", "operator", "addr:housename"]
r = rows(els, keys)
print(f"{len(r)} features")
for name, oid, lat, lon, extra in r[:450]:
    print(f"{name} | {oid} | {lat} | {lon} | {extra}")

# ---- 2. Islamabad sector centres ----
SECT = '^[D-I]-[0-9]{1,2}(/[0-9])?$'
sector_q = f"""[out:json][timeout:80];
(
  nwr["name"~"{SECT}"](33.50,72.80,33.80,73.20);
  nwr["alt_name"~"{SECT}"](33.50,72.80,33.80,73.20);
);
out center tags;"""
print("\n=== SECTORS ===")
els = overpass(sector_q)["elements"]
r = rows(els, ["place", "boundary", "landuse", "admin_level", "alt_name"])
print(f"{len(r)} features")
for name, oid, lat, lon, extra in r[:300]:
    print(f"{name} | {oid} | {lat} | {lon} | {extra}")
