#!/usr/bin/env python3
"""Builds src/lib/quick-places.ts (the "popular places" quick-picks in the map search) from the raw
OpenStreetMap export scripts/data/areas-osm-features.jsonl (made by scripts/osm-areas-export.py).

Four groups: Rawalpindi areas, Islamabad areas and housing societies, metrobus/bus/railway stations,
and private hostels near NUST. NAMES of localities are a hand-written list; every COORDINATE comes from
OpenStreetMap. Nothing is invented: a name with no OpenStreetMap match is simply left out.
Usage: python3 scripts/curate-quick-places.py [--review]   Data (c) OpenStreetMap contributors, ODbL."""
import json, math, re, sys, unicodedata

SRC = "scripts/data/areas-osm-features.jsonl"
OUT = "src/lib/quick-places.ts"
NUST = (33.6445, 72.9925)
RADIUS_KM = 24  # metropolitan area; drops same-named places in other districts

# Rawalpindi side (everything else is grouped under Islamabad and societies).
RAWALPINDI = {"saddar", "raja bazar", "raja bazaar", "committee chowk", "chandni chowk", "liaquat bagh", "satellite town",
              "commercial market", "westridge", "peshawar road", "adiala road", "chaklala", "chaklala scheme iii",
              "chaklala scheme 3", "gulzar e quaid", "gulraiz", "khanna pul", "pirwadhai", "pir wadhai", "waris khan",
              "asghar mall", "tench bhatta", "dhoke kala khan", "dhoke khabba", "kuri road", "rawat", "misrial road",
              "murree road", "arya mohalla", "lalazar", "morgah", "sadiqabad", "shamsabad", "mohanpura", "rehmanabad",
              "marir chowk", "bani chowk", "fauji colony", "allama iqbal colony", "dhoke hassu", "sixth road", "scheme 3",
              "chakri road", "fazal town", "askari 14", "gulistan colony", "lakhan wala", "dhok ratta", "ratta amral",
              "gawalmandi", "naseerabad", "ghauri town", "cbr town", "media town", "soan garden", "pakistan town"}
PREFER = {"suburb": 0, "neighbourhood": 0, "quarter": 1, "town": 1, "locality": 2, "city": 2, "residential": 3, "village": 3, "hamlet": 4}

METRO_FIX = [  # (regex on OpenStreetMap's name, clean name)
    (r"marir|mareer", "Marir Chowk"), (r"chamman|chaman", "Chaman"), (r"photohar", "Photohar"),
    (r"pims", "PIMS"), (r"ibn.e.sina", "Ibn-e-Sina"), (r"faiz ahmed faiz", "Faiz Ahmed Faiz"),
    (r"khyban.e.johar", "Khyban-e-Johar"), (r"committee chowk", "Committee Chowk"), (r"liaquat bagh", "Liaquat Bagh"),
    (r"waris khan", "Waris Khan"), (r"chandni chowk", "Chandni Chowk"), (r"rehmanabad", "Rehmanabad"),
    (r"sixth road", "Sixth Road"), (r"shamsabad", "Shamsabad"), (r"\bijp\b", "IJP Road"), (r"katchery", "Katchery"),
    (r"peshawar mor", "Peshawar Mor"), (r"stock exchange", "Stock Exchange"), (r"parade ground", "Parade Ground"),
    (r"shaheed.e.millat", "Shaheed-e-Millat"), (r"7th avenue", "7th Avenue"), (r"pak secretariat", "Pak Secretariat"),
    (r"\bg10\b", "G-10"), (r"g13 golra", "G-13 Golra"), (r"\bn5\b", "N-5"), (r"\bnha\b", "NHA"),
    (r"police foundation", "Police Foundation"), (r"niia", "New Islamabad Airport (NIIA)"),
    (r"saddar", "Saddar"), (r"faizabad|faiz abad", "Faizabad"),
]
EXTRA_STATIONS = {  # Urdu-named railway stations, identified by their OpenStreetMap name; English names are plain translations
    "راولپنڈی ریلوے اسٹیشن": "Rawalpindi Railway Station",
    "چک لالہ ریلوے اسٹیشن": "Chaklala Railway Station",
    "گولڑہ شریف جنکشن ریلوے اسٹیشن": "Golra Sharif Railway Station",
}
HOSTELS_OK = {"capital hostel for girls": "Capital Hostel for Girls", "rayyan boys hostel": "Rayyan Boys Hostel",
              "galaxy boys hostsel": "Galaxy Boys Hostel", "dreamland hostel": "Dreamland Hostel",
              "shandoor boys hostel": "Shandoor Boys Hostel", "bachelor s inn boys hostel": "Bachelor's Inn Boys Hostel",
              "sky girls hostel sector b": "Sky Girls Hostel (Sector B)", "gulberg girls residency": "Gulberg Girls Residency",
              "al noor female hoste": "Al-Noor Female Hostel", "eman s girls hostel": "Eman's Girls Hostel",
              "gulberg homes girls hostel": "Gulberg Homes Girls Hostel", "shaheen hostel": "Shaheen Hostel"}


def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", s)).strip()


def km(lat, lon):
    return math.hypot((lat - NUST[0]) * 111, (lon - NUST[1]) * 92.5)


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", norm(s)).strip("-")


