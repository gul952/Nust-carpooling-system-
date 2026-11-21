#!/usr/bin/env python3
"""Looks up, one by one, the coordinates of well-known Rawalpindi and Islamabad areas using
OpenStreetMap's public search (Nominatim), at one request a second as its usage policy asks.
The NAMES are a hand-written list of places students are likely to come from; the COORDINATES are
whatever OpenStreetMap returns (checked afterwards by scripts/curate-quick-places.py).
Run from GitHub Actions. Data (c) OpenStreetMap contributors, ODbL."""
import json, time, urllib.parse, urllib.request

UA = "nust-carpool-seed-research/1.0 (student project; github.com/gul952/Nust-carpooling-system-)"
VIEWBOX = "72.6,33.95,73.4,33.35"  # west,north,east,south: the service area

RAWALPINDI = ["Saddar", "Raja Bazar", "Committee Chowk", "Chandni Chowk", "Liaquat Bagh", "Satellite Town",
              "Commercial Market", "Westridge", "Peshawar Road", "Adiala Road", "Chaklala", "Chaklala Scheme 3",
              "Gulzar-e-Quaid", "Gulraiz Housing Society", "Khanna Pul", "Pirwadhai", "Waris Khan", "Asghar Mall",
              "Tench Bhatta", "Dhoke Kala Khan", "Kuri Road", "Rawat", "Misrial Road", "Murree Road", "Lalazar",
              "Morgah", "Shamsabad", "Rehmanabad", "Marir Chowk", "Fauji Colony", "Allama Iqbal Colony", "Dhoke Hassu",
              "Sixth Road", "Chakri Road", "Fazal Town", "Askari 14", "Gawalmandi", "Naseerabad", "Mohanpura",
              "Bahria Town Phase 1", "Bahria Town Phase 2", "Bahria Town Phase 3", "Bahria Town Phase 4",
              "Bahria Town Phase 5", "Bahria Town Phase 6", "Bahria Town Phase 7", "Bahria Town Phase 8",
              "DHA Phase 1", "DHA Phase 2", "Ghauri Town", "Pakistan Town", "Media Town", "Soan Garden", "CBR Town",
              "Airport Housing Society", "Naval Anchorage", "Dhok Ratta", "Scheme 3", "Bani Chowk", "Arya Mohalla"]
ISLAMABAD = ["Bhara Kahu", "Chak Shahzad", "Tarlai", "Park Road", "Golra Mor", "Tarnol", "Bani Gala", "Rawal Town",
             "Koral", "Alipur Farash", "Gulberg Greens", "Jinnah Gardens", "Korang Town", "Humak", "Faisal Town",
             "Sihala", "Zero Point", "Aabpara", "Blue Area", "Barakahu", "Shahzad Town", "Margalla Town",
             "Lehtrar Road", "Tramri", "Khanna Dak", "Sohan", "Bahria Enclave", "Gulshan-e-Jinnah", "Kashmir Highway",
             "Islamabad Expressway", "PWD Housing Society", "Mumtaz City", "Soan Garden Islamabad", "Ali Pur",
             "Kuri", "Taxila", "Wah Cantt", "Rawalpindi Medical University", "Quaid-i-Azam University"]
TARGETS = [(n, "Rawalpindi") for n in RAWALPINDI] + [(n, "Islamabad") for n in ISLAMABAD]


def search(q):
    params = urllib.parse.urlencode({"format": "jsonv2", "q": q, "limit": 3, "countrycodes": "pk",
                                     "viewbox": VIEWBOX, "bounded": 1, "accept-language": "en", "addressdetails": 1})
    req = urllib.request.Request("https://nominatim.openstreetmap.org/search?" + params, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.loads(r.read().decode())


out = open("features.jsonl", "w", encoding="utf-8")
hits = 0
for name, city in TARGETS:
    q = f"{name}, {city}"
    try:
        res = search(q)
    except Exception as e:  # noqa: BLE001
        print("FAIL", q, e)
        res = []
    row = {"g": "geo", "query": name, "city": city,
           "results": [{"name": r.get("name") or "", "display": r.get("display_name", ""), "lat": float(r["lat"]),
                        "lon": float(r["lon"]), "class": r.get("category") or r.get("class"), "type": r.get("type"),
                        "importance": r.get("importance")} for r in res[:3]]}
    out.write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
    hits += bool(res)
    print(f"{q:46} -> {len(res)} result(s)", (res[0].get("display_name", "")[:70] if res else ""))
    time.sleep(1.1)
out.close()
print(f"done: {hits}/{len(TARGETS)} names found")
