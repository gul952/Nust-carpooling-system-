#!/usr/bin/env python3
"""Exports, from OpenStreetMap, the coordinates of (A) well-known Rawalpindi and Islamabad localities,
(B) the Rawalpindi-Islamabad metrobus stations and (C) private hostels near NUST, for the quick-pick
lists in the place search. The NAMES in (A) are a hand-written list of places students are likely to
come from; the COORDINATES always come from OpenStreetMap. Run from GitHub Actions (the dev sandbox
cannot reach Overpass). Data (c) OpenStreetMap contributors, ODbL."""
import json, socket, time, urllib.parse, urllib.request

_orig = socket.getaddrinfo
socket.getaddrinfo = lambda *a, **k: [r for r in _orig(*a, **k) if r[0] == socket.AF_INET] or _orig(*a, **k)

ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
             "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
UA = "nust-carpool-seed-research/1.0 (student project; github.com/gul952/Nust-carpooling-system-)"
AREA = "33.35,72.60,33.95,73.40"        # the service area
NEAR_NUST = "33.605,72.945,33.685,73.045"  # about 4 km around the campus
KEEP = ["place", "landuse", "amenity", "tourism", "public_transport", "railway", "highway", "operator", "network",
        "is_in", "is_in:city", "addr:city", "addr:suburb", "name:en", "alt_name", "short_name", "gender", "building"]

RAWALPINDI = ["Saddar", "Raja Bazar", "Raja Bazaar", "Committee Chowk", "Chandni Chowk", "Liaquat Bagh", "Satellite Town",
              "Commercial Market", "Westridge", "Peshawar Road", "Adiala Road", "Chaklala", "Chaklala Scheme III",
              "Chaklala Scheme 3", "Gulzar-e-Quaid", "Gulraiz", "Khanna Pul", "Pirwadhai", "Pir Wadhai", "Waris Khan",
              "Asghar Mall", "Tench Bhatta", "Dhoke Kala Khan", "Dhoke Khabba", "Kuri Road", "Rawat", "Misrial Road",
              "Murree Road", "Arya Mohalla", "Lalazar", "Morgah", "Sadiqabad", "Shamsabad", "Mohanpura", "Rehmanabad",
              "Marir Chowk", "Marrir Chowk", "Bani Chowk", "Fauji Colony", "Allama Iqbal Colony", "Hayatabad",
              "Dhoke Hassu", "Sixth Road", "Scheme 3", "Chakri Road", "Fazal Town", "Bahria Town", "DHA", "Askari 14",
              "Gulistan Colony", "Lakhan Wala", "Dhok Ratta", "Ratta Amral", "Gawalmandi", "Naseerabad"]
ISLAMABAD = ["Bahria Town", "DHA", "Gulberg Greens", "Gulberg", "Park Road", "Chak Shahzad", "Tarlai", "Bhara Kahu",
             "Rawal Town", "Golra", "Golra Mor", "Tarnol", "Taxila", "Alipur", "Alipur Farash", "Koral", "Bani Gala",
             "Soan Garden", "Media Town", "PWD", "CBR Town", "Pakistan Town", "Jinnah Gardens", "Ghauri Town",
             "Airport Housing Society", "Naval Anchorage", "Korang Town", "Humak", "Faisal Town", "Sihala", "Zero Point",
             "Aabpara", "Blue Area", "Faizabad", "Barakahu", "Muslim Town", "Margalla Town", "Kashmir Highway",
             "Islamabad Expressway", "Saidpur", "Shahdara", "Bhara Kahu Bazar", "Lehtrar Road", "Thalian", "Mumtaz City",
             "Kuri", "Rawal Lake", "Sector B", "Tramri", "Sohan", "Lohi Bher", "Shah Allah Ditta", "Ali Pur"]
NAMES = sorted(set(RAWALPINDI + ISLAMABAD))
# The name may carry extras ("Satellite Town, Rawalpindi", "Bahria Town Phase 4"), so match it as whole
# words anywhere in OpenStreetMap's name and pick the best candidate when curating.
RX = "(^|[^A-Za-z])(" + "|".join(n.replace(" ", "[ -]") for n in NAMES) + ")([^A-Za-z]|$)"


def overpass(query):
    last = None
    for attempt in range(3):
        for ep in ENDPOINTS:
            try:
                data = urllib.parse.urlencode({"data": query}).encode()
                with urllib.request.urlopen(urllib.request.Request(ep, data=data, headers={"User-Agent": UA}), timeout=120) as r:
                    return json.loads(r.read().decode())
            except Exception as e:  # noqa: BLE001
                last = f"{ep}: {e}"
                print("  endpoint failed:", last)
                time.sleep(3)
    raise SystemExit(f"all Overpass endpoints failed: {last}")


def row(el, group):
    lat = el.get("lat") or (el.get("center") or {}).get("lat")
    lon = el.get("lon") or (el.get("center") or {}).get("lon")
    if lat is None:
        return None
    t = el.get("tags", {})
    return {"g": group, "id": el["type"][0] + str(el["id"]), "name": t.get("name", ""), "lat": round(lat, 6),
            "lon": round(lon, 6), "tags": {k: t[k] for k in KEEP if k in t}}


out = open("features.jsonl", "w", encoding="utf-8")
counts = {}


def emit(group, elements):
    n = 0
    for el in elements:
        r = row(el, group)
        if r and r["name"]:
            out.write(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n")
            n += 1
    counts[group] = n
    print(f"{group}: {n}")


print("=== A. localities ===")
area_rows = []
for kind_filter in ('["place"~"^(suburb|neighbourhood|quarter|town|city|village|locality|hamlet)$"]',
                    '["landuse"="residential"]', '["boundary"="administrative"]'):
    area_rows += overpass(f"""[out:json][timeout:90];
nwr{kind_filter}["name"~"{RX}",i]({AREA});
out center tags;""")["elements"]
emit("area", area_rows)

print("=== B. metrobus stations ===")
emit("metro", overpass(f"""[out:json][timeout:120];
(nwr["public_transport"~"station|stop_position|platform"]["name"~"metro|brt",i]({AREA});
 nwr["amenity"="bus_station"]["name"~"metro|brt|faizabad|pirwadhai|pir wadhai|saddar|general bus|new khanna|adda",i]({AREA});
 nwr["railway"="station"]["name"]({AREA}););
out center tags;""")["elements"])

print("=== C. hostels near NUST ===")
emit("hostel", overpass(f"""[out:json][timeout:120];
(nwr["tourism"~"hostel|guest_house"]({NEAR_NUST});
 nwr["name"~"hostel|hostal|boys|girls",i]["amenity"!~"parking"]({NEAR_NUST}););
out center tags;""")["elements"])
out.close()
print("done", counts)