def nice(name):
    n = re.sub(r"\s+", " ", name).strip()
    return n.title() if n.isupper() else n


rows = [json.loads(l) for l in open(SRC, encoding="utf-8") if l.strip()]
picked = {"RAWALPINDI": {}, "ISLAMABAD": {}, "STATION": {}, "HOSTEL": {}}

# A. localities: whole-word match of the hand-written names, best OpenStreetMap candidate per name
for r in rows:
    if r["g"] != "area" or not re.search(r"[A-Za-z]", r["name"]) or re.search(r"[^\x00-\u024f]", r["name"]):
        continue
    if km(r["lat"], r["lon"]) > RADIUS_KM or norm(r["name"]) in {"sector b"}:  # too generic to be a place
        continue
    name = nice(r["name"])
    n = norm(name)
    base = re.sub(r"( phase [0-9iv]+| sector [a-z]| block [a-z])$", "", n)
    group = "RAWALPINDI" if base in RAWALPINDI else "ISLAMABAD"
    rank = PREFER.get(r["tags"].get("place") or "residential", 5)
    cur = picked[group].get(n)
    if cur is None or rank < cur[0]:
        picked[group][n] = (rank, name, r["lat"], r["lon"])

# B. stations
for r in rows:
    if r["g"] != "metro":
        continue
    raw = r["name"]
    if raw in EXTRA_STATIONS:
        name = EXTRA_STATIONS[raw]
    elif not re.search(r"[A-Za-z]", raw) or re.search(r"[^\x00-\u024f]", raw):
        continue
    elif re.search(r"\bnust\b", raw, re.I) or re.search(r"railway|adda|lari|basti|kot najib|trolly|teri", raw, re.I) and "faiz" not in raw.lower():
        continue
    elif re.search(r"daewoo|faisal movers", raw, re.I):
        continue
    else:
        name = None
        for rx, clean in METRO_FIX:
            if re.search(rx, raw, re.I):
                name = clean if clean in ("New Islamabad Airport (NIIA)",) else f"{clean} Metro Station"
                break
        if name is None:
            if re.search(r"pirwadhai", raw, re.I):
                name = "Pirwadhai Bus Station"
            elif re.search(r"faiz abad adda", raw, re.I):
                name = "Faizabad Bus Terminal"
            elif re.search(r"metro bus stand islamabad", raw, re.I):
                name = "Islamabad Metro Bus Stand"
            else:
                continue
    if km(r["lat"], r["lon"]) > RADIUS_KM + 6:
        continue
    n = norm(name)
    pt = 0 if r["tags"].get("public_transport") == "station" else 1
    cur = picked["STATION"].get(n)
    if cur is None or pt < cur[0]:
        picked["STATION"][n] = (pt, name, r["lat"], r["lon"])

# C. private hostels near NUST
for r in rows:
    if r["g"] == "hostel" and norm(r["name"]) in HOSTELS_OK and km(r["lat"], r["lon"]) <= 4.0:
        name = HOSTELS_OK[norm(r["name"])]
        picked["HOSTEL"].setdefault(norm(name), (0, name, r["lat"], r["lon"]))

out = []
for g in ("RAWALPINDI", "ISLAMABAD", "STATION", "HOSTEL"):
    for n, (_, name, lat, lon) in sorted(picked[g].items(), key=lambda kv: kv[1][1].lower()):
        out.append((g, name, lat, lon))

if "--review" in sys.argv:
    for g in ("RAWALPINDI", "ISLAMABAD", "STATION", "HOSTEL"):
        items = [o for o in out if o[0] == g]
        print(f"\n{g} ({len(items)})")
        for _, name, lat, lon in items:
            print(f"  {name:44}{lat:.4f},{lon:.4f}  {km(lat, lon):5.1f} km from NUST")
    sys.exit(0)

lines = ["/**", " * Popular places for the map search's quick-picks: Rawalpindi areas, Islamabad areas and housing",
         " * societies, metrobus, bus and railway stations, and private hostels near NUST. Names of areas are a",
         " * hand-written list; every coordinate is from OpenStreetMap. Do not edit by hand: change the rules in",
         " * scripts/curate-quick-places.py and run it again. Data (c) OpenStreetMap contributors, ODbL.", " */",
         "export type QuickGroup = \"RAWALPINDI\" | \"ISLAMABAD\" | \"STATION\" | \"HOSTEL\";", "",
         "export type QuickPlace = { id: string; group: QuickGroup; name: string; lat: number; lng: number };", "",
         "export const QUICK_GROUP_TITLE: Record<QuickGroup, string> = {",
         '  RAWALPINDI: "Rawalpindi areas",', '  ISLAMABAD: "Islamabad areas and housing societies",',
         '  STATION: "Metrobus, bus and railway stations",', '  HOSTEL: "Private hostels near NUST",', "};", "",
         "export const QUICK_PLACES: readonly QuickPlace[] = ["]
for g, name, lat, lon in out:
    lines.append(f'  {{ id: "qp:{g.lower()}:{slug(name)}", group: "{g}", name: {json.dumps(name, ensure_ascii=False)}, lat: {lat}, lng: {lon} }},')
lines.append("];")
open(OUT, "w", encoding="utf-8").write("\n".join(lines) + "\n")
print(f"wrote {len(out)} quick places to {OUT}")
