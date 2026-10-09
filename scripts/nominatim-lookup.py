#!/usr/bin/env python3
"""Geocode Islamabad sector names with OpenStreetMap Nominatim (1 request/second, per policy).
Data (c) OpenStreetMap contributors, ODbL. Run from GitHub Actions."""
import json, time, urllib.parse, urllib.request

UA = "nust-carpool-seed-research/1.0 (student project; github.com/gul952/Nust-carpooling-system-)"
BASE = ["D-12","E-11","F-6","F-7","F-8","F-10","F-11","G-6","G-7","G-8","G-9","G-10","G-11","G-12",
        "G-13","G-14","G-15","H-8","H-9","H-10","H-11","H-12","H-13","H-14","H-15","I-8","I-9","I-10",
        "I-11","I-12","I-14","I-15","I-16"]
SUBS = [f"{b}/{i}" for b in ["G-13","G-14","G-12","H-13","F-10","F-11","G-10","G-11","E-11","D-12"] for i in (1,2,3,4)]
NAMES = BASE + SUBS

def search(q):
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": q, "format": "jsonv2", "limit": 3, "countrycodes": "pk",
         "viewbox": "72.80,33.80,73.20,33.50", "bounded": 1})
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode())
    except Exception as e:  # noqa: BLE001
        return [{"error": str(e)}]

print("query | rank | class/type | lat | lon | display_name")
for n in NAMES:
    res = search(f"{n}, Islamabad")
    if not res:
        print(f"{n} | - | none")
    for i, r in enumerate(res):
        if "error" in r:
            print(f"{n} | {i} | ERROR {r['error']}")
            continue
        print(f"{n} | {i} | {r.get('category','')}/{r.get('type','')} | {float(r['lat']):.5f} | {float(r['lon']):.5f} | {r.get('display_name','')[:100]}")
    time.sleep(1.2)
